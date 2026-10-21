"use client";

import { Search, X } from "lucide-react";
import Link from "next/link";
import {
  useActionState,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import {
  TravelSupportStatus,
  TravelSupportTaskStatus,
} from "@/generated/prisma/enums";
import {
  TRAVEL_SUPPORT_STATUS_LABELS,
  TRAVEL_SUPPORT_TASK_STATUS_LABELS,
} from "@/lib/travel-support/presentation";
import {
  createTravelSupportAction,
  getTravelSupportRelatedOptions,
  searchTravelSupportPatients,
  updateTravelSupportAction,
} from "@/server/actions/travel-support";
import {
  travelSupportInputFromFormData,
  validateTravelSupportInput,
  type TravelSupportActionState,
  type TravelSupportFieldErrors,
  type TravelSupportFormInput,
} from "@/lib/validations/travel-support";

type Option = { id: string; label: string };
type AssigneeOption = Option & { roleLabel: string };

type TravelSupportFormProps = {
  mode: "create" | "edit";
  travelSupportId?: string;
  initialValues?: TravelSupportFormInput;
  initialPatient?: Option | null;
  initialAppointment?: Option | null;
  initialTreatmentPlan?: Option | null;
  assignees: AssigneeOption[];
};

const emptyValues: TravelSupportFormInput = {
  patientId: "",
  appointmentId: "",
  treatmentPlanId: "",
  assignedToUserId: "",
  travelStartDate: "",
  travelEndDate: "",
  originCountry: "",
  originCity: "",
  preferredLanguage: "",
  status: TravelSupportStatus.PLANNING,
  transferStatus: TravelSupportTaskStatus.NOT_REQUIRED,
  arrivalTransferInfo: "",
  departureTransferInfo: "",
  accommodationStatus: TravelSupportTaskStatus.NOT_REQUIRED,
  accommodationNotes: "",
  organizationNotes: "",
};

const initialState: TravelSupportActionState = {};
const inputClass =
  "min-h-11 w-full min-w-0 max-w-full rounded-md border border-[var(--line)] bg-white px-3 py-2.5 text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/15";

function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p className="min-w-0 break-words text-sm font-normal text-red-700" id={id} role="alert">
      {message}
    </p>
  ) : null;
}

function TextField({
  errors,
  id,
  label,
  maxLength,
  name,
  type = "text",
  value,
}: {
  errors: TravelSupportFieldErrors;
  id: keyof TravelSupportFormInput;
  label: string;
  maxLength?: number;
  name: keyof TravelSupportFormInput;
  type?: string;
  value: string;
}) {
  const error = errors[id];
  const errorId = `${id}-error`;
  return (
    <label className="flex min-w-0 flex-col gap-2 text-sm font-medium text-[var(--ink)]" htmlFor={id}>
      {label}
      <input
        aria-describedby={error ? errorId : undefined}
        aria-invalid={Boolean(error)}
        className={inputClass}
        defaultValue={value}
        id={id}
        maxLength={maxLength}
        name={name}
        type={type}
      />
      <FieldError id={errorId} message={error} />
    </label>
  );
}

function TextAreaField({
  errors,
  id,
  label,
  maxLength,
  rows,
  value,
}: {
  errors: TravelSupportFieldErrors;
  id: keyof TravelSupportFormInput;
  label: string;
  maxLength: number;
  rows: number;
  value: string;
}) {
  const error = errors[id];
  const errorId = `${id}-error`;
  return (
    <label className="flex min-w-0 flex-col gap-2 text-sm font-medium text-[var(--ink)] sm:col-span-2" htmlFor={id}>
      {label}
      <textarea
        aria-describedby={error ? errorId : undefined}
        aria-invalid={Boolean(error)}
        className={`${inputClass} block min-h-24 resize-y`}
        defaultValue={value}
        id={id}
        maxLength={maxLength}
        name={id}
        rows={rows}
      />
      <FieldError id={errorId} message={error} />
    </label>
  );
}

