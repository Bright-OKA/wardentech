import express from 'express';
import { record } from './management.js';
import { readerState as state, gate, enrollment, visible, bioActions } from './reader.js';
const settings = ['BIO_OPEN', 'BIO_PAUSE'];
const invitations = ['BIO_INVITE', 'BIO_REVOKE'];
export function biometrics(db, hash) {
    const router = express.Router();
    router.use(enrollment(db, hash));
    router.get('/me', async (_, res) => {
        const actor = res.locals.profile;
        if (actor.role !== 'WARDEN')
            return res.sendStatus(403);
        res.json(visible(await state(db, actor.assemblyId, actor.membershipId)));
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
        const events = await db.auditEvent.findMany({ where: { assemblyId, action: { in: bioActions } },
            orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }], take: 30,
            select: { id: true, action: true, detail: true, occurredAt: true, membership: { select: { user: { select: { login: true } } } } } });
        res.json({ ...visible(await state(db, assemblyId, id)), events: events.map(e => ({ ...e, detail: e.detail?.split('|')[0] })) });
    });
    router.post('/', async (req, res) => {
        const actor = res.locals.profile;
        const { assemblyId } = actor;
        const { action, id, code } = req.body ?? {};
        const global = settings.includes(action);
        if (!req.body || Object.keys(req.body).some(k => k !== 'action' && k !== 'id' && !(action === 'BIO_APPROVE' && k === 'code')) ||
            (global ? id !== undefined : (!invitations.includes(action) && action !== 'BIO_APPROVE') || !valid(id)))
            return res.sendStatus(422);
        const status = await db.$transaction(async (tx) => {
            await gate(tx, assemblyId);
            if (!global && !await tx.membership.findFirst({ where: { id, assemblyId, role: 'WARDEN', active: true, user: { active: true } } }))
                return 404;
            const current = await state(tx, assemblyId, global ? '' : id);
            if (action === 'BIO_APPROVE') {
                if (!current.open || !current.pending || typeof code !== 'string' || code.toLowerCase() !== current.keyHash?.slice(0, 12))
                    return 409;
                await record(tx, actor, action, id + '|' + current.pair);
                return 204;
            }
            if (global ? current.open === (action === 'BIO_OPEN') :
                action === 'BIO_INVITE' ? (!current.open || current.invited) : !current.invited)
                return 409;
            if (action === 'BIO_REVOKE' && current.pair)
                await tx.session.updateMany({ where: { membershipId: id, revokedAt: null }, data: { revokedAt: new Date() } });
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
