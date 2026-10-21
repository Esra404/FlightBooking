"use client";

import { useActionState } from "react";
import {
  createPatientFromFreeTreatmentApplicationAction,
  linkFreeTreatmentApplicationPatientAction,
} from "@/server/actions/free-treatment-applications";
import type { FreeTreatmentApplicationActionState } from "@/lib/validations/free-treatment-application";

type PatientOption = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
};

type DoctorOption = {
  id: string;
  name: string;
};

const initialState: FreeTreatmentApplicationActionState = {};
const inputClassName =
  "min-h-11 w-full rounded-md border border-[var(--line)] bg-white px-3 py-2.5 text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/15";

export function ApplicationPatientLinkForms({
  applicationId,
  patients,
  doctors,
}: {
  applicationId: string;
  patients: PatientOption[];
  doctors: DoctorOption[];
}) {
  const [linkState, linkAction, linkPending] = useActionState(
    linkFreeTreatmentApplicationPatientAction,
    initialState,
  );
  const [createState, createAction, createPending] = useActionState(
    createPatientFromFreeTreatmentApplicationAction,
    initialState,
  );

  return (
    <section className="rounded-md border border-[var(--line)] bg-white p-5 sm:p-7">
      <h2 className="text-base font-semibold text-[var(--ink)]">Hasta kaydı</h2>
      <p className="mt-1 text-sm text-[var(--muted)]">
        Başvuruyu mevcut bir hasta kaydına bağlayın veya açık bir işlemle yeni hasta oluşturun.
      </p>
      <div className="mt-5 grid gap-6 lg:grid-cols-2">
        <form action={linkAction} className="flex flex-col gap-3">
          <input name="applicationId" type="hidden" value={applicationId} />
          <label className="flex flex-col gap-2 text-sm font-medium text-[var(--ink)]" htmlFor="existing-patient">
            Mevcut hasta
            <select
              aria-describedby={
                linkState.fieldErrors?.patientId ? "existing-patient-error" : undefined
              }
              aria-invalid={Boolean(linkState.fieldErrors?.patientId)}
              className={inputClassName}
              defaultValue=""
              id="existing-patient"
              name="patientId"
              required
            >
              <option value="">Hasta seçin</option>
              {patients.map((patient) => (
                <option key={patient.id} value={patient.id}>
                  {patient.name} · {patient.phone || patient.email || "İletişim bilgisi yok"}
                </option>
              ))}
            </select>
          </label>
          {linkState.fieldErrors?.patientId ? (
            <p className="text-sm text-red-700" id="existing-patient-error" role="alert">
              {linkState.fieldErrors.patientId}
            </p>
          ) : null}
          {patients.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">
              Bu aramayla eşleşen aktif hasta yok.
            </p>
          ) : null}
          {linkState.message ? (
            <p
              className={`text-sm ${linkState.messageType === "success" ? "text-[#28634f]" : "text-red-700"}`}
              role={linkState.messageType === "success" ? "status" : "alert"}
            >
              {linkState.message}
            </p>
          ) : null}
          <button
            className="inline-flex min-h-10 items-center justify-center self-start rounded-md border border-[var(--line)] bg-white px-4 text-sm font-semibold text-[var(--ink)] outline-none hover:bg-[var(--canvas)] focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:opacity-60"
            disabled={linkPending || patients.length === 0}
            type="submit"
          >
            {linkPending ? "Bağlanıyor..." : "Seçili hastayı bağla"}
          </button>
        </form>

        <form action={createAction} className="flex flex-col gap-3">
          <input name="applicationId" type="hidden" value={applicationId} />
          <label className="flex flex-col gap-2 text-sm font-medium text-[var(--ink)]" htmlFor="new-patient-doctor">
            Yeni hastanın sorumlu doktoru
            <select
              aria-describedby={
                createState.fieldErrors?.doctorId ? "new-patient-doctor-error" : undefined
              }
              aria-invalid={Boolean(createState.fieldErrors?.doctorId)}
              className={inputClassName}
              defaultValue=""
              id="new-patient-doctor"
              name="doctorId"
              required
            >
              <option value="">Doktor seçin</option>
              {doctors.map((doctor) => (
                <option key={doctor.id} value={doctor.id}>{doctor.name}</option>
              ))}
            </select>
          </label>
          {createState.fieldErrors?.doctorId ? (
            <p className="text-sm text-red-700" id="new-patient-doctor-error" role="alert">
              {createState.fieldErrors.doctorId}
            </p>
          ) : null}
          {createState.message ? (
            <p className="text-sm text-red-700" role="alert">{createState.message}</p>
          ) : null}
          <p className="text-xs text-[var(--muted)]">
            Başvuru sahibinin adı ve iletişim bilgileri kullanılır. Doğum tarihi veya adres tahmin edilmez.
          </p>
          <button
            className="inline-flex min-h-10 items-center justify-center self-start rounded-md bg-[var(--accent-strong)] px-4 text-sm font-semibold text-white outline-none hover:bg-[#19483f] focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:opacity-60"
            disabled={createPending || doctors.length === 0}
            type="submit"
          >
            {createPending ? "Oluşturuluyor..." : "Başvurudan hasta oluştur"}
          </button>
          {doctors.length === 0 ? (
            <p className="text-sm text-amber-800" role="status">
              Hasta oluşturmak için aktif doktor kaydı bulunmalıdır.
            </p>
          ) : null}
        </form>
      </div>
    </section>
  );
}
