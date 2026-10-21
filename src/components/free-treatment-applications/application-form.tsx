"use client";

import Link from "next/link";
import { useActionState, useState, type FormEvent } from "react";
import {
  createFreeTreatmentApplicationAction,
  updateFreeTreatmentApplicationAction,
} from "@/server/actions/free-treatment-applications";
import {
  freeTreatmentApplicationInputFromFormData,
  validateFreeTreatmentApplicationInput,
  type FreeTreatmentApplicationActionState,
  type FreeTreatmentApplicationFieldErrors,
  type FreeTreatmentApplicationFormInput,
} from "@/lib/validations/free-treatment-application";

type AssigneeOption = {
  id: string;
  name: string;
  roleLabel: string;
};

type ApplicationFormProps = {
  mode: "create" | "edit";
  applicationId?: string;
  initialValues?: FreeTreatmentApplicationFormInput;
  assignees: AssigneeOption[];
  initialAssigneeId?: string;
};

const emptyValues: FreeTreatmentApplicationFormInput = {
  firstName: "",
  lastName: "",
  phone: "",
  email: "",
  requestDescription: "",
  applicationNotes: "",
  applicationDate: new Date().toISOString().slice(0, 10),
};

const initialState: FreeTreatmentApplicationActionState = {};
const inputClassName =
  "min-h-11 w-full min-w-0 max-w-full rounded-md border border-[var(--line)] bg-white px-3 py-2.5 text-sm text-[var(--ink)] outline-none placeholder:text-[#91a19b] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/15";

function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p className="min-w-0 break-words text-sm text-red-700" id={id} role="alert">
      {message}
    </p>
  ) : null;
}

