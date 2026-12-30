import express from 'express';
import { record } from './management.js';
import { timingSafeEqual } from 'node:crypto';
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const fields = { staffId: true, badge: true, phone: true, photo: true, displayName: true };
export function duty(db, hash, passwordMinimum = 12) {
    const router = express.Router();
    const changes = new Map();
    let clearAt = Date.now() + 60000;
    router.post('/password', async (req, res) => {
        const actor = res.locals.profile;
        const { current, password, id } = req.body ?? {};
        const reset = actor.role === 'ADMIN';
        if (!reset && id !== undefined)
            return res.sendStatus(403);
        if (typeof password !== 'string' || password.length < passwordMinimum || password.length > 128 ||
            (reset ? typeof id !== 'string' || !uuid.test(id) : typeof current !== 'string' || current.length > 256 || current === password))
            return res.sendStatus(422);
        if (Date.now() >= clearAt) {
            changes.clear();
            clearAt = Date.now() + 60000;
        }
        const attempts = changes.get(actor.membershipId) ?? 0;
        if (attempts >= 10)
            return res.sendStatus(429);
        changes.set(actor.membershipId, attempts + 1);
        const target = await db.membership.findFirst({ where: { id: reset ? id : actor.membershipId,
                assemblyId: actor.assemblyId, role: 'WARDEN', active: true }, include: { user: { include: { _count: { select: { memberships: true } } } } } });
        if (!target)
            return res.sendStatus(404);
        if ((reset || password.length < 12) && target.user._count.memberships !== 1)
            return res.sendStatus(403);
        const old = target.user.credentialHash;
        if (!reset) {
            const check = await hash(current, old.split('$')[1]);
            if (check.length !== old.length || !timingSafeEqual(Buffer.from(old), Buffer.from(check)))
                return res.sendStatus(403);
        }
        const credentialHash = await hash(password);
        const status = await db.$transaction(async (tx) => {
            const changed = await tx.user.updateMany({ where: { id: target.userId, credentialHash: old,
                    memberships: { some: { id: target.id, active: true }, ...((reset || password.length < 12) ? { every: { id: target.id } } : {}) } }, data: { credentialHash } });
            if (!changed.count)
                return 409;
            await tx.membership.update({ where: { id: target.id }, data: { mustChange: reset } });
            await tx.session.updateMany({ where: { membership: { userId: target.userId }, revokedAt: null }, data: { revokedAt: new Date() } });
            await record(tx, actor, reset ? 'PASSWORD_RESET' : 'PASSWORD_CHANGE', target.id);
            return 204;
        }, { isolationLevel: 'Serializable' });
        res.sendStatus(status);
    });
    router.use((_, res, next) => res.locals.profile.mustChange ? res.sendStatus(403) : next());
    router.get('/duty', async (req, res) => {
        const actor = res.locals.profile;
        const id = actor.role === 'ADMIN' ? req.query.id : actor.membershipId;
        if (typeof id !== 'string' || !uuid.test(id))
            return res.sendStatus(422);
        if (actor.role !== 'ADMIN' && req.query.id !== undefined)
            return res.sendStatus(403);
        const profile = await db.membership.findFirst({ where: { id, assemblyId: actor.assemblyId, role: 'WARDEN' }, select: fields });
        if (!profile)
            return res.sendStatus(404);
        const shifts = await db.patrolShift.findMany({ where: { assignment: { membershipId: id, assemblyId: actor.assemblyId } },
            select: { id: true, startedAt: true, endedAt: true, assignment: { select: { zone: { select: { name: true } } } } },
            orderBy: { startedAt: 'desc' }, take: 10 });
        res.json({ ...profile, shifts });
    });
    router.post('/duty/profile', async (req, res) => {
        const actor = res.locals.profile;
        if (actor.role !== 'ADMIN')
            return res.sendStatus(403);
        const { id, staffId, badge, phone, photo } = req.body ?? {};
        if (typeof id !== 'string' || !uuid.test(id) || ![staffId, badge].every(v => typeof v === 'string' && /^[\w.-]{0,40}$/.test(v)) ||
            typeof phone !== 'string' || (phone !== '' && !/^\+?[0-9][0-9 ()-]{5,22}$/.test(phone)) ||
            (photo !== null && (typeof photo !== 'string' || photo.length > 68000 || !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(photo))))
            return res.sendStatus(422);
        const status = await db.$transaction(async (tx) => {
            const updated = await tx.membership.updateMany({ where: { id, assemblyId: actor.assemblyId, role: 'WARDEN' },
                data: { staffId: staffId.toUpperCase() || null, badge: badge.toUpperCase() || null, phone: phone || null, photo } });
            if (!updated.count)
                return 404;
            await record(tx, actor, 'WARDEN_PROFILE', id);
            return 204;
        });
        res.sendStatus(status);
    });
    router.post('/duty/shift', async (req, res) => {
        const actor = res.locals.profile;
        if (actor.role !== 'WARDEN')
            return res.sendStatus(403);
        const { action, id } = req.body ?? {};
        if (!['start', 'end'].includes(action) || typeof id !== 'string' || !uuid.test(id))
            return res.sendStatus(422);
        const status = await db.$transaction(async (tx) => {
            const where = { assemblyId: actor.assemblyId, membershipId: actor.membershipId, endedAt: null };
            if (action === 'start') {
                const assignment = await tx.assignment.findFirst({ where: { ...where, id, device: { enabled: true }, membership: { active: true } } });
                if (!assignment)
                    return 409;
                await tx.patrolShift.create({ data: { assignmentId: id } });
            }
            else {
                const ended = await tx.patrolShift.updateMany({ where: { id, endedAt: null, assignment: where }, data: { endedAt: new Date() } });
                if (!ended.count)
                    return 409;
            }
            await record(tx, actor, action === 'start' ? 'SHIFT_START' : 'SHIFT_END', id);
            return 204;
        }, { isolationLevel: 'Serializable' });
        res.sendStatus(status);
    });
    return router;
}
