import { existsSync } from 'node:fs';
import path from 'node:path';
import express from 'express';
export function settings(env) {
    const production = env.NODE_ENV === 'production';
    const port = Number(env.PORT ?? 4000);
    if (!Number.isInteger(port) || port < 1 || port > 65535)
        throw Error('Invalid PORT');
    const origin = env.APP_ORIGIN ?? 'http://127.0.0.1:' + port;
    let db;
    try {
        db = new URL(env.DATABASE_URL ?? '');
        if (!['postgres:', 'postgresql:'].includes(db.protocol))
            throw Error();
    }
    catch {
        throw Error('A PostgreSQL DATABASE_URL is required');
    }
    try {
        const url = new URL(origin);
        if (url.origin !== origin || (url.protocol !== 'https:' &&
            (production || !['127.0.0.1', 'localhost'].includes(url.hostname))))
            throw Error();
    }
    catch {
        throw Error('Provide an exact APP_ORIGIN without a trailing slash. Production requires HTTPS.');
    }
    if (env.EVIDENCE_RETENTION_DAYS !== undefined &&
        (!/^[1-9]\d{0,4}$/.test(env.EVIDENCE_RETENTION_DAYS) || Number(env.EVIDENCE_RETENTION_DAYS) > 36500))
        throw Error('Invalid EVIDENCE_RETENTION_DAYS');
    if (production) {
        if (env.SMS_MODE || env.PAYMENT_MODE || env.TEST_DUE_DAYS)
            throw Error('Remove simulator and test settings in production');
        if (decodeURIComponent(db.pathname) === '/wardentech_dev' || db.username === 'pilot')
            throw Error('Use a separate production database and runtime role');
        if (!['localhost', '127.0.0.1', '[::1]'].includes(db.hostname) &&
            (db.searchParams.get('sslmode') !== 'require' || db.searchParams.get('sslaccept') !== 'strict'))
            throw Error('Remote database connections require sslmode=require and sslaccept=strict');
    }
    return { port, origin, production };
}
export function renderStage(env) {
    if (env.RENDER_STAGE !== '1')
        return false;
    const { production, origin } = settings(env);
    const db = new URL(env.DATABASE_URL);
    if (!production)
        throw Error('Set NODE_ENV to production');
    if (env.RENDER !== 'true')
        throw Error('Render environment missing');
    if (env.FIELD_TEST || env.LOCAL_STAGE_TLS)
        throw Error('Remove FIELD_TEST and LOCAL_STAGE_TLS');
    if (!/^https:\/\/[a-z0-9-]+\.onrender\.com$/.test(origin) || origin !== env.RENDER_EXTERNAL_URL)
        throw Error('APP_ORIGIN must match the Render web service RENDER_EXTERNAL_URL');
    if (db.username !== 'warden_runtime')
        throw Error('DATABASE_URL must use the restricted warden_runtime login');
    if (decodeURIComponent(db.password).length < 12)
        throw Error('Runtime database password requires at least 12 characters');
    if (db.pathname !== '/wardentech_trial')
        throw Error('DATABASE_URL must select wardentech_trial');
    if (!db.hostname.endsWith('.render.com'))
        throw Error('DATABASE_URL must use the full external Render hostname');
    if (db.searchParams.getAll('sslmode').length !== 1 || db.searchParams.getAll('sslaccept').length !== 1 ||
        [...db.searchParams.keys()].some(k => !['sslmode', 'sslaccept'].includes(k)))
        throw Error('DATABASE_URL must contain only sslmode=require and sslaccept=strict once each');
    return true;
}
export async function readiness(db, production) {
    // Resolve every required table without fetching personal records or media.
    await db.$queryRaw `SELECT 1 FROM "Assembly","User","Membership","Session","Zone","Device",
    "Assignment","OffenceVersion","Ticket","AuditEvent","Vehicle","Evidence","Payment",
    "SmsTemplate","SmsMessage","SmsEvent","PatrolShift","PatrolPoint","ParkingSite","ParkingStay" WHERE false`;
    if (production) {
        const [role] = await db.$queryRaw `SELECT
      (has_table_privilege(current_user,'"AuditEvent"','UPDATE,DELETE,TRUNCATE')
       OR has_table_privilege(current_user,'"Ticket"','UPDATE,DELETE,TRUNCATE')
       OR has_schema_privilege(current_user,current_schema(),'CREATE')
       OR EXISTS (SELECT 1 FROM "Assembly" WHERE code IN ('DEMO-A','DEMO-B'))) AS unsafe`;
        if (role?.unsafe !== false)
            throw Error('Unsafe runtime privileges or demo records');
    }
}
export function mountWeb(app, root) {
    for (const asset of ['index.html', 'patrol-sw.js', 'ocr/worker.min.js', 'assets']) {
        if (!existsSync(path.join(root, asset)))
            throw Error('Missing production web build');
    }
    app.use((_, res, next) => {
        res.set('Content-Security-Policy', [
            "default-src 'self'", "base-uri 'none'", "object-src 'none'", "frame-ancestors 'none'",
            "form-action 'self'", "connect-src 'self'", "script-src 'self' 'wasm-unsafe-eval'",
            "worker-src 'self' blob:", "img-src 'self' data: blob: https://tile.openstreetmap.org", "media-src 'self' blob:",
            "style-src 'self' 'unsafe-inline'"
        ].join('; '));
        next();
    });
    app.use('/assets', express.static(path.join(root, 'assets'), { immutable: true, maxAge: '1y', index: false }));
    app.use('/ocr', express.static(path.join(root, 'ocr'), { index: false }));
    app.get(['/', '/index.html'], (_, res) => res.set('Cache-Control', 'no-cache').sendFile('index.html', { root }));
    app.get('/install', (_, res) => res.set('Cache-Control', 'no-store').sendFile('install.html', { root }));
    app.get('/install.js', (_, res) => res.set('Cache-Control', 'no-store').sendFile('install.js', { root }));
    for (const file of ['terminal.svg', 'terminal.webmanifest'])
        app.get('/' + file, (_, res) => res.sendFile(file, { root }));
    app.get('/patrol-sw.js', (_, res) => res.set('Cache-Control', 'no-cache').sendFile('patrol-sw.js', { root }));
}
