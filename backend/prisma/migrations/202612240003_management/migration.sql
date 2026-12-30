ALTER TABLE "Membership" ADD COLUMN "displayName" TEXT;
ALTER TABLE "AuditEvent" ALTER COLUMN "ticketId" DROP NOT NULL, ADD COLUMN "detail" TEXT;
ALTER TABLE "AuditEvent" ADD CONSTRAINT "event_target" CHECK (
  (action = 'TICKET_CREATED' AND "ticketId" IS NOT NULL) OR
  (action <> 'TICKET_CREATED' AND detail IS NOT NULL)
);
