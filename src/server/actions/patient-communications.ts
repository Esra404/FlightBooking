"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma, Role } from "@/generated/prisma/client";
import { getChangedFields } from "@/lib/audit/changed-fields";
import { writeAuditLog } from "@/lib/audit/write-audit-log";
import { requireRoles } from "@/lib/auth/authorization";
import {
  doctorPatientWhere,
  getActiveDoctorId,
} from "@/lib/auth/doctor-access";
import { patientSearchWhere } from "@/lib/search/patient-search";
import { patientCommunicationWhereForUser, doctorCanManagePatientCommunication } from "@/lib/patient-communications/access-scope";
import { prisma } from "@/lib/prisma";
import {
  PATIENT_COMMUNICATION_ID_PATTERN,
  patientCommunicationInputFromFormData,
  validatePatientCommunicationInput,
  type PatientCommunicationActionState,
  type PatientCommunicationFieldErrors,
  type PatientCommunicationWriteData,
} from "@/lib/validations/patient-communication";

const communicationRoles = [Role.ADMIN, Role.STAFF, Role.DOCTOR] as const;

class CommunicationRuleError extends Error {
  constructor(
    message: string,
    readonly field?: keyof PatientCommunicationFieldErrors,
  ) {
    super(message);
  }
}

function readCommunicationId(formData: FormData): string | null {
  const value = formData.get("communicationId");
  return typeof value === "string" &&
    PATIENT_COMMUNICATION_ID_PATTERN.test(value)
    ? value
    : null;
}

function getPrismaErrorCode(error: unknown): string | null {
  return typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
    ? error.code
    : null;
}

function ruleErrorState(error: CommunicationRuleError): PatientCommunicationActionState {
  return {
    message: error.message,
    ...(error.field ? { fieldErrors: { [error.field]: error.message } } : {}),
  };
}

async function ensurePatientAndRelations(
  tx: Prisma.TransactionClient,
  data: PatientCommunicationWriteData,
  doctorId: string | null,
  allowInactivePatient: boolean,
): Promise<{ patientDoctorId: string | null }> {
  const patient = await tx.patient.findFirst({
    where: {
      id: data.patientId,
      ...(allowInactivePatient ? {} : { isActive: true }),
      ...(doctorId ? doctorPatientWhere(doctorId) : {}),
    },
    select: { id: true, doctorId: true },
  });
  if (!patient) {
    throw new CommunicationRuleError(
      doctorId
        ? "Hasta bulunamadı veya bu hasta size atanmamış."
        : "Hasta bulunamadı.",
      "patientId",
    );
  }

  if (
    data.appointmentId &&
    !(await tx.appointment.findFirst({
      where: { id: data.appointmentId, patientId: patient.id },
      select: { id: true },
    }))
  ) {
    throw new CommunicationRuleError(
      "Seçilen randevu bu hastaya ait değil.",
      "appointmentId",
    );
  }
  if (
    data.treatmentPlanId &&
    !(await tx.treatmentPlan.findFirst({
      where: { id: data.treatmentPlanId, patientId: patient.id },
      select: { id: true },
    }))
  ) {
    throw new CommunicationRuleError(
      "Seçilen tedavi planı bu hastaya ait değil.",
      "treatmentPlanId",
    );
  }
  if (
    data.freeTreatmentApplicationId &&
    !(await tx.freeTreatmentApplication.findFirst({
      where: {
        id: data.freeTreatmentApplicationId,
        patientId: patient.id,
      },
      select: { id: true },
    }))
  ) {
    throw new CommunicationRuleError(
      "Seçilen başvuru bu hastayla ilişkilendirilmemiş.",
      "freeTreatmentApplicationId",
    );
  }

  return { patientDoctorId: patient.doctorId };
}

async function ensureAssignee(
  tx: Prisma.TransactionClient,
  userId: string | null,
  patientDoctorId: string | null,
): Promise<void> {
  if (!userId) return;
  const assignee = await tx.user.findUnique({
    where: { id: userId },
    select: {
      role: true,
      isActive: true,
      doctor: { select: { id: true, isActive: true } },
    },
  });
  if (
    !assignee?.isActive ||
    ![Role.ADMIN, Role.STAFF, Role.DOCTOR].includes(assignee.role) ||
    (assignee.role === Role.DOCTOR &&
      (!assignee.doctor?.isActive ||
        assignee.doctor.id !== patientDoctorId))
  ) {
    throw new CommunicationRuleError(
      "Aktif ve bu hastaya atanabilir bir sorumlu seçin.",
      "assignedToUserId",
    );
  }
}

