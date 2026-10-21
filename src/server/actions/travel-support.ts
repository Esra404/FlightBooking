"use server";

import { Prisma, Role } from "@/generated/prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { writeAuditLog } from "@/lib/audit/write-audit-log";
import { getChangedFields } from "@/lib/audit/changed-fields";
import { requireRoles } from "@/lib/auth/authorization";
import {
  doctorPatientWhere,
  getActiveDoctorId,
} from "@/lib/auth/doctor-access";
import { patientSearchWhere } from "@/lib/search/patient-search";
import { prisma } from "@/lib/prisma";
import {
  TRAVEL_SUPPORT_APPOINTMENT_STATUS_LABELS,
  TRAVEL_SUPPORT_TREATMENT_PLAN_STATUS_LABELS,
} from "@/lib/travel-support/presentation";
import {
  TRAVEL_SUPPORT_ID_PATTERN,
  travelSupportInputFromFormData,
  validateTravelSupportInput,
  parseTravelSupportStatus,
  parseTravelSupportTaskStatus,
  type TravelSupportActionState,
  type TravelSupportFieldErrors,
  type TravelSupportWriteData,
} from "@/lib/validations/travel-support";

const travelSupportViewRoles = [Role.ADMIN, Role.STAFF, Role.DOCTOR] as const;
const travelSupportManagementRoles = [Role.ADMIN, Role.STAFF] as const;

class TravelSupportRuleError extends Error {
  constructor(
    message: string,
    readonly field?: keyof TravelSupportFieldErrors,
  ) {
    super(message);
  }
}

function readTravelSupportId(formData: FormData): string | null {
  const value = formData.get("travelSupportId");
  return typeof value === "string" && TRAVEL_SUPPORT_ID_PATTERN.test(value)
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

function isPrismaError(error: unknown, code: string): boolean {
  return getPrismaErrorCode(error) === code;
}

function ruleErrorState(error: TravelSupportRuleError): TravelSupportActionState {
  const fieldErrors: TravelSupportFieldErrors = {};
  if (error.field) fieldErrors[error.field] = error.message;
  return { message: error.message, fieldErrors };
}

async function withSerializableRetry<T>(
  operation: () => Promise<T>,
): Promise<T> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (!isPrismaError(error, "P2034") || attempt === 2) throw error;
    }
  }
  throw new Error("Seyahat kaydı işlemi tamamlanamadı.");
}

async function ensureAssigneeIsEligible(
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
    throw new TravelSupportRuleError(
      "Aktif ve bu hastaya atanabilir bir sorumlu seçin.",
      "assignedToUserId",
    );
  }
}

async function ensurePatientAndRelatedRecords(
  tx: Prisma.TransactionClient,
  data: TravelSupportWriteData,
  existingPatientId: string | null,
): Promise<void> {
  const patient = await tx.patient.findUnique({
    where: { id: data.patientId },
    select: { id: true, isActive: true, doctorId: true },
  });
  if (!patient) {
    throw new TravelSupportRuleError("Hasta kaydı bulunamadı.", "patientId");
  }
  if (!patient.isActive && patient.id !== existingPatientId) {
    throw new TravelSupportRuleError(
      "Yeni seyahat desteği için aktif bir hasta seçin.",
      "patientId",
    );
  }

  if (data.appointmentId) {
    const appointment = await tx.appointment.findFirst({
      where: { id: data.appointmentId, patientId: patient.id },
      select: { id: true },
    });
    if (!appointment) {
      throw new TravelSupportRuleError(
        "Seçilen randevu bu hastaya ait değil.",
        "appointmentId",
      );
    }
  }

  if (data.treatmentPlanId) {
    const treatmentPlan = await tx.treatmentPlan.findFirst({
      where: { id: data.treatmentPlanId, patientId: patient.id },
      select: { id: true },
    });
    if (!treatmentPlan) {
      throw new TravelSupportRuleError(
        "Seçilen tedavi planı bu hastaya ait değil.",
        "treatmentPlanId",
      );
    }
  }

  await ensureAssigneeIsEligible(
    tx,
    data.assignedToUserId,
    patient.doctorId,
  );
}

