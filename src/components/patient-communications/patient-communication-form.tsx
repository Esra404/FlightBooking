"use client";

import Link from "next/link";
import { ArrowLeft, Search, X } from "lucide-react";
import {
  useActionState,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Role } from "@/generated/prisma/enums";
import {
  PATIENT_COMMUNICATION_TYPE_LABELS,
  PATIENT_FOLLOW_UP_STATUS_LABELS,
  patientCommunicationInputFromFormData,
  validatePatientCommunicationInput,
  type PatientCommunicationActionState,
  type PatientCommunicationFieldErrors,
  type PatientCommunicationFormInput,
} from "@/lib/validations/patient-communication";
import {
  createPatientCommunicationAction,
  getPatientCommunicationRelatedOptions,
  searchPatientCommunicationPatients,
  updatePatientCommunicationAction,
} from "@/server/actions/patient-communications";

type Option = { id: string; label: string };
type AssigneeOption = Option & { role: Role };

type PatientCommunicationFormProps = {
  mode: "create" | "edit";
  communicationId?: string;
  initialValues?: PatientCommunicationFormInput;
  initialPatient?: Option | null;
  initialRelatedOptions?: {
    appointments: Option[];
    treatmentPlans: Option[];
    applications: Option[];
  };
  assignees: AssigneeOption[];
  allowAssignment: boolean;
};

const EMPTY_VALUES: PatientCommunicationFormInput = {
  patientId: "",
  type: "PHONE",
  contactedAt: "",
  summary: "",
  followUpAt: "",
  followUpStatus: "NOT_REQUIRED",
  assignedToUserId: "",
  appointmentId: "",
  treatmentPlanId: "",
  freeTreatmentApplicationId: "",
};
const INITIAL_STATE: PatientCommunicationActionState = {};
const inputClass =
  "min-h-11 w-full min-w-0 rounded-md border border-[var(--line)] bg-white px-3 py-2.5 text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/15";

function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p className="break-words text-sm font-normal text-red-700" id={id} role="alert">
      {message}
    </p>
  ) : null;
}

function Field({
  children,
  label,
  htmlFor,
}: {
  children: React.ReactNode;
  label: string;
  htmlFor: string;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-2 text-sm font-medium text-[var(--ink)]" htmlFor={htmlFor}>
      {label}
      {children}
    </label>
  );
}

