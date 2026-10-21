import assert from "node:assert/strict";
import test from "node:test";
import {
  parseApplicationDate,
  parseFreeTreatmentApplicationStatus,
  validateFreeTreatmentApplicationInput,
} from "./free-treatment-application.ts";

test("validates application data and normalizes optional values", () => {
  const result = validateFreeTreatmentApplicationInput({
    firstName: "  Ayşe ",
    lastName: " Yılmaz ",
    phone: "+90 (212) 555-1234",
    email: "",
    requestDescription: "  Ücretsiz tedavi planı talebi ",
    applicationNotes: "  İlk görüşme ",
    applicationDate: "2026-10-18",
  });

  assert.equal(result.success, true);
  if (!result.success) return;
  assert.equal(result.data.firstName, "Ayşe");
  assert.equal(result.data.lastName, "Yılmaz");
  assert.equal(result.data.email, null);
  assert.equal(result.data.applicationNotes, "İlk görüşme");
  assert.equal(result.data.applicationDate.toISOString(), "2026-10-18T00:00:00.000Z");
});

test("rejects missing required fields and malformed contact/date values", () => {
  const result = validateFreeTreatmentApplicationInput({
    firstName: " ",
    lastName: "",
    phone: "12",
    email: "not-an-email",
    requestDescription: "",
    applicationNotes: "",
    applicationDate: "2026-02-30",
  });

  assert.equal(result.success, false);
  if (result.success) return;
  assert.ok(result.errors.firstName);
  assert.ok(result.errors.lastName);
  assert.ok(result.errors.phone);
  assert.ok(result.errors.email);
  assert.ok(result.errors.requestDescription);
  assert.ok(result.errors.applicationDate);
});

test("accepts only real ISO dates and known application statuses", () => {
  assert.equal(parseApplicationDate("2024-02-29")?.toISOString(), "2024-02-29T00:00:00.000Z");
  assert.equal(parseApplicationDate("2025-02-29"), null);
  assert.equal(parseFreeTreatmentApplicationStatus("IN_REVIEW"), "IN_REVIEW");
  assert.equal(parseFreeTreatmentApplicationStatus("UNKNOWN"), null);
});
