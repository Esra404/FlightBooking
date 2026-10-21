CREATE TYPE "PatientCommunicationType" AS ENUM (
  'PHONE',
  'IN_PERSON',
  'EMAIL',
  'OTHER'
);

CREATE TYPE "PatientFollowUpStatus" AS ENUM (
  'NOT_REQUIRED',
  'PENDING',
  'WAITING_FOR_RESPONSE',
  'COMPLETED',
  'CANCELLED'
);

CREATE TABLE "PatientCommunication" (
  "id" UUID NOT NULL,
  "patientId" UUID NOT NULL,
  "createdByUserId" UUID NOT NULL,
  "assignedToUserId" UUID,
  "appointmentId" UUID,
  "treatmentPlanId" UUID,
  "freeTreatmentApplicationId" UUID,
  "type" "PatientCommunicationType" NOT NULL,
  "contactedAt" TIMESTAMPTZ(3),
  "summary" VARCHAR(1000),
  "followUpAt" TIMESTAMPTZ(3),
  "followUpStatus" "PatientFollowUpStatus" NOT NULL DEFAULT 'NOT_REQUIRED',
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "PatientCommunication_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PatientCommunication_patientId_createdAt_idx"
ON "PatientCommunication"("patientId", "createdAt");
CREATE INDEX "PatientCommunication_createdByUserId_createdAt_idx"
ON "PatientCommunication"("createdByUserId", "createdAt");
CREATE INDEX "PatientCommunication_followUpStatus_followUpAt_idx"
ON "PatientCommunication"("followUpStatus", "followUpAt");
CREATE INDEX "PatientCommunication_assignedToUserId_followUpAt_idx"
ON "PatientCommunication"("assignedToUserId", "followUpAt");
CREATE INDEX "PatientCommunication_appointmentId_idx"
ON "PatientCommunication"("appointmentId");
CREATE INDEX "PatientCommunication_treatmentPlanId_idx"
ON "PatientCommunication"("treatmentPlanId");
CREATE INDEX "PatientCommunication_freeTreatmentApplicationId_idx"
ON "PatientCommunication"("freeTreatmentApplicationId");

ALTER TABLE "PatientCommunication"
ADD CONSTRAINT "PatientCommunication_patientId_fkey"
FOREIGN KEY ("patientId") REFERENCES "Patient"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PatientCommunication"
ADD CONSTRAINT "PatientCommunication_createdByUserId_fkey"
FOREIGN KEY ("createdByUserId") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PatientCommunication"
ADD CONSTRAINT "PatientCommunication_assignedToUserId_fkey"
FOREIGN KEY ("assignedToUserId") REFERENCES "User"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PatientCommunication"
ADD CONSTRAINT "PatientCommunication_appointmentId_fkey"
FOREIGN KEY ("appointmentId") REFERENCES "Appointment"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PatientCommunication"
ADD CONSTRAINT "PatientCommunication_treatmentPlanId_fkey"
FOREIGN KEY ("treatmentPlanId") REFERENCES "TreatmentPlan"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PatientCommunication"
ADD CONSTRAINT "PatientCommunication_freeTreatmentApplicationId_fkey"
FOREIGN KEY ("freeTreatmentApplicationId") REFERENCES "FreeTreatmentApplication"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
