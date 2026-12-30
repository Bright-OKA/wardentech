-- CreateTable
CREATE TABLE "Payment" (
    "id" UUID NOT NULL,
    "assemblyId" UUID NOT NULL,
    "ticketId" UUID NOT NULL,
    "method" TEXT NOT NULL,
    "providerRef" TEXT NOT NULL,
    "amountMinor" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "verifiedAt" TIMESTAMPTZ,
    "reversedAt" TIMESTAMPTZ,
    "reversalReason" TEXT,
    "requestedBy" UUID,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Payment_providerRef_key" ON "Payment"("providerRef");

-- CreateIndex
CREATE INDEX "Payment_assemblyId_createdAt_idx" ON "Payment"("assemblyId", "createdAt");

-- CreateIndex
CREATE INDEX "Payment_ticketId_idx" ON "Payment"("ticketId");

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_ticketId_assemblyId_fkey" FOREIGN KEY ("ticketId", "assemblyId") REFERENCES "Ticket"("id", "assemblyId") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "Payment"
  ADD CHECK (method IN ('MOBILE_MONEY','BANK_TRANSFER')),
  ADD CHECK ("amountMinor" > 0),
  ADD CHECK (status IN ('PENDING','REJECTED','VERIFIED','REVERSAL_REQUESTED','REVERSED')),
  ADD CHECK (("verifiedAt" IS NOT NULL) = (status IN ('VERIFIED','REVERSAL_REQUESTED','REVERSED'))),
  ADD CHECK (("reversedAt" IS NOT NULL) = (status='REVERSED')),
  ADD FOREIGN KEY ("requestedBy","assemblyId") REFERENCES "Membership"(id,"assemblyId");
CREATE UNIQUE INDEX single_active_payment ON "Payment" ("ticketId")
  WHERE status IN ('PENDING','VERIFIED','REVERSAL_REQUESTED');
CREATE TRIGGER retain_payment BEFORE DELETE OR TRUNCATE ON "Payment"
FOR EACH STATEMENT EXECUTE FUNCTION reject_history_change();
CREATE FUNCTION guard_payment() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.id,NEW."assemblyId",NEW."ticketId",NEW.method,NEW."providerRef",NEW."amountMinor",NEW."createdAt")
    IS DISTINCT FROM (OLD.id,OLD."assemblyId",OLD."ticketId",OLD.method,OLD."providerRef",OLD."amountMinor",OLD."createdAt")
    OR NOT ((OLD.status='PENDING' AND NEW.status IN ('VERIFIED','REJECTED'))
      OR (OLD.status='VERIFIED' AND NEW.status='REVERSAL_REQUESTED')
      OR (OLD.status='REVERSAL_REQUESTED' AND NEW.status IN ('REVERSED','VERIFIED'))) THEN
    RAISE EXCEPTION 'Invalid payment change';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER protect_payment BEFORE UPDATE ON "Payment" FOR EACH ROW EXECUTE FUNCTION guard_payment();
