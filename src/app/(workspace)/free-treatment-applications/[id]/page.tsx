import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Pencil } from "lucide-react";
import { Role } from "@/generated/prisma/enums";
import type { FreeTreatmentApplicationStatus } from "@/generated/prisma/enums";
import { ApplicationPatientLinkForms } from "@/components/free-treatment-applications/application-patient-link-forms";
import { ApplicationWorkflowForms } from "@/components/free-treatment-applications/application-workflow-forms";
import { requireRoles } from "@/lib/auth/authorization";
import { freeTreatmentApplicationWhereForUser } from "@/lib/free-treatment-applications/access";
import {
  formatApplicationDate,
  FREE_TREATMENT_APPLICATION_STATUS_LABELS,
} from "@/lib/free-treatment-applications/presentation";
import { prisma } from "@/lib/prisma";
import { FREE_TREATMENT_APPLICATION_ID_PATTERN } from "@/lib/validations/free-treatment-application";

type SearchValue = string | string[] | undefined;

function getValue(value: SearchValue): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

const AUDIT_ACTION_LABELS: Record<string, string> = {
  FREE_TREATMENT_APPLICATION_CREATED: "Başvuru oluşturuldu",
  FREE_TREATMENT_APPLICATION_UPDATED: "Başvuru bilgileri güncellendi",
  FREE_TREATMENT_APPLICATION_STATUS_CHANGED: "Başvuru durumu değiştirildi",
  FREE_TREATMENT_APPLICATION_ASSESSMENT_UPDATED: "Değerlendirme notu güncellendi",
  FREE_TREATMENT_APPLICATION_ASSIGNED: "Sorumlu değiştirildi",
  FREE_TREATMENT_APPLICATION_PATIENT_LINKED: "Hasta kaydı ilişkilendirildi",
  FREE_TREATMENT_APPLICATION_PATIENT_CREATED: "Başvurudan hasta kaydı oluşturuldu",
};

function statusFromMetadata(metadata: unknown): string | null {
  if (!metadata || typeof metadata !== "object" || !("status" in metadata)) {
    return null;
  }
  const status = metadata.status;
  return typeof status === "string" &&
    Object.hasOwn(FREE_TREATMENT_APPLICATION_STATUS_LABELS, status)
    ? FREE_TREATMENT_APPLICATION_STATUS_LABELS[
        status as FreeTreatmentApplicationStatus
      ]
    : null;
}

export default async function FreeTreatmentApplicationDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ patientQ?: SearchValue }>;
}) {
  const user = await requireRoles(Role.ADMIN, Role.STAFF, Role.DOCTOR);
  const { id } = await params;
  if (!FREE_TREATMENT_APPLICATION_ID_PATTERN.test(id)) notFound();

  const accessWhere = await freeTreatmentApplicationWhereForUser(user);
  const application = await prisma.freeTreatmentApplication.findFirst({
    where: { AND: [{ id }, accessWhere] },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      phone: true,
      email: true,
      requestDescription: true,
      applicationNotes: true,
      assessmentNotes: true,
      applicationDate: true,
      status: true,
      assignedToUserId: true,
      createdAt: true,
      updatedAt: true,
      assignedTo: {
        select: { id: true, name: true, role: true, isActive: true },
      },
      createdBy: { select: { name: true } },
      patient: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          phone: true,
          email: true,
          doctor: { select: { firstName: true, lastName: true } },
        },
      },
    },
  });
  if (!application) notFound();

  const paramsValue = await searchParams;
  const patientQuery = getValue(paramsValue.patientQ).trim().slice(0, 120);
  const canManage = user.role !== Role.DOCTOR;
  const [auditRows, assigneeUsers, doctors, matchingPatients] = await Promise.all([
    prisma.auditLog.findMany({
      where: { entity: "FreeTreatmentApplication", entityId: id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 50,
      select: {
        action: true,
        metadata: true,
        createdAt: true,
        user: { select: { name: true } },
      },
    }),
    canManage
      ? prisma.user.findMany({
          where: {
            isActive: true,
            role: { in: [Role.ADMIN, Role.STAFF, Role.DOCTOR] },
            OR: [
              { role: { not: Role.DOCTOR } },
              { doctor: { is: { isActive: true } } },
            ],
          },
          select: { id: true, name: true, role: true },
          orderBy: { name: "asc" },
        })
      : Promise.resolve([]),
    canManage
      ? prisma.doctor.findMany({
          where: { isActive: true },
          select: { id: true, firstName: true, lastName: true },
          orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
        })
      : Promise.resolve([]),
    canManage && patientQuery.length >= 2
      ? prisma.patient.findMany({
          where: {
            isActive: true,
            OR: [
              { firstName: { contains: patientQuery, mode: "insensitive" } },
              { lastName: { contains: patientQuery, mode: "insensitive" } },
              { phone: { contains: patientQuery } },
              { email: { contains: patientQuery, mode: "insensitive" } },
            ],
          },
          take: 20,
          select: {
            id: true,
            firstName: true,
            lastName: true,
            phone: true,
            email: true,
          },
          orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
        })
      : Promise.resolve([]),
  ]);

  const auditHistory = auditRows.filter((row) =>
    AUDIT_ACTION_LABELS[row.action],
  );
  const assignees = assigneeUsers.map((assignee) => ({
    id: assignee.id,
    name: assignee.name,
    roleLabel: assignee.role === Role.DOCTOR
      ? "Doktor"
      : assignee.role === Role.ADMIN
        ? "Yönetici"
        : "Personel",
  }));
  if (
    application.assignedTo &&
    !assignees.some((assignee) => assignee.id === application.assignedTo?.id)
  ) {
    assignees.push({
      id: application.assignedTo.id,
      name: application.assignedTo.name,
      roleLabel: `${application.assignedTo.role === Role.DOCTOR
        ? "Doktor"
        : application.assignedTo.role === Role.ADMIN
          ? "Yönetici"
          : "Personel"} (Pasif)`,
    });
  }
  const statusText =
    FREE_TREATMENT_APPLICATION_STATUS_LABELS[application.status];

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-6">
      <header className="flex flex-col gap-5 border-b border-[var(--line)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link
            className="mb-4 inline-flex min-h-9 items-center gap-2 rounded-sm text-sm font-medium text-[var(--muted)] outline-none hover:text-[var(--accent-strong)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            href="/free-treatment-applications"
          >
            <ArrowLeft aria-hidden="true" size={16} />
            Başvurulara dön
          </Link>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
            Ücretsiz Tedavi Planı Başvurusu
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-[var(--ink)]">
            {application.firstName} {application.lastName}
          </h1>
          <p className="mt-2 text-sm text-[var(--muted)]">{statusText}</p>
        </div>
        {canManage ? (
          <Link
            className="inline-flex min-h-10 items-center gap-2 self-start rounded-md border border-[var(--line)] bg-white px-3 text-sm font-medium text-[var(--ink)] outline-none hover:bg-[var(--canvas)] focus-visible:ring-2 focus-visible:ring-[var(--accent)] sm:self-auto"
            href={`/free-treatment-applications/${id}/edit`}
          >
            <Pencil aria-hidden="true" size={16} />
            Başvuruyu düzenle
          </Link>
        ) : null}
      </header>

      <section className="rounded-md border border-[var(--line)] bg-white p-5 sm:p-7">
        <h2 className="border-b border-[var(--line)] pb-4 text-base font-semibold text-[var(--ink)]">
          Başvuru bilgileri
        </h2>
        <dl className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <Detail label="Telefon" value={application.phone} />
          <Detail label="E-posta" value={application.email ?? "Belirtilmedi"} />
          <Detail label="Başvuru tarihi" value={formatApplicationDate(application.applicationDate)} />
          <Detail label="Oluşturulma tarihi" value={formatApplicationDate(application.createdAt)} />
          <Detail label="Sorumlu" value={application.assignedTo?.name ?? "Atanmamış"} />
          <Detail label="Kaydı oluşturan" value={application.createdBy?.name ?? "Bilinmiyor"} />
          <div className="sm:col-span-2 lg:col-span-3">
            <dt className="text-xs font-medium text-[var(--muted)]">Talep edilen tedavi / ihtiyaç</dt>
            <dd className="mt-1 whitespace-pre-wrap text-sm text-[var(--ink)]">{application.requestDescription}</dd>
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <dt className="text-xs font-medium text-[var(--muted)]">Başvuru notu</dt>
            <dd className="mt-1 whitespace-pre-wrap text-sm text-[var(--ink)]">
              {application.applicationNotes || "Not eklenmemiş."}
            </dd>
          </div>
        </dl>
      </section>

      <ApplicationWorkflowForms
        applicationId={id}
        assessmentNotes={application.assessmentNotes}
        assignedToUserId={application.assignedToUserId}
        assignees={assignees}
        role={user.role}
        status={application.status}
      />

      {application.patient ? (
        <section className="rounded-md border border-[var(--line)] bg-white p-5 sm:p-7">
          <h2 className="text-base font-semibold text-[var(--ink)]">İlişkili hasta</h2>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Sorumlu doktor: {application.patient.doctor
              ? `Dr. ${application.patient.doctor.firstName} ${application.patient.doctor.lastName}`
              : "Atanmamış"}
          </p>
          <Link
            className="mt-3 inline-flex min-h-10 items-center rounded-md border border-[var(--line)] bg-white px-4 text-sm font-medium text-[var(--accent-strong)] outline-none hover:bg-[var(--canvas)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            href={`/patients/${application.patient.id}`}
          >
            {application.patient.firstName} {application.patient.lastName} · Hasta kaydını aç
          </Link>
        </section>
      ) : canManage ? (
        <section className="rounded-md border border-[var(--line)] bg-white p-5 sm:p-7">
          <h2 className="text-base font-semibold text-[var(--ink)]">Hasta kaydı</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            İlişkilendirmeden önce adı veya iletişim bilgisini kullanarak aktif hastaları arayın.
          </p>
          <form
            action={`/free-treatment-applications/${id}`}
            className="mt-4 flex flex-col gap-3 sm:flex-row"
            method="get"
            role="search"
          >
            <label className="min-w-0 flex-1">
              <span className="sr-only">Mevcut hasta ara</span>
              <input
                className="min-h-11 w-full rounded-md border border-[var(--line)] bg-white px-3 text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/15"
                defaultValue={patientQuery}
                maxLength={120}
                name="patientQ"
                placeholder="En az 2 karakter: ad, soyad, telefon veya e-posta"
                type="search"
              />
            </label>
            <button
              className="inline-flex min-h-11 items-center justify-center rounded-md border border-[var(--line)] bg-white px-4 text-sm font-medium text-[var(--ink)] outline-none hover:bg-[var(--canvas)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              type="submit"
            >
              Hasta ara
            </button>
          </form>
          {patientQuery.length > 0 && patientQuery.length < 2 ? (
            <p className="mt-3 text-sm text-[var(--muted)]">Aramak için en az 2 karakter yazın.</p>
          ) : null}
          {patientQuery.length >= 2 ? (
            <div className="mt-5">
              <ApplicationPatientLinkForms
                applicationId={id}
                doctors={doctors.map((doctor) => ({
                  id: doctor.id,
                  name: `${doctor.firstName} ${doctor.lastName}`,
                }))}
                patients={matchingPatients.map((patient) => ({
                  id: patient.id,
                  name: `${patient.firstName} ${patient.lastName}`,
                  phone: patient.phone,
                  email: patient.email,
                }))}
              />
            </div>
          ) : (
            <p className="mt-4 text-sm text-[var(--muted)]">
              Yeni hasta oluşturma seçeneği, hasta araması başlatıldıktan sonra gösterilir.
            </p>
          )}
        </section>
      ) : null}

      <section className="rounded-md border border-[var(--line)] bg-white p-5 sm:p-7">
        <h2 className="border-b border-[var(--line)] pb-4 text-base font-semibold text-[var(--ink)]">
          İşlem geçmişi
        </h2>
        {auditHistory.length === 0 ? (
          <p className="py-5 text-sm text-[var(--muted)]">Henüz işlem geçmişi bulunmuyor.</p>
        ) : (
          <ol className="divide-y divide-[var(--line)]">
            {auditHistory.map((row, index) => {
              const status = statusFromMetadata(row.metadata);
              return (
                <li className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between" key={`${row.action}-${row.createdAt.toISOString()}-${index}`}>
                  <div>
                    <p className="text-sm font-medium text-[var(--ink)]">
                      {AUDIT_ACTION_LABELS[row.action]}
                      {status ? ` · ${status}` : ""}
                    </p>
                    <p className="mt-1 text-xs text-[var(--muted)]">
                      {row.user?.name ?? "Bilinmeyen kullanıcı"}
                    </p>
                  </div>
                  <time className="text-xs text-[var(--muted)]" dateTime={row.createdAt.toISOString()}>
                    {new Intl.DateTimeFormat("tr-TR", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    }).format(row.createdAt)}
                  </time>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium text-[var(--muted)]">{label}</dt>
      <dd className="mt-1 text-sm text-[var(--ink)]">{value}</dd>
    </div>
  );
}
