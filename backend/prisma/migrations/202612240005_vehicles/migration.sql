-- CreateTable
CREATE TABLE "Vehicle" (
    "id" UUID NOT NULL,
    "assemblyId" UUID NOT NULL,
    "plate" TEXT NOT NULL,
    "plateKey" TEXT NOT NULL,
    "make" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "colour" TEXT NOT NULL,
    "ownerName" TEXT,
    "ownerPhone" TEXT,
    "insuranceUntil" DATE,
    "roadworthyUntil" DATE,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "Vehicle_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Vehicle_assemblyId_plateKey_key" ON "Vehicle"("assemblyId", "plateKey");

-- AddForeignKey
ALTER TABLE "Vehicle" ADD CONSTRAINT "Vehicle_assemblyId_fkey" FOREIGN KEY ("assemblyId") REFERENCES "Assembly"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "Vehicle" ADD CHECK ("plateKey" = translate(upper(plate),' -','') AND "plateKey" <> '');
CREATE INDEX "Ticket_assembly_plate_lookup" ON "Ticket" ("assemblyId", translate(upper(plate),' -',''));