async function writeCommunicationAudit(
  tx: Prisma.TransactionClient,
  userId: string,
  communicationId: string,
  action: string,
  metadata?: Prisma.InputJsonValue,
): Promise<void> {
  await writeAuditLog(tx, {
    userId,
    action,
    entity: "PatientCommunication",
    entityId: communicationId,
    ...(metadata ? { metadata } : {}),
  });
}

function revalidateCommunicationPaths(patientId: string): void {
  revalidatePath("/patient-communications");
  revalidatePath("/patient-follow-ups");
  revalidatePath(`/patients/${patientId}`);
  revalidatePath("/dashboard");
}

export async function searchPatientCommunicationPatients(
  query: string,
): Promise<{ id: string; label: string }[]> {
  const user = await requireRoles(...communicationRoles);
  if (typeof query !== "string" || query.trim().length > 120) {
    throw new Error("Hasta arama metni geçersiz.");
  }
  const normalizedQuery = query.trim();
  if (!normalizedQuery) return [];

  const doctorId =
    user.role === Role.DOCTOR ? await getActiveDoctorId(user.id) : null;
  const patients = await prisma.patient.findMany({
    where: {
      AND: [
        { isActive: true },
        ...(user.role === Role.DOCTOR
          ? [doctorPatientWhere(doctorId)]
          : []),
        patientSearchWhere(normalizedQuery),
      ],
    },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }, { id: "asc" }],
    take: 10,
    select: { id: true, firstName: true, lastName: true },
  });
  return patients.map((patient) => ({
    id: patient.id,
    label: `${patient.firstName} ${patient.lastName}`,
  }));
}

