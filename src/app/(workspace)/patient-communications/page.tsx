import Link from "next/link";
import { ArrowLeft, Plus, Search } from "lucide-react";
import { Prisma, Role } from "@/generated/prisma/client";
import { getActiveDoctorId } from "@/lib/auth/doctor-access";
import { requireRoles } from "@/lib/auth/authorization";
import { patientCommunicationWhereForUser } from "@/lib/patient-communications/access-scope";
import { prisma } from "@/lib/prisma";
import { patientSearchWhere } from "@/lib/search/patient-search";
import {
  PATIENT_COMMUNICATION_ID_PATTERN,
  PATIENT_COMMUNICATION_TYPE_LABELS,
  PATIENT_FOLLOW_UP_STATUS_LABELS,
} from "@/lib/validations/patient-communication";

const PAGE_SIZE = 25;
type SearchValue = string | string[] | undefined;
const TYPE_VALUES = ["PHONE", "IN_PERSON", "EMAIL", "OTHER"] as const;
const STATUS_VALUES = [
  "NOT_REQUIRED",
  "PENDING",
  "WAITING_FOR_RESPONSE",
  "COMPLETED",
  "CANCELLED",
] as const;

function valueOf(value: SearchValue): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function isOneOf<const T extends readonly string[]>(
  values: T,
  value: string,
): value is T[number] {
  return values.some((entry) => entry === value);
}

function listHref(query: string, type: string, status: string, cursor: string) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (type) params.set("type", type);
  if (status) params.set("status", status);
  if (cursor) params.set("cursor", cursor);
  return `/patient-communications?${params.toString()}`;
}

function formatDate(value: Date | null): string {
  if (!value) return "Planlanmadı";
  return new Intl.DateTimeFormat("tr-TR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Istanbul",
  }).format(value);
}

