import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Role } from "@/generated/prisma/enums";
import { TravelSupportForm } from "@/components/travel-support/travel-support-form";
import { requireRoles } from "@/lib/auth/authorization";
import { prisma } from "@/lib/prisma";
import {
  TRAVEL_SUPPORT_ID_PATTERN,
  type TravelSupportFormInput,
} from "@/lib/validations/travel-support";
import {
  formatTravelDate,
  TRAVEL_SUPPORT_APPOINTMENT_STATUS_LABELS,
  TRAVEL_SUPPORT_TREATMENT_PLAN_STATUS_LABELS,
} from "@/lib/travel-support/presentation";

const ROLE_LABELS: Record<Role, string> = {
  ADMIN: "Yönetici",
  STAFF: "Personel",
  DOCTOR: "Doktor",
};

function dateInput(value: Date | null): string {
  return value ? value.toISOString().slice(0, 10) : "";
}

export default async function EditTravelSupportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireRoles(Role.ADMIN, Role.STAFF);
  const { id } = await params;
  if (!TRAVEL_SUPPORT_ID_PATTERN.test(id)) notFound();

  const [record, users] = await Promise.all([
    prisma.patientTravelSupport.findUnique({
      where: { id },
      include: {
        patient: { select: { id: true, firstName: true, lastName: true } },
        appointment: { select: { id: true, startsAt: true, status: true } },
        treatmentPlan: { select: { id: true, createdAt: true, status: true } },
        assignedTo: {
          select: {
            id: true,
            name: true,
            role: true,
            isActive: true,
            doctor: { select: { isActive: true } },
          },
        },
      },
    }),
    prisma.user.findMany({
      where: {
        isActive: true,
        role: { in: [Role.ADMIN, Role.STAFF, Role.DOCTOR] },
        OR: [{ role: { not: Role.DOCTOR } }, { doctor: { is: { isActive: true } } }],
      },
      select: { id: true, name: true, role: true },
      orderBy: { name: "asc" },
    }),
  ]);
  if (!record) notFound();

  const assignees = users.map((user) => ({
    id: user.id,
    label: user.name,
    roleLabel: ROLE_LABELS[user.role],
  }));
  if (record.assignedTo && !assignees.some((user) => user.id === record.assignedTo?.id)) {
    assignees.push({
      id: record.assignedTo.id,
      label: record.assignedTo.name,
      roleLabel: `${ROLE_LABELS[record.assignedTo.role]}${
        !record.assignedTo.isActive ||
        (record.assignedTo.role === Role.DOCTOR &&
          !record.assignedTo.doctor?.isActive)
          ? " (Pasif)"
          : ""
      }`,
    });
  }

  const initialValues: TravelSupportFormInput = {
    patientId: record.patientId,
    appointmentId: record.appointmentId ?? "",
    treatmentPlanId: record.treatmentPlanId ?? "",
    assignedToUserId: record.assignedToUserId ?? "",
    travelStartDate: dateInput(record.travelStartDate),
    travelEndDate: dateInput(record.travelEndDate),
    originCountry: record.originCountry ?? "",
    originCity: record.originCity ?? "",
    preferredLanguage: record.preferredLanguage ?? "",
    status: record.status,
    transferStatus: record.transferStatus,
    arrivalTransferInfo: record.arrivalTransferInfo ?? "",
    departureTransferInfo: record.departureTransferInfo ?? "",
    accommodationStatus: record.accommodationStatus,
    accommodationNotes: record.accommodationNotes ?? "",
    organizationNotes: record.organizationNotes ?? "",
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <header className="border-b border-[var(--line)] pb-5">
        <Link
          className="mb-4 inline-flex min-h-9 items-center gap-2 rounded-sm text-sm font-medium text-[var(--muted)] outline-none hover:text-[var(--accent-strong)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          href={`/travel-support/${id}`}
        >
          <ArrowLeft aria-hidden="true" size={16} />
          Seyahat destek detayına dön
        </Link>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
          Seyahat ve Transfer Desteği
        </p>
        <h1 className="mt-1 text-2xl font-semibold text-[var(--ink)]">
          Seyahat Destek Kaydını Düzenle
        </h1>
        <p className="mt-2 text-sm text-[var(--muted)]">
          {record.patient.firstName} {record.patient.lastName}
        </p>
      </header>
      <section className="min-w-0 rounded-md border border-[var(--line)] bg-white p-5 sm:p-7">
        <TravelSupportForm
          assignees={assignees}
          initialAppointment={
            record.appointment
              ? {
                  id: record.appointment.id,
                  label: `${formatTravelDate(record.appointment.startsAt)} · ${TRAVEL_SUPPORT_APPOINTMENT_STATUS_LABELS[record.appointment.status]}`,
                }
              : null
          }
          initialPatient={{
            id: record.patient.id,
            label: `${record.patient.firstName} ${record.patient.lastName}`,
          }}
          initialTreatmentPlan={
            record.treatmentPlan
              ? {
                  id: record.treatmentPlan.id,
                  label: `${formatTravelDate(record.treatmentPlan.createdAt)} · ${TRAVEL_SUPPORT_TREATMENT_PLAN_STATUS_LABELS[record.treatmentPlan.status]}`,
                }
              : null
          }
          initialValues={initialValues}
          mode="edit"
          travelSupportId={id}
        />
      </section>
    </div>
  );
}
