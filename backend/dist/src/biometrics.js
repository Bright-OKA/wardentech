import express from 'express';
import { record } from './management.js';
// These events authorize preparation only. No template or credential is accepted.
const settings = ['BIO_OPEN', 'BIO_PAUSE'];
const invitations = ['BIO_INVITE', 'BIO_REVOKE'];
async function state(db, assemblyId, id) {
    const latest = (action, detail) => db.auditEvent.findFirst({
        where: { assemblyId, action: { in: action }, detail }, orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
        select: { action: true }
    });
    const policy = await latest(settings, 'assembly');
    const invite = await latest(invitations, id);
    return { open: policy?.action === 'BIO_OPEN', invited: invite?.action === 'BIO_INVITE', enabled: false };
}
export function biometrics(db) {
    const router = express.Router();
    router.get('/me', async (_, res) => {
        const actor = res.locals.profile;
        if (actor.role !== 'WARDEN')
            return res.sendStatus(403);
        res.json(await state(db, actor.assemblyId, actor.membershipId));
    });
    router.use((_, res, next) => {
        if (res.locals.profile.role !== 'ADMIN')
            return res.sendStatus(403);
        next();
    });
    router.get('/', async (req, res) => {
        const { assemblyId } = res.locals.profile;
        const id = String(req.query.id ?? '');
        if (id && !valid(id))
            return res.sendStatus(422);
        const events = await db.auditEvent.findMany({ where: { assemblyId, action: { in: [...settings, ...invitations] } },
            orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }], take: 30,
            select: { id: true, action: true, detail: true, occurredAt: true, membership: { select: { user: { select: { login: true } } } } } });
        res.json({ ...await state(db, assemblyId, id), events });
    });
    router.post('/', async (req, res) => {
        const actor = res.locals.profile;
        const { assemblyId } = actor;
        const { action, id } = req.body ?? {};
        const global = settings.includes(action);
        if (!req.body || Object.keys(req.body).some(k => k !== 'action' && k !== 'id') ||
            (global ? id !== undefined : !invitations.includes(action) || !valid(id)))
            return res.sendStatus(422);
        const status = await db.$transaction(async (tx) => {
            await tx.$executeRaw `SELECT pg_advisory_xact_lock(hashtext(${'bio:' + assemblyId}))`;
            if (!global && !await tx.membership.findFirst({ where: { id, assemblyId, role: 'WARDEN', active: true, user: { active: true } } }))
                return 404;
            const current = await state(tx, assemblyId, global ? '' : id);
            if (global ? current.open === (action === 'BIO_OPEN') :
                action === 'BIO_INVITE' ? (!current.open || current.invited) : !current.invited)
                return 409;
            await record(tx, actor, action, global ? 'assembly' : id);
            return 204;
        });
        res.sendStatus(status);
    });
    return router;
}
function valid(value) {
    return typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
}