export default async function PatientCommunicationsPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: SearchValue;
    type?: SearchValue;
    status?: SearchValue;
    cursor?: SearchValue;
  }>;
}) {
  const user = await requireRoles(Role.ADMIN, Role.STAFF, Role.DOCTOR);
  const params = await searchParams;
  const query = valueOf(params.q).trim().slice(0, 120);
  const requestedType = valueOf(params.type);
  const type = isOneOf(TYPE_VALUES, requestedType) ? requestedType : "";
  const requestedStatus = valueOf(params.status);
  const status = isOneOf(STATUS_VALUES, requestedStatus) ? requestedStatus : "";
  const requestedCursor = valueOf(params.cursor);
  const baseWhere = patientCommunicationWhereForUser(user);
  const where: Prisma.PatientCommunicationWhereInput = {
    AND: [
      baseWhere,
      ...(query
        ? [
            {
              patient: { is: patientSearchWhere(query) },
            },
          ]
        : []),
      ...(type ? [{ type }] : []),
      ...(status ? [{ followUpStatus: status }] : []),
    ],
  };
  const doctorId =
    user.role === Role.DOCTOR ? await getActiveDoctorId(user.id) : null;

  let records: {
    id: string;
    type: keyof typeof PATIENT_COMMUNICATION_TYPE_LABELS;
    contactedAt: Date | null;
    summary: string | null;
    followUpAt: Date | null;
    followUpStatus: keyof typeof PATIENT_FOLLOW_UP_STATUS_LABELS;
    createdByUserId: string;
    patient: {
      id: string;
      firstName: string;
      lastName: string;
      doctorId: string | null;
    };
    assignedTo: { name: string } | null;
  }[] = [];
  let hasMore = false;
  let loadError = false;

  try {
    const validCursor = PATIENT_COMMUNICATION_ID_PATTERN.test(requestedCursor)
      ? await prisma.patientCommunication.findFirst({
          where: { AND: [{ id: requestedCursor }, baseWhere] },
          select: { id: true },
        })
      : null;
    const result = await prisma.patientCommunication.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: PAGE_SIZE + 1,
      ...(validCursor ? { cursor: { id: validCursor.id }, skip: 1 } : {}),
      select: {
        id: true,
        type: true,
        contactedAt: true,
        summary: true,
        followUpAt: true,
        followUpStatus: true,
        createdByUserId: true,
        patient: {
          select: { id: true, firstName: true, lastName: true, doctorId: true },
        },
        assignedTo: { select: { name: true } },
      },
    });
    hasMore = result.length > PAGE_SIZE;
    records = result.slice(0, PAGE_SIZE);
  } catch (error) {
    const errorCode =
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      typeof error.code === "string"
        ? error.code
        : "UNKNOWN";
    console.error("Hasta iletişim kayıtları yüklenemedi.", { errorCode });
    loadError = true;
  }
  const nextCursor = hasMore ? records.at(-1)?.id ?? "" : "";

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-6">
      <header className="flex flex-col gap-4 border-b border-[var(--line)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
            İşlemler
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-[var(--ink)]">
            Hasta İletişimi ve Takip
          </h1>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Görüşmeleri, sonuçları ve planlanan geri dönüşleri yönetin.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-[var(--line)] bg-white px-4 text-sm font-medium text-[var(--ink)] hover:bg-[var(--canvas)]"
            href="/patient-follow-ups"
          >
            <ArrowLeft aria-hidden="true" size={16} />
            Takip listesi
          </Link>
          <Link
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-[var(--accent-strong)] px-4 text-sm font-semibold text-white hover:bg-[#19483f]"
            href="/patient-communications/new"
          >
            <Plus aria-hidden="true" size={17} />
            Yeni iletişim kaydı
          </Link>
        </div>
      </header>

      <form
        action="/patient-communications"
        className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(12rem,0.6fr)_minmax(12rem,0.6fr)_auto]"
        method="get"
        role="search"
      >
        <label className="relative block min-w-0">
          <span className="sr-only">Hasta ara</span>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]"
            size={17}
          />
          <input
            className="min-h-11 w-full rounded-md border border-[var(--line)] bg-white pl-10 pr-3 text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/15"
            defaultValue={query}
            maxLength={120}
            name="q"
            placeholder="Hasta adı, soyadı veya telefon..."
            type="search"
          />
        </label>
        <label>
          <span className="sr-only">İletişim türü</span>
          <select
            className="min-h-11 w-full rounded-md border border-[var(--line)] bg-white px-3 text-sm text-[var(--ink)]"
            defaultValue={type}
            name="type"
          >
            <option value="">Tüm iletişim türleri</option>
            {Object.entries(PATIENT_COMMUNICATION_TYPE_LABELS).map(
              ([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ),
            )}
          </select>
        </label>
        <label>
          <span className="sr-only">Takip durumu</span>
          <select
            className="min-h-11 w-full rounded-md border border-[var(--line)] bg-white px-3 text-sm text-[var(--ink)]"
            defaultValue={status}
            name="status"
          >
            <option value="">Tüm takip durumları</option>
            {Object.entries(PATIENT_FOLLOW_UP_STATUS_LABELS).map(
              ([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ),
            )}
          </select>
        </label>
        <button
          className="min-h-11 rounded-md border border-[var(--line)] bg-white px-4 text-sm font-medium text-[var(--ink)] hover:bg-[var(--canvas)]"
          type="submit"
        >
          Filtrele
        </button>
      </form>

      {loadError ? (
        <p
          className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          role="alert"
        >
          İletişim kayıtları yüklenemedi. Lütfen daha sonra tekrar deneyin.
        </p>
      ) : records.length === 0 ? (
        <div className="rounded-md border border-dashed border-[#c7d7d2] bg-white px-6 py-12 text-center">
          <h2 className="text-base font-semibold text-[var(--ink)]">
            İletişim kaydı bulunamadı
          </h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Arama koşullarını değiştirebilir veya yeni bir kayıt oluşturabilirsiniz.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-md border border-[var(--line)] bg-white">
          <table className="w-full min-w-[850px] text-left text-sm">
            <thead className="border-b border-[var(--line)] text-xs text-[var(--muted)]">
              <tr>
                <th className="px-4 py-3 font-medium">Hasta</th>
                <th className="px-4 py-3 font-medium">İletişim</th>
                <th className="px-4 py-3 font-medium">Görüşme sonucu</th>
                <th className="px-4 py-3 font-medium">Geri dönüş</th>
                <th className="px-4 py-3 font-medium">Sorumlu / Durum</th>
                <th className="px-4 py-3 font-medium">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {records.map((record) => {
                const canOpenPatient =
                  user.role !== Role.DOCTOR ||
                  record.patient.doctorId === doctorId;
                const canEdit =
                  user.role !== Role.DOCTOR ||
                  (record.createdByUserId === user.id &&
                    record.patient.doctorId === doctorId);
                return (
                  <tr id={record.id} key={record.id}>
                    <td className="px-4 py-3 font-medium text-[var(--ink)]">
                      {canOpenPatient ? (
                        <Link
                          className="text-[var(--accent-strong)] underline-offset-4 hover:underline"
                          href={`/patients/${record.patient.id}`}
                        >
                          {record.patient.firstName} {record.patient.lastName}
                        </Link>
                      ) : (
                        <span>
                          {record.patient.firstName} {record.patient.lastName}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <p>{PATIENT_COMMUNICATION_TYPE_LABELS[record.type]}</p>
                      <p className="mt-1 text-xs text-[var(--muted)]">
                        {formatDate(record.contactedAt)}
                      </p>
                    </td>
                    <td className="max-w-sm whitespace-normal px-4 py-3 text-[var(--muted)]">
                      {record.summary ?? "Planlı iletişim"}
                    </td>
                    <td className="px-4 py-3">
                      <p>{formatDate(record.followUpAt)}</p>
                      <p className="mt-1 text-xs text-[var(--muted)]">
                        {PATIENT_FOLLOW_UP_STATUS_LABELS[record.followUpStatus]}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-[var(--muted)]">
                      {record.assignedTo?.name ?? "Atanmamış"}
                    </td>
                    <td className="px-4 py-3">
                      {canEdit ? (
                        <Link
                          className="font-medium text-[var(--accent-strong)] hover:underline"
                          href={`/patient-communications/${record.id}/edit`}
                        >
                          Düzenle
                        </Link>
                      ) : (
                        <span className="text-xs text-[var(--muted)]">Salt okunur</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {nextCursor ? (
        <nav aria-label="İletişim sayfaları" className="flex justify-end">
          <Link
            className="inline-flex min-h-10 items-center rounded-md border border-[var(--line)] bg-white px-4 text-sm font-medium text-[var(--ink)] hover:bg-[var(--canvas)]"
            href={listHref(query, type, status, nextCursor)}
          >
            Daha eski kayıtlar
          </Link>
        </nav>
      ) : null}
    </div>
  );
}
