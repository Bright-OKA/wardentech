import express from 'express';
import { record } from './management.js';
import { sandbox } from './payments.js';
export function parsePlate(raw) {
    if (typeof raw !== 'string')
        return null;
    const plate = raw.trim().replace(/ +/g, ' ');
    if (plate.length > 20 || !/^[a-z0-9]+([ -][a-z0-9]+)*$/i.test(plate))
        return null;
    return { plate: plate.toUpperCase(), plateKey: plate.toUpperCase().replace(/[ -]/g, '') };
}
function expiry(value) {
    if (value == null || value === '')
        return null;
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))
        return false;
    const date = new Date(value + 'T00:00:00Z');
    return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value ? date : false;
}
function registry(db) {
    return { source: 'Internal registry', lookup: (assemblyId, plateKey) => db.vehicle.findUnique({
            where: { assemblyId_plateKey: { assemblyId, plateKey } },
            select: { plate: true, make: true, model: true, colour: true, insuranceUntil: true, roadworthyUntil: true }
        }) };
}
export function vehicles(db, source = registry(db)) {
    const router = express.Router();
    router.post('/lookup', async (req, res) => {
        const actor = res.locals.profile;
        const { assemblyId } = actor;
        if (actor.role !== 'ADMIN' && !actor.assignment)
            return res.sendStatus(403);
        const parsed = parsePlate(req.body?.plate);
        if (!parsed)
            return res.sendStatus(422);
        const { plateKey } = parsed;
        const vehicle = await source.lookup(assemblyId, plateKey);
        const rows = await db.$queryRaw `
      WITH history AS (
        SELECT t.reference::text AS reference,t."issuedAt",t."offenceTitle",
          CASE WHEN ${sandbox()} AND EXISTS (
            SELECT 1 FROM "Payment" p WHERE p."ticketId"=t.id AND p.status IN ('VERIFIED','REVERSAL_REQUESTED')
          ) THEN 0 ELSE t."penaltyMinor" END AS balance
        FROM "Ticket" t WHERE t."assemblyId"=${assemblyId}::uuid
        AND translate(upper(t.plate),' -','')=${plateKey}
      )
      SELECT *,count(*) OVER()::int AS total,sum(balance) OVER()::float8 AS outstanding
      FROM history ORDER BY "issuedAt" DESC, reference DESC LIMIT 10`;
        await record(db, actor, 'VEHICLE_LOOKUP', parsed.plate);
        res.json({ source: source.source, vehicle, total: rows[0]?.total ?? 0,
            outstanding: sandbox() ? rows[0]?.outstanding ?? 0 : null,
            history: rows.map(({ reference, issuedAt, offenceTitle }) => ({ reference, issuedAt, offenceTitle })) });
    });
    router.use((_, res, next) => {
        if (res.locals.profile.role !== 'ADMIN')
            return res.sendStatus(403);
        next();
    });
    router.get('/', async (req, res) => {
        const { assemblyId } = res.locals.profile;
        const key = req.query.search ?? '';
        const after = req.query.after ?? '';
        if (typeof key !== 'string' || !/^[a-z0-9 -]{0,20}$/i.test(key) ||
            typeof after !== 'string' || !/^[A-Z0-9]{0,20}$/.test(after))
            return res.sendStatus(422);
        const items = await db.vehicle.findMany({ where: { assemblyId, plateKey: {
                    contains: key.toUpperCase().replace(/[ -]/g, ''), gt: after
                } }, orderBy: { plateKey: 'asc' }, take: 26 });
        const next = items.length > 25 ? items[24].plateKey : null;
        res.json({ items: items.slice(0, 25), next });
    });
    router.post('/', async (req, res) => {
        const actor = res.locals.profile;
        const { assemblyId } = actor;
        const { id, version, plate, make, model, colour, ownerName, ownerPhone, insuranceUntil, roadworthyUntil } = req.body ?? {};
        const parsed = parsePlate(plate);
        const insurance = expiry(insuranceUntil), roadworthy = expiry(roadworthyUntil);
        if (!parsed || insurance === false || roadworthy === false ||
            ![make, model, colour].every(x => typeof x === 'string' && x.trim() && x.length <= 70) ||
            (ownerName != null && (typeof ownerName !== 'string' || ownerName.length > 100)) ||
            (ownerPhone != null && ownerPhone !== '' && (typeof ownerPhone !== 'string' || !/^\+?[\d ()-]{6,24}$/.test(ownerPhone) || ownerPhone.replace(/\D/g, '').length < 6)) ||
            (id !== undefined && (typeof id !== 'string' || !/^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(id) || !Number.isSafeInteger(version))))
            return res.sendStatus(422);
        const data = { ...parsed, make: make.trim(), model: model.trim(), colour: colour.trim(),
            ownerName: ownerName?.trim() || null, ownerPhone: ownerPhone?.trim() || null,
            insuranceUntil: insurance, roadworthyUntil: roadworthy };
        const status = await db.$transaction(async (tx) => {
            if (id) {
                const changed = await tx.vehicle.updateMany({ where: { id, assemblyId, version }, data: { ...data, version: { increment: 1 } } });
                if (!changed.count)
                    return 409;
            }
            else
                await tx.vehicle.create({ data: { ...data, assemblyId } });
            await record(tx, actor, id ? 'VEHICLE_UPDATED' : 'VEHICLE_REGISTERED', parsed.plate);
            return 204;
        });
        res.sendStatus(status);
    });
    return router;
}