function PatientCombobox({
  initialPatient,
  error,
  onSelect,
}: {
  initialPatient: Option | null;
  error?: string;
  onSelect: (patient: Option | null) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [selectedPatient, setSelectedPatient] = useState(initialPatient);
  const [query, setQuery] = useState(initialPatient?.label ?? "");
  const [searchTerm, setSearchTerm] = useState("");
  const [results, setResults] = useState<Option[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const errorId = "patientId-error";

  useEffect(() => {
    const term = searchTerm.trim();
    if (!term) return;
    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      void searchPatientCommunicationPatients(term)
        .then((patients) => {
          if (active) {
            setResults(patients);
            setFailed(false);
          }
        })
        .catch((error: unknown) => {
          console.error("İletişim kaydı için hasta aranamadı.", {
            errorCode:
              typeof error === "object" &&
              error !== null &&
              "code" in error &&
              typeof error.code === "string"
                ? error.code
                : "UNKNOWN",
          });
          if (active) {
            setResults([]);
            setFailed(true);
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [searchTerm]);

  function choose(patient: Option) {
    setSelectedPatient(patient);
    setQuery(patient.label);
    setSearchTerm("");
    setResults([]);
    setOpen(false);
    onSelect(patient);
  }

  function clear() {
    setSelectedPatient(null);
    setQuery("");
    setSearchTerm("");
    setResults([]);
    setOpen(false);
    onSelect(null);
    inputRef.current?.focus();
  }

  return (
    <div className="flex min-w-0 flex-col gap-2 text-sm font-medium text-[var(--ink)]">
      <label htmlFor="patientSearch">Hasta</label>
      <div className="relative min-w-0">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-[var(--muted)]"
          size={17}
        />
        <input
          aria-autocomplete="list"
          aria-controls="patient-communication-patient-options"
          aria-describedby={error ? errorId : undefined}
          aria-expanded={open}
          aria-invalid={Boolean(error)}
          autoComplete="off"
          className={`${inputClass} pl-10 ${selectedPatient ? "pr-11" : ""}`}
          id="patientSearch"
          onBlur={() => window.setTimeout(() => setOpen(false), 120)}
          onChange={(event) => {
            const value = event.target.value;
            setSelectedPatient(null);
            setQuery(value);
            setSearchTerm(value);
            setResults([]);
            setOpen(Boolean(value.trim()));
            setLoading(Boolean(value.trim()));
            setFailed(false);
            onSelect(null);
          }}
          onFocus={() => {
            if (searchTerm.trim()) setOpen(true);
          }}
          placeholder="Hasta adı, soyadı veya telefon..."
          ref={inputRef}
          role="combobox"
          type="search"
          value={query}
        />
        {selectedPatient ? (
          <button
            aria-label="Hasta seçimini temizle"
            className="absolute right-1.5 top-1/2 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-[var(--muted)] hover:bg-[var(--canvas)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            onClick={clear}
            type="button"
          >
            <X aria-hidden="true" size={16} />
          </button>
        ) : null}
        {open ? (
          <div
            className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-md border border-[var(--line)] bg-white py-1 shadow-lg"
            id="patient-communication-patient-options"
            role="listbox"
          >
            {loading ? (
              <p className="px-3 py-2 text-sm font-normal text-[var(--muted)]" role="status">
                Hastalar aranıyor...
              </p>
            ) : failed ? (
              <p className="px-3 py-2 text-sm font-normal text-red-700" role="alert">
                Hasta araması yapılamadı. Lütfen tekrar deneyin.
              </p>
            ) : results.length ? (
              results.map((patient) => (
                <button
                  aria-selected={false}
                  className="block w-full px-3 py-2 text-left text-sm font-normal text-[var(--ink)] hover:bg-[var(--accent-soft)] focus:bg-[var(--accent-soft)] focus:outline-none"
                  key={patient.id}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => choose(patient)}
                  role="option"
                  type="button"
                >
                  {patient.label}
                </button>
              ))
            ) : (
              <p className="px-3 py-2 text-sm font-normal text-[var(--muted)]" role="status">
                Sonuç bulunamadı.
              </p>
            )}
          </div>
        ) : null}
      </div>
      <input name="patientId" type="hidden" value={selectedPatient?.id ?? ""} />
      <FieldError id={errorId} message={error} />
    </div>
  );
}

export function PatientCommunicationForm({
  mode,
  communicationId,
  initialValues,
  initialPatient = null,
  initialRelatedOptions,
  assignees,
  allowAssignment,
}: PatientCommunicationFormProps) {
  const [state, formAction, pending] = useActionState(
    mode === "create"
      ? createPatientCommunicationAction
      : updatePatientCommunicationAction,
    INITIAL_STATE,
  );
  const [clientErrors, setClientErrors] =
    useState<PatientCommunicationFieldErrors>({});
  const [selectedPatient, setSelectedPatient] = useState(initialPatient);
  const [relatedOptions, setRelatedOptions] = useState(
    initialRelatedOptions ?? {
      appointments: [],
      treatmentPlans: [],
      applications: [],
    },
  );
  const [relatedOptionsError, setRelatedOptionsError] = useState(false);
  const values = initialValues ?? EMPTY_VALUES;
  const errors = { ...state.fieldErrors, ...clientErrors };

  useEffect(() => {
    if (!selectedPatient) return;
    let active = true;
    void getPatientCommunicationRelatedOptions(selectedPatient.id)
      .then((options) => {
        if (!active) return;
        setRelatedOptions(options);
        setRelatedOptionsError(false);
      })
      .catch((error: unknown) => {
        console.error("İletişim kayıt seçenekleri yüklenemedi.", {
          errorCode:
            typeof error === "object" &&
            error !== null &&
            "code" in error &&
            typeof error.code === "string"
              ? error.code
              : "UNKNOWN",
        });
        if (active) {
          setRelatedOptions({
            appointments: [],
            treatmentPlans: [],
            applications: [],
          });
          setRelatedOptionsError(true);
        }
      });
    return () => {
      active = false;
    };
  }, [selectedPatient]);

  function validateOnClient(event: FormEvent<HTMLFormElement>) {
    const result = validatePatientCommunicationInput(
      patientCommunicationInputFromFormData(new FormData(event.currentTarget)),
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
      className="flex min-w-0 flex-col gap-6"
      onSubmit={validateOnClient}
    >
      {mode === "edit" && communicationId ? (
        <input name="communicationId" type="hidden" value={communicationId} />
      ) : null}
      <div className="grid min-w-0 gap-5 sm:grid-cols-2">
        <PatientCombobox
          error={errors.patientId}
          initialPatient={initialPatient}
          onSelect={(patient) => {
            setSelectedPatient(patient);
            setRelatedOptions({
              appointments: [],
              treatmentPlans: [],
              applications: [],
            });
            setRelatedOptionsError(false);
          }}
        />
        <Field htmlFor="type" label="İletişim Türü">
          <select
            aria-describedby={errors.type ? "type-error" : undefined}
            aria-invalid={Boolean(errors.type)}
            className={inputClass}
            defaultValue={values.type}
            id="type"
            name="type"
          >
            {Object.entries(PATIENT_COMMUNICATION_TYPE_LABELS).map(
              ([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ),
            )}
          </select>
          <FieldError id="type-error" message={errors.type} />
        </Field>
        <Field htmlFor="contactedAt" label="İletişim Tarihi ve Saati">
          <input
            aria-describedby={errors.contactedAt ? "contactedAt-error" : undefined}
            aria-invalid={Boolean(errors.contactedAt)}
            className={inputClass}
            defaultValue={values.contactedAt}
            id="contactedAt"
            name="contactedAt"
            type="datetime-local"
          />
          <FieldError id="contactedAt-error" message={errors.contactedAt} />
        </Field>
        <Field htmlFor="followUpAt" label="Geri Dönüş Tarihi ve Saati">
          <input
            aria-describedby={errors.followUpAt ? "followUpAt-error" : undefined}
            aria-invalid={Boolean(errors.followUpAt)}
            className={inputClass}
            defaultValue={values.followUpAt}
            id="followUpAt"
            name="followUpAt"
            type="datetime-local"
          />
          <FieldError id="followUpAt-error" message={errors.followUpAt} />
        </Field>
        <Field htmlFor="followUpStatus" label="Takip Durumu">
          <select
            aria-describedby={
              errors.followUpStatus ? "followUpStatus-error" : undefined
            }
            aria-invalid={Boolean(errors.followUpStatus)}
            className={inputClass}
            defaultValue={values.followUpStatus}
            id="followUpStatus"
            name="followUpStatus"
          >
            {Object.entries(PATIENT_FOLLOW_UP_STATUS_LABELS).map(
              ([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ),
            )}
          </select>
          <FieldError id="followUpStatus-error" message={errors.followUpStatus} />
        </Field>
        {allowAssignment ? (
          <Field htmlFor="assignedToUserId" label="Takip Sorumlusu">
            <select
              aria-describedby={
                errors.assignedToUserId ? "assignedToUserId-error" : undefined
              }
              aria-invalid={Boolean(errors.assignedToUserId)}
              className={inputClass}
              defaultValue={values.assignedToUserId}
              id="assignedToUserId"
              name="assignedToUserId"
            >
              <option value="">Atanmamış</option>
              {assignees.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.label}
                </option>
              ))}
            </select>
            <FieldError
              id="assignedToUserId-error"
              message={errors.assignedToUserId}
            />
          </Field>
        ) : mode === "edit" ? (
          <input
            name="assignedToUserId"
            type="hidden"
            value={values.assignedToUserId}
          />
        ) : null}
        <Field htmlFor="appointmentId" label="İlişkili Randevu (isteğe bağlı)">
          <select
            aria-describedby={
              errors.appointmentId ? "appointmentId-error" : undefined
            }
            aria-invalid={Boolean(errors.appointmentId)}
            className={inputClass}
            defaultValue={values.appointmentId}
            id="appointmentId"
            key={selectedPatient?.id ?? "no-patient-appointment"}
            name="appointmentId"
          >
            <option value="">Randevu seçilmedi</option>
            {relatedOptions.appointments.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
          <FieldError id="appointmentId-error" message={errors.appointmentId} />
        </Field>
        <Field htmlFor="treatmentPlanId" label="İlişkili Tedavi Planı (isteğe bağlı)">
          <select
            aria-describedby={
              errors.treatmentPlanId ? "treatmentPlanId-error" : undefined
            }
            aria-invalid={Boolean(errors.treatmentPlanId)}
            className={inputClass}
            defaultValue={values.treatmentPlanId}
            id="treatmentPlanId"
            key={selectedPatient?.id ?? "no-patient-treatment-plan"}
            name="treatmentPlanId"
          >
            <option value="">Tedavi planı seçilmedi</option>
            {relatedOptions.treatmentPlans.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
          <FieldError id="treatmentPlanId-error" message={errors.treatmentPlanId} />
        </Field>
        <Field
          htmlFor="freeTreatmentApplicationId"
          label="İlişkili Ücretsiz Tedavi Başvurusu (isteğe bağlı)"
        >
          <select
            aria-describedby={
              errors.freeTreatmentApplicationId
                ? "freeTreatmentApplicationId-error"
                : undefined
            }
            aria-invalid={Boolean(errors.freeTreatmentApplicationId)}
            className={inputClass}
            defaultValue={values.freeTreatmentApplicationId}
            id="freeTreatmentApplicationId"
            key={selectedPatient?.id ?? "no-patient-application"}
            name="freeTreatmentApplicationId"
          >
            <option value="">Başvuru seçilmedi</option>
            {relatedOptions.applications.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
          <FieldError
            id="freeTreatmentApplicationId-error"
            message={errors.freeTreatmentApplicationId}
          />
        </Field>
      </div>
      {relatedOptionsError ? (
        <p className="text-sm text-red-700" role="alert">
          İlişkili kayıt seçenekleri yüklenemedi. İsterseniz bu alanları boş bırakıp
          tekrar deneyebilirsiniz.
        </p>
      ) : null}
      <Field htmlFor="summary" label="Görüşme Sonucu / Kısa Not">
        <textarea
          aria-describedby={errors.summary ? "summary-error" : undefined}
          aria-invalid={Boolean(errors.summary)}
          className={`${inputClass} min-h-28 resize-y`}
          defaultValue={values.summary}
          id="summary"
          maxLength={1000}
          name="summary"
          placeholder="Yalnızca gerekli, kısa ve operasyonel bilgileri yazın."
          rows={4}
        />
        <FieldError id="summary-error" message={errors.summary} />
      </Field>
      {state.message ? (
        <p
          className={`text-sm ${
            state.messageType === "success" ? "text-[#245b50]" : "text-red-700"
          }`}
          role={state.messageType === "success" ? "status" : "alert"}
        >
          {state.message}
        </p>
      ) : null}
      <div className="flex flex-col-reverse gap-3 border-t border-[var(--line)] pt-5 sm:flex-row sm:justify-end">
        <Link
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-[var(--line)] px-4 text-sm font-medium text-[var(--ink)] hover:bg-[var(--canvas)]"
          href="/patient-communications"
        >
          <ArrowLeft aria-hidden="true" size={16} />
          Listeye dön
        </Link>
        <button
          className="inline-flex min-h-11 items-center justify-center rounded-md bg-[var(--accent-strong)] px-5 text-sm font-semibold text-white hover:bg-[#19483f] disabled:cursor-wait disabled:opacity-60"
          disabled={pending}
          type="submit"
        >
          {pending
            ? "Kaydediliyor..."
            : mode === "create"
              ? "İletişim Kaydı Oluştur"
              : "Değişiklikleri Kaydet"}
        </button>
      </div>
    </form>
  );
}
