import { createHash, createPublicKey, randomBytes, verify, timingSafeEqual } from 'node:crypto';
import express from 'express';
import { record } from './management.js';
export const bioActions = ['BIO_OPEN', 'BIO_PAUSE', 'BIO_INVITE', 'BIO_REVOKE', 'BIO_PAIR', 'BIO_APPROVE', 'BIO_LOGIN', 'BIO_DENIED', 'BIO_MISMATCH'];
const orderBy = [{ occurredAt: 'desc' }, { id: 'desc' }];
export async function gate(tx, assemblyId) {
    await tx.$queryRaw `SELECT 1 FROM pg_advisory_xact_lock(hashtext(${'bio:' + assemblyId}))`;
}
export async function readerState(tx, assemblyId, id) {
    const latest = (action, detail) => tx.auditEvent.findFirst({
        where: { assemblyId, action: { in: action }, detail }, orderBy, select: { action: true, id: true, detail: true }
    });
    const policy = await latest(['BIO_OPEN', 'BIO_PAUSE'], 'assembly');
    const invite = await latest(['BIO_INVITE', 'BIO_REVOKE', 'PASSWORD_RESET', 'PASSWORD_CHANGE'], id);
    const open = policy?.action === 'BIO_OPEN';
    if (invite?.action !== 'BIO_INVITE')
        return { open, invited: false, enabled: false };
    const pair = await latest(['BIO_PAIR'], { startsWith: id + '|' + invite.id + '|' });
    if (!pair)
        return { open, invited: true, enabled: false, invite: invite.id };
    const [, , assignment, keyHash] = pair.detail.split('|');
    const approved = await latest(['BIO_APPROVE'], id + '|' + pair.id);
    const active = await tx.assignment.findFirst({ where: { id: assignment, assemblyId, membershipId: id,
            endedAt: null, device: { enabled: true }, membership: { active: true, mustChange: false, user: { active: true } } } });
    return { open, invited: true, invite: invite.id, enabled: !!approved && !!active, pending: !approved && !!active,
        stale: !active, keyHash, assignment, pair: pair.id };
}
export function visible(s) {
    const { open, invited, enabled, pending, stale } = s;
    return { open, invited, enabled, pending, stale };
}
const challenges = new Map();
function issue(c) {
    for (const [k, v] of challenges)
        if (v.expires <= Date.now())
            challenges.delete(k);
    if (challenges.size >= 1000)
        return null;
    const nonce = randomBytes(32).toString('hex');
    challenges.set(nonce, { ...c, expires: Date.now() + 180000 });
    return nonce;
}
function consume(nonce) {
    const c = challenges.get(nonce);
    challenges.delete(nonce);
    return c && c.expires > Date.now() ? c : null;
}
function proof(data, kind) {
    const { publicKey, signature, nonce } = data;
    if (typeof publicKey !== 'string' || publicKey.length > 160 || typeof signature !== 'string' || signature.length > 120 ||
        typeof nonce !== 'string' || !/^[a-f0-9]{64}$/.test(nonce))
        return null;
    try {
        const der = Buffer.from(publicKey, 'base64');
        const key = createPublicKey({ key: der, format: 'der', type: 'spki' });
        if (key.asymmetricKeyType !== 'ec' || key.asymmetricKeyDetails?.namedCurve !== 'prime256v1' ||
            !key.export({ type: 'spki', format: 'der' }).equals(der) ||
            !verify('sha256', Buffer.from('WT1|' + kind + '|' + nonce), key, Buffer.from(signature, 'base64')))
            return null;
        return createHash('sha256').update(der).digest('hex');
    }
    catch {
        return null;
    }
}
function limiter(max) {
    const counts = new Map();
    let until = 0;
    return (key) => {
        if (Date.now() >= until) {
            counts.clear();
            until = Date.now() + 60000;
        }
        const n = (counts.get(key) ?? 0) + 1;
        counts.set(key, n);
        return n <= max;
    };
}
export function enrollment(db, hash) {
    const router = express.Router(), allow = limiter(5);
    router.post('/begin', async (req, res) => {
        const actor = res.locals.profile;
        if (actor.role !== 'WARDEN' || actor.mustChange || !actor.assignment)
            return res.sendStatus(403);
        if (!allow(actor.membershipId))
            return res.sendStatus(429);
        const password = req.body?.password;
        if (typeof password !== 'string' || !password.length || password.length > 128)
            return res.sendStatus(422);
        const user = await db.membership.findUniqueOrThrow({ where: { id: actor.membershipId }, include: { user: true } });
        const stored = user.user.credentialHash;
        const candidate = await hash(password, stored.split('$')[1]);
        if (stored.length !== candidate.length || !timingSafeEqual(Buffer.from(candidate), Buffer.from(stored)))
            return res.sendStatus(403);
        const s = await readerState(db, actor.assemblyId, actor.membershipId);
        if (!s.open || !s.invite || s.pair)
            return res.sendStatus(409);
        const nonce = issue({ account: actor.membershipId, assignment: actor.assignment.id, session: res.locals.sessionId, invite: s.invite });
        return nonce ? res.json({ nonce, login: actor.login, assemblyCode: actor.assemblyCode }) : res.sendStatus(429);
    });
    router.post('/pair', async (req, res) => {
        const actor = res.locals.profile;
        const c = consume(req.body?.nonce);
        if (actor.role !== 'WARDEN' || actor.mustChange || !actor.assignment || !c?.invite || c.account !== actor.membershipId ||
            c.session !== res.locals.sessionId || c.assignment !== actor.assignment.id)
            return res.sendStatus(403);
        const key = proof(req.body, 'enroll');
        if (!key)
            return res.sendStatus(403);
        const ok = await db.$transaction(async (tx) => {
            await gate(tx, actor.assemblyId);
            const s = await readerState(tx, actor.assemblyId, actor.membershipId);
            if (!s.open || s.invite !== c.invite || s.pair || !await tx.session.findFirst({ where: { id: c.session, revokedAt: null, expiresAt: { gt: new Date() } } }))
                return false;
            await record(tx, actor, 'BIO_PAIR', [actor.membershipId, c.invite, c.assignment, key].join('|'));
            return true;
        });
        res.sendStatus(ok ? 204 : 409);
    });
    return router;
}
export function readerLogin(db, session) {
    const router = express.Router(), allow = limiter(30);
    router.post('/challenge', (req, res) => {
        if (!allow(req.ip ?? ''))
            return res.sendStatus(429);
        const { assemblyCode, login } = req.body ?? {};
        if (typeof assemblyCode !== 'string' || typeof login !== 'string' || !assemblyCode || !login || login.length > 128 || assemblyCode.length > 128)
            return res.sendStatus(422);
        const nonce = issue({ account: JSON.stringify([assemblyCode, login.trim().toLowerCase()]) });
        return nonce ? res.json({ nonce }) : res.sendStatus(429);
    });
    router.post('/finish', async (req, res) => {
        const c = consume(req.body?.nonce);
        if (!c || c.session)
            return res.sendStatus(401);
        const [assemblyCode, login] = JSON.parse(c.account);
        const loginKey = proof(req.body, 'login');
        const key = loginKey ?? proof(req.body, 'mismatch');
        if (!key)
            return res.sendStatus(401);
        const ok = await db.$transaction(async (tx) => {
            const m = await tx.membership.findFirst({ where: { role: 'WARDEN', active: true, mustChange: false,
                    user: { login, active: true }, assembly: { code: assemblyCode } } });
            if (!m)
                return false;
            await gate(tx, m.assemblyId);
            const s = await readerState(tx, m.assemblyId, m.id);
            const actor = { membershipId: m.id, assemblyId: m.assemblyId };
            if (!loginKey || !s.enabled || s.keyHash !== key) {
                const prior = s.keyHash === key ? s.assignment : (await tx.auditEvent.findFirst({
                    where: { assemblyId: m.assemblyId, membershipId: m.id, action: 'BIO_PAIR', detail: { endsWith: '|' + key } },
                    orderBy, select: { detail: true }
                }))?.detail?.split('|')[2];
                if (prior)
                    await record(tx, actor, loginKey ? 'BIO_DENIED' : 'BIO_MISMATCH', m.id + '|' + prior);
                return false;
            }
            await session(req, res, tx, m.id);
            await record(tx, actor, 'BIO_LOGIN', m.id + '|' + s.assignment);
            return true;
        }, { isolationLevel: 'Serializable' });
        if (!ok)
            return res.sendStatus(401);
        res.locals.sendSession();
    });
    return router;
}
