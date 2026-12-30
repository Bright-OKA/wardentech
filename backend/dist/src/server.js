import { expirePoints } from './patrol.js';
import { createServer as httpsServer } from 'node:https';
import { readFileSync } from 'node:fs';
import { simulateSms, smsEnabled } from './sms.js';
import { expireEvidence } from './evidence.js';
import { authRouter } from './auth.js';
import { config } from 'dotenv';
import { mountWeb, settings, readiness, renderStage } from './runtime.js';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import { createApp } from './app.js';
if (process.env.NODE_ENV !== 'production')
    config({ quiet: true });
const { port, origin, production } = settings(process.env);
const trial = renderStage(process.env);
const bind = trial ? '0.0.0.0' : '127.0.0.1';
const db = new PrismaClient();
const app = createApp(() => readiness(db, production));
const localTls = production && process.env.LOCAL_STAGE_TLS === '1';
if (localTls && origin !== 'https://127.0.0.1:8443')
    throw Error('Local staging requires its loopback origin');
if (production && !localTls)
    app.set('trust proxy', trial ? 1 : 'loopback');
if (trial)
    app.use((req, res, next) => {
        if (req.path.startsWith('/health/') || req.headers.host === new URL(origin).host)
            return next();
        res.sendStatus(403);
    });
const checkIns = new Map();
app.use('/api/v1', authRouter(db, origin, checkIns));
if (process.env.FIELD_TEST === '1') {
    if (production || new URL(process.env.DATABASE_URL).pathname !== '/wardentech_dev')
        throw Error('Field test requires the local demo database');
    const lan = createApp(() => readiness(db, false));
    const host = '192.168.100.17:17443';
    lan.use('/api/v1', (req, res, next) => {
        if (req.headers.host !== host || /^\/sessions\/?$/i.test(req.path))
            return res.sendStatus(403);
        next();
    }, authRouter(db, 'https://' + host, checkIns));
    const tls = httpsServer({ cert: readFileSync('../../.posbuild/lan/server.crt'), key: readFileSync('../../.posbuild/lan/server.key') }, lan);
    tls.on('connection', socket => { const address = socket.remoteAddress; if (address !== '192.168.100.71' && address !== '192.168.100.17')
        socket.destroy(); });
    tls.on('error', err => console.error('Field test listener unavailable', err.message));
    tls.listen(17443, '192.168.100.17', () => console.log('Field test HTTPS listening'));
}
if (production) {
    mountWeb(app, path.resolve(import.meta.dirname, '../../../dist'));
    try {
        await readiness(db, true);
        if (trial) {
            const assemblies = await db.assembly.findMany({ select: { code: true }, take: 2 });
            if (assemblies.length !== 1 || assemblies[0].code !== 'TRIAL-A')
                throw Error();
        }
    }
    catch {
        await db.$disconnect();
        throw Error('Deployment blocked. Check schema, database access, demo data and runtime permissions.');
    }
}
const purge = () => expirePoints(db).catch(() => console.error('Patrol point expiry failed'));
void purge();
setInterval(purge, 3600000).unref();
const sweep = () => expireEvidence(db).catch(() => console.error('Evidence expiry job failed'));
void sweep();
setInterval(sweep, 3600000).unref();
if (smsEnabled()) {
    let processing = false;
    const tick = async () => {
        if (processing)
            return;
        processing = true;
        try {
            await simulateSms(db);
        }
        catch {
            console.error('SMS simulation interrupted. Retrying the local queue.');
        }
        finally {
            processing = false;
        }
    };
    void tick();
    setInterval(tick, 5000).unref();
}
const report = () => console.log('WardenTech listening on', bind, port);
const server = localTls
    ? httpsServer({ cert: readFileSync('.local-stage/local.crt'), key: readFileSync('.local-stage/local.key') }, app)
        .listen(port, '127.0.0.1', report)
    : app.listen(port, bind, report);
for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => server.close(() => void db.$disconnect()));
}
