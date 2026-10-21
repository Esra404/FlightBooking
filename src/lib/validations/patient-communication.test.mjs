import assert from "node:assert/strict";
import test from "node:test";
import {
  communicationDateTimeInputValue,
  validatePatientCommunicationInput,
} from "./patient-communication.ts";

const patientId = "89d12e1d-740b-4570-8534-eaee8665d8b7";

function validInput(overrides = {}) {
  return {
    patientId,
    type: "PHONE",
    contactedAt: "2026-10-19T10:00",
    summary: "Kontrol randevusu hakkında görüşüldü.",
    followUpAt: "",
    followUpStatus: "NOT_REQUIRED",
    assignedToUserId: "",
    appointmentId: "",
    treatmentPlanId: "",
    freeTreatmentApplicationId: "",
    ...overrides,
  };
}

test("validates completed communications and normalizes optional fields", () => {
  const result = validatePatientCommunicationInput(validInput());

  assert.equal(result.success, true);
  if (!result.success) return;
  assert.equal(result.data.summary, "Kontrol randevusu hakkında görüşüldü.");
  assert.equal(result.data.followUpAt, null);
  assert.equal(result.data.assignedToUserId, null);
  assert.equal(
    result.data.contactedAt?.toISOString(),
    "2026-10-19T07:00:00.000Z",
  );
});

test("accepts a planned follow-up without a completed contact summary", () => {
  const result = validatePatientCommunicationInput(
    validInput({
      contactedAt: "",
      summary: "",
      followUpAt: "2026-10-20T10:00",
      followUpStatus: "PENDING",
    }),
  );

  assert.equal(result.success, true);
  if (!result.success) return;
  assert.equal(result.data.contactedAt, null);
  assert.equal(result.data.summary, null);
  assert.equal(result.data.followUpStatus, "PENDING");
});

test("rejects missing outcome, invalid identifiers, and inconsistent follow-up values", () => {
  const result = validatePatientCommunicationInput(
    validInput({
      summary: "",
      followUpAt: "",
      followUpStatus: "PENDING",
      appointmentId: "not-a-uuid",
    }),
  );

  assert.equal(result.success, false);
  if (result.success) return;
  assert.ok(result.errors.summary);
  assert.ok(result.errors.followUpAt);
  assert.ok(result.errors.appointmentId);
});

test("rejects follow-up dates that are not after the completed contact", () => {
  const result = validatePatientCommunicationInput(
    validInput({
      followUpAt: "2026-10-19T09:59",
      followUpStatus: "PENDING",
    }),
  );

  assert.equal(result.success, false);
  if (result.success) return;
  assert.match(result.errors.followUpAt ?? "", /sonra olmalıdır/);
});

test("formats dates using the clinic timezone", () => {
  assert.equal(
    communicationDateTimeInputValue(new Date("2026-10-19T07:00:00.000Z")),
    "2026-10-19T10:00",
  );
});
