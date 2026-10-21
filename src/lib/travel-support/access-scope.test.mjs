import assert from "node:assert/strict";
import test from "node:test";
import { travelSupportWhereForUser } from "./access-scope.ts";

test("administrators and staff can query all travel support records", () => {
  assert.deepEqual(
    travelSupportWhereForUser({ id: "admin-id", role: "ADMIN" }, null),
    {},
  );
  assert.deepEqual(
    travelSupportWhereForUser({ id: "staff-id", role: "STAFF" }, null),
    {},
  );
});

test("doctors are scoped to records belonging to their patients", () => {
  assert.deepEqual(
    travelSupportWhereForUser(
      { id: "doctor-user-id", role: "DOCTOR" },
      "doctor-profile-id",
    ),
    { patient: { is: { doctorId: "doctor-profile-id" } } },
  );
});

test("doctors without an active profile match no travel support record", () => {
  assert.deepEqual(
    travelSupportWhereForUser(
      { id: "doctor-user-id", role: "DOCTOR" },
      null,
    ),
    { patientId: "00000000-0000-0000-0000-000000000000" },
  );
});