export async function getPatientCommunicationRelatedOptions(
  patientId: string,
): Promise<{
  appointments: { id: string; label: string }[];
  treatmentPlans: { id: string; label: string }[];
  applications: { id: string; label: string }[];
}> {
  const user = await requireRoles(...communicationRoles);
  if (!PATIENT_COMMUNICATION_ID_PATTERN.test(patientId)) {
    return { appointments: [], treatmentPlans: [], applications: [] };
  }
  const doctorId =
    user.role === Role.DOCTOR ? await getActiveDoctorId(user.id) : null;
  const patient = await prisma.patient.findFirst({
    where: {
      id: patientId,
      isActive: true,
      ...(user.role === Role.DOCTOR ? doctorPatientWhere(doctorId) : {}),
    },
    select: { id: true },
  });
  if (!patient) return { appointments: [], treatmentPlans: [], applications: [] };

  const [appointments, treatmentPlans, applications] = await Promise.all([
    prisma.appointment.findMany({
      where: { patientId: patient.id },
      orderBy: [{ startsAt: "desc" }, { id: "desc" }],
      take: 30,
      select: { id: true, startsAt: true, status: true },
    }),
    prisma.treatmentPlan.findMany({
      where: { patientId: patient.id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 30,
      select: { id: true, createdAt: true, status: true },
    }),
    prisma.freeTreatmentApplication.findMany({
      where: { patientId: patient.id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 30,
      select: { id: true, applicationDate: true, status: true },
    }),
  ]);
  const date = (value: Date) =>
    new Intl.DateTimeFormat("tr-TR", {
      dateStyle: "medium",
      timeZone: "Europe/Istanbul",
    }).format(value);

  return {
    appointments: appointments.map((record) => ({
      id: record.id,
      label: `${date(record.startsAt)} · ${record.status}`,
    })),
    treatmentPlans: treatmentPlans.map((record) => ({
      id: record.id,
      label: `${date(record.createdAt)} · ${record.status}`,
    })),
    applications: applications.map((record) => ({
      id: record.id,
      label: `${date(record.applicationDate)} · ${record.status}`,
    })),
  };
}

export async function createPatientCommunicationAction(
  _previousState: PatientCommunicationActionState,
  formData: FormData,
): Promise<PatientCommunicationActionState> {
  const user = await requireRoles(...communicationRoles);
  const validation = validatePatientCommunicationInput(
    patientCommunicationInputFromFormData(formData),
  );
  if (!validation.success) {
    return {
      message: "Lütfen iletişim ve takip bilgilerini kontrol edin.",
      fieldErrors: validation.errors,
    };
  }
  const doctorId =
    user.role === Role.DOCTOR ? await getActiveDoctorId(user.id) : null;
  if (user.role === Role.DOCTOR && !doctorId) {
    return { message: "Aktif doktor profiliniz bulunamadı." };
  }

  let patientId: string;
  let communicationId: string;
  try {
    const record = await prisma.$transaction(async (tx) => {
      const { patientDoctorId } = await ensurePatientAndRelations(
        tx,
        validation.data,
        doctorId,
        false,
      );
      const assignedToUserId =
        user.role === Role.DOCTOR
          ? validation.data.followUpAt
            ? user.id
            : null
          : validation.data.assignedToUserId;
      await ensureAssignee(tx, assignedToUserId, patientDoctorId);
      const created = await tx.patientCommunication.create({
        data: {
          ...validation.data,
          assignedToUserId,
          createdByUserId: user.id,
        },
        select: { id: true, patientId: true },
      });
      await writeCommunicationAudit(
        tx,
        user.id,
        created.id,
        "PATIENT_COMMUNICATION_CREATED",
        {
          type: validation.data.type,
          followUpStatus: validation.data.followUpStatus,
        },
      );
      if (assignedToUserId) {
        await writeCommunicationAudit(
          tx,
          user.id,
          created.id,
          "PATIENT_COMMUNICATION_ASSIGNED",
          { assignedToUserId },
        );
      }
      return created;
    });
    patientId = record.patientId;
    communicationId = record.id;
  } catch (error) {
    if (error instanceof CommunicationRuleError) return ruleErrorState(error);
    console.error("Hasta iletişim kaydı oluşturulamadı.", {
      errorCode: getPrismaErrorCode(error) ?? "UNKNOWN",
    });
    return { message: "Hasta iletişim kaydı oluşturulurken hata oluştu." };
  }
  revalidateCommunicationPaths(patientId);
  redirect(`/patient-communications#${communicationId}`);
}

export async function updatePatientCommunicationAction(
  _previousState: PatientCommunicationActionState,
  formData: FormData,
): Promise<PatientCommunicationActionState> {
  const user = await requireRoles(...communicationRoles);
  const communicationId = readCommunicationId(formData);
  if (!communicationId) return { message: "İletişim kaydı bulunamadı." };
  const validation = validatePatientCommunicationInput(
    patientCommunicationInputFromFormData(formData),
  );
  if (!validation.success) {
    return {
      message: "Lütfen iletişim ve takip bilgilerini kontrol edin.",
      fieldErrors: validation.errors,
    };
  }
  const doctorId =
    user.role === Role.DOCTOR ? await getActiveDoctorId(user.id) : null;
  if (user.role === Role.DOCTOR && !doctorId) {
    return { message: "Aktif doktor profiliniz bulunamadı." };
  }

  let patientId: string;
  try {
    patientId = await prisma.$transaction(async (tx) => {
      const current = await tx.patientCommunication.findUnique({
        where: { id: communicationId },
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
          patient: { select: { doctorId: true } },
        },
      });
      if (!current) {
        throw new CommunicationRuleError("İletişim kaydı bulunamadı.");
      }
      if (
        user.role === Role.DOCTOR &&
        !doctorCanManagePatientCommunication({
          userId: user.id,
          doctorId,
          createdByUserId: current.createdByUserId,
          patientDoctorId: current.patient.doctorId,
        })
      ) {
        throw new CommunicationRuleError("İletişim kaydı bulunamadı.");
      }
      if (validation.data.patientId !== current.patientId) {
        throw new CommunicationRuleError(
          "İletişim kaydı başka bir hastaya taşınamaz.",
          "patientId",
        );
      }

      const { patientDoctorId } = await ensurePatientAndRelations(
        tx,
        validation.data,
        doctorId,
        true,
      );
      const assignedToUserId =
        user.role === Role.DOCTOR
          ? current.assignedToUserId
          : validation.data.assignedToUserId;
      if (
        current.assignedToUserId !== assignedToUserId ||
        !assignedToUserId
      ) {
        await ensureAssignee(tx, assignedToUserId, patientDoctorId);
      }
      const nextValues = {
        ...validation.data,
        assignedToUserId,
      };
      const currentValues = {
        patientId: current.patientId,
        type: current.type,
        contactedAt: current.contactedAt,
        summary: current.summary,
        followUpAt: current.followUpAt,
        followUpStatus: current.followUpStatus,
        assignedToUserId: current.assignedToUserId,
        appointmentId: current.appointmentId,
        treatmentPlanId: current.treatmentPlanId,
        freeTreatmentApplicationId: current.freeTreatmentApplicationId,
      };
      const changedFields = getChangedFields(currentValues, nextValues);
      if (changedFields.length === 0) return current.patientId;

      await tx.patientCommunication.update({
        where: { id: communicationId },
        data: nextValues,
        select: { id: true },
      });
      await writeCommunicationAudit(
        tx,
        user.id,
        communicationId,
        "PATIENT_COMMUNICATION_UPDATED",
        { changedFields },
      );
      if (current.assignedToUserId !== assignedToUserId) {
        await writeCommunicationAudit(
          tx,
          user.id,
          communicationId,
          "PATIENT_COMMUNICATION_ASSIGNED",
          {
            previousAssigneeUserId: current.assignedToUserId,
            assignedToUserId,
          },
        );
      }
      if (current.followUpStatus !== nextValues.followUpStatus) {
        await writeCommunicationAudit(
          tx,
          user.id,
          communicationId,
          "PATIENT_COMMUNICATION_FOLLOW_UP_CHANGED",
          {
            previousStatus: current.followUpStatus,
            status: nextValues.followUpStatus,
          },
        );
      }
      return current.patientId;
    });
  } catch (error) {
    if (error instanceof CommunicationRuleError) return ruleErrorState(error);
    if (getPrismaErrorCode(error) === "P2025") {
      return { message: "İletişim kaydı bulunamadı." };
    }
    console.error("Hasta iletişim kaydı güncellenemedi.", {
      errorCode: getPrismaErrorCode(error) ?? "UNKNOWN",
    });
    return { message: "Hasta iletişim kaydı güncellenirken hata oluştu." };
  }
  revalidateCommunicationPaths(patientId);
  redirect(`/patient-communications#${communicationId}`);
}

export async function assertCanReadPatientCommunication(
  communicationId: string,
): Promise<{
  id: string;
  patientId: string;
  patientDoctorId: string | null;
  createdByUserId: string;
} | null> {
  const user = await requireRoles(...communicationRoles);
  if (!PATIENT_COMMUNICATION_ID_PATTERN.test(communicationId)) return null;
  const where = patientCommunicationWhereForUser(user);
  const record = await prisma.patientCommunication.findFirst({
    where: { AND: [{ id: communicationId }, where] },
    select: {
      id: true,
      patientId: true,
      createdByUserId: true,
      patient: { select: { doctorId: true } },
    },
  });
  return record
    ? {
        id: record.id,
        patientId: record.patientId,
        patientDoctorId: record.patient.doctorId,
        createdByUserId: record.createdByUserId,
      }
    : null;
}

export async function getCommunicationListScope() {
  const user = await requireRoles(...communicationRoles);
  const where = patientCommunicationWhereForUser(user);
  const doctorId =
    user.role === Role.DOCTOR ? await getActiveDoctorId(user.id) : null;
  return { user, where, doctorId };
}

export async function getCommunicationManagementUsers() {
  const user = await requireRoles(...communicationRoles);
  if (user.role === Role.DOCTOR) return [];
  return prisma.user.findMany({
    where: {
      isActive: true,
      role: { in: [Role.ADMIN, Role.STAFF, Role.DOCTOR] },
      OR: [{ role: { not: Role.DOCTOR } }, { doctor: { is: { isActive: true } } }],
    },
    select: { id: true, name: true, role: true },
    orderBy: { name: "asc" },
  });
}

export async function getPatientCommunicationAccess(
  communicationId: string,
) {
  const user = await requireRoles(...communicationRoles);
  if (!PATIENT_COMMUNICATION_ID_PATTERN.test(communicationId)) return null;
  const record = await prisma.patientCommunication.findUnique({
    where: { id: communicationId },
    select: {
      id: true,
      createdByUserId: true,
      patientId: true,
      patient: { select: { doctorId: true } },
    },
  });
  if (!record) return null;
  if (user.role !== Role.DOCTOR) return record;
  const doctorId = await getActiveDoctorId(user.id);
  return doctorCanManagePatientCommunication({
    userId: user.id,
    doctorId,
    createdByUserId: record.createdByUserId,
    patientDoctorId: record.patient.doctorId,
  })
    ? record
    : null;
}

export async function canManageCommunications(): Promise<boolean> {
  const user = await requireRoles(...communicationRoles);
  return user.role === Role.ADMIN || user.role === Role.STAFF;
}
