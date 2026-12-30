import express from 'express';
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const weekAgo = () => new Date(Date.now() - 7 * 86400000);
// Compare the reported accuracy radius with the nearest side, in local metres.
export function classify(bounds, lat, lon, accuracy) {
    if (!Array.isArray(bounds))
        return null;
    const [south, west, north, east] = bounds;
    const dy = Math.min(lat - south, north - lat) * 110500;
    const dx = Math.min(lon - west, east - lon) * 111000 * Math.cos(lat * Math.PI / 180);
    const margin = Math.min(dx, dy);
    return margin < -accuracy ? 'Outside' : margin > accuracy ? 'Inside' : 'Uncertain';
}
const point = { zoneStatus: true, lat: true, lon: true, accuracy: true, recordedAt: true };
export const expirePoints = (db) => db.patrolPoint.deleteMany({ where: { recordedAt: { lt: weekAgo() } } });
export function patrol(db) {
    const router = express.Router();
    router.post('/patrol', async (req, res) => {
        const { role, membershipId, assemblyId } = res.locals.profile;
        if (role !== 'WARDEN')
            return res.sendStatus(403);
        const { shiftId, lat, lon, accuracy } = req.body ?? {};
        if (typeof shiftId !== 'string' || !uuid.test(shiftId) || ![lat, lon, accuracy].every(Number.isFinite) ||
            Math.abs(lat) > 90 || Math.abs(lon) > 180 || accuracy < 0 || accuracy > 100000)
            return res.sendStatus(422);
        let zoneStatus = null;
        const status = await db.$transaction(async (tx) => {
            // Serialize uploads against shift closure and other tabs on the same shift.
            const rows = await tx.$queryRaw `SELECT s.id,z.bounds FROM "PatrolShift" s
        JOIN "Assignment" a ON a.id=s."assignmentId"
        JOIN "Zone" z ON z.id=a."zoneId" AND z."assemblyId"=a."assemblyId"
        WHERE s.id=${shiftId}::uuid AND a."membershipId"=${membershipId}::uuid
          AND a."assemblyId"=${assemblyId}::uuid AND s."endedAt" IS NULL AND a."endedAt" IS NULL
        FOR UPDATE OF s`;
            if (!rows.length)
                return 409;
            const latest = await tx.patrolPoint.findFirst({ where: { shiftId }, orderBy: { recordedAt: 'desc' }, select: { recordedAt: true } });
            if (latest && Date.now() - latest.recordedAt.getTime() < 20000)
                return 429;
            zoneStatus = classify(rows[0].bounds, lat, lon, accuracy);
            await tx.patrolPoint.create({ data: { shiftId, lat, lon, accuracy, zoneStatus, recordedAt: new Date() } });
            return 204;
        });
        if (zoneStatus)
            res.set('X-Patrol-Zone', zoneStatus);
        res.sendStatus(status);
    });
    router.get('/patrol', async (req, res) => {
        const { role, assemblyId } = res.locals.profile;
        if (role !== 'ADMIN')
            return res.sendStatus(403);
        const id = req.query.shift;
        if (id !== undefined && (typeof id !== 'string' || !uuid.test(id)))
            return res.sendStatus(422);
        const assignment = { assemblyId };
        const since = weekAgo();
        const select = { id: true, startedAt: true, endedAt: true, assignment: { select: {
                    zone: { select: { name: true, bounds: true } }, membership: { select: { displayName: true, user: { select: { login: true } } } }
                } }, points: { where: { recordedAt: { gte: since } }, orderBy: { recordedAt: 'desc' }, take: 1, select: point } };
        const [active, ended, trace] = await db.$transaction([
            db.patrolShift.findMany({ where: { assignment, endedAt: null }, select, orderBy: { startedAt: 'desc' } }),
            db.patrolShift.findMany({ where: { assignment, endedAt: { gte: since } }, select, orderBy: { endedAt: 'desc' }, take: 100 }),
            db.patrolPoint.findMany({ where: { shift: { assignment }, shiftId: id ?? '00000000-0000-0000-0000-000000000000',
                    recordedAt: { gte: since } }, orderBy: { recordedAt: 'desc' }, take: 1000, select: point })
        ], { isolationLevel: 'RepeatableRead' });
        res.json({ at: new Date(), shifts: [...active, ...ended].map(s => ({
                id: s.id, startedAt: s.startedAt, endedAt: s.endedAt, zone: s.assignment.zone.name, bounds: s.assignment.zone.bounds,
                name: s.assignment.membership.displayName, login: s.assignment.membership.user.login, last: s.points[0] ?? null
            })), trace: trace.reverse() });
    });
    return router;
}
