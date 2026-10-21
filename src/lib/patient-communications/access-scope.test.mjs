import assert from "node:assert/strict";
import test from "node:test";
import {
  doctorCanManagePatientCommunication,
  patientCommunicationWhereForUser,
} from "./access-scope.ts";

test("staff and administrators can query all communication records", () => {
  assert.deepEqual(
    patientCommunicationWhereForUser({ id: "staff-id", role: "STAFF" }),
    {},
  );
  assert.deepEqual(
    patientCommunicationWhereForUser({ id: "admin-id", role: "ADMIN" }),
    {},
  );
});

test("doctors can query only records they created, including historical records", () => {
  assert.deepEqual(
    patientCommunicationWhereForUser({
      id: "doctor-user-id",
      role: "DOCTOR",
    }),
    { createdByUserId: "doctor-user-id" },
  );
});

test("doctors may edit only their own records while the patient remains assigned to them", () => {
  const base = {
    userId: "doctor-user-id",
    doctorId: "doctor-profile-id",
    createdByUserId: "doctor-user-id",
    patientDoctorId: "doctor-profile-id",
  };
  assert.equal(doctorCanManagePatientCommunication(base), true);
  assert.equal(
    doctorCanManagePatientCommunication({
      ...base,
      patientDoctorId: "new-doctor-profile-id",
    }),
    false,
  );
  assert.equal(
    doctorCanManagePatientCommunication({
      ...base,
      createdByUserId: "other-doctor-user-id",
    }),
    false,
  );
  assert.equal(
    doctorCanManagePatientCommunication({ ...base, doctorId: null }),
    false,
  );
});
