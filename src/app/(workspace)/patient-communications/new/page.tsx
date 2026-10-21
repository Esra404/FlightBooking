import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Role } from "@/generated/prisma/enums";
import { PatientCommunicationForm } from "@/components/patient-communications/patient-communication-form";
import { getActiveDoctorId, doctorPatientWhere } from "@/lib/auth/doctor-access";
import { requireRoles } from "@/lib/auth/authorization";
import { prisma } from "@/lib/prisma";
import {
  PATIENT_COMMUNICATION_ID_PATTERN,
  type PatientCommunicationFormInput,
} from "@/lib/validations/patient-communication";

export default async function NewPatientCommunicationPage({
  searchParams,
}: {
  searchParams: Promise<{ patientId?: string }>;
}) {
  const user = await requireRoles(Role.ADMIN, Role.STAFF, Role.DOCTOR);
  const { patientId = "" } = await searchParams;
  const doctorId =
    user.role === Role.DOCTOR ? await getActiveDoctorId(user.id) : null;
  if (user.role === Role.DOCTOR && !doctorId) {
    return (
      <p className="rounded-md border border-[#e7d7a7] bg-[#fbf6e8] px-4 py-3 text-sm text-[#715b22]">
        Aktif doktor profiliniz olmadığı için iletişim kaydı oluşturamazsınız.
      </p>
    );
  }

  const initialPatient =
    PATIENT_COMMUNICATION_ID_PATTERN.test(patientId)
      ? await prisma.patient.findFirst({
          where: {
            id: patientId,
            isActive: true,
            ...(user.role === Role.DOCTOR ? doctorPatientWhere(doctorId) : {}),
          },
          select: { id: true, firstName: true, lastName: true },
        })
      : null;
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
          select: { id: true, name: true, role: true },
          orderBy: { name: "asc" },
        });
  const initialValues: PatientCommunicationFormInput = {
    patientId: initialPatient?.id ?? "",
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
          Yeni İletişim / Takip Kaydı
        </h1>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Yalnızca gerekli ve kısa operasyonel bilgileri kaydedin.
        </p>
      </header>
      <section className="min-w-0 rounded-md border border-[var(--line)] bg-white p-5 sm:p-7">
        <PatientCommunicationForm
          allowAssignment={user.role !== Role.DOCTOR}
          assignees={assignees.map((assignee) => ({
            id: assignee.id,
            label: assignee.name,
            role: assignee.role,
          }))}
          initialPatient={
            initialPatient
              ? {
                  id: initialPatient.id,
                  label: `${initialPatient.firstName} ${initialPatient.lastName}`,
                }
              : null
          }
          initialValues={initialValues}
          mode="create"
        />
      </section>
    </div>
  );
}
