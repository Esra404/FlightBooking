import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Role } from "@/generated/prisma/enums";
import { PatientCommunicationForm } from "@/components/patient-communications/patient-communication-form";
import {
  doctorCanManagePatientCommunication,
} from "@/lib/patient-communications/access-scope";
import { getActiveDoctorId } from "@/lib/auth/doctor-access";
import { requireRoles } from "@/lib/auth/authorization";
import { prisma } from "@/lib/prisma";
import {
  communicationDateTimeInputValue,
  PATIENT_COMMUNICATION_ID_PATTERN,
  PATIENT_COMMUNICATION_TYPE_LABELS,
  PATIENT_FOLLOW_UP_STATUS_LABELS,
  type PatientCommunicationFormInput,
} from "@/lib/validations/patient-communication";

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("tr-TR", {
    dateStyle: "medium",
    timeZone: "Europe/Istanbul",
  }).format(date);
}

export default async function EditPatientCommunicationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireRoles(Role.ADMIN, Role.STAFF, Role.DOCTOR);
  const { id } = await params;
  if (!PATIENT_COMMUNICATION_ID_PATTERN.test(id)) notFound();
  const doctorId =
    user.role === Role.DOCTOR ? await getActiveDoctorId(user.id) : null;
  const record = await prisma.patientCommunication.findUnique({
    where: { id },
    select: {
      id: true,
      patientId: true,
      createdByUserId: true,
      assignedToUserId: true,
      type: true,
      contactedAt: true,
      summary: true,
      followUpAt: true,
      followUpStatus: true,
      appointmentId: true,
      treatmentPlanId: true,
      freeTreatmentApplicationId: true,
      patient: { select: { id: true, firstName: true, lastName: true, doctorId: true } },
      assignedTo: { select: { id: true, name: true, role: true, isActive: true } },
    },
  });
  if (
    !record ||
    (user.role === Role.DOCTOR &&
      !doctorCanManagePatientCommunication({
        userId: user.id,
        doctorId,
        createdByUserId: record.createdByUserId,
        patientDoctorId: record.patient.doctorId,
      }))
  ) {
    notFound();
  }

  const [appointments, treatmentPlans, applications, users] =
    await Promise.all([
      prisma.appointment.findMany({
        where: { patientId: record.patientId },
        orderBy: [{ startsAt: "desc" }, { id: "desc" }],
        take: 30,
        select: { id: true, startsAt: true, status: true },
      }),
      prisma.treatmentPlan.findMany({
        where: { patientId: record.patientId },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 30,
        select: { id: true, createdAt: true, status: true },
      }),
      prisma.freeTreatmentApplication.findMany({
        where: { patientId: record.patientId },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 30,
        select: { id: true, applicationDate: true, status: true },
      }),
      user.role === Role.DOCTOR
        ? Promise.resolve([])
        : prisma.user.findMany({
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
          }),
    ]);
  const dateOptions = (items: { id: string; date: Date; status: string }[]) =>
    items.map((item) => ({
      id: item.id,
      label: `${formatDate(item.date)} · ${item.status}`,
    }));
  const assignees = users.map((assignee) => ({
    id: assignee.id,
    label: assignee.name,
    role: assignee.role,
  }));
  if (
    record.assignedTo &&
    !assignees.some((assignee) => assignee.id === record.assignedTo?.id)
  ) {
    assignees.push({
      id: record.assignedTo.id,
      label: `${record.assignedTo.name}${record.assignedTo.isActive ? "" : " (Pasif)"}`,
      role: record.assignedTo.role,
    });
  }
  const initialValues: PatientCommunicationFormInput = {
    patientId: record.patientId,
    type: record.type,
    contactedAt: communicationDateTimeInputValue(record.contactedAt),
    summary: record.summary ?? "",
    followUpAt: communicationDateTimeInputValue(record.followUpAt),
    followUpStatus: record.followUpStatus,
    assignedToUserId: record.assignedToUserId ?? "",
    appointmentId: record.appointmentId ?? "",
    treatmentPlanId: record.treatmentPlanId ?? "",
    freeTreatmentApplicationId: record.freeTreatmentApplicationId ?? "",
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <header className="border-b border-[var(--line)] pb-5">
        <Link
          className="mb-4 inline-flex min-h-9 items-center gap-2 rounded-sm text-sm font-medium text-[var(--muted)] hover:text-[var(--accent-strong)]"
          href="/patient-communications"
        >
          <ArrowLeft aria-hidden="true" size={16} />
          İletişim kayıtlarına dön
        </Link>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
          Hasta İletişimi ve Takip
        </p>
        <h1 className="mt-1 text-2xl font-semibold text-[var(--ink)]">
          İletişim Kaydını Düzenle
        </h1>
        <p className="mt-2 text-sm text-[var(--muted)]">
          {record.patient.firstName} {record.patient.lastName} ·{" "}
          {PATIENT_COMMUNICATION_TYPE_LABELS[record.type]} ·{" "}
          {PATIENT_FOLLOW_UP_STATUS_LABELS[record.followUpStatus]}
        </p>
      </header>
      <section className="min-w-0 rounded-md border border-[var(--line)] bg-white p-5 sm:p-7">
        <PatientCommunicationForm
          allowAssignment={user.role !== Role.DOCTOR}
          assignees={assignees}
          communicationId={id}
          initialPatient={{
            id: record.patient.id,
            label: `${record.patient.firstName} ${record.patient.lastName}`,
          }}
          initialRelatedOptions={{
            appointments: dateOptions(
              appointments.map((item) => ({
                id: item.id,
                date: item.startsAt,
                status: item.status,
              })),
            ),
            treatmentPlans: dateOptions(
              treatmentPlans.map((item) => ({
                id: item.id,
                date: item.createdAt,
                status: item.status,
              })),
            ),
            applications: dateOptions(
              applications.map((item) => ({
                id: item.id,
                date: item.applicationDate,
                status: item.status,
              })),
            ),
          }}
          initialValues={initialValues}
          mode="edit"
        />
      </section>
    </div>
  );
}
