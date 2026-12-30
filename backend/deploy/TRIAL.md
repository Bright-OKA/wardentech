# Temporary Render test

Use Node 24.2+ and a private repository containing only the extracted release archive contents. The blueprint expects compiled files at the repository root under dist and backend/dist. Do not deploy the development checkout. Use fictional records only. Avoid real photos, plates and location tracking.

1. Create a free Render PostgreSQL instance in the web service region with database name wardentech_trial. Limit external access to the setup PC and the service's outbound IP ranges. Use the full external hostname and TLS. Stop if a paid plan or incompatible database permissions are required.
2. From the extracted backend on a trusted PC run npm ci --include=dev and npm exec -- prisma generate. Set DATABASE_URL locally to the owner's external connection URL with only ?sslmode=require&sslaccept=strict. Check the target is the new empty trial database. Run npm run db:migrate and npm exec -- prisma migrate status.
3. Connect interactively with psql as owner to that database using verified TLS. Run the following from backend. Use a fresh random password when prompted.

    CREATE ROLE warden_runtime LOGIN;
    \password warden_runtime
    REVOKE CREATE ON SCHEMA public FROM PUBLIC;
    \i deploy/runtime-grants.sql

4. Supply TRIAL_ADMIN and TRIAL_WARDEN as distinct random 32-character passwords in the owner's local environment. Run node deploy/trial.mjs once and confirm the success message. Close the session. Never commit secrets or provide owner access to the web service.
5. Connect the private release repository to a new free Render Blueprint. Set DATABASE_URL to the external connection URL for warden_runtime with its URL-encoded password and the same two TLS options. Confirm plan and region before applying. Verify /health/ready returns 200 and /api/v1/me returns 401 before login. Check TRIAL-A with trial-admin and trial-warden using separate sessions. Remove the setup PC database access rule afterwards.
6. Sync pending work before changing origins. Follow CLOUD.md for the Field build using the assigned HTTPS URL. Test over mobile data with Wi-Fi off and USB unplugged. Check one synthetic citation appears once in admin after an offline retry. Delete the temporary resources and revoke credentials when finished. Free databases expire, so do not depend on this service for live records.
