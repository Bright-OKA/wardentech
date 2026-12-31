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
const partSize = 256 * 1024;
// The immutable publish event and its PostgreSQL large object commit together.
async function published(db, assemblyId, digest) {
    const row = await db.auditEvent.findFirst({ where: { assemblyId, action, detail: { startsWith: digest + ':' } },
        orderBy: { occurredAt: 'desc' }, select: { detail: true } });
    const id = row?.detail?.split(':')[1];
    return id && /^[1-9]\d{0,9}$/.test(id) ? Number(id) : null;
}
export function installers(db) {
    const router = express.Router();
    const transfers = new Map();
    const sweep = () => {
        for (const [key, t] of transfers)
            if (t.expires <= Date.now())
                transfers.delete(key);
    };
    setInterval(sweep, 60000).unref();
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
            res.json({ available: !!oid, bytes, sha256: digest, partSize });
        });
        async function publish(data, res) {
            if (!matches(data))
                return res.sendStatus(422);
            const actor = res.locals.profile;
            await db.$transaction(async (tx) => {
                await tx.$queryRaw `SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${actor.assemblyId + digest},0))`;
                if (await published(tx, actor.assemblyId, digest))
                    return;
                const [row] = await tx.$queryRaw `SELECT lo_from_bytea(0,${data}::bytea)::text AS id`;
                await record(tx, actor, action, digest + ':' + row.id);
            }, { timeout: 45000 });
            res.sendStatus(204);
        }
        router.post(endpoint, express.raw({ type: mime, limit: bytes, inflate: false }), async (req, res) => {
            if (!Buffer.isBuffer(req.body))
                return res.sendStatus(422);
            return publish(req.body, res);
        });
        // One bounded, sequential transfer per admin session and approved build.
        // Repeated parts are safe after a lost response. Only complete, verified files reach storage.
        router.post('/parts/' + path, express.raw({ type: 'application/octet-stream', limit: partSize, inflate: false }), async (req, res) => {
            const offset = Number(req.query.offset);
            const part = req.body;
            if (!Number.isSafeInteger(offset) || offset < 0 || offset >= bytes || offset % partSize !== 0 ||
                !Buffer.isBuffer(part) || part.length !== Math.min(partSize, bytes - offset))
                return res.sendStatus(422);
            sweep();
            const key = res.locals.profile.assemblyId + ':' + res.locals.sessionId + ':' + digest;
            let t = transfers.get(key);
            if (!t) {
                if (offset !== 0)
                    return res.sendStatus(409);
                if (transfers.size >= 4)
                    return res.sendStatus(429);
                t = { data: Buffer.alloc(bytes), expires: 0, offset: 0 };
                transfers.set(key, t);
            }
            if (offset === 0 && t.offset > 0 && !part.equals(t.data.subarray(0, part.length)))
                t.offset = 0;
            if (offset > t.offset)
                return res.sendStatus(409);
            if (offset < t.offset && !part.equals(t.data.subarray(offset, offset + part.length))) {
                transfers.delete(key);
                return res.sendStatus(409);
            }
            if (offset === t.offset) {
                part.copy(t.data, offset);
                t.offset += part.length;
            }
            t.expires = Date.now() + 300000;
            if (t.offset < bytes)
                return res.status(202).json({ offset: t.offset });
            transfers.delete(key);
            return publish(t.data, res);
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
