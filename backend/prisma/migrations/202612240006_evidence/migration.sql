-- CreateTable
CREATE TABLE "Evidence" (
    "id" UUID NOT NULL,
    "assemblyId" UUID NOT NULL,
    "assignmentId" UUID NOT NULL,
    "ticketId" UUID,
    "mime" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "digest" TEXT NOT NULL,
    "content" BYTEA NOT NULL,
    "capturedAt" TIMESTAMPTZ NOT NULL,
    "uploadedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMPTZ,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,

    CONSTRAINT "Evidence_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Evidence_assemblyId_uploadedAt_id_idx" ON "Evidence"("assemblyId", "uploadedAt", "id");

-- CreateIndex
CREATE INDEX "Evidence_ticketId_idx" ON "Evidence"("ticketId");

-- CreateIndex
CREATE INDEX "Evidence_expiresAt_idx" ON "Evidence"("expiresAt");

-- AddForeignKey
ALTER TABLE "Evidence" ADD CONSTRAINT "Evidence_assignmentId_assemblyId_fkey" FOREIGN KEY ("assignmentId", "assemblyId") REFERENCES "Assignment"("id", "assemblyId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "Evidence" ADD CONSTRAINT "Evidence_ticketId_assemblyId_fkey" FOREIGN KEY ("ticketId", "assemblyId") REFERENCES "Ticket"("id", "assemblyId") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "Evidence"
  ADD CHECK (size BETWEEN 1 AND 20971520 AND size=octet_length(content)),
  ADD CHECK ((latitude IS NULL)=(longitude IS NULL) AND latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180),
  ADD CHECK ("ticketId" IS NOT NULL OR "expiresAt" IS NOT NULL);
CREATE FUNCTION protect_evidence() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD."expiresAt" IS NULL OR OLD."expiresAt">now() THEN
      RAISE EXCEPTION 'Evidence retention active';
    END IF;
    RETURN OLD;
  END IF;
  IF OLD."ticketId" IS NOT NULL OR NEW."ticketId" IS NULL OR OLD."expiresAt"<=now()
    OR (NEW.id,NEW."assignmentId",NEW."assemblyId",NEW.digest,NEW.content,NEW.mime,NEW."capturedAt",NEW."uploadedAt",NEW.latitude,NEW.longitude)
      IS DISTINCT FROM (OLD.id,OLD."assignmentId",OLD."assemblyId",OLD.digest,OLD.content,OLD.mime,OLD."capturedAt",OLD."uploadedAt",OLD.latitude,OLD.longitude)
    OR NOT EXISTS (SELECT 1 FROM "Ticket" t WHERE t.id=NEW."ticketId" AND t."assignmentId"=NEW."assignmentId") THEN
    RAISE EXCEPTION 'Invalid evidence attachment';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER immutable_evidence BEFORE UPDATE OR DELETE ON "Evidence"
FOR EACH ROW EXECUTE FUNCTION protect_evidence();
CREATE TRIGGER retain_evidence BEFORE TRUNCATE ON "Evidence"
FOR EACH STATEMENT EXECUTE FUNCTION reject_history_change();
