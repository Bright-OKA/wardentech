import express from 'express';
import { createHash } from 'node:crypto';
import { record } from './management.js';
// Only accept the reviewed, signed Z92 trial build. Update both values for a new release.
const digest = 'cc670ec1051e01112f7e39901248d935a426f6b3fa887db2eede1a1b504a11d8';
const bytes = 6153560;
const mime = 'application/vnd.android.package-archive';
const action = 'TRIAL_APK_PUBLISHED';
const matches = (b) => b.length === bytes && createHash('sha256').update(b).digest('hex') === digest;
// The immutable publish event and its PostgreSQL large object commit together.
async function published(db, assemblyId) {
    const row = await db.auditEvent.findFirst({ where: { assemblyId, action, detail: { startsWith: digest + ':' } },
        orderBy: { occurredAt: 'desc' }, select: { detail: true } });
    const id = row?.detail?.split(':')[1];
    return id && /^[1-9]\d{0,9}$/.test(id) ? Number(id) : null;
}
export function installers(db) {
    const router = express.Router();
    router.use((_, res, next) => {
        if (res.locals.profile?.role !== 'ADMIN')
            return res.sendStatus(403);
        res.set('Cache-Control', 'private, no-store');
        next();
    });
    router.get('/status', async (_, res) => {
        const oid = await published(db, res.locals.profile.assemblyId);
        res.json({ available: !!oid, bytes, sha256: digest });
    });
    router.post('/warden-trial.apk', express.raw({ type: mime, limit: bytes, inflate: false }), async (req, res) => {
        if (!Buffer.isBuffer(req.body) || !matches(req.body))
            return res.sendStatus(422);
        const actor = res.locals.profile;
        await db.$transaction(async (tx) => {
            await tx.$queryRaw `SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${actor.assemblyId + digest},0))`;
            if (await published(tx, actor.assemblyId))
                return;
            const [row] = await tx.$queryRaw `SELECT lo_from_bytea(0,${req.body}::bytea)::text AS id`;
            await record(tx, actor, action, digest + ':' + row.id);
        }, { timeout: 45000 });
        res.sendStatus(204);
    });
    router.get('/warden-trial.apk', async (_, res) => {
        const oid = await published(db, res.locals.profile.assemblyId);
        if (!oid)
            return res.sendStatus(404);
        const [file] = await db.$queryRaw `SELECT lo_get(${oid}::oid,0,${bytes + 1}::int) AS data`;
        if (!file?.data || !matches(file.data))
            return res.sendStatus(409);
        res.attachment('WardenTech-Trial.apk').type(mime).send(Buffer.from(file.data));
    });
    return router;
}
