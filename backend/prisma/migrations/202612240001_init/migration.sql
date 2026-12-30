-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ADMIN', 'WARDEN');

-- CreateTable
CREATE TABLE "Assembly" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "Assembly_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "login" TEXT NOT NULL,
    "credentialHash" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Membership" (
    "id" UUID NOT NULL,
    "role" "Role" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "assemblyId" UUID NOT NULL,
    "userId" UUID NOT NULL,

    CONSTRAINT "Membership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ NOT NULL,
    "revokedAt" TIMESTAMPTZ,
    "membershipId" UUID NOT NULL,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Zone" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "assemblyId" UUID NOT NULL,

    CONSTRAINT "Zone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Device" (
    "id" UUID NOT NULL,
    "serial" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "assemblyId" UUID NOT NULL,

    CONSTRAINT "Device_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Assignment" (
    "id" UUID NOT NULL,
    "startedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMPTZ,
    "assemblyId" UUID NOT NULL,
    "membershipId" UUID NOT NULL,
    "zoneId" UUID NOT NULL,
    "deviceId" UUID NOT NULL,

    CONSTRAINT "Assignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OffenceVersion" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "penaltyMinor" INTEGER NOT NULL,
    "version" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "assemblyId" UUID NOT NULL,

    CONSTRAINT "OffenceVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Ticket" (
    "id" UUID NOT NULL,
    "reference" BIGSERIAL NOT NULL,
    "plate" TEXT NOT NULL,
    "zoneName" TEXT NOT NULL,
    "offenceTitle" TEXT NOT NULL,
    "penaltyMinor" INTEGER NOT NULL,
    "issuedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "requestKey" UUID NOT NULL,
    "requestDigest" TEXT NOT NULL,
    "assemblyId" UUID NOT NULL,
    "assignmentId" UUID NOT NULL,
    "offenceVersionId" UUID NOT NULL,

    CONSTRAINT "Ticket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditEvent" (
    "id" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "occurredAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "requestId" UUID NOT NULL,
    "assemblyId" UUID NOT NULL,
    "membershipId" UUID NOT NULL,
    "ticketId" UUID NOT NULL,

    CONSTRAINT "AuditEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Assembly_code_key" ON "Assembly"("code");

-- CreateIndex
CREATE UNIQUE INDEX "User_login_key" ON "User"("login");

-- CreateIndex
CREATE UNIQUE INDEX "Membership_userId_assemblyId_key" ON "Membership"("userId", "assemblyId");

-- CreateIndex
CREATE UNIQUE INDEX "Membership_id_assemblyId_key" ON "Membership"("id", "assemblyId");

-- CreateIndex
CREATE UNIQUE INDEX "Session_tokenHash_key" ON "Session"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "Zone_assemblyId_name_key" ON "Zone"("assemblyId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Zone_id_assemblyId_key" ON "Zone"("id", "assemblyId");

-- CreateIndex
CREATE UNIQUE INDEX "Device_serial_key" ON "Device"("serial");

-- CreateIndex
CREATE UNIQUE INDEX "Device_id_assemblyId_key" ON "Device"("id", "assemblyId");

-- CreateIndex
CREATE UNIQUE INDEX "Assignment_id_assemblyId_key" ON "Assignment"("id", "assemblyId");

-- CreateIndex
CREATE UNIQUE INDEX "OffenceVersion_assemblyId_code_version_key" ON "OffenceVersion"("assemblyId", "code", "version");

-- CreateIndex
CREATE UNIQUE INDEX "OffenceVersion_id_assemblyId_key" ON "OffenceVersion"("id", "assemblyId");

-- CreateIndex
CREATE UNIQUE INDEX "Ticket_reference_key" ON "Ticket"("reference");

-- CreateIndex
CREATE INDEX "Ticket_assemblyId_issuedAt_id_idx" ON "Ticket"("assemblyId", "issuedAt", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Ticket_assemblyId_requestKey_key" ON "Ticket"("assemblyId", "requestKey");

-- CreateIndex
CREATE UNIQUE INDEX "Ticket_id_assemblyId_key" ON "Ticket"("id", "assemblyId");

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_assemblyId_fkey" FOREIGN KEY ("assemblyId") REFERENCES "Assembly"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "Membership"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Zone" ADD CONSTRAINT "Zone_assemblyId_fkey" FOREIGN KEY ("assemblyId") REFERENCES "Assembly"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Device" ADD CONSTRAINT "Device_assemblyId_fkey" FOREIGN KEY ("assemblyId") REFERENCES "Assembly"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Assignment" ADD CONSTRAINT "Assignment_assemblyId_fkey" FOREIGN KEY ("assemblyId") REFERENCES "Assembly"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Assignment" ADD CONSTRAINT "Assignment_membershipId_assemblyId_fkey" FOREIGN KEY ("membershipId", "assemblyId") REFERENCES "Membership"("id", "assemblyId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Assignment" ADD CONSTRAINT "Assignment_zoneId_assemblyId_fkey" FOREIGN KEY ("zoneId", "assemblyId") REFERENCES "Zone"("id", "assemblyId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Assignment" ADD CONSTRAINT "Assignment_deviceId_assemblyId_fkey" FOREIGN KEY ("deviceId", "assemblyId") REFERENCES "Device"("id", "assemblyId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "OffenceVersion" ADD CONSTRAINT "OffenceVersion_assemblyId_fkey" FOREIGN KEY ("assemblyId") REFERENCES "Assembly"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_assemblyId_fkey" FOREIGN KEY ("assemblyId") REFERENCES "Assembly"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_assignmentId_assemblyId_fkey" FOREIGN KEY ("assignmentId", "assemblyId") REFERENCES "Assignment"("id", "assemblyId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_offenceVersionId_assemblyId_fkey" FOREIGN KEY ("offenceVersionId", "assemblyId") REFERENCES "OffenceVersion"("id", "assemblyId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_assemblyId_fkey" FOREIGN KEY ("assemblyId") REFERENCES "Assembly"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_membershipId_assemblyId_fkey" FOREIGN KEY ("membershipId", "assemblyId") REFERENCES "Membership"("id", "assemblyId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_ticketId_assemblyId_fkey" FOREIGN KEY ("ticketId", "assemblyId") REFERENCES "Ticket"("id", "assemblyId") ON DELETE RESTRICT ON UPDATE RESTRICT;
CREATE UNIQUE INDEX active_tariff ON "OffenceVersion" ("assemblyId", code) WHERE active;
CREATE UNIQUE INDEX assigned_device ON "Assignment" ("deviceId") WHERE "endedAt" IS NULL;
CREATE UNIQUE INDEX assigned_member ON "Assignment" ("membershipId") WHERE "endedAt" IS NULL;
CREATE UNIQUE INDEX creation_event ON "AuditEvent" ("ticketId") WHERE action = 'TICKET_CREATED';
ALTER TABLE "Ticket" ADD CHECK ("penaltyMinor" >= 0);
ALTER TABLE "OffenceVersion" ADD CHECK ("penaltyMinor" >= 0);
ALTER TABLE "Assignment" ADD CHECK ("endedAt" >= "startedAt");