export function ApplicationForm({
  mode,
  applicationId,
  initialValues,
  assignees,
  initialAssigneeId = "",
}: ApplicationFormProps) {
  const [state, formAction, pending] = useActionState(
    mode === "create"
      ? createFreeTreatmentApplicationAction
      : updateFreeTreatmentApplicationAction,
    initialState,
  );
  const [clientErrors, setClientErrors] =
    useState<FreeTreatmentApplicationFieldErrors>({});
  const values = initialValues ?? emptyValues;
  const errors = { ...state.fieldErrors, ...clientErrors };

  function validateOnClient(event: FormEvent<HTMLFormElement>) {
    const result = validateFreeTreatmentApplicationInput(
      freeTreatmentApplicationInputFromFormData(
        new FormData(event.currentTarget),
      ),
    );
    if (!result.success) {
      event.preventDefault();
      setClientErrors(result.errors);
      return;
    }
    setClientErrors({});
  }

  return (
    <form
      action={formAction}
      className="flex flex-col gap-6"
      onSubmit={validateOnClient}
    >
      {mode === "edit" && applicationId ? (
        <input name="applicationId" type="hidden" value={applicationId} />
      ) : null}
      <div className="grid min-w-0 gap-5 sm:grid-cols-2">
        <label className="flex min-w-0 flex-col gap-2 text-sm font-medium text-[var(--ink)]">
          Ad
          <input
            aria-describedby={errors.firstName ? "firstName-error" : undefined}
            aria-invalid={Boolean(errors.firstName)}
            autoComplete="given-name"
            className={inputClassName}
            defaultValue={values.firstName}
            maxLength={100}
            name="firstName"
            required
          />
          <FieldError id="firstName-error" message={errors.firstName} />
        </label>
        <label className="flex min-w-0 flex-col gap-2 text-sm font-medium text-[var(--ink)]">
          Soyad
          <input
            aria-describedby={errors.lastName ? "lastName-error" : undefined}
            aria-invalid={Boolean(errors.lastName)}
            autoComplete="family-name"
            className={inputClassName}
            defaultValue={values.lastName}
            maxLength={100}
            name="lastName"
            required
          />
          <FieldError id="lastName-error" message={errors.lastName} />
        </label>
        <label className="flex min-w-0 flex-col gap-2 text-sm font-medium text-[var(--ink)]">
          Telefon
          <input
            aria-describedby={errors.phone ? "phone-error" : undefined}
            aria-invalid={Boolean(errors.phone)}
            autoComplete="tel"
            className={inputClassName}
            defaultValue={values.phone}
            maxLength={32}
            name="phone"
            required
            type="tel"
          />
          <FieldError id="phone-error" message={errors.phone} />
        </label>
        <div className="grid min-w-0 gap-2">
          <label
            className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-sm font-medium text-[var(--ink)]"
            htmlFor="email"
          >
            <span>E-posta</span>
            <span className="font-normal text-[var(--muted)]">İsteğe bağlı</span>
          </label>
          <input
            aria-describedby={errors.email ? "email-error" : undefined}
            aria-invalid={Boolean(errors.email)}
            autoComplete="email"
            className={inputClassName}
            defaultValue={values.email}
            id="email"
            maxLength={320}
            name="email"
            type="email"
          />
          <FieldError id="email-error" message={errors.email} />
        </div>
        <label className="flex min-w-0 flex-col gap-2 text-sm font-medium text-[var(--ink)] sm:col-span-2">
          Başvuru tarihi
          <input
            aria-describedby={
              errors.applicationDate ? "applicationDate-error" : undefined
            }
            aria-invalid={Boolean(errors.applicationDate)}
            className={inputClassName}
            defaultValue={values.applicationDate}
            name="applicationDate"
            required
            type="date"
          />
          <FieldError
            id="applicationDate-error"
            message={errors.applicationDate}
          />
        </label>
        <label className="flex min-w-0 flex-col gap-2 text-sm font-medium text-[var(--ink)] sm:col-span-2">
          Talep Edilen Tedavi / İhtiyaç Açıklaması
          <textarea
            aria-describedby={
              errors.requestDescription ? "requestDescription-error" : undefined
            }
            aria-invalid={Boolean(errors.requestDescription)}
            className={`${inputClassName} block min-h-28 resize-y`}
            defaultValue={values.requestDescription}
            maxLength={5000}
            name="requestDescription"
            required
            rows={4}
          />
          <FieldError
            id="requestDescription-error"
            message={errors.requestDescription}
          />
        </label>
        <label className="flex min-w-0 flex-col gap-2 text-sm font-medium text-[var(--ink)] sm:col-span-2">
          <span className="flex flex-wrap items-baseline gap-x-2">
            Başvuru notu <span className="font-normal text-[var(--muted)]">İsteğe bağlı</span>
          </span>
          <textarea
            aria-describedby={
              errors.applicationNotes ? "applicationNotes-error" : undefined
            }
            aria-invalid={Boolean(errors.applicationNotes)}
            className={`${inputClassName} block min-h-24 resize-y`}
            defaultValue={values.applicationNotes}
            maxLength={10000}
            name="applicationNotes"
            rows={3}
          />
          <FieldError
            id="applicationNotes-error"
            message={errors.applicationNotes}
          />
        </label>
        <label className="flex min-w-0 flex-col gap-2 text-sm font-medium text-[var(--ink)] sm:col-span-2">
          Sorumlu kullanıcı
          <select
            aria-describedby={
              errors.assignedToUserId ? "assignedToUserId-error" : undefined
            }
            aria-invalid={Boolean(errors.assignedToUserId)}
            className={inputClassName}
            defaultValue={initialAssigneeId}
            name="assignedToUserId"
          >
            <option value="">Atanmamış</option>
            {assignees.map((assignee) => (
              <option key={assignee.id} value={assignee.id}>
                {assignee.name} · {assignee.roleLabel}
              </option>
            ))}
          </select>
          <FieldError
            id="assignedToUserId-error"
            message={errors.assignedToUserId}
          />
        </label>
      </div>
      {state.message ? (
        <p className="min-w-0 break-words rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
          {state.message}
        </p>
      ) : null}
      <div className="flex flex-col-reverse gap-3 border-t border-[var(--line)] pt-5 sm:flex-row sm:justify-end">
        <Link
          className="inline-flex min-h-11 items-center justify-center rounded-md border border-[var(--line)] bg-white px-4 text-sm font-medium text-[var(--ink)] outline-none hover:bg-[var(--canvas)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          href={
            mode === "edit" && applicationId
              ? `/free-treatment-applications/${applicationId}`
              : "/free-treatment-applications"
          }
        >
          İptal
        </Link>
        <button
          className="inline-flex min-h-11 items-center justify-center rounded-md bg-[var(--accent-strong)] px-5 text-sm font-semibold text-white outline-none hover:bg-[#19483f] focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:cursor-wait disabled:opacity-60"
          disabled={pending}
          type="submit"
        >
          {pending ? "Kaydediliyor..." : "Başvuruyu Kaydet"}
        </button>
      </div>
    </form>
  );
}
