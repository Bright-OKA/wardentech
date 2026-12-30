-- Apply as migration owner in a separate, dedicated deployment database.
-- The pre-provisioned warden_runtime login must not own the schema or belong to privileged roles.
BEGIN;
GRANT USAGE ON SCHEMA public TO warden_runtime;
GRANT SELECT ON "Assembly","User","Membership","Session","Zone","Device","Assignment",
  "OffenceVersion","Ticket","AuditEvent","Vehicle","Evidence","Payment","SmsMessage","SmsTemplate","SmsEvent"
  TO warden_runtime;
GRANT INSERT ON "User","Membership","Session","Zone","Device","Assignment","OffenceVersion",
  "Ticket","AuditEvent","Vehicle","Evidence" TO warden_runtime;
GRANT UPDATE (name) ON "Assembly" TO warden_runtime;
GRANT SELECT, INSERT, DELETE ON "PatrolPoint" TO warden_runtime;
GRANT SELECT, INSERT ON "PatrolShift" TO warden_runtime;
GRANT UPDATE ("endedAt") ON "PatrolShift" TO warden_runtime;
GRANT UPDATE ("credentialHash") ON "User" TO warden_runtime;
GRANT UPDATE ("displayName",active,"staffId",badge,phone,photo,"mustChange") ON "Membership" TO warden_runtime;
GRANT UPDATE ("revokedAt") ON "Session" TO warden_runtime;
GRANT UPDATE (enabled) ON "Device" TO warden_runtime;
GRANT UPDATE ("endedAt") ON "Assignment" TO warden_runtime;
GRANT UPDATE (active) ON "OffenceVersion" TO warden_runtime;
GRANT UPDATE ON "Vehicle" TO warden_runtime;
GRANT UPDATE ("ticketId","expiresAt") ON "Evidence" TO warden_runtime;
GRANT DELETE ON "Evidence" TO warden_runtime;
GRANT USAGE ON SEQUENCE "Ticket_reference_seq" TO warden_runtime;
GRANT UPDATE (bounds) ON "Zone" TO warden_runtime;
GRANT SELECT, INSERT ON "ParkingSite","ParkingStay" TO warden_runtime;
GRANT UPDATE ("hourlyMinor","maxMinutes") ON "ParkingSite" TO warden_runtime;
GRANT UPDATE ("endedAt") ON "ParkingStay" TO warden_runtime;
COMMIT;
