import { enqueueSms } from './sms.js';
import express from 'express';
import { randomUUID } from 'node:crypto';
export const sandbox = () => process.env.PAYMENT_MODE === 'sandbox' && process.env.NODE_ENV !== 'production';
const methods = ['MOBILE_MONEY', 'BANK_TRANSFER'];
const normalize = (ref) => typeof ref === 'string' ? ref.trim().toUpperCase() : '';
const identifier = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const account = 'TEST-CENTRAL-GHS';
export function dueDays() {
    const n = Number(process.env.TEST_DUE_DAYS);
    return Number.isInteger(n) && n > 0 && n <= 3650 ? n : null;
}
export function payments(db) {
    const router = express.Router();
    router.use((_, res, next) => {
        if (res.locals.profile.role !== 'ADMIN')
            return res.sendStatus(403);
        if (!sandbox())
            return res.sendStatus(404);
        next();
    });
    router.get('/', async (_, res) => {
        const { assemblyId } = res.locals.profile;
        const [issued, rows] = await db.$transaction([
            db.ticket.aggregate({ where: { assemblyId }, _sum: { penaltyMinor: true } }),
            db.payment.findMany({ where: { assemblyId }, orderBy: { createdAt: 'desc' }, include: {
                    ticket: { select: { reference: true, assignment: { select: { membership: { select: { user: { select: { login: true } } } } } } } }
                } })
        ], { isolationLevel: 'RepeatableRead' });
        res.json({ account, dueDays: dueDays(), issued: issued._sum.penaltyMinor ?? 0,
            rows: rows.map(({ ticket, ...row }) => ({ ...row, reference: String(ticket.reference),
                officer: ticket.assignment.membership.user.login })) });
    });
    router.post('/', async (req, res) => {
        const { assemblyId, membershipId } = res.locals.profile;
        const { reference, method, providerRef, amountMinor } = req.body ?? {};
        const ref = normalize(providerRef);
        if (typeof reference !== 'string' || !/^\d{1,18}$/.test(reference) || !methods.includes(method) ||
            !/^TEST-[A-Z0-9-]{4,48}$/.test(ref) || !Number.isSafeInteger(amountMinor) || amountMinor <= 0)
            return res.sendStatus(422);
        const status = await db.$transaction(async (tx) => {
            const ticket = await tx.ticket.findFirst({ where: { assemblyId, reference: BigInt(reference) } });
            if (!ticket)
                return 404;
            if (ticket.penaltyMinor !== amountMinor)
                return 422;
            const payment = await tx.payment.create({ data: { ticketId: ticket.id, assemblyId, method, providerRef: ref, amountMinor } });
            await tx.auditEvent.create({ data: { assemblyId, membershipId, ticketId: ticket.id, requestId: randomUUID(),
                    action: 'PAYMENT_PENDING', detail: [payment.id, method, ref, amountMinor + ' pesewas', account].join(' / ') } });
            return 201;
        });
        res.sendStatus(status);
    });
    router.post('/:id/:action', async (req, res) => {
        const { assemblyId, membershipId } = res.locals.profile;
        const { id, action } = req.params;
        if (!identifier.test(id))
            return res.sendStatus(422);
        const status = await db.$transaction(async (tx) => {
            const row = await tx.payment.findFirst({ where: { id, assemblyId } });
            if (!row)
                return 404;
            const data = {};
            const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
            switch (action) {
                case 'verify':
                    if (row.status !== 'PENDING')
                        return 409;
                    if (normalize(req.body?.providerRef) !== row.providerRef || req.body?.amountMinor !== row.amountMinor ||
                        req.body?.account !== account || req.body?.method !== row.method)
                        return 422;
                    data.status = 'VERIFIED';
                    data.verifiedAt = new Date();
                    break;
                case 'reject':
                    if (row.status !== 'PENDING')
                        return 409;
                    data.status = 'REJECTED';
                    break;
                case 'request':
                    if (row.status !== 'VERIFIED')
                        return 409;
                    if (reason.length < 5 || reason.length > 200)
                        return 422;
                    data.status = 'REVERSAL_REQUESTED';
                    data.requestedBy = membershipId;
                    data.reversalReason = reason;
                    break;
                case 'approve':
                case 'decline':
                    if (row.status !== 'REVERSAL_REQUESTED')
                        return 409;
                    if (row.requestedBy === membershipId)
                        return 403;
                    if (action === 'approve') {
                        data.status = 'REVERSED';
                        data.reversedAt = new Date();
                    }
                    else {
                        data.status = 'VERIFIED';
                        data.requestedBy = null;
                        data.reversalReason = null;
                    }
                    break;
                default: return 404;
            }
            const changed = await tx.payment.updateMany({ where: { id, assemblyId, status: row.status }, data });
            if (!changed.count)
                return 409;
            if (action === 'verify' || action === 'approve') {
                const ticket = await tx.ticket.findUniqueOrThrow({ where: { id: row.ticketId } });
                await enqueueSms(tx, ticket, action === 'verify' ? 'VERIFIED' : 'REVERSED', null, row.id);
            }
            await tx.auditEvent.create({ data: { assemblyId, membershipId, ticketId: row.ticketId, requestId: randomUUID(),
                    action: 'PAYMENT_' + action.toUpperCase(), detail: id + ' / ' + row.providerRef + (action === 'request' ? ' / ' + reason : '') } });
            return 204;
        }, { isolationLevel: 'Serializable' });
        res.sendStatus(status);
    });
    return router;
}
