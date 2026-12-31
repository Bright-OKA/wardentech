import express from 'express';
import { createHash, randomBytes } from 'node:crypto';
import { record } from './management.js';
// Each private download is pinned to the exact signed APK for the Z92.
const builds = [
    { path: 'warden-trial', name: 'WardenTech-Trial.apk', bytes: 6153560, digest: 'cc670ec1051e01112f7e39901248d935a426f6b3fa887db2eede1a1b504a11d8' },
    { path: 'reader', name: 'WardenTech-Reader.apk', bytes: 20883, digest: '63f6bae713ad473d9a213454f646dd822c6874e7d9b41b33739e8cc691dae992' },
    { path: 'biometric-trial', name: 'WardenTech-Biometric-Trial.apk', bytes: 6161754, digest: '9e3e5df379ac28b935a3ae01be07ee6305b5413fcbe7eebf50df3f33980b05a7' },
    { path: 'reader-v2', name: 'WardenTech-Reader-v2.apk', bytes: 24979, digest: 'feb27875021cf04ccc7a164708906bd193928ba0effb4b150bd8f6b6eb54fa53' }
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
async function preferredReader(db, assemblyId) {
    return await published(db, assemblyId, builds[3].digest) ? builds[3] : builds[1];
}
const windowMs = 10 * 60 * 1000;
const scoped = (kind, value) => createHash('sha256').update('install:' + kind + ':' + value).digest('hex');
// Separate cookie and hash namespace. Neither credential can be used as a dashboard session.
export function installAccess(db, secure) {
    const router = express.Router();
    const cookieName = secure ? '__Host-wt-install' : 'wt-install';
    const cookie = { httpOnly: true, sameSite: 'strict', secure, path: '/' };
    const attempts = new Map();
    let reset = 0;
    router.post('/redeem', async (req, res) => {
        if (Date.now() >= reset) {
            attempts.clear();
            reset = Date.now() + 60000;
        }
        const ip = req.ip ?? 'unknown';
        const count = attempts.get(ip) ?? 0;
        if (count >= 10)
            return res.sendStatus(429);
        attempts.set(ip, count + 1);
        const code = typeof req.body?.code === 'string' ? req.body.code.replace(/[ -]/g, '').toLowerCase() : '';
        if (!/^[a-f0-9]{12}$/.test(code))
            return res.sendStatus(422);
        const token = randomBytes(32).toString('hex');
        const granted = await db.$transaction(async (tx) => {
            const row = await tx.session.findUnique({ where: { tokenHash: scoped('code', code) }, include: { membership: { include: { user: { select: { active: true } } } } } });
            if (!row || !row.membership.active || row.membership.role !== 'ADMIN' || row.membership.mustChange || !row.membership.user.active)
                return false;
            const now = new Date();
            const used = await tx.session.updateMany({ where: { id: row.id, revokedAt: null, expiresAt: { gt: now } }, data: { revokedAt: now } });
            if (!used.count)
                return false;
            await tx.session.create({ data: { membershipId: row.membershipId, tokenHash: scoped('download', token), expiresAt: new Date(Date.now() + windowMs) } });
            await record(tx, { membershipId: row.membershipId, assemblyId: row.membership.assemblyId }, 'POS_INSTALL_REDEEMED', 'Z92');
            return true;
        });
        if (!granted)
            return res.sendStatus(401);
        res.cookie(cookieName, token, { ...cookie, maxAge: windowMs }).sendStatus(204);
    });
    router.use(async (req, res, next) => {
        const token = req.headers.cookie?.split(';').map(s => s.trim()).find(s => s.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
        if (!token || !/^[a-f0-9]{64}$/.test(token))
            return res.sendStatus(401);
        const row = await db.session.findUnique({ where: { tokenHash: scoped('download', token) }, include: { membership: { include: { user: { select: { active: true } } } } } });
        if (!row || row.revokedAt || row.expiresAt <= new Date() || !row.membership.active || row.membership.role !== 'ADMIN' ||
            row.membership.mustChange || !row.membership.user.active)
            return res.sendStatus(401);
        res.locals.install = { assemblyId: row.membership.assemblyId, expiresAt: row.expiresAt, id: row.id };
        next();
    });
    router.post('/close', async (_, res) => {
        await db.session.update({ where: { id: res.locals.install.id }, data: { revokedAt: new Date() } });
        res.clearCookie(cookieName, cookie).sendStatus(204);
    });
    router.get('/status', (_, res) => res.json({ remaining: Math.max(0, res.locals.install.expiresAt.getTime() - Date.now()) }));
    for (const build of builds.slice(1, 3)) {
        router.get('/' + build.path + '.apk', async (_, res) => sendBuild(db, res, build.path === "reader" ? await preferredReader(db, res.locals.install.assemblyId) : build, res.locals.install.assemblyId));
    }
    router.use((_, res) => res.sendStatus(404));
    return router;
}
async function sendBuild(db, res, { digest, bytes, name }, assemblyId) {
    const oid = await published(db, assemblyId, digest);
    if (!oid)
        return res.sendStatus(404);
    const [file] = await db.$queryRaw `SELECT lo_get(${oid}::oid,0,${bytes + 1}::int) AS data`;
    if (!file?.data || file.data.length !== bytes || createHash('sha256').update(file.data).digest('hex') !== digest)
        return res.sendStatus(409);
    res.set('Cache-Control', 'private, no-store').attachment(name).type(mime).send(Buffer.from(file.data));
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
    router.post('/code', async (_, res) => {
        const actor = res.locals.profile;
        if (actor.mustChange)
            return res.sendStatus(403);
        const code = randomBytes(6).toString('hex');
        const ready = await db.$transaction(async (tx) => {
            for (const build of [await preferredReader(tx, actor.assemblyId), builds[2]])
                if (!await published(tx, actor.assemblyId, build.digest))
                    return false;
            await tx.session.create({ data: { membershipId: actor.membershipId, tokenHash: scoped('code', code), expiresAt: new Date(Date.now() + windowMs) } });
            await record(tx, actor, 'POS_INSTALL_CODE', 'Z92');
            return true;
        });
        if (!ready)
            return res.sendStatus(409);
        res.json({ code: code.toUpperCase() });
    });
    for (const build of builds) {
        const { path, bytes, digest } = build;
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
        router.get(endpoint, async (_, res) => sendBuild(db, res, build, res.locals.profile.assemblyId));
    }
    return router;
}
