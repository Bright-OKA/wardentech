import { readerLogin } from './reader.js';
import { biometrics } from './biometrics.js';
import { terminals } from './terminals.js';
import { parking } from './parking.js';
import { patrol } from './patrol.js';
import { duty } from './duty.js';
import { reports } from './reports.js';
import { smsRouter, smsEnabled } from './sms.js';
import { evidence } from './evidence.js';
import { vehicles } from './vehicles.js';
import { payments, sandbox } from './payments.js';
import { management, record } from './management.js';
import { ticketRouter } from './tickets.js';
import express from 'express';
import { installers, installAccess } from './installers.js';
import { randomBytes, createHash, scrypt, timingSafeEqual } from 'node:crypto';
const random = () => randomBytes(32).toString('hex');
const digest = (value) => createHash('sha256').update(value).digest('hex');
const csrf = (token) => digest('csrf:' + token);
const lifetime = 8 * 3600 * 1000;
export async function hashPassword(password, salt = random()) {
    const key = await new Promise((resolve, reject) => scrypt(password, salt, 64, { N: 131072, maxmem: 160 * 1024 ** 2 }, (error, value) => error ? reject(error) : resolve(value)));
    return 'scrypt$' + salt + '$' + key.toString('hex');
}
const memberFields = {
    id: true, assemblyId: true, userId: true, role: true, active: true, mustChange: true,
    assembly: { select: { code: true } }, user: { select: { login: true, active: true } },
    assignments: { where: { endedAt: null, device: { enabled: true } },
        select: { id: true, deviceId: true, device: { select: { serial: true } }, zoneId: true, zone: { select: { name: true } } } }
};
function profile(m, token) {
    return { mustChange: m.mustChange, sms: smsEnabled(), sandbox: sandbox(), assemblyCode: m.assembly.code, login: m.user.login, membershipId: m.id, assemblyId: m.assemblyId,
        role: m.role, assignment: m.assignments[0] ?? null, csrfToken: csrf(token) };
}
export function wardenMinimum(origin, env) {
    return env.RENDER_STAGE === '1' && env.RENDER === 'true' && origin === 'https://wardentech-trial.onrender.com' ? 4 : 12;
}
export function loginMinimum(role, origin, env) {
    return role === 'WARDEN' ? wardenMinimum(origin, env) : 12;
}
export function authRouter(db, origin, checkIns) {
    const router = express.Router();
    const secure = origin.startsWith('https://');
    if (!secure && (process.env.NODE_ENV === 'production' ||
        !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin)))
        throw Error('HTTPS origin required');
    const cookie = { httpOnly: true, sameSite: 'strict', secure, path: '/' };
    const cookieName = secure ? '__Host-warden' : 'warden';
    const readCookie = (req) => req.headers.cookie?.split(';').map(v => v.trim())
        .find(v => v.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
    const attempts = new Map();
    let reset = Date.now() + 60000;
    router.use((req, res, next) => {
        res.set('Cache-Control', 'no-store');
        if (req.method !== 'GET' && req.get('origin') !== origin)
            return res.sendStatus(403);
        next();
    });
    router.use('/duty/profile', express.json({ limit: '76kb' }));
    router.use(express.json({ limit: '8kb' }));
    router.use('/install', installAccess(db, secure));
    router.use('/sessions/fingerprint', readerLogin(db, async (req, res, tx, id) => {
        const member = await tx.membership.findUniqueOrThrow({ where: { id }, select: memberFields });
        // Bind biometric sessions to the original assignment even after sign-in.
        const token = random() + digest(member.assignments[0].id), previous = readCookie(req);
        if (previous)
            await tx.session.updateMany({ where: { tokenHash: digest(previous), revokedAt: null }, data: { revokedAt: new Date() } });
        await tx.session.create({ data: { membershipId: id, tokenHash: digest(token), expiresAt: new Date(Date.now() + lifetime) } });
        res.locals.sendSession = () => res.cookie(cookieName, token, { ...cookie, maxAge: lifetime }).json(profile(member, token));
    }));
    router.post(['/sessions', '/sessions/warden'], async (req, res) => {
        const { login, password, assemblyCode } = req.body ?? {};
        if (![login, password, assemblyCode].every(v => typeof v === 'string' && v.length && v.length <= 256))
            return res.sendStatus(422);
        if (Date.now() >= reset) {
            attempts.clear();
            reset = Date.now() + 60000;
        }
        const ip = req.ip ?? 'unknown';
        const count = attempts.get(ip) ?? 0;
        if (count >= 10)
            return res.sendStatus(429);
        attempts.set(ip, count + 1);
        const member = await db.membership.findFirst({
            where: { user: { login: login.trim().toLowerCase() }, assembly: { code: assemblyCode } },
            select: { ...memberFields, user: true }
        });
        const stored = member?.user.credentialHash ?? '';
        const candidate = await hashPassword(password, stored.split('$')[1] || random());
        if ((process.env.RENDER_STAGE === '1' && password.length < loginMinimum(member?.role, origin, process.env)) || !member?.active || !member.user.active || (req.path !== '/sessions' && member.role !== 'WARDEN') || stored.length !== candidate.length ||
            !timingSafeEqual(Buffer.from(candidate), Buffer.from(stored))) {
            if (member?.role === 'WARDEN' && member.active && member.user.active)
                await record(db, { membershipId: member.id, assemblyId: member.assemblyId }, 'PASSWORD_DENIED', member.id);
            return res.sendStatus(401);
        }
        const token = random();
        const previous = readCookie(req);
        const valid = await db.$transaction(async (tx) => {
            const [locked] = await tx.$queryRaw `SELECT "credentialHash" FROM "User" WHERE id=${member.userId}::uuid FOR UPDATE`;
            if (locked?.credentialHash !== stored)
                return false;
            if (previous)
                await tx.session.updateMany({ where: { tokenHash: digest(previous), revokedAt: null }, data: { revokedAt: new Date() } });
            await tx.session.create({ data: { membershipId: member.id, tokenHash: digest(token),
                    expiresAt: new Date(Date.now() + lifetime) } });
            if (member.role === 'WARDEN')
                await record(tx, { membershipId: member.id, assemblyId: member.assemblyId }, 'PASSWORD_LOGIN', member.id + '|' + (member.assignments[0]?.id ?? ''));
            return true;
        });
        if (!valid)
            return res.sendStatus(401);
        res.cookie(cookieName, token, { ...cookie, maxAge: lifetime }).json(profile(member, token));
    });
    router.use(async (req, res, next) => {
        const token = readCookie(req);
        if (!token || !/^[0-9a-f]{64}(?:[0-9a-f]{64})?$/.test(token))
            return res.sendStatus(401);
        const session = await db.session.findUnique({ where: { tokenHash: digest(token) },
            include: { membership: { select: memberFields } } });
        if (!session || session.revokedAt || session.expiresAt <= new Date() ||
            !session.membership.active || !session.membership.user.active)
            return res.sendStatus(401);
        if (token.length === 128 && (!session.membership.assignments[0] || session.membership.mustChange ||
            session.membership.role !== 'WARDEN' || digest(session.membership.assignments[0].id) !== token.slice(64)))
            return res.sendStatus(401);
        if (req.method !== 'GET' && req.get('x-csrf-token') !== csrf(token))
            return res.sendStatus(403);
        res.locals.profile = { ...profile(session.membership, token), expiresAt: session.expiresAt };
        res.locals.sessionId = session.id;
        next();
    });
    router.get('/me', (_, res) => res.json(res.locals.profile));
    async function endSession(res, lock) {
        const actor = res.locals.profile;
        if (lock && actor.role !== 'WARDEN')
            return res.sendStatus(403);
        await db.$transaction(async (tx) => {
            const ended = await tx.session.updateMany({ where: { id: res.locals.sessionId, revokedAt: null }, data: { revokedAt: new Date() } });
            if (ended.count && actor.role === 'WARDEN')
                await record(tx, actor, lock ? 'POS_LOCK' : 'POS_LOGOUT', actor.membershipId + '|' + (actor.assignment?.id ?? ''));
        });
        if (!lock)
            res.clearCookie(cookieName, cookie);
        res.sendStatus(204);
    }
    router.post('/sessions/lock', (_, res) => endSession(res, true));
    router.delete('/sessions/current', (_, res) => endSession(res, false));
    router.use('/biometrics', biometrics(db, hashPassword));
    router.use(duty(db, hashPassword, wardenMinimum(origin, process.env)));
    router.use(patrol(db));
    router.use('/terminals', terminals(db, checkIns));
    router.get('/summary', async (_, res) => {
        const { assemblyId, role, membershipId } = res.locals.profile;
        const where = role === 'ADMIN' ? { assemblyId } : { assemblyId, assignment: { membershipId } };
        const totals = await db.ticket.aggregate({ where, _count: true, _sum: { penaltyMinor: true } });
        res.json({ count: totals._count, minor: totals._sum.penaltyMinor ?? 0 });
    });
    router.get('/offences', async (_, res) => {
        const items = await db.offenceVersion.findMany({
            where: { assemblyId: res.locals.profile.assemblyId, active: true },
            select: { id: true, code: true, title: true, penaltyMinor: true }
        });
        res.json({ items });
    });
    router.use('/evidence', evidence(db));
    router.use('/vehicles', vehicles(db));
    router.use('/parking', parking(db));
    router.use(ticketRouter(db));
    router.use((_, res, next) => {
        if (res.locals.profile.role !== 'ADMIN')
            return res.sendStatus(403);
        next();
    });
    router.use('/downloads', installers(db));
    router.use('/sms', smsRouter(db));
    router.get('/reports', reports(db));
    router.use('/payments', payments(db));
    router.use(management(db, hashPassword, wardenMinimum(origin, process.env)));
    router.get('/roster', async (_, res) => {
        const assemblyId = res.locals.profile.assemblyId;
        const [wardens, devices, zones] = await Promise.all([
            db.membership.findMany({ where: { assemblyId, active: true, role: 'WARDEN', user: { active: true } },
                select: { id: true, user: { select: { login: true } }, assignments: { ...memberFields.assignments, select: { ...memberFields.assignments.select, shifts: { where: { endedAt: null }, select: { startedAt: true }, take: 1 } } } } }),
            db.device.findMany({ where: { assemblyId, enabled: true } }),
            db.zone.findMany({ where: { assemblyId } })
        ]);
        res.json({ wardens, devices, zones });
    });
    router.post('/assignments', async (req, res) => {
        const { membershipId, deviceId, zoneId } = req.body ?? {};
        const assemblyId = res.locals.profile.assemblyId;
        if (![membershipId, deviceId, zoneId].every(validId))
            return res.sendStatus(422);
        const assignment = await db.$transaction(async (tx) => {
            const member = await tx.membership.findFirst({ where: { id: membershipId, assemblyId,
                    role: 'WARDEN', active: true, user: { active: true } } });
            const device = await tx.device.findFirst({ where: { id: deviceId, assemblyId, enabled: true } });
            const zone = await tx.zone.findFirst({ where: { id: zoneId, assemblyId } });
            if (!member || !device || !zone)
                return null;
            const created = await tx.assignment.create({ data: { membershipId, deviceId, zoneId, assemblyId } });
            await record(tx, res.locals.profile, 'ASSIGN', device.serial + ' / ' + zone.name + ' / ' + member.id);
            return created;
        }, { isolationLevel: 'Serializable' });
        if (!assignment)
            return res.sendStatus(404);
        res.status(201).json(assignment);
    });
    router.delete('/assignments/:id', async (req, res) => {
        if (!validId(req.params.id))
            return res.sendStatus(422);
        const result = await db.$transaction(async (tx) => {
            const ended = await tx.assignment.updateMany({ where: { id: req.params.id,
                    assemblyId: res.locals.profile.assemblyId, endedAt: null }, data: { endedAt: new Date() } });
            if (ended.count)
                await record(tx, res.locals.profile, 'UNASSIGN', String(req.params.id));
            return ended;
        });
        res.sendStatus(result.count ? 204 : 404);
    });
    const errors = (err, _, res, _next) => {
        if (['P2002', 'P2034', 'ATTACHMENT_CONFLICT'].includes(err.code))
            return res.sendStatus(409);
        res.sendStatus([400, 413, 415].includes(err.status) ? err.status : 500);
    };
    router.use(errors);
    return router;
}
function validId(value) {
    return typeof value === 'string' &&
        /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value);
}
