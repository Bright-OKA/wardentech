-- CreateTable
CREATE TABLE "SmsTemplate" (
    "assemblyId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "body" TEXT NOT NULL,

    CONSTRAINT "SmsTemplate_pkey" PRIMARY KEY ("assemblyId","kind")
);

-- CreateTable
CREATE TABLE "SmsMessage" (
    "id" UUID NOT NULL,
    "assemblyId" UUID NOT NULL,
    "ticketId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "eventKey" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "recipient" TEXT,
    "status" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "scheduledAt" TIMESTAMPTZ NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SmsMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SmsEvent" (
    "id" UUID NOT NULL,
    "messageId" UUID NOT NULL,
    "status" TEXT NOT NULL,
    "detail" TEXT NOT NULL,
    "occurredAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SmsEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SmsMessage_assemblyId_createdAt_id_idx" ON "SmsMessage"("assemblyId", "createdAt", "id");

-- CreateIndex
CREATE INDEX "SmsMessage_status_scheduledAt_idx" ON "SmsMessage"("status", "scheduledAt");

-- CreateIndex
CREATE UNIQUE INDEX "SmsMessage_ticketId_eventKey_key" ON "SmsMessage"("ticketId", "eventKey");

-- CreateIndex
CREATE INDEX "SmsEvent_messageId_occurredAt_idx" ON "SmsEvent"("messageId", "occurredAt");

-- AddForeignKey
ALTER TABLE "SmsTemplate" ADD CONSTRAINT "SmsTemplate_assemblyId_fkey" FOREIGN KEY ("assemblyId") REFERENCES "Assembly"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "SmsMessage" ADD CONSTRAINT "SmsMessage_ticketId_assemblyId_fkey" FOREIGN KEY ("ticketId", "assemblyId") REFERENCES "Ticket"("id", "assemblyId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "SmsEvent" ADD CONSTRAINT "SmsEvent_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "SmsMessage"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "SmsMessage" ADD CHECK (status IN ('SCHEDULED','PENDING','SENT','DELIVERED','FAILED','CANCELLED'));
CREATE TRIGGER retain_sms_events BEFORE UPDATE OR DELETE OR TRUNCATE ON "SmsEvent"
FOR EACH STATEMENT EXECUTE FUNCTION reject_history_change();
