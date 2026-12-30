import { enqueueSms } from './sms.js';
import { evidenceExpiry } from './evidence.js';
import { sandbox, dueDays } from './payments.js';
import express from 'express';
import { createHash, randomUUID } from 'node:crypto';
const uuid = (v) => typeof v === 'string' &&
    /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(v);
function visible(actor) {
    return { assemblyId: actor.assemblyId, ...(actor.role === 'WARDEN'
            ? { assignment: { membershipId: actor.membershipId } } : {}) };
}
function receipt(ticket) {
    const { id, reference, plate, zoneName, offenceCode, offenceTitle, penaltyMinor, issuedAt, assemblyId } = ticket;
    return { id, reference: String(reference), plate, zoneName, offenceCode, offenceTitle,
        penaltyMinor, issuedAt, assemblyId, parkingDetail: ticket.parkingDetail, currency: 'GHS' };
}
const paymentDetails = { payments: { select: { status: true }, where: { status: { in: ['VERIFIED', 'PENDING', 'REVERSAL_REQUESTED'] } } } };
function currentReceipt(row) {
    const state = row.payments[0]?.status;
    const days = dueDays();
    const overdue = days && Date.now() - row.issuedAt.getTime() >= days * 86400000;
    const paymentStatus = row.penaltyMinor === 0 ? 'No charge' : state === 'PENDING' ? 'Pending verification' :
        state ? 'Paid' : overdue ? 'Overdue' : 'Unpaid';
    return { ...receipt(row), paymentStatus: sandbox() ? paymentStatus : undefined };
}
function page(query) {
    const { cursor, limit = '25' } = query;
    if (typeof limit !== 'string' || !/^([1-9]\d?|100)$/.test(limit) ||
        (cursor !== undefined && !uuid(cursor)))
        return null;
    return { take: Number(limit) + 1, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}) };
}
function result(items, take) {
    const more = items.length === take;
    if (more)
        items.pop();
    return { items, nextCursor: more ? items.at(-1)?.id : null };
}
export function ticketRouter(db) {
    const router = express.Router();
    router.post('/tickets', async (req, res) => {
        const actor = res.locals.profile;
        if (actor.role !== 'WARDEN')
            return res.sendStatus(403);
        const key = req.get('Idempotency-Key');
        const recorded = req.get('X-Recorded-At');
        const detail = recorded && Number.isFinite(Date.parse(recorded))
            ? 'Device submission time (unverified) ' + new Date(recorded).toISOString() : null;
        const body = req.body ?? {};
        const ids = body.evidenceIds === undefined ? [] : body.evidenceIds;
        if (!Array.isArray(ids) || ids.length > 5 || !ids.every(uuid) || new Set(ids).size !== ids.length)
            return res.sendStatus(422);
        const { siteId, stayId } = body;
        if ((siteId !== undefined && !uuid(siteId)) || (stayId !== undefined && !uuid(stayId)))
            return res.sendStatus(422);
        if (!uuid(key) || !uuid(body.assignmentId) || !uuid(body.offenceVersionId) ||
            typeof body.plate !== 'string' || Object.keys(body).some(k => !['plate', 'assignmentId', 'offenceVersionId', 'evidenceIds', 'siteId', 'stayId'].includes(k)))
            return res.sendStatus(422);
        const plate = body.plate.trim().replace(/ +/g, ' ');
        if (plate.length > 20 || !/^[a-z0-9]+(?:[ -][a-z0-9]+)*$/i.test(plate))
            return res.sendStatus(422);
        const input = { assignmentId: body.assignmentId.toLowerCase(),
            offenceVersionId: body.offenceVersionId.toLowerCase(), plate: plate.toUpperCase() };
        const { membershipId, assemblyId } = actor;
        const requestKey = key.toLowerCase();
        const requestDigest = createHash('sha256').update(JSON.stringify({ membershipId, ...input, siteId, stayId, ...(ids.length ? { ids } : {}) })).digest('hex');
        const outcome = await db.$transaction(async (tx) => {
            // Serialize retries before reading the committed winner under READ COMMITTED.
            await tx.$queryRaw `SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${assemblyId + requestKey}, 0))`;
            const prior = await tx.ticket.findUnique({ where: { assemblyId_requestKey: { assemblyId, requestKey } } });
            if (prior)
                return prior.requestDigest === requestDigest
                    ? { status: 200, ticket: prior } : { status: 409 };
            const assignment = await tx.assignment.findFirst({ where: {
                    id: input.assignmentId, assemblyId, membershipId, endedAt: null, startedAt: { lte: new Date() },
                    device: { enabled: true }, membership: { active: true, role: 'WARDEN', user: { active: true },
                        sessions: { some: { id: res.locals.sessionId, revokedAt: null, expiresAt: { gt: new Date() } } } }
                }, include: { zone: true } });
            const tariff = await tx.offenceVersion.findFirst({ where: {
                    id: input.offenceVersionId, assemblyId, active: true
                } });
            if (!assignment || !tariff)
                return { status: 409 };
            const parking = ['PARK_EXPIRED', 'PARK_ILLEGAL', 'PARK_BLOCK'].includes(tariff.code);
            if (parking !== !!siteId || (tariff.code === 'PARK_EXPIRED') !== !!stayId)
                return { status: 409 };
            let parkingDetail = null;
            if (siteId) {
                const site = await tx.parkingSite.findFirst({ where: { id: siteId, zoneId: assignment.zoneId } });
                if (!site)
                    return { status: 409 };
                parkingDetail = site.name;
                if (stayId) {
                    const [stay] = await tx.$queryRaw `SELECT bay FROM "ParkingStay"
            WHERE id=${stayId}::uuid AND "siteId"=${siteId}::uuid AND "endedAt" IS NULL
            AND plate=${input.plate} AND "expiresAt"<=CURRENT_TIMESTAMP FOR UPDATE`;
                    if (!stay)
                        return { status: 409 };
                    parkingDetail += ' / Bay ' + stay.bay;
                }
            }
            const ticket = await tx.ticket.create({ data: { ...input, assemblyId, requestKey, requestDigest, parkingDetail, stayId,
                    zoneName: assignment.zone.name, offenceTitle: tariff.title, offenceCode: tariff.code,
                    penaltyMinor: tariff.penaltyMinor } });
            if (ids.length) {
                const linked = await tx.evidence.updateMany({ where: { id: { in: ids }, assemblyId,
                        assignmentId: assignment.id, ticketId: null, expiresAt: { gt: new Date() } },
                    data: { ticketId: ticket.id, expiresAt: evidenceExpiry() } });
                if (linked.count !== ids.length)
                    throw Object.assign(Error('Attachment unavailable'), { code: 'ATTACHMENT_CONFLICT' });
                await tx.auditEvent.create({ data: { assemblyId, membershipId, ticketId: ticket.id,
                        requestId: randomUUID(), action: 'EVIDENCE_LINKED', detail: ids.join(', ') } });
            }
            await tx.auditEvent.create({ data: { assemblyId, membershipId, ticketId: ticket.id,
                    action: 'TICKET_CREATED', detail, requestId: randomUUID() } });
            await enqueueSms(tx, ticket, 'ISSUED', sandbox() ? dueDays() : null);
            return { status: 201, ticket };
        }, { isolationLevel: 'ReadCommitted', timeout: 20000 });
        if (!outcome.ticket)
            return res.sendStatus(outcome.status);
        res.status(outcome.status).json(receipt(outcome.ticket));
    });
    router.get('/tickets', async (req, res) => {
        const options = page(req.query);
        const { plate, reference, offenceCode } = req.query;
        if (!options || [plate, reference, offenceCode].some(v => v !== undefined &&
            (typeof v !== 'string' || !v.trim() || v.length > 64)))
            return res.sendStatus(422);
        const where = visible(res.locals.profile);
        if (typeof plate === 'string') {
            if (!/^[a-z0-9 -]+$/i.test(plate))
                return res.sendStatus(422);
            where.plate = { contains: plate.trim().toUpperCase() };
        }
        if (typeof offenceCode === 'string')
            where.offenceCode = offenceCode;
        if (typeof reference === 'string') {
            if (!/^[1-9]\d{0,18}$/.test(reference) || BigInt(reference) > 9223372036854775807n)
                return res.sendStatus(422);
            where.reference = BigInt(reference);
        }
        if (options.cursor && !await db.ticket.findFirst({ where: { ...where, id: options.cursor.id } }))
            return res.sendStatus(422);
        const rows = await db.ticket.findMany({ ...options, where, include: paymentDetails, orderBy: [{ issuedAt: 'desc' }, { id: 'desc' }] });
        res.json(result(rows.map(currentReceipt), options.take));
    });
    router.get('/tickets/:id/verify', async (req, res) => {
        if (!uuid(req.params.id))
            return res.sendStatus(422);
        const ticket = await db.ticket.findFirst({
            where: { ...visible(res.locals.profile), id: req.params.id }, include: paymentDetails
        });
        if (!ticket)
            return res.sendStatus(404);
        res.json({ ...currentReceipt(ticket), checkedAt: new Date() });
    });
    router.get(['/tickets/:id', '/tickets/:id/receipt'], async (req, res) => {
        if (!uuid(req.params.id))
            return res.sendStatus(422);
        const ticket = await db.ticket.findFirst({ where: { ...visible(res.locals.profile), id: req.params.id } });
        if (!ticket)
            return res.sendStatus(404);
        res.json(receipt(ticket));
    });
    router.get('/audit', async (req, res) => {
        const { role, assemblyId } = res.locals.profile;
        if (role !== 'ADMIN')
            return res.sendStatus(403);
        const options = page(req.query);
        const { ticketId } = req.query;
        if (!options || (ticketId !== undefined && !uuid(ticketId)))
            return res.sendStatus(422);
        const where = { assemblyId, ticketId };
        if (options.cursor && !await db.auditEvent.findFirst({ where: { ...where, id: options.cursor.id } }))
            return res.sendStatus(422);
        const rows = await db.auditEvent.findMany({ ...options, where, orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }] });
        res.json(result(rows, options.take));
    });
    return router;
}
