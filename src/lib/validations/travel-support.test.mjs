import assert from "node:assert/strict";
import test from "node:test";
import { validateTravelSupportInput } from "./travel-support.ts";

const validInput = {
  patientId: "11111111-1111-4111-8111-111111111111",
  appointmentId: "",
  treatmentPlanId: "22222222-2222-4222-8222-222222222222",
  assignedToUserId: "",
  travelStartDate: "2026-11-10",
  travelEndDate: "2026-11-15",
  originCountry: "Almanya",
  originCity: "Berlin",
  preferredLanguage: "Almanca",
  status: "PLANNING",
  transferStatus: "PLANNING",
  arrivalTransferInfo: "Geliş transferi planlanacak.",
  departureTransferInfo: "",
  accommodationStatus: "WAITING_FOR_INFORMATION",
  accommodationNotes: "",
  organizationNotes: "Hasta seyahat tarihlerini iletecek.",
};

test("validates travel support details and normalizes optional fields", () => {
  const result = validateTravelSupportInput(validInput);

  assert.equal(result.success, true);
  if (!result.success) return;
  assert.equal(result.data.appointmentId, null);
  assert.equal(result.data.assignedToUserId, null);
  assert.equal(result.data.travelStartDate?.toISOString(), "2026-11-10T00:00:00.000Z");
  assert.equal(result.data.originCountry, "Almanya");
  assert.equal(result.data.departureTransferInfo, null);
});

test("rejects an invalid patient, enum values, and reversed dates", () => {
  const result = validateTravelSupportInput({
    ...validInput,
    patientId: "not-a-uuid",
    status: "UNKNOWN",
    transferStatus: "UNKNOWN",
    travelStartDate: "2026-11-16",
    travelEndDate: "2026-11-15",
  });

  assert.equal(result.success, false);
  if (result.success) return;
  assert.ok(result.errors.patientId);
  assert.ok(result.errors.status);
  assert.ok(result.errors.transferStatus);
  assert.ok(result.errors.travelEndDate);
});

test("requires travel dates together and rejects impossible ISO dates", () => {
  const result = validateTravelSupportInput({
    ...validInput,
    travelStartDate: "2026-02-30",
    travelEndDate: "",
  });

  assert.equal(result.success, false);
  if (result.success) return;
  assert.ok(result.errors.travelStartDate);
  assert.ok(result.errors.travelEndDate);
});
