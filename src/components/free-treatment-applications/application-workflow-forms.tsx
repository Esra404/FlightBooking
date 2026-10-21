"use client";

import { useActionState } from "react";
import { Role } from "@/generated/prisma/enums";
import {
  assignFreeTreatmentApplicationAction,
  changeFreeTreatmentApplicationStatusAction,
  updateFreeTreatmentApplicationAssessmentAction,
} from "@/server/actions/free-treatment-applications";
import { FREE_TREATMENT_APPLICATION_STATUS_LABELS } from "@/lib/free-treatment-applications/presentation";
import type { FreeTreatmentApplicationStatus } from "@/generated/prisma/enums";
import type { FreeTreatmentApplicationActionState } from "@/lib/validations/free-treatment-application";

type AssigneeOption = {
  id: string;
  name: string;
  roleLabel: string;
};

const initialState: FreeTreatmentApplicationActionState = {};
const inputClassName =
  "min-h-11 w-full rounded-md border border-[var(--line)] bg-white px-3 py-2.5 text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/15";

function ActionFeedback({
  state,
}: {
  state: FreeTreatmentApplicationActionState;
}) {
  return state.message ? (
    <p
      className={`mt-3 text-sm ${state.messageType === "success" ? "text-[#28634f]" : "text-red-700"}`}
      role={state.messageType === "success" ? "status" : "alert"}
    >
      {state.message}
    </p>
  ) : null;
}

export function ApplicationWorkflowForms({
  applicationId,
  status,
  assessmentNotes,
  assignedToUserId,
  role,
  assignees,
}: {
  applicationId: string;
  status: FreeTreatmentApplicationStatus;
  assessmentNotes: string | null;
  assignedToUserId: string | null;
  role: Role;
  assignees: AssigneeOption[];
}) {
  const [statusState, statusAction, statusPending] = useActionState(
    changeFreeTreatmentApplicationStatusAction,
    initialState,
  );
  const [assessmentState, assessmentAction, assessmentPending] = useActionState(
    updateFreeTreatmentApplicationAssessmentAction,
    initialState,
  );
  const [assignmentState, assignmentAction, assignmentPending] = useActionState(
    assignFreeTreatmentApplicationAction,
    initialState,
  );

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <section className="rounded-md border border-[var(--line)] bg-white p-5">
        <h2 className="text-base font-semibold text-[var(--ink)]">Durum</h2>
        <form action={statusAction} className="mt-4 flex flex-col gap-3 sm:flex-row">
          <input name="applicationId" type="hidden" value={applicationId} />
          <label className="sr-only" htmlFor="application-status">Başvuru durumu</label>
          <select
            className={inputClassName}
            defaultValue={status}
            id="application-status"
            key={status}
            name="status"
          >
            {Object.entries(FREE_TREATMENT_APPLICATION_STATUS_LABELS).map(
              ([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ),
            )}
          </select>
          <button
            className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-md bg-[var(--accent-strong)] px-4 text-sm font-semibold text-white outline-none hover:bg-[#19483f] focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:opacity-60"
            disabled={statusPending}
            type="submit"
          >
            {statusPending ? "Kaydediliyor..." : "Durumu Kaydet"}
          </button>
        </form>
        <ActionFeedback state={statusState} />
      </section>

      {role !== Role.DOCTOR ? (
        <section className="rounded-md border border-[var(--line)] bg-white p-5">
          <h2 className="text-base font-semibold text-[var(--ink)]">Sorumlu</h2>
          <form action={assignmentAction} className="mt-4 flex flex-col gap-3 sm:flex-row">
            <input name="applicationId" type="hidden" value={applicationId} />
            <label className="sr-only" htmlFor="application-assignee">Sorumlu kullanıcı</label>
            <select
              aria-describedby={
                assignmentState.fieldErrors?.assignedToUserId
                  ? "application-assignee-error"
                  : undefined
              }
              aria-invalid={Boolean(
                assignmentState.fieldErrors?.assignedToUserId,
              )}
              className={inputClassName}
              defaultValue={assignedToUserId ?? ""}
              id="application-assignee"
              key={assignedToUserId ?? ""}
              name="assignedToUserId"
            >
              <option value="">Atanmamış</option>
              {assignees.map((assignee) => (
                <option key={assignee.id} value={assignee.id}>
                  {assignee.name} · {assignee.roleLabel}
                </option>
              ))}
            </select>
            <button
              className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-md border border-[var(--line)] bg-white px-4 text-sm font-semibold text-[var(--ink)] outline-none hover:bg-[var(--canvas)] focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:opacity-60"
              disabled={assignmentPending}
              type="submit"
            >
              {assignmentPending ? "Kaydediliyor..." : "Ata"}
            </button>
          </form>
          {assignmentState.fieldErrors?.assignedToUserId ? (
            <p className="mt-2 text-sm text-red-700" id="application-assignee-error" role="alert">
              {assignmentState.fieldErrors.assignedToUserId}
            </p>
          ) : null}
          <ActionFeedback state={assignmentState} />
        </section>
      ) : null}

      <section className="rounded-md border border-[var(--line)] bg-white p-5 lg:col-span-2">
        <h2 className="text-base font-semibold text-[var(--ink)]">Değerlendirme notu</h2>
        <form action={assessmentAction} className="mt-4 flex flex-col gap-3">
          <input name="applicationId" type="hidden" value={applicationId} />
          <label className="sr-only" htmlFor="assessment-notes">Değerlendirme notu</label>
          <textarea
            aria-describedby={
              assessmentState.fieldErrors?.assessmentNotes
                ? "assessment-notes-error"
                : undefined
            }
            aria-invalid={Boolean(
              assessmentState.fieldErrors?.assessmentNotes,
            )}
            className={`${inputClassName} min-h-28`}
            defaultValue={assessmentNotes ?? ""}
            key={assessmentNotes ?? ""}
            maxLength={10000}
            id="assessment-notes"
            name="assessmentNotes"
            rows={4}
          />
          {assessmentState.fieldErrors?.assessmentNotes ? (
            <p className="text-sm text-red-700" id="assessment-notes-error" role="alert">
              {assessmentState.fieldErrors.assessmentNotes}
            </p>
          ) : null}
          <ActionFeedback state={assessmentState} />
          <button
            className="inline-flex min-h-11 items-center justify-center self-start rounded-md border border-[var(--line)] bg-white px-4 text-sm font-semibold text-[var(--ink)] outline-none hover:bg-[var(--canvas)] focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:opacity-60"
            disabled={assessmentPending}
            type="submit"
          >
            {assessmentPending ? "Kaydediliyor..." : "Notu Kaydet"}
          </button>
        </form>
      </section>
    </div>
  );
}
