CREATE TYPE "TravelSupportStatus" AS ENUM (
  'PLANNING',
  'WAITING_FOR_INFORMATION',
  'ORGANIZING',
  'CONFIRMED',
  'COMPLETED',
  'CANCELLED'
);

CREATE TYPE "TravelSupportTaskStatus" AS ENUM (
  'NOT_REQUIRED',
  'PLANNING',
  'WAITING_FOR_INFORMATION',
  'ARRANGED',
  'COMPLETED',
  'CANCELLED'
);

CREATE TABLE "PatientTravelSupport" (
  "id" UUID NOT NULL,
  "patientId" UUID NOT NULL,
  "appointmentId" UUID,
  "treatmentPlanId" UUID,
  "assignedToUserId" UUID,
  "createdByUserId" UUID,
  "travelStartDate" DATE,
  "travelEndDate" DATE,
  "originCountry" VARCHAR(100),
  "originCity" VARCHAR(100),
  "preferredLanguage" VARCHAR(80),
  "status" "TravelSupportStatus" NOT NULL DEFAULT 'PLANNING',
  "transferStatus" "TravelSupportTaskStatus" NOT NULL DEFAULT 'NOT_REQUIRED',
  "arrivalTransferInfo" TEXT,
  "departureTransferInfo" TEXT,
  "accommodationStatus" "TravelSupportTaskStatus" NOT NULL DEFAULT 'NOT_REQUIRED',
  "accommodationNotes" TEXT,
  "organizationNotes" TEXT,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "PatientTravelSupport_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PatientTravelSupport_status_createdAt_idx"
ON "PatientTravelSupport"("status", "createdAt");
CREATE INDEX "PatientTravelSupport_patientId_createdAt_idx"
ON "PatientTravelSupport"("patientId", "createdAt");
CREATE INDEX "PatientTravelSupport_assignedToUserId_createdAt_idx"
ON "PatientTravelSupport"("assignedToUserId", "createdAt");
CREATE INDEX "PatientTravelSupport_travelStartDate_idx"
ON "PatientTravelSupport"("travelStartDate");
CREATE INDEX "PatientTravelSupport_appointmentId_idx"
ON "PatientTravelSupport"("appointmentId");
CREATE INDEX "PatientTravelSupport_treatmentPlanId_idx"
ON "PatientTravelSupport"("treatmentPlanId");

ALTER TABLE "PatientTravelSupport"
ADD CONSTRAINT "PatientTravelSupport_patientId_fkey"
FOREIGN KEY ("patientId") REFERENCES "Patient"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PatientTravelSupport"
ADD CONSTRAINT "PatientTravelSupport_appointmentId_fkey"
FOREIGN KEY ("appointmentId") REFERENCES "Appointment"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PatientTravelSupport"
ADD CONSTRAINT "PatientTravelSupport_treatmentPlanId_fkey"
FOREIGN KEY ("treatmentPlanId") REFERENCES "TreatmentPlan"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PatientTravelSupport"
ADD CONSTRAINT "PatientTravelSupport_assignedToUserId_fkey"
FOREIGN KEY ("assignedToUserId") REFERENCES "User"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PatientTravelSupport"
ADD CONSTRAINT "PatientTravelSupport_createdByUserId_fkey"
FOREIGN KEY ("createdByUserId") REFERENCES "User"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
