ALTER TABLE "Membership"
  ADD COLUMN "staffId" VARCHAR(40),
  ADD COLUMN badge VARCHAR(40),
  ADD COLUMN phone VARCHAR(24),
  ADD COLUMN photo TEXT,
  ADD COLUMN "mustChange" BOOLEAN NOT NULL DEFAULT false;
CREATE UNIQUE INDEX "Membership_assemblyId_staffId_key" ON "Membership" ("assemblyId","staffId");
CREATE UNIQUE INDEX "Membership_assemblyId_badge_key" ON "Membership" ("assemblyId",badge);

CREATE TABLE "PatrolShift" (
  id UUID PRIMARY KEY,
  "assignmentId" UUID NOT NULL REFERENCES "Assignment"(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  "startedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "endedAt" TIMESTAMPTZ,
  CHECK ("endedAt" IS NULL OR "endedAt">="startedAt")
);
CREATE UNIQUE INDEX one_active_shift ON "PatrolShift" ("assignmentId") WHERE "endedAt" IS NULL;
CREATE INDEX "PatrolShift_assignmentId_startedAt_idx" ON "PatrolShift" ("assignmentId","startedAt");
CREATE FUNCTION close_patrol_shift() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE "PatrolShift" SET "endedAt"=GREATEST(NEW."endedAt","startedAt")
    WHERE "assignmentId"=NEW.id AND "endedAt" IS NULL;
  RETURN NEW;
END;
$$;
CREATE TRIGGER close_shift AFTER UPDATE OF "endedAt" ON "Assignment"
  FOR EACH ROW WHEN (NEW."endedAt" IS NOT NULL) EXECUTE FUNCTION close_patrol_shift();
