ALTER TABLE "Zone" ADD COLUMN bounds JSONB;
ALTER TABLE "PatrolPoint" ADD COLUMN "zoneStatus" TEXT CHECK ("zoneStatus" IN ('Inside','Outside','Uncertain'));
