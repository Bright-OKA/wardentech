import { sandbox } from './payments.js';
function day(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '0001-01-01')
        return;
    const d = new Date(value + 'T00:00:00Z');
    if (Number.isFinite(+d) && d.toISOString().slice(0, 10) === value)
        return d;
}
export function reports(db) {
    return async (req, res) => {
        const start = day(req.query.from), end = day(req.query.to);
        if (!start || !end || start > end || +end - +start >= 366 * 86400000)
            return res.sendStatus(422);
        const until = new Date(+end + 86400000);
        const payments = sandbox();
        // A ticket can have several payment attempts. Count each full settlement once.
        const rows = await db.$queryRaw `
      SELECT u.login AS officer, count(*)::int AS count,
        sum(t."penaltyMinor")::float8 AS issued,
        coalesce(sum(t."penaltyMinor") FILTER (WHERE ${payments} AND EXISTS (
          SELECT 1 FROM "Payment" p WHERE p."ticketId"=t.id AND p."assemblyId"=t."assemblyId"
            AND p.status IN ('VERIFIED','REVERSAL_REQUESTED')
        )),0)::float8 AS collected
      FROM "Ticket" t
      JOIN "Assignment" a ON a.id=t."assignmentId" AND a."assemblyId"=t."assemblyId"
      JOIN "Membership" m ON m.id=a."membershipId" AND m."assemblyId"=t."assemblyId"
      JOIN "User" u ON u.id=m."userId"
      WHERE t."assemblyId"=${res.locals.profile.assemblyId}::uuid
        AND t."issuedAt">=${start} AND t."issuedAt"<${until}
      GROUP BY u.login ORDER BY count(*) DESC,u.login`;
        res.set('Cache-Control', 'no-store').json({ from: req.query.from, to: req.query.to,
            generated: new Date(), payments, rows: rows.map(r => ({ ...r, collected: payments ? r.collected : null })) });
    };
}