async function writeTravelSupportAudit(
  tx: Prisma.TransactionClient,
  userId: string,
  travelSupportId: string,
  action: string,
  metadata?: Prisma.InputJsonValue,
): Promise<void> {
  await writeAuditLog(tx, {
    userId,
    action,
    entity: "PatientTravelSupport",
    entityId: travelSupportId,
    ...(metadata ? { metadata } : {}),
  });
}

export async function searchTravelSupportPatients(
  query: string,
): Promise<{ id: string; label: string }[]> {
  const user = await requireRoles(...travelSupportViewRoles);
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
        ...(user.role === Role.DOCTOR ? [doctorPatientWhere(doctorId)] : []),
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

export async function getTravelSupportRelatedOptions(
  patientId: string,
): Promise<{
  appointments: { id: string; label: string }[];
  treatmentPlans: { id: string; label: string }[];
}> {
  const user = await requireRoles(...travelSupportViewRoles);
  if (!TRAVEL_SUPPORT_ID_PATTERN.test(patientId)) {
    return { appointments: [], treatmentPlans: [] };
  }

  const doctorId =
    user.role === Role.DOCTOR ? await getActiveDoctorId(user.id) : null;
  const patient = await prisma.patient.findFirst({
    where: {
      id: patientId,
      ...(user.role === Role.DOCTOR
        ? doctorPatientWhere(doctorId)
        : {}),
    },
    select: { id: true },
  });
  if (!patient) return { appointments: [], treatmentPlans: [] };

  const [appointments, treatmentPlans] = await Promise.all([
    prisma.appointment.findMany({
      where: { patientId: patient.id },
      orderBy: [{ startsAt: "desc" }, { id: "desc" }],
      take: 50,
      select: { id: true, startsAt: true, status: true },
    }),
    prisma.treatmentPlan.findMany({
      where: { patientId: patient.id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 50,
      select: { id: true, status: true, createdAt: true },
    }),
  ]);

  const formatDate = (date: Date) =>
    new Intl.DateTimeFormat("tr-TR", {
      dateStyle: "medium",
      timeZone: "UTC",
    }).format(date);

  return {
    appointments: appointments.map((appointment) => ({
      id: appointment.id,
      label: `${formatDate(appointment.startsAt)} · ${TRAVEL_SUPPORT_APPOINTMENT_STATUS_LABELS[appointment.status]}`,
    })),
    treatmentPlans: treatmentPlans.map((plan) => ({
      id: plan.id,
      label: `${formatDate(plan.createdAt)} · ${TRAVEL_SUPPORT_TREATMENT_PLAN_STATUS_LABELS[plan.status]}`,
    })),
  };
}

export async function createTravelSupportAction(
  _previousState: TravelSupportActionState,
  formData: FormData,
): Promise<TravelSupportActionState> {
  const user = await requireRoles(...travelSupportManagementRoles);
  const validation = validateTravelSupportInput(
    travelSupportInputFromFormData(formData),
  );
  if (!validation.success) {
    return {
      message: "Lütfen seyahat destek bilgilerini kontrol edin.",
      fieldErrors: validation.errors,
    };
  }

  const creatorId = user.id;
  let travelSupportId: string;
  try {
    const created = await withSerializableRetry(() =>
      prisma.$transaction(
        async (tx) => {
          await ensurePatientAndRelatedRecords(tx, validation.data, null);
          const record = await tx.patientTravelSupport.create({
            data: { ...validation.data, createdByUserId: creatorId },
            select: { id: true },
          });
          await writeTravelSupportAudit(
            tx,
            creatorId,
            record.id,
            "TRAVEL_SUPPORT_CREATED",
          );
          if (validation.data.assignedToUserId) {
            await writeTravelSupportAudit(
              tx,
              creatorId,
              record.id,
              "TRAVEL_SUPPORT_ASSIGNED",
              { previousAssigneeUserId: null, assignedToUserId: validation.data.assignedToUserId },
            );
          }
          return record;
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      ),
    );
    travelSupportId = created.id;
  } catch (error) {
    if (error instanceof TravelSupportRuleError) return ruleErrorState(error);
    console.error("Seyahat destek kaydı oluşturulamadı.", {
      errorCode: getPrismaErrorCode(error) ?? "UNKNOWN",
    });
    return { message: "Seyahat destek kaydı oluşturulurken hata oluştu." };
  }

  revalidatePath("/travel-support");
  redirect(`/travel-support/${travelSupportId}`);
}

export async function updateTravelSupportAction(
  _previousState: TravelSupportActionState,
  formData: FormData,
): Promise<TravelSupportActionState> {
  const user = await requireRoles(...travelSupportManagementRoles);
  const travelSupportId = readTravelSupportId(formData);
  if (!travelSupportId) return { message: "Seyahat destek kaydı bulunamadı." };

  const validation = validateTravelSupportInput(
    travelSupportInputFromFormData(formData),
  );
  if (!validation.success) {
    return {
      message: "Lütfen seyahat destek bilgilerini kontrol edin.",
      fieldErrors: validation.errors,
    };
  }

  try {
    await withSerializableRetry(() =>
      prisma.$transaction(
        async (tx) => {
          const current = await tx.patientTravelSupport.findUnique({
            where: { id: travelSupportId },
            select: {
              id: true,
              patientId: true,
              appointmentId: true,
              treatmentPlanId: true,
              assignedToUserId: true,
              travelStartDate: true,
              travelEndDate: true,
              originCountry: true,
              originCity: true,
              preferredLanguage: true,
              status: true,
              transferStatus: true,
              arrivalTransferInfo: true,
              departureTransferInfo: true,
              accommodationStatus: true,
              accommodationNotes: true,
              organizationNotes: true,
            },
          });
          if (!current) {
            throw new TravelSupportRuleError("Seyahat destek kaydı bulunamadı.");
          }
          await ensurePatientAndRelatedRecords(
            tx,
            validation.data,
            current.patientId,
          );

          const nextValues = validation.data;
          const changedFields = getChangedFields(current, nextValues);
          if (changedFields.length === 0) return;

          await tx.patientTravelSupport.update({
            where: { id: travelSupportId },
            data: nextValues,
            select: { id: true },
          });
          await writeTravelSupportAudit(
            tx,
            user.id,
            travelSupportId,
            "TRAVEL_SUPPORT_UPDATED",
            { changedFields },
          );

          if (current.assignedToUserId !== nextValues.assignedToUserId) {
            await writeTravelSupportAudit(
              tx,
              user.id,
              travelSupportId,
              "TRAVEL_SUPPORT_ASSIGNED",
              {
                previousAssigneeUserId: current.assignedToUserId,
                assignedToUserId: nextValues.assignedToUserId,
              },
            );
          }
          if (current.status !== nextValues.status) {
            await writeTravelSupportAudit(
              tx,
              user.id,
              travelSupportId,
              "TRAVEL_SUPPORT_STATUS_CHANGED",
              { previousStatus: current.status, status: nextValues.status },
            );
          }
          if (
            current.transferStatus !== nextValues.transferStatus ||
            current.accommodationStatus !== nextValues.accommodationStatus
          ) {
            await writeTravelSupportAudit(
              tx,
              user.id,
              travelSupportId,
              "TRAVEL_SUPPORT_PROCESS_STATUS_CHANGED",
              {
                changedFields: changedFields.filter(
                  (field) =>
                    field === "transferStatus" ||
                    field === "accommodationStatus",
                ),
              },
            );
          }
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      ),
    );
  } catch (error) {
    if (error instanceof TravelSupportRuleError) return ruleErrorState(error);
    if (isPrismaError(error, "P2025")) {
      return { message: "Seyahat destek kaydı bulunamadı." };
    }
    if (isPrismaError(error, "P2034")) {
      return {
        message: "Kayıt aynı anda değiştirildi. Yenileyip tekrar deneyin.",
      };
    }
    console.error("Seyahat destek kaydı güncellenemedi.", {
      errorCode: getPrismaErrorCode(error) ?? "UNKNOWN",
    });
    return { message: "Seyahat destek kaydı güncellenirken hata oluştu." };
  }

  revalidatePath("/travel-support");
  revalidatePath(`/travel-support/${travelSupportId}`);
  redirect(`/travel-support/${travelSupportId}`);
}

export async function changeTravelSupportStatusAction(
  _previousState: TravelSupportActionState,
  formData: FormData,
): Promise<TravelSupportActionState> {
  const user = await requireRoles(...travelSupportManagementRoles);
  const travelSupportId = readTravelSupportId(formData);
  const statusValue = formData.get("status");
  const status =
    typeof statusValue === "string"
      ? parseTravelSupportStatus(statusValue)
      : null;
  if (!travelSupportId) return { message: "Seyahat destek kaydı bulunamadı." };
  if (!status) {
    return {
      message: "Geçerli bir organizasyon durumu seçin.",
      fieldErrors: { status: "Geçerli bir organizasyon durumu seçin." },
    };
  }

  try {
    await withSerializableRetry(() =>
      prisma.$transaction(
        async (tx) => {
          const current = await tx.patientTravelSupport.findUnique({
            where: { id: travelSupportId },
            select: { status: true },
          });
          if (!current) {
            throw new TravelSupportRuleError("Seyahat destek kaydı bulunamadı.");
          }
          if (current.status === status) return;
          await tx.patientTravelSupport.update({
            where: { id: travelSupportId },
            data: { status },
            select: { id: true },
          });
          await writeTravelSupportAudit(
            tx,
            user.id,
            travelSupportId,
            "TRAVEL_SUPPORT_STATUS_CHANGED",
            { previousStatus: current.status, status },
          );
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      ),
    );
  } catch (error) {
    if (error instanceof TravelSupportRuleError) return ruleErrorState(error);
    if (isPrismaError(error, "P2034")) {
      return {
        message: "Kayıt aynı anda değiştirildi. Yenileyip tekrar deneyin.",
      };
    }
    console.error("Seyahat destek durumu değiştirilemedi.", {
      errorCode: getPrismaErrorCode(error) ?? "UNKNOWN",
    });
    return { message: "Seyahat destek durumu değiştirilirken hata oluştu." };
  }

  revalidatePath("/travel-support");
  revalidatePath(`/travel-support/${travelSupportId}`);
  return { message: "Organizasyon durumu güncellendi.", messageType: "success" };
}

export async function updateTravelSupportTaskStatusAction(
  _previousState: TravelSupportActionState,
  formData: FormData,
): Promise<TravelSupportActionState> {
  const user = await requireRoles(...travelSupportManagementRoles);
  const travelSupportId = readTravelSupportId(formData);
  const taskName = formData.get("task");
  const statusValue = formData.get("status");
  const status =
    typeof statusValue === "string"
      ? parseTravelSupportTaskStatus(statusValue)
      : null;
  if (!travelSupportId) return { message: "Seyahat destek kaydı bulunamadı." };
  if (
    (taskName !== "transferStatus" && taskName !== "accommodationStatus") ||
    !status
  ) {
    return { message: "Geçerli bir organizasyon alt durumu seçin." };
  }

  try {
    await withSerializableRetry(() =>
      prisma.$transaction(
        async (tx) => {
          const current = await tx.patientTravelSupport.findUnique({
            where: { id: travelSupportId },
            select: {
              transferStatus: true,
              accommodationStatus: true,
            },
          });
          if (!current) {
            throw new TravelSupportRuleError("Seyahat destek kaydı bulunamadı.");
          }
          const previousStatus = current[taskName];
          if (previousStatus === status) return;
          await tx.patientTravelSupport.update({
            where: { id: travelSupportId },
            data:
              taskName === "transferStatus"
                ? { transferStatus: status }
                : { accommodationStatus: status },
            select: { id: true },
          });
          await writeTravelSupportAudit(
            tx,
            user.id,
            travelSupportId,
            "TRAVEL_SUPPORT_PROCESS_STATUS_CHANGED",
            { task: taskName, previousStatus, status },
          );
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      ),
    );
  } catch (error) {
    if (error instanceof TravelSupportRuleError) return ruleErrorState(error);
    if (isPrismaError(error, "P2034")) {
      return {
        message: "Kayıt aynı anda değiştirildi. Yenileyip tekrar deneyin.",
      };
    }
    console.error("Seyahat alt süreci güncellenemedi.", {
      errorCode: getPrismaErrorCode(error) ?? "UNKNOWN",
    });
    return { message: "Transfer veya konaklama durumu güncellenirken hata oluştu." };
  }

  revalidatePath(`/travel-support/${travelSupportId}`);
  return { message: "Alt süreç durumu güncellendi.", messageType: "success" };
}
