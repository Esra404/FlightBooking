import Link from "next/link";
import { ArrowLeft, Search } from "lucide-react";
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
const OPEN_STATUSES = ["PENDING", "WAITING_FOR_RESPONSE"] as const;
type SearchValue = string | string[] | undefined;

function valueOf(value: SearchValue): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function formatDate(value: Date): string {
  return new Intl.DateTimeFormat("tr-TR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Istanbul",
  }).format(value);
}

function pageHref(query: string, period: string, cursor: string) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (period) params.set("period", period);
  if (cursor) params.set("cursor", cursor);
  return `/patient-follow-ups?${params.toString()}`;
}

export default async function PatientFollowUpsPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: SearchValue;
    period?: SearchValue;
    cursor?: SearchValue;
  }>;
}) {
  const user = await requireRoles(Role.ADMIN, Role.STAFF, Role.DOCTOR);
  const params = await searchParams;
  const query = valueOf(params.q).trim().slice(0, 120);
  const requestedPeriod = valueOf(params.period);
  const period =
    requestedPeriod === "overdue" || requestedPeriod === "upcoming"
      ? requestedPeriod
      : "all";
  const requestedCursor = valueOf(params.cursor);
  const now = new Date();
  const upcomingEnd = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const doctorId =
    user.role === Role.DOCTOR ? await getActiveDoctorId(user.id) : null;
  const followUpWhere: Prisma.PatientCommunicationWhereInput = {
    followUpStatus: { in: [...OPEN_STATUSES] },
    followUpAt:
      period === "overdue"
        ? { lt: now }
        : period === "upcoming"
          ? { gte: now, lt: upcomingEnd }
          : { not: null },
  };
  const where: Prisma.PatientCommunicationWhereInput = {
    AND: [
      patientCommunicationWhereForUser(user),
      followUpWhere,
      ...(query
        ? [
            {
              patient: { is: patientSearchWhere(query) },
            },
          ]
        : []),
    ],
  };

  let records: {
    id: string;
    type: keyof typeof PATIENT_COMMUNICATION_TYPE_LABELS;
    summary: string | null;
    followUpAt: Date;
    followUpStatus: keyof typeof PATIENT_FOLLOW_UP_STATUS_LABELS;
    createdByUserId: string;
    patient: { id: string; firstName: string; lastName: string; doctorId: string | null };
    assignedTo: { name: string } | null;
  }[] = [];
  let hasMore = false;
  let loadError = false;
  try {
    const validCursor = PATIENT_COMMUNICATION_ID_PATTERN.test(requestedCursor)
      ? await prisma.patientCommunication.findFirst({
          where: { AND: [{ id: requestedCursor }, where] },
          select: { id: true },
        })
      : null;
    const found = await prisma.patientCommunication.findMany({
      where,
      orderBy: [{ followUpAt: "asc" }, { id: "asc" }],
      take: PAGE_SIZE + 1,
      ...(validCursor ? { cursor: { id: validCursor.id }, skip: 1 } : {}),
      select: {
        id: true,
        type: true,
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
    hasMore = found.length > PAGE_SIZE;
    records = found.slice(0, PAGE_SIZE).filter(
      (record): record is typeof record & { followUpAt: Date } =>
        record.followUpAt !== null,
    );
  } catch (error) {
    const errorCode =
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      typeof error.code === "string"
        ? error.code
        : "UNKNOWN";
    console.error("Hasta takip kayıtları yüklenemedi.", { errorCode });
    loadError = true;
  }
  const nextCursor = hasMore ? records.at(-1)?.id ?? "" : "";

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-6">
      <header className="flex flex-col gap-4 border-b border-[var(--line)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link
            className="mb-3 inline-flex min-h-9 items-center gap-2 rounded-sm text-sm font-medium text-[var(--muted)] hover:text-[var(--accent-strong)]"
            href="/patient-communications"
          >
            <ArrowLeft aria-hidden="true" size={16} />
            İletişim geçmişine dön
          </Link>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
            İşlemler
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-[var(--ink)]">
            Yaklaşan ve Geciken Takipler
          </h1>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Geri dönüş bekleyen kayıtları sorumlu ve tarihe göre izleyin.
          </p>
        </div>
        <Link
          className="inline-flex min-h-11 items-center justify-center rounded-md bg-[var(--accent-strong)] px-4 text-sm font-semibold text-white hover:bg-[#19483f]"
          href="/patient-communications/new"
        >
          Yeni takip oluştur
        </Link>
      </header>

      <form
        action="/patient-follow-ups"
        className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_14rem_auto]"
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
            className="min-h-11 w-full rounded-md border border-[var(--line)] bg-white pl-10 pr-3 text-sm text-[var(--ink)]"
            defaultValue={query}
            maxLength={120}
            name="q"
            placeholder="Hasta adı, soyadı veya telefon..."
            type="search"
          />
        </label>
        <label>
          <span className="sr-only">Takip zaman aralığı</span>
          <select
            className="min-h-11 w-full rounded-md border border-[var(--line)] bg-white px-3 text-sm text-[var(--ink)]"
            defaultValue={period}
            name="period"
          >
            <option value="all">Tüm açık takipler</option>
            <option value="overdue">Gecikenler</option>
            <option value="upcoming">Önümüzdeki 7 gün</option>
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
          Takip kayıtları yüklenemedi. Lütfen daha sonra tekrar deneyin.
        </p>
      ) : records.length === 0 ? (
        <div className="rounded-md border border-dashed border-[#c7d7d2] bg-white px-6 py-12 text-center">
          <h2 className="text-base font-semibold text-[var(--ink)]">
            Açık takip bulunamadı
          </h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Seçilen aralıkta geri dönüş bekleyen kayıt yok.
          </p>
        </div>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {records.map((record) => {
            const overdue = record.followUpAt < now;
            const canOpenPatient =
              user.role !== Role.DOCTOR ||
              (doctorId !== null && record.patient.doctorId === doctorId);
            return (
              <li
                className="min-w-0 rounded-md border border-[var(--line)] bg-white p-4 sm:p-5"
                key={record.id}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-[var(--ink)]">
                      {canOpenPatient ? (
                        <Link
                          className="text-[var(--accent-strong)] hover:underline"
                          href={`/patients/${record.patient.id}`}
                        >
                          {record.patient.firstName} {record.patient.lastName}
                        </Link>
                      ) : (
                        `${record.patient.firstName} ${record.patient.lastName}`
                      )}
                    </h2>
                    <p className="mt-1 text-xs text-[var(--muted)]">
                      {PATIENT_COMMUNICATION_TYPE_LABELS[record.type]} ·{" "}
                      {PATIENT_FOLLOW_UP_STATUS_LABELS[record.followUpStatus]}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                      overdue
                        ? "bg-[#f9eceb] text-[#9b4842]"
                        : "bg-[#f3f0e7] text-[#80611e]"
                    }`}
                  >
                    {overdue ? "Gecikti" : "Yaklaşıyor"}
                  </span>
                </div>
                <p className="mt-3 text-sm font-medium text-[var(--ink)]">
                  {formatDate(record.followUpAt)}
                  {" · "}
                  {record.assignedTo?.name ?? "Sorumlu atanmamış"}
                </p>
                <p className="mt-2 whitespace-pre-wrap break-words text-sm text-[var(--muted)]">
                  {record.summary ?? "Planlı iletişim"}
                </p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <Link
                    className="text-sm font-medium text-[var(--accent-strong)] hover:underline"
                    href={`/patient-communications#${record.id}`}
                  >
                    İletişim kaydını gör
                  </Link>
                  {(user.role !== Role.DOCTOR ||
                    record.createdByUserId === user.id &&
                      canOpenPatient) ? (
                    <Link
                      className="text-sm font-medium text-[var(--accent-strong)] hover:underline"
                      href={`/patient-communications/${record.id}/edit`}
                    >
                      Düzenle
                    </Link>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {nextCursor ? (
        <nav aria-label="Takip sayfaları" className="flex justify-end">
          <Link
            className="inline-flex min-h-10 items-center rounded-md border border-[var(--line)] bg-white px-4 text-sm font-medium text-[var(--ink)] hover:bg-[var(--canvas)]"
            href={pageHref(query, period, nextCursor)}
          >
            Daha fazla takip
          </Link>
        </nav>
      ) : null}
    </div>
  );
}