function SelectField({
  error,
  id,
  label,
  name = id,
  onChange,
  options,
  value,
}: {
  error?: string;
  id: string;
  label: string;
  name?: string;
  onChange?: (value: string) => void;
  options: Option[];
  value: string;
}) {
  const errorId = `${id}-error`;
  return (
    <label className="flex min-w-0 flex-col gap-2 text-sm font-medium text-[var(--ink)]" htmlFor={id}>
      {label}
      <select
        aria-describedby={error ? errorId : undefined}
        aria-invalid={Boolean(error)}
        className={inputClass}
        {...(onChange
          ? {
              onChange: (event: ChangeEvent<HTMLSelectElement>) =>
                onChange(event.target.value),
              value,
            }
          : { defaultValue: value })}
        id={id}
        name={name}
      >
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
      <FieldError id={errorId} message={error} />
    </label>
  );
}

export function TravelSupportForm({
  mode,
  travelSupportId,
  initialValues,
  initialPatient = null,
  initialAppointment = null,
  initialTreatmentPlan = null,
  assignees,
}: TravelSupportFormProps) {
  const [state, formAction, pending] = useActionState(
    mode === "create" ? createTravelSupportAction : updateTravelSupportAction,
    initialState,
  );
  const [clientErrors, setClientErrors] =
    useState<TravelSupportFieldErrors>({});
  const [selectedPatient, setSelectedPatient] = useState(initialPatient);
  const [appointmentOptions, setAppointmentOptions] = useState<Option[]>(
    initialAppointment ? [initialAppointment] : [],
  );
  const [treatmentPlanOptions, setTreatmentPlanOptions] = useState<Option[]>(
    initialTreatmentPlan ? [initialTreatmentPlan] : [],
  );
  const [relatedOptionsError, setRelatedOptionsError] = useState(false);
  const values = initialValues ?? emptyValues;
  const [appointmentId, setAppointmentId] = useState(
    initialValues?.appointmentId ?? "",
  );
  const [treatmentPlanId, setTreatmentPlanId] = useState(
    initialValues?.treatmentPlanId ?? "",
  );
  const errors = { ...state.fieldErrors, ...clientErrors };

  useEffect(() => {
    if (!selectedPatient) return;

    let active = true;
    void getTravelSupportRelatedOptions(selectedPatient.id)
      .then((options) => {
        if (!active) return;
        setAppointmentOptions([
          ...options.appointments,
          ...(initialAppointment &&
          selectedPatient.id === initialPatient?.id &&
          !options.appointments.some((option) => option.id === initialAppointment.id)
            ? [initialAppointment]
            : []),
        ]);
        setTreatmentPlanOptions([
          ...options.treatmentPlans,
          ...(initialTreatmentPlan &&
          selectedPatient.id === initialPatient?.id &&
          !options.treatmentPlans.some((option) => option.id === initialTreatmentPlan.id)
            ? [initialTreatmentPlan]
            : []),
        ]);
        setRelatedOptionsError(false);
      })
      .catch((error: unknown) => {
        console.error("Seyahat destek bağlantıları yüklenemedi.", {
          errorCode:
            typeof error === "object" &&
            error !== null &&
            "code" in error &&
            typeof error.code === "string"
              ? error.code
              : "UNKNOWN",
        });
        if (active) {
          setAppointmentOptions(initialAppointment ? [initialAppointment] : []);
          setTreatmentPlanOptions(initialTreatmentPlan ? [initialTreatmentPlan] : []);
          setRelatedOptionsError(true);
        }
      });

    return () => {
      active = false;
    };
  }, [
    selectedPatient,
    initialPatient,
    initialAppointment,
    initialTreatmentPlan,
  ]);

  function validateOnClient(event: FormEvent<HTMLFormElement>) {
    const result = validateTravelSupportInput(
      travelSupportInputFromFormData(new FormData(event.currentTarget)),
    );
    if (!result.success) {
      event.preventDefault();
      setClientErrors(result.errors);
      return;
    }
    setClientErrors({});
  }

  const taskStatusOptions = Object.values(TravelSupportTaskStatus).map((status) => ({
    id: status,
    label: TRAVEL_SUPPORT_TASK_STATUS_LABELS[status],
  }));
  const statusOptions = Object.values(TravelSupportStatus).map((status) => ({
    id: status,
    label: TRAVEL_SUPPORT_STATUS_LABELS[status],
  }));

  return (
    <form action={formAction} className="flex min-w-0 flex-col gap-6" onSubmit={validateOnClient}>
      {mode === "edit" && travelSupportId ? (
        <input name="travelSupportId" type="hidden" value={travelSupportId} />
      ) : null}
      <div className="grid min-w-0 gap-5 sm:grid-cols-2">
        <PatientCombobox
          error={errors.patientId}
          initialPatient={initialPatient}
          onSelect={(patient) => {
            setSelectedPatient(patient);
            setAppointmentId("");
            setTreatmentPlanId("");
            setAppointmentOptions([]);
            setTreatmentPlanOptions([]);
            setRelatedOptionsError(false);
          }}
        />
        <label className="flex min-w-0 flex-col gap-2 text-sm font-medium text-[var(--ink)]" htmlFor="assignedToUserId">
          Sorumlu Personel
          <select
            aria-describedby={errors.assignedToUserId ? "assignedToUserId-error" : undefined}
            aria-invalid={Boolean(errors.assignedToUserId)}
            className={inputClass}
            defaultValue={values.assignedToUserId}
            id="assignedToUserId"
            name="assignedToUserId"
          >
            <option value="">Atanmamış</option>
            {assignees.map((assignee) => (
              <option key={assignee.id} value={assignee.id}>
                {assignee.label} · {assignee.roleLabel}
              </option>
            ))}
          </select>
          <FieldError id="assignedToUserId-error" message={errors.assignedToUserId} />
        </label>
        <SelectField
          error={errors.appointmentId}
          id="appointmentId"
          label="İlişkili Randevu (isteğe bağlı)"
          onChange={setAppointmentId}
          options={[
            { id: "", label: "Randevu seçilmedi" },
            ...appointmentOptions,
          ]}
          value={appointmentId}
        />
        <SelectField
          error={errors.treatmentPlanId}
          id="treatmentPlanId"
          label="İlişkili Tedavi Planı (isteğe bağlı)"
          onChange={setTreatmentPlanId}
          options={[
            { id: "", label: "Tedavi planı seçilmedi" },
            ...treatmentPlanOptions,
          ]}
          value={treatmentPlanId}
        />
        {relatedOptionsError ? (
          <p className="text-sm text-red-700 sm:col-span-2" role="alert">
            Randevu ve tedavi planı seçenekleri yüklenemedi. Sayfayı yenileyip tekrar deneyin.
          </p>
        ) : null}
        <TextField
          errors={errors}
          id="travelStartDate"
          label="Seyahat Başlangıç Tarihi"
          name="travelStartDate"
          type="date"
          value={values.travelStartDate}
        />
        <TextField
          errors={errors}
          id="travelEndDate"
          label="Seyahat Bitiş Tarihi"
          name="travelEndDate"
          type="date"
          value={values.travelEndDate}
        />
        <TextField
          errors={errors}
          id="originCountry"
          label="Çıkış Ülkesi"
          maxLength={100}
          name="originCountry"
          value={values.originCountry}
        />
        <TextField
          errors={errors}
          id="originCity"
          label="Çıkış Şehri"
          maxLength={100}
          name="originCity"
          value={values.originCity}
        />
        <TextField
          errors={errors}
          id="preferredLanguage"
          label="Tercih Edilen İletişim Dili"
          maxLength={80}
          name="preferredLanguage"
          value={values.preferredLanguage}
        />
        <SelectField
          error={errors.status}
          id="status"
          label="Genel Organizasyon Durumu"
          options={statusOptions}
          value={values.status}
        />
        <SelectField
          error={errors.transferStatus}
          id="transferStatus"
          label="Transfer Durumu"
          options={taskStatusOptions}
          value={values.transferStatus}
        />
        <SelectField
          error={errors.accommodationStatus}
          id="accommodationStatus"
          label="Konaklama Durumu"
          options={taskStatusOptions}
          value={values.accommodationStatus}
        />
        <TextAreaField
          errors={errors}
          id="arrivalTransferInfo"
          label="Geliş Transferi Bilgisi"
          maxLength={2000}
          rows={3}
          value={values.arrivalTransferInfo}
        />
        <TextAreaField
          errors={errors}
          id="departureTransferInfo"
          label="Dönüş Transferi Bilgisi"
          maxLength={2000}
          rows={3}
          value={values.departureTransferInfo}
        />
        <TextAreaField
          errors={errors}
          id="accommodationNotes"
          label="Konaklama Organizasyon Notları"
          maxLength={2000}
          rows={3}
          value={values.accommodationNotes}
        />
        <TextAreaField
          errors={errors}
          id="organizationNotes"
          label="Genel Organizasyon Notları"
          maxLength={5000}
          rows={4}
          value={values.organizationNotes}
        />
      </div>
      {state.message ? (
        <p
          className={`min-w-0 break-words rounded-md border px-4 py-3 text-sm ${
            state.messageType === "success"
              ? "border-[#c7ded6] bg-[#e9f4ef] text-[#245b50]"
              : "border-red-200 bg-red-50 text-red-800"
          }`}
          role={state.messageType === "success" ? "status" : "alert"}
        >
          {state.message}
        </p>
      ) : null}
      <div className="flex flex-col-reverse gap-3 border-t border-[var(--line)] pt-5 sm:flex-row sm:justify-end">
        <Link
          className="inline-flex min-h-11 items-center justify-center rounded-md border border-[var(--line)] bg-white px-4 text-sm font-medium text-[var(--ink)] outline-none hover:bg-[var(--canvas)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          href={
            mode === "edit" && travelSupportId
              ? `/travel-support/${travelSupportId}`
              : "/travel-support"
          }
        >
          İptal
        </Link>
        <button
          className="inline-flex min-h-11 items-center justify-center rounded-md bg-[var(--accent-strong)] px-5 text-sm font-semibold text-white outline-none hover:bg-[#19483f] focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:cursor-wait disabled:opacity-60"
          disabled={pending}
          type="submit"
        >
          {pending ? "Kaydediliyor..." : "Seyahat Desteğini Kaydet"}
        </button>
      </div>
    </form>
  );
}

