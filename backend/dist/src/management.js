import express from 'express';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
export async function record(tx, actor, action, detail) {
    await tx.auditEvent.create({ data: { assemblyId: actor.assemblyId, membershipId: actor.membershipId,
            requestId: randomUUID(), action, detail } });
}
function text(value) {
    return typeof value === 'string' && value.length <= 90 ? value.trim() : '';
}
function id(value) {
    return typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
}
export function management(db, hash, passwordMinimum = 12) {
    const routes = express.Router();
    routes.get('/management', async (_, res) => {
        const { assemblyId } = res.locals.profile;
        const [assembly, officers, devices, tariffs, activity] = await Promise.all([
            db.assembly.findUniqueOrThrow({ where: { id: assemblyId } }),
            db.membership.findMany({ where: { assemblyId, role: 'WARDEN' },
                select: { id: true, displayName: true, active: true, user: { select: { login: true } } }, orderBy: { id: 'asc' } }),
            db.device.findMany({ where: { assemblyId }, orderBy: { serial: 'asc' } }),
            db.offenceVersion.findMany({ where: { assemblyId, active: true }, orderBy: { code: 'asc' } }),
            db.$queryRaw `
        SELECT to_char("issuedAt" AT TIME ZONE 'UTC','YYYY-MM-DD') AS day, count(*)::int AS count
        FROM "Ticket" WHERE "assemblyId"=${assemblyId}::uuid
        AND "issuedAt" >= date_trunc('day',now(),'UTC') - interval '6 days'
        GROUP BY 1 ORDER BY 1`
        ]);
        res.json({ assembly, officers, devices, tariffs, activity });
    });
    routes.post('/management/:resource', async (req, res) => {
        const actor = res.locals.profile;
        const { assemblyId } = actor;
        const data = req.body ?? {};
        const name = text(data.name);
        const code = text(data.code).toUpperCase();
        const login = text(data.login).toLowerCase();
        const resource = req.params.resource;
        if (resource === 'register' && (!name || !/^[a-z0-9._-]{3,60}$/.test(login) ||
            typeof data.password !== 'string' || data.password.length < passwordMinimum || data.password.length > 128))
            return res.sendStatus(422);
        const credentialHash = resource === 'register' ? await hash(data.password) : '';
        const status = await db.$transaction(async (tx) => {
            let detail;
            switch (resource) {
                case 'register': {
                    await tx.membership.create({ data: { role: 'WARDEN', displayName: name,
                            assembly: { connect: { id: assemblyId } }, user: { create: { login, credentialHash } } } });
                    detail = login;
                    break;
                }
                case 'officer': {
                    if (!id(data.id) || !name || typeof data.active !== 'boolean')
                        return 422;
                    const member = await tx.membership.findFirst({ where: { id: data.id, assemblyId, role: 'WARDEN' }, include: { user: true } });
                    if (!member)
                        return 404;
                    await tx.membership.update({ where: { id: member.id }, data: { displayName: name, active: data.active } });
                    if (!data.active) {
                        await tx.session.updateMany({ where: { membershipId: member.id, revokedAt: null }, data: { revokedAt: new Date() } });
                        await tx.assignment.updateMany({ where: { membershipId: member.id, endedAt: null }, data: { endedAt: new Date() } });
                    }
                    detail = member.user.login + ' · ' + name + ' · ' + (data.active ? 'Active' : 'Suspended');
                    break;
                }
                case 'device': {
                    if (!name)
                        return 422;
                    await tx.device.create({ data: { assemblyId, serial: name } });
                    detail = name;
                    break;
                }
                case 'availability': {
                    if (!id(data.id) || typeof data.enabled !== 'boolean')
                        return 422;
                    const device = await tx.device.findFirst({ where: { assemblyId, id: data.id } });
                    if (!device)
                        return 404;
                    await tx.device.update({ where: { id: device.id }, data: { enabled: data.enabled } });
                    if (!data.enabled)
                        await tx.assignment.updateMany({ where: { deviceId: device.id, endedAt: null }, data: { endedAt: new Date() } });
                    detail = device.serial + ' · ' + (data.enabled ? 'Enabled' : 'Disabled');
                    break;
                }
                case 'assembly':
                    if (!name)
                        return 422;
                    await tx.assembly.update({ where: { id: assemblyId }, data: { name } });
                    detail = name;
                    break;
                case 'boundary': {
                    const b = data.bounds;
                    if (!id(data.id) || !(b === null || (Array.isArray(b) && b.length === 4 && b.every(Number.isFinite) &&
                        b[0] >= -85 && b[0] < b[2] && b[2] <= 85 && b[1] >= -180 && b[1] < b[3] && b[3] <= 180 && b[3] - b[1] < 180)))
                        return 422;
                    const result = await tx.zone.updateMany({ where: { assemblyId, id: data.id }, data: { bounds: b ?? Prisma.DbNull } });
                    if (!result.count)
                        return 404;
                    detail = data.id + ' / ' + (b ? b.join(',') : 'cleared');
                    break;
                }
                case 'zone':
                    if (!name)
                        return 422;
                    await tx.zone.create({ data: { assemblyId, name } });
                    detail = name;
                    break;
                case 'tariff': {
                    const penaltyMinor = data.penaltyMinor;
                    if (!name || !/^[A-Z0-9_-]{1,32}$/.test(code) || !Number.isSafeInteger(penaltyMinor) ||
                        penaltyMinor < 0 || penaltyMinor > 2147483647)
                        return 422;
                    const prior = await tx.offenceVersion.findFirst({ where: { assemblyId, code, active: true } });
                    if ((prior?.id ?? null) !== (data.previousId ?? null))
                        return 409;
                    if (prior)
                        await tx.offenceVersion.update({ where: { id: prior.id }, data: { active: false } });
                    const version = (prior?.version ?? 0) + 1;
                    await tx.offenceVersion.create({ data: { assemblyId, code, title: name, penaltyMinor, version } });
                    detail = code + ' · v' + version + ' · GHS ' + (penaltyMinor / 100).toFixed(2);
                    break;
                }
                default: return 404;
            }
            await record(tx, actor, resource.toUpperCase(), detail);
            return 204;
        }, { isolationLevel: 'Serializable' });
        res.sendStatus(status);
    });
    return routes;
}
