import express from 'express';
import { createHash } from 'node:crypto';
import { record } from './management.js';
// Each private download is pinned to the exact signed APK tested on the Z92.
const builds = [
    { path: 'warden-trial', name: 'WardenTech-Trial.apk', bytes: 6153560, digest: 'cc670ec1051e01112f7e39901248d935a426f6b3fa887db2eede1a1b504a11d8' },
    { path: 'reader', name: 'WardenTech-Reader.apk', bytes: 20883, digest: '63f6bae713ad473d9a213454f646dd822c6874e7d9b41b33739e8cc691dae992' },
    { path: 'biometric-trial', name: 'WardenTech-Biometric-Trial.apk', bytes: 6161754, digest: '9e3e5df379ac28b935a3ae01be07ee6305b5413fcbe7eebf50df3f33980b05a7' }
];
const mime = 'application/vnd.android.package-archive';
const action = 'TRIAL_APK_PUBLISHED';
// The immutable publish event and its PostgreSQL large object commit together.
async function published(db, assemblyId, digest) {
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
    for (const { path, name, bytes, digest } of builds) {
        const matches = (b) => b.length === bytes && createHash('sha256').update(b).digest('hex') === digest;
        const endpoint = '/' + path + '.apk';
        router.get(path === 'warden-trial' ? '/status' : '/status/' + path, async (_, res) => {
            const oid = await published(db, res.locals.profile.assemblyId, digest);
            res.json({ available: !!oid, bytes, sha256: digest });
        });
        router.post(endpoint, express.raw({ type: mime, limit: bytes, inflate: false }), async (req, res) => {
            if (!Buffer.isBuffer(req.body) || !matches(req.body))
                return res.sendStatus(422);
            const actor = res.locals.profile;
            await db.$transaction(async (tx) => {
                await tx.$queryRaw `SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${actor.assemblyId + digest},0))`;
                if (await published(tx, actor.assemblyId, digest))
                    return;
                const [row] = await tx.$queryRaw `SELECT lo_from_bytea(0,${req.body}::bytea)::text AS id`;
                await record(tx, actor, action, digest + ':' + row.id);
            }, { timeout: 45000 });
            res.sendStatus(204);
        });
        router.get(endpoint, async (_, res) => {
            const oid = await published(db, res.locals.profile.assemblyId, digest);
            if (!oid)
                return res.sendStatus(404);
            const [file] = await db.$queryRaw `SELECT lo_get(${oid}::oid,0,${bytes + 1}::int) AS data`;
            if (!file?.data || !matches(file.data))
                return res.sendStatus(409);
            res.attachment(name).type(mime).send(Buffer.from(file.data));
        });
    }
    return router;
}
