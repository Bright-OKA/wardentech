ALTER TABLE "Ticket" ADD COLUMN "offenceCode" TEXT;
UPDATE "Ticket" t SET "offenceCode" = v.code FROM "OffenceVersion" v WHERE v.id=t."offenceVersionId";
ALTER TABLE "Ticket" ALTER COLUMN "offenceCode" SET NOT NULL;
CREATE INDEX "AuditEvent_assemblyId_occurredAt_id_idx" ON "AuditEvent" ("assemblyId","occurredAt",id);

CREATE FUNCTION reject_history_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Citation history is append-only';
END;
$$;
CREATE TRIGGER protect_audit BEFORE UPDATE OR DELETE OR TRUNCATE ON "AuditEvent"
FOR EACH STATEMENT EXECUTE FUNCTION reject_history_change();
CREATE TRIGGER protect_ticket BEFORE UPDATE OR DELETE OR TRUNCATE ON "Ticket"
FOR EACH STATEMENT EXECUTE FUNCTION reject_history_change();

CREATE FUNCTION protect_tariff() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.code, NEW.title, NEW."penaltyMinor", NEW.version, NEW."assemblyId")
     IS DISTINCT FROM (OLD.code, OLD.title, OLD."penaltyMinor", OLD.version, OLD."assemblyId") THEN
    RAISE EXCEPTION 'Create a new tariff version';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER version_tariff BEFORE UPDATE ON "OffenceVersion"
FOR EACH ROW EXECUTE FUNCTION protect_tariff();
