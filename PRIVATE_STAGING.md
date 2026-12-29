# Phase 9 private staging

This package targets a Linux host with systemd, Node, npm, PostgreSQL and Caddy. It contains compiled application files. Install dependencies on the target. No accounts, database contents or TLS keys are bundled.

1. Confirm the authorized server and SSH host key, private DNS name, VPN or private subnet, and certificate issuer. Restrict inbound HTTPS to authorized devices and SSH to operators before starting services. Keep PostgreSQL and the API on loopback. The example Caddyfile alone does not restrict access. Use an approved certificate valid for the private name and trusted by test devices.
2. Transfer the archive over SSH and compare its SHA-256 with the original through a trusted channel. Extract into a fresh versioned directory under /opt/wardentech. Keep the previous release and a verified database restore point. Use a separate deploy user for installation.
3. From the extracted backend directory run the following with a compatible Node runtime. The Windows release check used Node 26.13.1. Supply the isolated staging database URL through the environment for Prisma. Keep migration credentials separate from the runtime service.

```sh
npm ci --include=dev
./node_modules/.bin/prisma generate
node tests/release.mjs
```

4. Create a dedicated empty staging database owned by a migration login and a separate unprivileged warden_runtime login. Review migrations. With the migration login set in DATABASE_URL run the following. Run psql with PGHOST, PGDATABASE and PGUSER explicitly set for the same staging database and a protected credential file.

```sh
./node_modules/.bin/prisma migrate deploy
./node_modules/.bin/prisma migrate status
psql -X -v ON_ERROR_STOP=1 -f deploy/runtime-grants.sql
```

5. Provision a synthetic assembly and fresh admin and warden accounts through the authorized operator. Assign a training device, zone and offence. Never copy local accounts or run development seeds. Keep real personal data out of staging.
6. Point /opt/wardentech/current to the checked release. Create a dedicated wardentech system user and group with read access to the release. Verify the Node path in deploy/wardentech.service. Create /etc/wardentech/runtime.env as root with mode 0600 containing only APP_ORIGIN (exact HTTPS origin without trailing slash) and DATABASE_URL (warden_runtime connection). Install the unit under /etc/systemd/system, reload systemd and start wardentech. Check both /health/live and /health/ready on 127.0.0.1 port 4000.
7. Adapt deploy/Caddyfile.example to the private DNS name and certificate source. Validate before enabling the proxy. Verify HTTPS readiness from an authorized device and confirm an outside device cannot connect. Test separate admin and officer sessions, citation and receipt lookup, camera, GPS, offline reload and replay on actual phones.
8. On failure stop traffic and the service. Restore the previous release only if compatible with the database schema. Otherwise coordinate recovery from the verified backup before resuming access. Repeat readiness and device checks.
