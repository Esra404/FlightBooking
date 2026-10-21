import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { Prisma, Role } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/auth/authorization";
import { travelSupportWhereForCurrentUser } from "@/lib/travel-support/access";
import {
  formatTravelDate,
  TRAVEL_SUPPORT_STATUS_LABELS,
  TRAVEL_SUPPORT_TASK_STATUS_LABELS,
} from "@/lib/travel-support/presentation";
import {
  TRAVEL_SUPPORT_ID_PATTERN,
  parseTravelSupportStatus,
} from "@/lib/validations/travel-support";
import { patientSearchWhere } from "@/lib/search/patient-search";

const PAGE_SIZE = 25;
type SearchValue = string | string[] | undefined;

function getValue(value: SearchValue): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function pageHref(
  query: string,
  status: string,
  assigneeId: string,
  cursor: string,
): string {
  const search = new URLSearchParams();
  if (query) search.set("q", query);
  if (status) search.set("status", status);
  if (assigneeId) search.set("assigneeId", assigneeId);
  search.set("cursor", cursor);
  return `/travel-support?${search.toString()}`;
}

export default async function TravelSupportPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: SearchValue;
    status?: SearchValue;
    assigneeId?: SearchValue;
    cursor?: SearchValue;
  }>;
}) {
  const user = await requireRoles(Role.ADMIN, Role.STAFF, Role.DOCTOR);
  const params = await searchParams;
  const query = getValue(params.q).trim().slice(0, 120);
  const status = parseTravelSupportStatus(getValue(params.status));
  const requestedAssigneeId = getValue(params.assigneeId);
  const assigneeId = TRAVEL_SUPPORT_ID_PATTERN.test(requestedAssigneeId)
    ? requestedAssigneeId
    : "";
  const requestedCursor = getValue(params.cursor);
  const baseWhere = await travelSupportWhereForCurrentUser(user);
  const where: Prisma.PatientTravelSupportWhereInput = {
    AND: [
      baseWhere,
      ...(query
        ? [{ patient: { is: patientSearchWhere(query) } }]
        : []),
      ...(status ? [{ status }] : []),
      ...(assigneeId ? [{ assignedToUserId: assigneeId }] : []),
    ],
  };

  const assignees =
    user.role === Role.DOCTOR
      ? []
      : await prisma.user.findMany({
          where: {
            isActive: true,
            role: { in: [Role.ADMIN, Role.STAFF, Role.DOCTOR] },
            OR: [
              { role: { not: Role.DOCTOR } },
              { doctor: { is: { isActive: true } } },
            ],
          },
          select: { id: true, name: true },
          orderBy: { name: "asc" },
        });

  let records: {
    id: string;
    travelStartDate: Date | null;
    travelEndDate: Date | null;
    status: keyof typeof TRAVEL_SUPPORT_STATUS_LABELS;
    transferStatus: keyof typeof TRAVEL_SUPPORT_TASK_STATUS_LABELS;
    accommodationStatus: keyof typeof TRAVEL_SUPPORT_TASK_STATUS_LABELS;
    patient: { id: string; firstName: string; lastName: string };
    assignedTo: { name: string } | null;
  }[] = [];
  let hasMore = false;
  let loadError = false;

  try {
    const validCursor = TRAVEL_SUPPORT_ID_PATTERN.test(requestedCursor)
      ? await prisma.patientTravelSupport.findFirst({
          where: { AND: [{ id: requestedCursor }, where] },
          select: { id: true },
        })
      : null;
    const results = await prisma.patientTravelSupport.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: PAGE_SIZE + 1,
      ...(validCursor ? { cursor: { id: validCursor.id }, skip: 1 } : {}),
      select: {
        id: true,
        travelStartDate: true,
        travelEndDate: true,
        status: true,
        transferStatus: true,
        accommodationStatus: true,
        patient: { select: { id: true, firstName: true, lastName: true } },
        assignedTo: { select: { name: true } },
      },
    });
    hasMore = results.length > PAGE_SIZE;
    records = results.slice(0, PAGE_SIZE);
  } catch (error) {
    const errorCode =
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      typeof error.code === "string"
        ? error.code
        : "UNKNOWN";
    console.error("Seyahat destek kayıtları yüklenemedi.", { errorCode });
    loadError = true;
  }

  const nextCursor = hasMore ? records.at(-1)?.id : undefined;

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-6">
      <header className="flex flex-col gap-4 border-b border-[var(--line)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
            İşlemler
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-[var(--ink)]">
            Seyahat ve Transfer Desteği
          </h1>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Hastaların seyahat, transfer ve konaklama organizasyonlarını takip edin.
          </p>
        </div>
        {user.role !== Role.DOCTOR ? (
          <Link
            className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-md bg-[var(--accent-strong)] px-4 text-sm font-semibold text-white outline-none hover:bg-[#19483f] focus-visible:ring-2 focus-visible:ring-[var(--accent)] sm:self-auto"
            href="/travel-support/new"
          >
            <Plus aria-hidden="true" size={17} />
            Yeni Kayıt
          </Link>
        ) : null}
      </header>

      <form
        action="/travel-support"
        className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(10rem,0.8fr)_minmax(10rem,0.8fr)_auto_auto]"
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
            className="min-h-11 w-full min-w-0 rounded-md border border-[var(--line)] bg-white pl-10 pr-3 text-sm text-[var(--ink)] outline-none placeholder:text-[#83928d] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/15"
            defaultValue={query}
            maxLength={120}
            name="q"
            placeholder="Hasta adı veya soyadı..."
            type="search"
          />
        </label>
        <label className="sr-only" htmlFor="travel-support-filter-status">
          Duruma göre filtrele
        </label>
        <select
          className="min-h-11 w-full min-w-0 rounded-md border border-[var(--line)] bg-white px-3 text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/15"
          defaultValue={status ?? ""}
          id="travel-support-filter-status"
          name="status"
        >
          <option value="">Tüm durumlar</option>
          {Object.entries(TRAVEL_SUPPORT_STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        {user.role !== Role.DOCTOR ? (
          <>
            <label className="sr-only" htmlFor="travel-support-filter-assignee">
              Sorumlu personele göre filtrele
            </label>
            <select
              className="min-h-11 w-full min-w-0 rounded-md border border-[var(--line)] bg-white px-3 text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/15"
              defaultValue={assigneeId}
              id="travel-support-filter-assignee"
              name="assigneeId"
            >
              <option value="">Tüm sorumlular</option>
              {assignees.map((assignee) => (
                <option key={assignee.id} value={assignee.id}>
                  {assignee.name}
                </option>
              ))}
            </select>
          </>
        ) : null}
        <button
          className="inline-flex min-h-11 items-center justify-center rounded-md border border-[var(--line)] bg-white px-4 text-sm font-medium text-[var(--ink)] outline-none hover:bg-[var(--canvas)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          type="submit"
        >
          Ara
        </button>
        {query || status || assigneeId ? (
          <Link
            className="inline-flex min-h-11 items-center justify-center rounded-md px-3 text-sm font-medium text-[var(--muted)] outline-none hover:bg-white focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            href="/travel-support"
          >
            Temizle
          </Link>
        ) : null}
      </form>

      {loadError ? (
        <div
          className="rounded-md border border-red-200 bg-red-50 px-4 py-4 text-sm text-red-800"
          role="alert"
        >
          Seyahat destek kayıtları yüklenirken hata oluştu. Lütfen daha sonra tekrar deneyin.
        </div>
      ) : records.length === 0 ? (
        <section className="flex min-h-64 flex-col items-center justify-center rounded-md border border-dashed border-[#c7d7d2] bg-white/70 px-6 py-10 text-center">
          <h2 className="text-base font-semibold text-[var(--ink)]">
            {query || status || assigneeId
              ? "Filtrelerle eşleşen kayıt bulunamadı."
              : "Henüz seyahat destek kaydı bulunmuyor."}
          </h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            {query || status || assigneeId
              ? "Arama veya filtreleri değiştirebilirsiniz."
              : "İlk kaydı oluşturarak başlayın."}
          </p>
          {!query && !status && !assigneeId && user.role !== Role.DOCTOR ? (
            <Link
              className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-md bg-[var(--accent-strong)] px-4 text-sm font-semibold text-white outline-none hover:bg-[#19483f] focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              href="/travel-support/new"
            >
              <Plus aria-hidden="true" size={16} />
              Yeni Kayıt
            </Link>
          ) : null}
        </section>
      ) : (
        <>
          <div className="overflow-hidden rounded-md border border-[var(--line)] bg-white">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] border-collapse text-left text-sm">
                <caption className="sr-only">Seyahat ve transfer desteği kayıtları</caption>
                <thead className="bg-[#f6f8f7] text-xs font-semibold text-[var(--muted)]">
                  <tr>
                    <th className="px-4 py-3.5" scope="col">Hasta</th>
                    <th className="px-4 py-3.5" scope="col">Seyahat Tarihleri</th>
                    <th className="px-4 py-3.5" scope="col">Genel Durum</th>
                    <th className="px-4 py-3.5" scope="col">Transfer</th>
                    <th className="px-4 py-3.5" scope="col">Konaklama</th>
                    <th className="px-4 py-3.5" scope="col">Sorumlu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {records.map((record) => (
                    <tr className="hover:bg-[#fbfcfb]" key={record.id}>
                      <th className="px-4 py-4 font-medium text-[var(--ink)]" scope="row">
                        <Link
                          className="rounded-sm outline-none hover:text-[var(--accent-strong)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                          href={`/travel-support/${record.id}`}
                        >
                          {record.patient.firstName} {record.patient.lastName}
                        </Link>
                      </th>
                      <td className="px-4 py-4 text-[var(--muted)]">
                        {formatTravelDate(record.travelStartDate)}
                        {" – "}
                        {formatTravelDate(record.travelEndDate)}
                      </td>
                      <td className="px-4 py-4 text-[var(--ink)]">
                        {TRAVEL_SUPPORT_STATUS_LABELS[record.status]}
                      </td>
                      <td className="px-4 py-4 text-[var(--muted)]">
                        {TRAVEL_SUPPORT_TASK_STATUS_LABELS[record.transferStatus]}
                      </td>
                      <td className="px-4 py-4 text-[var(--muted)]">
                        {TRAVEL_SUPPORT_TASK_STATUS_LABELS[record.accommodationStatus]}
                      </td>
                      <td className="px-4 py-4 text-[var(--muted)]">
                        {record.assignedTo?.name ?? "Atanmamış"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          {nextCursor ? (
            <nav aria-label="Sayfa gezinme" className="flex justify-end">
              <Link
                className="inline-flex min-h-10 items-center rounded-md border border-[var(--line)] bg-white px-4 text-sm font-medium text-[var(--ink)] outline-none hover:bg-[var(--canvas)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                href={pageHref(query, status ?? "", assigneeId, nextCursor)}
              >
                Sonraki kayıtlar
              </Link>
            </nav>
          ) : null}
        </>
      )}
    </div>
  );
}
