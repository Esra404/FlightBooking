CREATE TYPE "FreeTreatmentApplicationStatus" AS ENUM (
  'NEW',
  'IN_REVIEW',
  'WAITING_FOR_INFORMATION',
  'EVALUATED',
  'RESOLVED',
  'CANCELLED'
);

CREATE TABLE "FreeTreatmentApplication" (
  "id" UUID NOT NULL,
  "firstName" VARCHAR(100) NOT NULL,
  "lastName" VARCHAR(100) NOT NULL,
  "phone" VARCHAR(32) NOT NULL,
  "email" VARCHAR(320),
  "requestDescription" TEXT NOT NULL,
  "applicationNotes" TEXT,
  "assessmentNotes" TEXT,
  "applicationDate" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "status" "FreeTreatmentApplicationStatus" NOT NULL DEFAULT 'NEW',
  "patientId" UUID,
  "assignedToUserId" UUID,
  "createdByUserId" UUID,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "FreeTreatmentApplication_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "FreeTreatmentApplication_status_createdAt_idx"
ON "FreeTreatmentApplication"("status", "createdAt");
CREATE INDEX "FreeTreatmentApplication_createdAt_idx"
ON "FreeTreatmentApplication"("createdAt");
CREATE INDEX "FreeTreatmentApplication_assignedToUserId_createdAt_idx"
ON "FreeTreatmentApplication"("assignedToUserId", "createdAt");
CREATE INDEX "FreeTreatmentApplication_patientId_idx"
ON "FreeTreatmentApplication"("patientId");
CREATE INDEX "FreeTreatmentApplication_phone_idx"
ON "FreeTreatmentApplication"("phone");
CREATE INDEX "FreeTreatmentApplication_email_idx"
ON "FreeTreatmentApplication"("email");
CREATE INDEX "FreeTreatmentApplication_lastName_firstName_idx"
ON "FreeTreatmentApplication"("lastName", "firstName");

ALTER TABLE "FreeTreatmentApplication"
ADD CONSTRAINT "FreeTreatmentApplication_patientId_fkey"
FOREIGN KEY ("patientId") REFERENCES "Patient"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "FreeTreatmentApplication"
ADD CONSTRAINT "FreeTreatmentApplication_assignedToUserId_fkey"
FOREIGN KEY ("assignedToUserId") REFERENCES "User"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "FreeTreatmentApplication"
ADD CONSTRAINT "FreeTreatmentApplication_createdByUserId_fkey"
FOREIGN KEY ("createdByUserId") REFERENCES "User"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
