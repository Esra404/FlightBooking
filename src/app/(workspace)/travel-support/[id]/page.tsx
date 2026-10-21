import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Pencil } from "lucide-react";
import { Role } from "@/generated/prisma/enums";
import { TravelSupportWorkflowForms } from "@/components/travel-support/travel-support-workflow-forms";
import { requireRoles } from "@/lib/auth/authorization";
import { getActiveDoctorId } from "@/lib/auth/doctor-access";
import { prisma } from "@/lib/prisma";
import { travelSupportWhereForCurrentUser } from "@/lib/travel-support/access";
import {
  formatTravelDate,
  TRAVEL_SUPPORT_AUDIT_LABELS,
  TRAVEL_SUPPORT_STATUS_LABELS,
  TRAVEL_SUPPORT_TASK_STATUS_LABELS,
} from "@/lib/travel-support/presentation";
import { TRAVEL_SUPPORT_ID_PATTERN } from "@/lib/validations/travel-support";

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-[var(--muted)]">{label}</dt>
      <dd className="mt-1 break-words text-sm font-medium text-[var(--ink)]">
        {value || "Belirtilmedi"}
      </dd>
    </div>
  );
}

export default async function TravelSupportDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireRoles(Role.ADMIN, Role.STAFF, Role.DOCTOR);
  const { id } = await params;
  if (!TRAVEL_SUPPORT_ID_PATTERN.test(id)) notFound();

  const accessWhere = await travelSupportWhereForCurrentUser(user);
  const record = await prisma.patientTravelSupport.findFirst({
    where: { AND: [{ id }, accessWhere] },
    include: {
      patient: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          doctorId: true,
          doctor: { select: { firstName: true, lastName: true } },
        },
      },
      appointment: {
        select: {
          id: true,
          patientId: true,
          doctorId: true,
          startsAt: true,
          status: true,
        },
      },
      treatmentPlan: {
        select: { id: true, patientId: true, createdAt: true, status: true },
      },
      assignedTo: { select: { id: true, name: true, role: true } },
      createdBy: { select: { name: true } },
    },
  });
  if (!record) notFound();

  const history = await prisma.auditLog.findMany({
    where: { entity: "PatientTravelSupport", entityId: id },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 20,
    select: {
      action: true,
      createdAt: true,
      user: { select: { name: true } },
    },
  });
  const doctorId =
    user.role === Role.DOCTOR ? await getActiveDoctorId(user.id) : null;
  const canOpenAppointment =
    record.appointment?.patientId === record.patientId &&
    (user.role !== Role.DOCTOR || record.appointment.doctorId === doctorId);
  const canOpenTreatmentPlan =
    record.treatmentPlan?.patientId === record.patientId;
  const canManage = user.role !== Role.DOCTOR;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <header className="flex flex-col gap-5 border-b border-[var(--line)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <Link
            className="mb-4 inline-flex min-h-9 items-center gap-2 rounded-sm text-sm font-medium text-[var(--muted)] outline-none hover:text-[var(--accent-strong)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            href="/travel-support"
          >
            <ArrowLeft aria-hidden="true" size={16} />
            Seyahat destek kayıtlarına dön
          </Link>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
            Seyahat ve Transfer Desteği
          </p>
          <h1 className="mt-1 break-words text-2xl font-semibold text-[var(--ink)]">
            {record.patient.firstName} {record.patient.lastName}
          </h1>
          <p className="mt-2 text-sm text-[var(--muted)]">
            {TRAVEL_SUPPORT_STATUS_LABELS[record.status]}
          </p>
        </div>
        {canManage ? (
          <Link
            className="inline-flex min-h-10 items-center gap-2 self-start rounded-md border border-[var(--line)] bg-white px-3 text-sm font-medium text-[var(--ink)] outline-none hover:bg-[var(--canvas)] focus-visible:ring-2 focus-visible:ring-[var(--accent)] sm:self-auto"
            href={`/travel-support/${id}/edit`}
          >
            <Pencil aria-hidden="true" size={16} />
            Kaydı Düzenle
          </Link>
        ) : null}
      </header>

      <section className="rounded-md border border-[var(--line)] bg-white p-5 sm:p-7">
        <h2 className="border-b border-[var(--line)] pb-4 text-base font-semibold text-[var(--ink)]">
          Hasta ve Bağlantılar
        </h2>
        <dl className="mt-5 grid min-w-0 gap-5 sm:grid-cols-2">
          <div className="min-w-0">
            <dt className="text-xs font-medium text-[var(--muted)]">Hasta</dt>
            <dd className="mt-1 break-words text-sm font-medium text-[var(--ink)]">
              <Link
                className="rounded-sm outline-none hover:text-[var(--accent-strong)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                href={`/patients/${record.patient.id}`}
              >
                {record.patient.firstName} {record.patient.lastName}
              </Link>
            </dd>
          </div>
          <Detail
            label="Sorumlu Doktor"
            value={
              record.patient.doctor
                ? `Dr. ${record.patient.doctor.firstName} ${record.patient.doctor.lastName}`
                : "Atanmamış"
            }
          />
          <div className="min-w-0">
            <dt className="text-xs font-medium text-[var(--muted)]">İlişkili Randevu</dt>
            <dd className="mt-1 break-words text-sm font-medium text-[var(--ink)]">
              {canOpenAppointment && record.appointment ? (
                <Link
                  className="rounded-sm outline-none hover:text-[var(--accent-strong)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  href={`/appointments/${record.appointment.id}`}
                >
                  {formatTravelDate(record.appointment.startsAt)}
                </Link>
              ) : (
                "Bağlı randevu bulunmuyor"
              )}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs font-medium text-[var(--muted)]">İlişkili Tedavi Planı</dt>
            <dd className="mt-1 break-words text-sm font-medium text-[var(--ink)]">
              {canOpenTreatmentPlan && record.treatmentPlan ? (
                <Link
                  className="rounded-sm outline-none hover:text-[var(--accent-strong)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  href={`/treatment-plans/${record.treatmentPlan.id}`}
                >
                  {formatTravelDate(record.treatmentPlan.createdAt)}
                </Link>
              ) : (
                "Bağlı tedavi planı bulunmuyor"
              )}
            </dd>
          </div>
        </dl>
      </section>

      <section className="rounded-md border border-[var(--line)] bg-white p-5 sm:p-7">
        <h2 className="border-b border-[var(--line)] pb-4 text-base font-semibold text-[var(--ink)]">
          Seyahat Bilgileri
        </h2>
        <dl className="mt-5 grid min-w-0 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <Detail label="Başlangıç Tarihi" value={formatTravelDate(record.travelStartDate)} />
          <Detail label="Bitiş Tarihi" value={formatTravelDate(record.travelEndDate)} />
          <Detail label="Çıkış Ülkesi" value={record.originCountry ?? ""} />
          <Detail label="Çıkış Şehri" value={record.originCity ?? ""} />
          <Detail label="Tercih Edilen Dil" value={record.preferredLanguage ?? ""} />
        </dl>
      </section>

      <section className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-md border border-[var(--line)] bg-white p-5 sm:p-7">
          <h2 className="border-b border-[var(--line)] pb-4 text-base font-semibold text-[var(--ink)]">
            Transfer
          </h2>
          <dl className="mt-5 grid min-w-0 gap-5">
            <Detail
              label="Durum"
              value={TRAVEL_SUPPORT_TASK_STATUS_LABELS[record.transferStatus]}
            />
            <Detail label="Geliş Transferi" value={record.arrivalTransferInfo ?? ""} />
            <Detail label="Dönüş Transferi" value={record.departureTransferInfo ?? ""} />
          </dl>
        </section>
        <section className="rounded-md border border-[var(--line)] bg-white p-5 sm:p-7">
          <h2 className="border-b border-[var(--line)] pb-4 text-base font-semibold text-[var(--ink)]">
            Konaklama
          </h2>
          <dl className="mt-5 grid min-w-0 gap-5">
            <Detail
              label="Durum"
              value={TRAVEL_SUPPORT_TASK_STATUS_LABELS[record.accommodationStatus]}
            />
            <Detail label="Organizasyon Notları" value={record.accommodationNotes ?? ""} />
          </dl>
        </section>
      </section>

      <section className="rounded-md border border-[var(--line)] bg-white p-5 sm:p-7">
        <h2 className="border-b border-[var(--line)] pb-4 text-base font-semibold text-[var(--ink)]">
          Sorumluluk ve Genel Notlar
        </h2>
        <dl className="mt-5 grid min-w-0 gap-5 sm:grid-cols-2">
          <Detail label="Sorumlu Personel" value={record.assignedTo?.name ?? "Atanmamış"} />
          <Detail label="Kaydı Oluşturan" value={record.createdBy?.name ?? "Bilinmiyor"} />
          <div className="min-w-0 sm:col-span-2">
            <Detail label="Genel Organizasyon Notları" value={record.organizationNotes ?? ""} />
          </div>
        </dl>
      </section>

      {canManage ? (
        <section className="rounded-md border border-[var(--line)] bg-white p-5 sm:p-7">
          <h2 className="border-b border-[var(--line)] pb-4 text-base font-semibold text-[var(--ink)]">
            Süreç Durumlarını Güncelle
          </h2>
          <div className="mt-5">
            <TravelSupportWorkflowForms
              accommodationStatus={record.accommodationStatus}
              overallOptions={Object.entries(TRAVEL_SUPPORT_STATUS_LABELS).map(
                ([value, label]) => ({ id: value, label }),
              )}
              status={record.status}
              taskOptions={Object.entries(TRAVEL_SUPPORT_TASK_STATUS_LABELS).map(
                ([value, label]) => ({ id: value, label }),
              )}
              transferStatus={record.transferStatus}
              travelSupportId={record.id}
            />
          </div>
        </section>
      ) : null}

      <section className="rounded-md border border-[var(--line)] bg-white p-5 sm:p-7">
        <h2 className="border-b border-[var(--line)] pb-4 text-base font-semibold text-[var(--ink)]">
          Durum ve İşlem Geçmişi
        </h2>
        {history.length ? (
          <ol className="mt-4 divide-y divide-[var(--line)]">
            {history.map((entry, index) => (
              <li className="flex min-w-0 flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between" key={`${entry.createdAt.toISOString()}-${index}`}>
                <span className="break-words text-sm font-medium text-[var(--ink)]">
                  {TRAVEL_SUPPORT_AUDIT_LABELS[entry.action] ?? "Kayıt güncellendi"}
                </span>
                <span className="text-xs text-[var(--muted)]">
                  {entry.user?.name ?? "Kullanıcı"} ·{" "}
                  {new Intl.DateTimeFormat("tr-TR", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  }).format(entry.createdAt)}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-4 text-sm text-[var(--muted)]">
            Henüz işlem geçmişi bulunmuyor.
          </p>
        )}
      </section>
    </div>
  );
}
