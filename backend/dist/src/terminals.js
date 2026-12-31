import express from 'express';
import { record } from './management.js';
import { sandbox } from './payments.js';
const uuid = (v) => typeof v === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
export function terminals(db, seen = new Map()) {
    const router = express.Router();
    // A heartbeat identifies an authenticated assignment, not a physical hardware identifier.
    function prune() {
        for (const [id, t] of seen)
            if (Date.now() - t.seen > 86400000)
                seen.delete(id);
    }
    router.post('/heartbeat', (req, res) => {
        const actor = res.locals.profile;
        if (actor.role !== 'WARDEN')
            return res.sendStatus(403);
        if (!actor.assignment || actor.assignment.id !== req.body?.id)
            return res.sendStatus(409);
        const { battery, charging, network, gps, pending } = req.body;
        prune();
        seen.set(actor.assignment.id, {
            seen: Date.now(), battery: Number.isInteger(battery) && battery >= 0 && battery <= 100 ? battery : null,
            charging: typeof charging === 'boolean' ? charging : null,
            network: ['Wi-Fi', 'Cellular', 'Ethernet', 'VPN'].includes(network) ? network : 'Unknown',
            gps: ['Allowed', 'Blocked', 'Ask'].includes(gps) ? gps : 'Unknown',
            pending: Number.isSafeInteger(pending) && pending >= 0 ? pending : null
        });
        res.sendStatus(204);
    });
    router.get('/today', async (_, res) => {
        const { membershipId, role, assemblyId } = res.locals.profile;
        if (role !== 'WARDEN')
            return res.sendStatus(403);
        const from = new Date();
        from.setUTCHours(0, 0, 0, 0);
        const data = await db.ticket.aggregate({ where: { assemblyId, assignment: { membershipId }, issuedAt: { gte: from } },
            _count: true, _sum: { penaltyMinor: true } });
        res.json({ count: data._count, minor: data._sum.penaltyMinor ?? 0, day: from.toISOString().slice(0, 10) });
    });
    router.use((_, res, next) => res.locals.profile.role === 'ADMIN' ? next() : res.sendStatus(403));
    router.get('/', async (_, res) => {
        const { assemblyId } = res.locals.profile;
        prune();
        const assignments = await db.assignment.findMany({ where: { assemblyId, endedAt: null }, select: {
                id: true, deviceId: true, membershipId: true, zoneId: true, shifts: { where: { endedAt: null }, select: { startedAt: true, points: { where: { recordedAt: { gt: new Date(Date.now() - 300000) } }, orderBy: { recordedAt: "desc" }, take: 1, select: { recordedAt: true, accuracy: true, zoneStatus: true } } } }
            } });
        res.json({ at: Date.now(), assignments: assignments.map(a => ({ ...a, seen: null, ...seen.get(a.id) })) });
    });
    router.get('/security', async (_, res) => {
        const { assemblyId } = res.locals.profile;
        const at = Date.now();
        const actions = ['PASSWORD_LOGIN', 'PASSWORD_DENIED', 'POS_LOCK', 'POS_LOGOUT', 'BIO_LOGIN', 'BIO_MISMATCH', 'BIO_DENIED', 'POS_SIGNOUT_ALL', 'BIO_REVOKE', 'BIO_APPROVE'];
        const where = { assemblyId, action: { in: actions }, occurredAt: { gte: new Date(at - 86400000) } };
        const grouped = db.auditEvent.groupBy({ by: ['action'], where, _count: { _all: true } });
        const [totals, events] = await db.$transaction([
            grouped,
            db.auditEvent.findMany({ where, orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }], take: 100, select: { action: true, detail: true, occurredAt: true } })
        ], { isolationLevel: 'RepeatableRead' });
        const rows = events.map(({ detail, action, occurredAt }) => {
            const [member, assignment] = (detail ?? '').split('|');
            return { member, assignment: ['BIO_APPROVE', 'BIO_REVOKE'].includes(action) ? '' : assignment, action, occurredAt };
        });
        const members = await db.membership.findMany({ where: { assemblyId, role: 'WARDEN', id: { in: rows.map(r => r.member).filter(uuid) } }, select: { id: true, user: { select: { login: true } } } });
        const assignments = await db.assignment.findMany({ where: { assemblyId, id: { in: rows.map(r => r.assignment).filter(uuid) } }, select: { id: true, membershipId: true, device: { select: { serial: true } } } });
        res.json({ at, counts: Object.fromEntries(totals.map(t => [t.action, t._count._all])), items: rows.map(r => ({
                action: r.action, occurredAt: r.occurredAt, login: members.find(m => m.id === r.member)?.user.login,
                serial: assignments.find(a => a.id === r.assignment && a.membershipId === r.member)?.device.serial
            })) });
    });
    router.post('/signout', async (req, res) => {
        const actor = res.locals.profile;
        const { deviceId, assignmentId, membershipId } = req.body ?? {};
        if (![deviceId, assignmentId, membershipId].every(uuid))
            return res.sendStatus(422);
        const ok = await db.$transaction(async (tx) => {
            const current = await tx.assignment.findFirst({ where: { assemblyId: actor.assemblyId, id: assignmentId, deviceId, membershipId, endedAt: null, membership: { role: 'WARDEN' } } });
            if (!current)
                return false;
            const now = new Date();
            await tx.session.updateMany({ where: { membershipId, revokedAt: null, expiresAt: { gt: now } }, data: { revokedAt: now } });
            await record(tx, actor, 'POS_SIGNOUT_ALL', membershipId + '|' + assignmentId);
            return true;
        }, { isolationLevel: 'Serializable' });
        if (ok)
            seen.delete(assignmentId);
        res.sendStatus(ok ? 204 : 409);
    });
    router.get('/:id', async (req, res) => {
        const { assemblyId } = res.locals.profile;
        if (!uuid(req.params.id))
            return res.sendStatus(422);
        const device = await db.device.findFirst({ where: { assemblyId, id: req.params.id } });
        if (!device)
            return res.sendStatus(404);
        const where = { assemblyId, assignment: { deviceId: device.id } };
        const from = new Date();
        from.setUTCHours(0, 0, 0, 0);
        const totals = { _count: true, _sum: { penaltyMinor: true } };
        const [all, today, items, shifts] = await db.$transaction([
            db.ticket.aggregate({ where, ...totals }),
            db.ticket.aggregate({ where: { ...where, issuedAt: { gte: from } }, ...totals }),
            db.ticket.findMany({ where, orderBy: { issuedAt: 'desc' }, take: 100, select: {
                    id: true, reference: true, plate: true, issuedAt: true, offenceTitle: true, penaltyMinor: true,
                    assignment: { select: { membership: { select: { user: { select: { login: true } } } } } },
                    payments: { select: { status: true }, orderBy: { createdAt: 'desc' }, take: 1 }
                } }),
            db.patrolShift.findMany({ where: { assignment: { assemblyId, deviceId: device.id } }, orderBy: { startedAt: 'desc' }, take: 20,
                select: { startedAt: true, endedAt: true, assignment: { select: { membership: { select: { user: { select: { login: true } } } }, zone: { select: { name: true } } } } } })
        ], { isolationLevel: 'RepeatableRead' });
        res.json({ serial: device.serial, all: { count: all._count, minor: all._sum.penaltyMinor ?? 0 },
            today: { count: today._count, minor: today._sum.penaltyMinor ?? 0 },
            items: items.map(({ reference, assignment, payments, ...t }) => ({ ...t, reference: String(reference),
                login: assignment.membership.user.login, testPayment: sandbox() ? payments[0]?.status : undefined })),
            shifts: shifts.map(({ assignment, ...s }) => ({ ...s, login: assignment.membership.user.login, zone: assignment.zone.name })) });
    });
    router.post('/transfer', async (req, res) => {
        const actor = res.locals.profile;
        const { assemblyId } = actor;
        const { deviceId, assignmentId, membershipId, zoneId } = req.body ?? {};
        if (![deviceId, membershipId, zoneId].every(uuid) || (assignmentId !== null && !uuid(assignmentId)))
            return res.sendStatus(422);
        const status = await db.$transaction(async (tx) => {
            const device = await tx.device.findFirst({ where: { id: deviceId, assemblyId, enabled: true } });
            const member = await tx.membership.findFirst({ where: { id: membershipId, assemblyId, role: 'WARDEN', active: true, user: { active: true } } });
            const zone = await tx.zone.findFirst({ where: { id: zoneId, assemblyId } });
            if (!device || !member || !zone)
                return 404;
            const current = await tx.assignment.findFirst({ where: { deviceId, assemblyId, endedAt: null } });
            if ((current?.id ?? null) !== assignmentId)
                return 409;
            if (current && current.membershipId === membershipId && current.zoneId === zoneId)
                return 422;
            if (current)
                await tx.assignment.update({ where: { id: current.id }, data: { endedAt: new Date() } });
            await tx.assignment.create({ data: { assemblyId, deviceId, membershipId, zoneId } });
            await record(tx, actor, current ? 'REASSIGN' : 'ASSIGN', [device.serial, current?.membershipId ?? 'unassigned', membershipId, zone.name].join(' / '));
            return 204;
        }, { isolationLevel: 'Serializable' });
        res.sendStatus(status);
    });
    return router;
}
