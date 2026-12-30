import express from 'express';
import { record } from './management.js';
export const smsEnabled = () => process.env.SMS_MODE === 'simulator' && process.env.NODE_ENV !== 'production';
const day = 86400000;
const statuses = ['PENDING', 'SENT', 'DELIVERED', 'FAILED', 'SCHEDULED', 'CANCELLED'];
const defaults = {
    ISSUED: 'Citation #{reference} for {plate}: {offence}, {zone}. Penalty GHS {amount}.',
    VERIFIED: 'Payment verified for citation #{reference}, {plate}. GHS {amount}. Receipt {receipt}.',
    REVERSED: 'Payment reversed for citation #{reference}, {plate}. GHS {amount}. Receipt {receipt}.',
    REMINDER: 'Citation #{reference} for {plate}: GHS {amount} due {due}.',
    OVERDUE: 'Citation #{reference} for {plate}: GHS {amount} overdue since {due}.'
};
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
async function contact(tx, ticket) {
    const owner = await tx.vehicle.findUnique({ where: { assemblyId_plateKey: {
                assemblyId: ticket.assemblyId, plateKey: ticket.plate.replace(/[ -]/g, '')
            } },
        select: { ownerPhone: true } });
    const digits = owner?.ownerPhone?.replace(/\D/g, '');
    return digits && digits.length >= 6 ? '***' + digits.slice(-4) : null;
}
export async function enqueueSms(tx, ticket, event, days, receipt = '') {
    if (!smsEnabled())
        return;
    const { assemblyId, id: ticketId } = ticket;
    const recipient = await contact(tx, ticket);
    const templates = await tx.smsTemplate.findMany({ where: { assemblyId } });
    const due = days ? new Date(+ticket.issuedAt + days * day) : null;
    const values = { reference: String(ticket.reference), plate: ticket.plate,
        amount: (ticket.penaltyMinor / 100).toFixed(2), offence: ticket.offenceTitle, zone: ticket.zoneName,
        receipt, due: due?.toISOString() ?? '' };
    async function add(kind, when) {
        const template = templates.find(t => t.kind === kind)?.body ?? defaults[kind];
        const body = '[SIMULATION] WardenTech: ' + template.replace(/\{(\w+)\}/g, (_, name) => values[name]);
        const status = when ? 'SCHEDULED' : 'PENDING';
        await tx.smsMessage.create({ data: { assemblyId, ticketId, recipient, kind, body,
                eventKey: kind + ':' + receipt, status, scheduledAt: when ?? new Date(),
                events: { create: { status, detail: when ? 'Scheduled for ' + when.toISOString() : 'Queued locally' } } } });
    }
    await add(event);
    if (event === 'ISSUED' && due && ticket.penaltyMinor > 0) {
        await add('REMINDER', new Date(+due - Math.min(day, days * day / 2)));
        await add('OVERDUE', due);
    }
}
async function transition(tx, row, status, detail, data = {}) {
    const result = await tx.smsMessage.updateMany({ where: { id: row.id, status: row.status, attempts: row.attempts },
        data: { ...data, status } });
    if (result.count)
        await tx.smsEvent.create({ data: { messageId: row.id, status, detail } });
    return result.count;
}
// No provider, network transport or real phone number is used by this worker.
export async function simulateSms(db, now = new Date()) {
    if (!smsEnabled())
        return;
    const due = await db.smsMessage.findMany({ where: { status: { in: ['SCHEDULED', 'PENDING', 'SENT'] },
            scheduledAt: { lte: now } }, orderBy: { scheduledAt: 'asc' }, take: 100, select: { id: true, status: true } });
    for (const item of due)
        await db.$transaction(async (tx) => {
            const row = await tx.smsMessage.findUnique({ where: { id: item.id }, include: { ticket: true } });
            if (!row || row.status !== item.status)
                return;
            if (row.status === 'SENT')
                return transition(tx, row, 'DELIVERED', 'Simulated delivery confirmed');
            if (row.kind === 'REMINDER' || row.kind === 'OVERDUE') {
                const paid = await tx.payment.count({ where: { ticketId: row.ticketId, status: { in: ['VERIFIED', 'REVERSAL_REQUESTED'] } } });
                const expired = row.kind === 'REMINDER' && await tx.smsMessage.count({ where: {
                        ticketId: row.ticketId, kind: 'OVERDUE', scheduledAt: { lte: now }
                    } });
                if (paid || expired)
                    return transition(tx, row, 'CANCELLED', paid ? 'Citation settled' : 'Reminder window passed');
            }
            const recipient = await contact(tx, row.ticket);
            const data = { recipient, attempts: { increment: 1 } };
            if (!recipient)
                return transition(tx, row, 'FAILED', 'No phone on the matching internal vehicle record', data);
            return transition(tx, row, 'SENT', 'Accepted by local simulator', data);
        }, { isolationLevel: 'Serializable' });
}
export function smsRouter(db) {
    const router = express.Router();
    router.use((_, res, next) => {
        if (!smsEnabled())
            return res.sendStatus(404);
        next();
    });
    router.get('/', async (req, res) => {
        const { assemblyId } = res.locals.profile;
        const { plate = '', reference = '', status = '', cursor = '' } = req.query;
        if (typeof plate !== 'string' || !/^[a-z0-9 -]{0,20}$/i.test(plate) ||
            typeof reference !== 'string' || !/^\d{0,18}$/.test(reference) ||
            typeof status !== 'string' || (status && !statuses.includes(status)) ||
            typeof cursor !== 'string' || (cursor && !uuid.test(cursor)))
            return res.sendStatus(422);
        const where = { assemblyId, ...(status ? { status } : {}),
            ticket: { plate: { contains: plate.toUpperCase() }, ...(reference ? { reference: BigInt(reference) } : {}) } };
        if (cursor && !await db.smsMessage.findFirst({ where: { ...where, id: cursor } }))
            return res.sendStatus(422);
        const [rows, counts, custom] = await Promise.all([
            db.smsMessage.findMany({ where, take: 26, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
                orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], include: { ticket: { select: { reference: true, plate: true } },
                    events: { orderBy: { occurredAt: 'asc' } } } }),
            db.smsMessage.groupBy({ by: ['status'], where: { assemblyId }, _count: true }),
            db.smsTemplate.findMany({ where: { assemblyId } })
        ]);
        res.json({ counts: Object.fromEntries(statuses.map(s => [s, counts.find(c => c.status === s)?._count ?? 0])),
            templates: { ...defaults, ...Object.fromEntries(custom.map(t => [t.kind, t.body])) },
            items: rows.slice(0, 25).map(({ ticket, ...row }) => ({ ...row, reference: String(ticket.reference), plate: ticket.plate })),
            next: rows.length > 25 ? rows[24].id : null });
    });
    router.post('/:id/retry', async (req, res) => {
        const actor = res.locals.profile;
        if (!uuid.test(req.params.id))
            return res.sendStatus(422);
        const status = await db.$transaction(async (tx) => {
            const row = await tx.smsMessage.findFirst({ where: { assemblyId: actor.assemblyId, id: req.params.id } });
            if (!row)
                return 404;
            if (row.status !== 'FAILED' || !await transition(tx, row, 'PENDING', 'Retry by ' + actor.login))
                return 409;
            await record(tx, actor, 'SMS_RETRY', row.id);
            return 204;
        });
        res.sendStatus(status);
    });
    router.post('/templates', async (req, res) => {
        const actor = res.locals.profile;
        const { kind, body } = req.body ?? {};
        if (typeof kind !== 'string' || !Object.hasOwn(defaults, kind) || typeof body !== 'string' || body.length > 400 ||
            !body.includes('{reference}') || /[{}]/.test(body.replace(/\{(reference|plate|amount|offence|zone|due|receipt)\}/g, '')) ||
            (body.includes('{receipt}') && !['VERIFIED', 'REVERSED'].includes(kind)) ||
            (body.includes('{due}') && !['REMINDER', 'OVERDUE'].includes(kind)))
            return res.sendStatus(422);
        const key = { assemblyId: actor.assemblyId, kind };
        await db.$transaction(async (tx) => {
            await tx.smsTemplate.upsert({ where: { assemblyId_kind: key }, create: { ...key, body }, update: { body } });
            await record(tx, actor, 'SMS_TEMPLATE_UPDATED', kind);
        });
        res.sendStatus(204);
    });
    return router;
}
