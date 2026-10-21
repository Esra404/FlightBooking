import assert from "node:assert/strict";
import test from "node:test";
import { freeTreatmentApplicationWhere } from "./access-scope.ts";

test("staff and administrators can query all applications", () => {
  assert.deepEqual(
    freeTreatmentApplicationWhere({ id: "staff-id", role: "STAFF" }, null),
    {},
  );
  assert.deepEqual(
    freeTreatmentApplicationWhere({ id: "admin-id", role: "ADMIN" }, null),
    {},
  );
});

test("doctors are scoped to assigned applications linked to their patients", () => {
  assert.deepEqual(
    freeTreatmentApplicationWhere(
      { id: "doctor-user-id", role: "DOCTOR" },
      "doctor-profile-id",
    ),
    {
      assignedToUserId: "doctor-user-id",
      patient: { is: { doctorId: "doctor-profile-id" } },
    },
  );
});

test("doctors without an active doctor profile match no application", () => {
  assert.deepEqual(
    freeTreatmentApplicationWhere(
      { id: "doctor-user-id", role: "DOCTOR" },
      null,
    ),
    { id: "00000000-0000-0000-0000-000000000000" },
  );
});
