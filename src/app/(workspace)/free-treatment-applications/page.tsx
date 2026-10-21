import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { Prisma, Role } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/auth/authorization";
import { freeTreatmentApplicationWhereForUser } from "@/lib/free-treatment-applications/access";
import { formatApplicationDate, FREE_TREATMENT_APPLICATION_STATUS_LABELS } from "@/lib/free-treatment-applications/presentation";
import {
  FREE_TREATMENT_APPLICATION_ID_PATTERN,
  parseFreeTreatmentApplicationStatus,
} from "@/lib/validations/free-treatment-application";

const PAGE_SIZE = 25;
type SearchValue = string | string[] | undefined;

function getValue(value: SearchValue): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function getPrismaErrorCode(error: unknown): string | null {
  return typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
    ? error.code
    : null;
}

function pageHref(query: string, status: string, cursor: string): string {
  const search = new URLSearchParams();
  if (query) search.set("q", query);
  if (status) search.set("status", status);
  search.set("cursor", cursor);
  return `/free-treatment-applications?${search.toString()}`;
}

export default async function FreeTreatmentApplicationsPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: SearchValue;
    status?: SearchValue;
    cursor?: SearchValue;
  }>;
}) {
  const user = await requireRoles(Role.ADMIN, Role.STAFF, Role.DOCTOR);
  const params = await searchParams;
  const query = getValue(params.q).trim().slice(0, 120);
  const requestedStatus = getValue(params.status);
  const status = parseFreeTreatmentApplicationStatus(requestedStatus);
  const requestedCursor = getValue(params.cursor);
  const baseWhere = await freeTreatmentApplicationWhereForUser(user);
  const where: Prisma.FreeTreatmentApplicationWhereInput = {
    AND: [
      baseWhere,
      ...(query
        ? [{
            OR: [
              { firstName: { contains: query, mode: "insensitive" as const } },
              { lastName: { contains: query, mode: "insensitive" as const } },
              { phone: { contains: query } },
              { email: { contains: query, mode: "insensitive" as const } },
            ],
          }]
        : []),
      ...(status ? [{ status }] : []),
    ],
  };

  let applications: {
    id: string;
    firstName: string;
    lastName: string;
    phone: string;
    email: string | null;
    applicationDate: Date;
    status: keyof typeof FREE_TREATMENT_APPLICATION_STATUS_LABELS;
    assignedTo: { name: string } | null;
    patient: { id: string; firstName: string; lastName: string } | null;
  }[] = [];
  let hasMore = false;
  let loadError = false;
  let missingApplicationTable = false;

  try {
    const validCursor = FREE_TREATMENT_APPLICATION_ID_PATTERN.test(requestedCursor)
      ? await prisma.freeTreatmentApplication.findFirst({
          where: { AND: [{ id: requestedCursor }, baseWhere] },
          select: { id: true },
        })
      : null;
    const results = await prisma.freeTreatmentApplication.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: PAGE_SIZE + 1,
      ...(validCursor ? { cursor: { id: validCursor.id }, skip: 1 } : {}),
      select: {
        id: true,
        firstName: true,
        lastName: true,
        phone: true,
        email: true,
        applicationDate: true,
        status: true,
        assignedTo: { select: { name: true } },
        patient: { select: { id: true, firstName: true, lastName: true } },
      },
    });
    hasMore = results.length > PAGE_SIZE;
    applications = results.slice(0, PAGE_SIZE);
  } catch (error) {
    const errorCode = getPrismaErrorCode(error);
    missingApplicationTable = errorCode === "P2021";
    console.error("Ücretsiz Tedavi Planı Başvuruları yüklenemedi.", {
      errorCode: errorCode ?? "UNKNOWN",
    });
    loadError = true;
  }

  const nextCursor = hasMore ? applications.at(-1)?.id : undefined;

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-6">
      <header className="flex flex-col gap-4 border-b border-[var(--line)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
            İşlemler
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-[var(--ink)]">
            Ücretsiz Tedavi Planı Başvuruları
          </h1>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Başvuruları inceleyin, sorumlu atayın ve değerlendirme sürecini takip edin.
          </p>
        </div>
        {user.role !== Role.DOCTOR ? (
          <Link
            className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-md bg-[var(--accent-strong)] px-4 text-sm font-semibold text-white outline-none hover:bg-[#19483f] focus-visible:ring-2 focus-visible:ring-[var(--accent)] sm:self-auto"
            href="/free-treatment-applications/new"
          >
            <Plus aria-hidden="true" size={17} />
            Yeni başvuru
          </Link>
        ) : null}
      </header>

      <form
        action="/free-treatment-applications"
        className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_15rem_auto_auto]"
        method="get"
        role="search"
      >
        <label className="relative block min-w-0">
          <span className="sr-only">Başvuru ara</span>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]"
            size={17}
          />
          <input
            className="min-h-11 w-full rounded-md border border-[var(--line)] bg-white pl-10 pr-3 text-sm text-[var(--ink)] outline-none placeholder:text-[#83928d] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/15"
            defaultValue={query}
            maxLength={120}
            name="q"
            placeholder="Ad, soyad, telefon veya e-posta..."
            type="search"
          />
        </label>
        <label>
          <span className="sr-only">Duruma göre filtrele</span>
          <select
            className="min-h-11 w-full rounded-md border border-[var(--line)] bg-white px-3 text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/15"
            defaultValue={status ?? ""}
            name="status"
          >
            <option value="">Tüm durumlar</option>
            {Object.entries(FREE_TREATMENT_APPLICATION_STATUS_LABELS).map(
              ([value, label]) => <option key={value} value={value}>{label}</option>,
            )}
          </select>
        </label>
        <button
          className="inline-flex min-h-11 items-center justify-center rounded-md border border-[var(--line)] bg-white px-4 text-sm font-medium text-[var(--ink)] outline-none hover:bg-[var(--canvas)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          type="submit"
        >
          Ara
        </button>
        {query || status ? (
          <Link
            className="inline-flex min-h-11 items-center justify-center rounded-md px-3 text-sm font-medium text-[var(--muted)] outline-none hover:bg-white focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            href="/free-treatment-applications"
          >
            Temizle
          </Link>
        ) : null}
      </form>

      {loadError ? (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-4 text-sm text-red-800" role="alert">
          <p>
            Ücretsiz Tedavi Planı Başvuruları yüklenirken bir hata oluştu.
            Lütfen daha sonra tekrar deneyin.
          </p>
          {missingApplicationTable && process.env.NODE_ENV !== "production" ? (
            <p className="mt-2">
              Başvuru tablosu veritabanında bulunamadı.{" "}
              <code>20261019124652_free_treatment_applications</code> migration&apos;ının
              uygulama ortamının kullandığı veritabanında uygulandığını doğrulayın.
            </p>
          ) : null}
        </div>
      ) : applications.length === 0 ? (
        <section className="flex min-h-64 flex-col items-center justify-center rounded-md border border-dashed border-[#c7d7d2] bg-white/70 px-6 py-10 text-center">
          <h2 className="text-base font-semibold text-[var(--ink)]">
            {query || status ? "Filtrelerle eşleşen başvuru bulunamadı." : "Henüz başvuru bulunmuyor."}
          </h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            {query || status ? "Arama veya durum filtresini değiştirebilirsiniz." : "İlk başvuruyu oluşturarak başlayın."}
          </p>
          {!query && !status && user.role !== Role.DOCTOR ? (
            <Link
              className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-md bg-[var(--accent-strong)] px-4 text-sm font-semibold text-white outline-none hover:bg-[#19483f] focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              href="/free-treatment-applications/new"
            >
              <Plus aria-hidden="true" size={16} />
              Yeni başvuru
            </Link>
          ) : null}
        </section>
      ) : (
        <>
          <div className="overflow-hidden rounded-md border border-[var(--line)] bg-white">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] border-collapse text-left text-sm">
                <caption className="sr-only">Ücretsiz tedavi planı başvuruları</caption>
                <thead className="bg-[#f6f8f7] text-xs font-semibold text-[var(--muted)]">
                  <tr>
                    <th className="px-4 py-3.5" scope="col">Başvuran</th>
                    <th className="px-4 py-3.5" scope="col">İletişim</th>
                    <th className="px-4 py-3.5" scope="col">Başvuru tarihi</th>
                    <th className="px-4 py-3.5" scope="col">Durum</th>
                    <th className="px-4 py-3.5" scope="col">Sorumlu</th>
                    <th className="px-4 py-3.5" scope="col">Hasta kaydı</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {applications.map((application) => (
                    <tr className="hover:bg-[#fbfcfb]" key={application.id}>
                      <th className="px-4 py-4 font-medium text-[var(--ink)]" scope="row">
                        <Link
                          className="rounded-sm outline-none hover:text-[var(--accent-strong)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                          href={`/free-treatment-applications/${application.id}`}
                        >
                          {application.firstName} {application.lastName}
                        </Link>
                      </th>
                      <td className="px-4 py-4 text-[var(--muted)]">
                        <span className="block">{application.phone}</span>
                        {application.email ? <span className="block">{application.email}</span> : null}
                      </td>
                      <td className="px-4 py-4 text-[var(--muted)]">
                        {formatApplicationDate(application.applicationDate)}
                      </td>
                      <td className="px-4 py-4">
                        <span className="inline-flex rounded-full bg-[#e8f3ed] px-2.5 py-1 text-xs font-medium text-[#28634f]">
                          {FREE_TREATMENT_APPLICATION_STATUS_LABELS[application.status]}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-[var(--muted)]">
                        {application.assignedTo?.name ?? "Atanmamış"}
                      </td>
                      <td className="px-4 py-4">
                        {application.patient ? (
                          <Link
                            className="rounded-sm text-[var(--accent-strong)] outline-none hover:underline focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                            href={`/patients/${application.patient.id}`}
                          >
                            {application.patient.firstName} {application.patient.lastName}
                          </Link>
                        ) : <span className="text-[var(--muted)]">Bağlı değil</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          {nextCursor ? (
            <div className="flex justify-center">
              <Link
                className="inline-flex min-h-11 items-center justify-center rounded-md border border-[var(--line)] bg-white px-4 text-sm font-medium text-[var(--ink)] outline-none hover:bg-[var(--canvas)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                href={pageHref(query, status ?? "", nextCursor)}
              >
                Daha fazla yükle
              </Link>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