function PatientCombobox({
  error,
  initialPatient,
  onSelect,
}: {
  error?: string;
  initialPatient: Option | null;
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
      setFailed(false);
      void searchTravelSupportPatients(term)
        .then((patients) => {
          if (active) setResults(patients);
        })
        .catch((error: unknown) => {
          console.error("Seyahat desteği hastaları aranamadı.", {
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

  function selectPatient(patient: Option) {
    setSelectedPatient(patient);
    setQuery(patient.label);
    setSearchTerm("");
    setResults([]);
    setOpen(false);
    onSelect(patient);
  }

  function clearSelection() {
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
          aria-controls="travel-support-patient-options"
          aria-describedby={error ? errorId : undefined}
          aria-expanded={open}
          aria-invalid={Boolean(error)}
          autoComplete="off"
          className={`${inputClass} min-w-0 pl-10 ${selectedPatient ? "pr-11" : ""}`}
          id="patientSearch"
          onBlur={() => window.setTimeout(() => setOpen(false), 120)}
          onChange={(event) => {
            const nextQuery = event.target.value;
            setSelectedPatient(null);
            setQuery(nextQuery);
            setSearchTerm(nextQuery);
            setOpen(Boolean(nextQuery.trim()));
            setResults([]);
            setLoading(Boolean(nextQuery.trim()));
            setFailed(false);
            onSelect(null);
          }}
          onFocus={() => {
            if (searchTerm.trim()) setOpen(true);
          }}
          placeholder="Hasta adı veya soyadı..."
          ref={inputRef}
          role="combobox"
          type="search"
          value={query}
        />
        {selectedPatient ? (
          <button
            aria-label="Hasta seçimini temizle"
            className="absolute right-1.5 top-1/2 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-[var(--muted)] hover:bg-[var(--canvas)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            onClick={clearSelection}
            type="button"
          >
            <X aria-hidden="true" size={16} />
          </button>
        ) : null}
        {open ? (
          <div
            className="absolute left-0 right-0 top-full z-50 mt-1 max-h-60 overflow-y-auto rounded-md border border-[var(--line)] bg-white py-1 shadow-lg"
            id="travel-support-patient-options"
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
                  className="block w-full break-words px-3 py-2 text-left text-sm font-normal text-[var(--ink)] hover:bg-[var(--accent-soft)] focus:bg-[var(--accent-soft)] focus:outline-none"
                  key={patient.id}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => selectPatient(patient)}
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
