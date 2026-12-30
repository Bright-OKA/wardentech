import express from 'express';
import { createHash, randomUUID } from 'node:crypto';
const digest = (b) => createHash('sha256').update(b).digest('hex');
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const day = 86400000;
export function evidenceExpiry() {
    const days = Number(process.env.EVIDENCE_RETENTION_DAYS);
    return Number.isInteger(days) && days > 0 && days <= 36500 ? new Date(Date.now() + days * day) : null;
}
function signature(b) {
    if (b.length < 32)
        return '';
    const head = b.subarray(0, 8).toString('hex');
    if (head === '89504e470d0a1a0a' && b.toString('ascii', 12, 16) === 'IHDR')
        return 'image/png';
    if (head.startsWith('ffd8ff') && b.subarray(-2).toString('hex') === 'ffd9')
        return 'image/jpeg';
    if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP')
        return 'image/webp';
    if (head.startsWith('1a45dfa3') && b.subarray(0, 256).includes('webm'))
        return 'video/webm';
    if (b.toString('ascii', 4, 8) === 'ftyp' && /^(isom|iso[2-9]|mp4[12]|avc1|M4V )$/.test(b.toString('ascii', 8, 12)))
        return 'video/mp4';
    return '';
}
export function evidence(db) {
    const router = express.Router();
    router.post('/', (_, res, next) => {
        const actor = res.locals.profile;
        if (actor.role !== 'WARDEN' || !actor.assignment)
            return res.sendStatus(403);
        next();
    }, express.raw({ type: ['image/*', 'video/*'], limit: '20mb', inflate: false }), async (req, res) => {
        const { assemblyId, assignment, membershipId } = res.locals.profile;
        const mime = Buffer.isBuffer(req.body) ? signature(req.body) : '';
        if (!mime || !req.is(mime))
            return res.sendStatus(415);
        if (req.get('X-Assignment') !== assignment.id)
            return res.sendStatus(409);
        const capturedAt = new Date(req.get('X-Captured-At') ?? '');
        const lat = req.get('X-Latitude'), lon = req.get('X-Longitude');
        if (!Number.isFinite(+capturedAt) || +capturedAt > Date.now() + 300000 ||
            (lat === undefined) !== (lon === undefined) || (lat !== undefined &&
            (!lat.trim() || !lon?.trim() || !Number.isFinite(+lat) || !Number.isFinite(+lon) || Math.abs(+lat) > 90 || Math.abs(+lon) > 180)))
            return res.sendStatus(422);
        const sha = digest(req.body);
        const file = await db.$transaction(async (tx) => {
            const entry = await tx.evidence.create({ data: {
                    assignmentId: assignment.id, assemblyId, content: req.body, size: req.body.length, mime, digest: sha,
                    capturedAt, expiresAt: new Date(Date.now() + day),
                    latitude: lat === undefined ? null : Number(lat), longitude: lon === undefined ? null : Number(lon)
                }, select: { id: true, digest: true } });
            await tx.auditEvent.create({ data: { assemblyId, membershipId, action: 'EVIDENCE_STAGED',
                    detail: entry.id + ' / SHA256 ' + sha, requestId: randomUUID() } });
            return entry;
        });
        res.status(201).json(file);
    });
    router.use((_, res, next) => {
        if (res.locals.profile.role !== 'ADMIN')
            return res.sendStatus(403);
        next();
    });
    router.get('/', async (req, res) => {
        const { assemblyId } = res.locals.profile;
        const { plate = '', officer = '', reference = '', date = '', cursor = '' } = req.query;
        if (typeof plate !== 'string' || !/^[a-z0-9 -]{0,20}$/i.test(plate) ||
            typeof officer !== 'string' || !/^[a-z0-9._-]{0,60}$/i.test(officer) ||
            typeof reference !== 'string' || !/^\d{0,18}$/.test(reference) ||
            typeof cursor !== 'string' || (cursor && !uuid.test(cursor)) ||
            typeof date !== 'string' || (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(Date.parse(date)))))
            return res.sendStatus(422);
        const where = { assemblyId, ticketId: { not: null },
            OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
            ticket: { plate: { contains: plate.toUpperCase() }, ...(reference ? { reference: BigInt(reference) } : {}) },
            assignment: { membership: { user: { login: { contains: officer.toLowerCase() } } } },
            ...(date ? { capturedAt: { gte: new Date(date), lt: new Date(Date.parse(date) + day) } } : {}) };
        if (cursor && !await db.evidence.findFirst({ where: { ...where, id: cursor }, select: { id: true } }))
            return res.sendStatus(422);
        const rows = await db.evidence.findMany({ where, take: 21, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
            orderBy: [{ uploadedAt: 'desc' }, { id: 'desc' }],
            select: { id: true, mime: true, digest: true, size: true, capturedAt: true, uploadedAt: true, expiresAt: true,
                latitude: true, longitude: true, ticket: { select: { reference: true, plate: true } },
                assignment: { select: { membership: { select: { user: { select: { login: true } } } } } } } });
        res.json({ items: rows.slice(0, 20).map(({ ticket, assignment, ...row }) => ({ ...row,
                officer: assignment.membership.user.login, reference: String(ticket.reference), plate: ticket.plate })),
            next: rows.length > 20 ? rows[19].id : null });
    });
    router.get('/:id', async (req, res) => {
        const { assemblyId, membershipId } = res.locals.profile;
        if (!uuid.test(req.params.id))
            return res.sendStatus(422);
        const file = await db.evidence.findFirst({ where: { id: req.params.id, assemblyId, ticketId: { not: null },
                OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] } });
        if (!file)
            return res.sendStatus(404);
        const download = req.query.download === '1';
        const intact = digest(file.content) === file.digest;
        await db.auditEvent.create({ data: { assemblyId, membershipId, ticketId: file.ticketId, requestId: randomUUID(),
                action: !intact ? 'EVIDENCE_INTEGRITY_FAILED' : download ? 'EVIDENCE_DOWNLOAD' : 'EVIDENCE_VIEW',
                detail: file.id + ' / SHA256 ' + file.digest } });
        if (!intact)
            return res.sendStatus(409);
        res.set({ 'Content-Type': file.mime, 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox",
            'Content-Disposition': (download ? 'attachment' : 'inline') + '; filename="' + file.id + '.' + file.mime.split('/')[1] + '"' });
        res.send(Buffer.from(file.content));
    });
    return router;
}
export async function expireEvidence(db) {
    await db.evidence.deleteMany({ where: { expiresAt: { lte: new Date() } } });
}
