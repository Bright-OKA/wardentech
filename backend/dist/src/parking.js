import express from 'express';
import { record } from './management.js';
import { parsePlate } from './vehicles.js';
const uuid = (s) => typeof s === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(s);
const integer = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
export function parking(db) {
    const router = express.Router();
    router.use((_, res, next) => {
        const p = res.locals.profile;
        if (p.role !== 'ADMIN' && !p.assignment)
            return res.sendStatus(403);
        res.locals.zoneFilter = { assemblyId: p.assemblyId, ...(p.role === 'ADMIN' ? {} : { id: p.assignment.zoneId }) };
        next();
    });
    router.get('/', async (_, res) => {
        const sites = await db.parkingSite.findMany({ where: { zone: res.locals.zoneFilter }, orderBy: { name: 'asc' },
            include: { zone: { select: { name: true } }, stays: { where: { endedAt: null }, orderBy: { expiresAt: 'asc' },
                    include: { ticket: { select: { id: true } } } } } });
        res.json({ sites, at: new Date() });
    });
    router.post('/sites', async (req, res) => {
        const actor = res.locals.profile;
        if (actor.role !== 'ADMIN')
            return res.sendStatus(403);
        const { id, zoneId, name, bays, hourlyMinor, maxMinutes } = req.body ?? {};
        if (!integer(hourlyMinor, 0, 1000000) || !integer(maxMinutes, 1, 1440) ||
            (id !== undefined ? !uuid(id) : !uuid(zoneId) || typeof name !== 'string' || !name.trim() || name.length > 90 || !integer(bays, 1, 500)))
            return res.sendStatus(422);
        const status = await db.$transaction(async (tx) => {
            let siteId = id;
            if (id) {
                const updated = await tx.parkingSite.updateMany({ where: { id, zone: res.locals.zoneFilter }, data: { hourlyMinor, maxMinutes } });
                if (!updated.count)
                    return 404;
            }
            else {
                if (!await tx.zone.findFirst({ where: { id: zoneId, assemblyId: actor.assemblyId } }))
                    return 404;
                siteId = (await tx.parkingSite.create({ data: { zoneId, name: name.trim(), bays, hourlyMinor, maxMinutes } })).id;
            }
            await record(tx, actor, 'PARKING_RATE', [siteId, hourlyMinor, maxMinutes].join(' / '));
            return 204;
        });
        res.sendStatus(status);
    });
    router.post('/start', async (req, res) => {
        const { siteId, bay, minutes, plate, hourlyMinor } = req.body ?? {};
        const parsed = parsePlate(plate);
        if (!uuid(siteId) || !parsed || !integer(bay, 1, 500) || !integer(minutes, 1, 1440) || !integer(hourlyMinor, 0, 1000000))
            return res.sendStatus(422);
        const status = await db.$transaction(async (tx) => {
            const site = await tx.parkingSite.findFirst({ where: { id: siteId, zone: res.locals.zoneFilter } });
            if (!site)
                return 404;
            if (bay > site.bays || minutes > site.maxMinutes)
                return 422;
            if (site.hourlyMinor !== hourlyMinor)
                return 409;
            const startedAt = new Date();
            const feeMinor = Math.round(site.hourlyMinor * minutes / 60);
            const stay = await tx.parkingStay.create({ data: { siteId, bay, plate: parsed.plate, startedAt,
                    expiresAt: new Date(+startedAt + minutes * 60000), feeMinor } });
            await record(tx, res.locals.profile, 'PARKING_START', stay.id);
            return 204;
        }, { isolationLevel: 'Serializable' });
        res.sendStatus(status);
    });
    router.post('/end', async (req, res) => {
        const { id } = req.body ?? {};
        if (!uuid(id))
            return res.sendStatus(422);
        const status = await db.$transaction(async (tx) => {
            const result = await tx.parkingStay.updateMany({ where: { id, endedAt: null, site: { zone: res.locals.zoneFilter } }, data: { endedAt: new Date() } });
            if (!result.count)
                return 409;
            await record(tx, res.locals.profile, 'PARKING_END', id);
            return 204;
        });
        res.sendStatus(status);
    });
    return router;
}
