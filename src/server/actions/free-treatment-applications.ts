"use server";

import { Prisma, Role } from "@/generated/prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { writeAuditLog } from "@/lib/audit/write-audit-log";
import { getChangedFields } from "@/lib/audit/changed-fields";
import { requireRoles } from "@/lib/auth/authorization";
import { freeTreatmentApplicationWhereForUser } from "@/lib/free-treatment-applications/access";
import { prisma } from "@/lib/prisma";
import {
  FREE_TREATMENT_APPLICATION_ID_PATTERN,
  freeTreatmentApplicationInputFromFormData,
  parseFreeTreatmentApplicationStatus,
  validateFreeTreatmentApplicationInput,
  type FreeTreatmentApplicationActionState,
} from "@/lib/validations/free-treatment-application";
import {
  validatePatientInput,
  type PatientFormInput,
} from "@/lib/validations/patient";

const applicationManagementRoles = [Role.ADMIN, Role.STAFF] as const;
const applicationRoles = [Role.ADMIN, Role.STAFF, Role.DOCTOR] as const;

class ApplicationRuleError extends Error {}
class ApplicationLinkRaceError extends Error {}

function readId(formData: FormData, key: string): string | null {
  const value = formData.get(key);
  return typeof value === "string" &&
    FREE_TREATMENT_APPLICATION_ID_PATTERN.test(value)
    ? value
    : null;
}

function readOptionalId(
  formData: FormData,
  key: string,
): { valid: true; id: string | null } | { valid: false } {
  const value = formData.get(key);
  if (value === null) return { valid: true, id: null };
  if (typeof value !== "string") return { valid: false };
  const id = value.trim();
  if (!id) return { valid: true, id: null };
  return FREE_TREATMENT_APPLICATION_ID_PATTERN.test(id)
    ? { valid: true, id }
    : { valid: false };
}

function getPrismaErrorCode(error: unknown): string | null {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
  )
    ? error.code
    : null;
}

function isPrismaError(error: unknown, code: string): boolean {
  return getPrismaErrorCode(error) === code;
}

async function ensureAssigneeIsEligible(
  tx: Prisma.TransactionClient,
  userId: string | null,
): Promise<void> {
  if (!userId) return;

  const assignee = await tx.user.findUnique({
    where: { id: userId },
    select: {
      role: true,
      isActive: true,
      doctor: { select: { isActive: true } },
    },
  });
  if (
    !assignee?.isActive ||
    ![Role.ADMIN, Role.STAFF, Role.DOCTOR].includes(assignee.role) ||
    (assignee.role === Role.DOCTOR && !assignee.doctor?.isActive)
  ) {
    throw new ApplicationRuleError(
      "Aktif bir klinik kullanıcısı veya doktor seçin.",
    );
  }
}

async function ensureAssigneeMatchesPatient(
  tx: Prisma.TransactionClient,
  userId: string | null,
  patientId: string | null,
): Promise<void> {
  if (!userId || !patientId) return;

  const patient = await tx.patient.findUnique({
    where: { id: patientId },
    select: { doctorId: true },
  });
  await ensureAssigneeMatchesDoctor(tx, userId, patient?.doctorId ?? null);
}

async function ensureAssigneeMatchesDoctor(
  tx: Prisma.TransactionClient,
  userId: string | null,
  doctorId: string | null,
): Promise<void> {
  if (!userId) return;
  const assignee = await tx.user.findUnique({
    where: { id: userId },
    select: { role: true, doctor: { select: { id: true } } },
  });
  if (
    assignee?.role === Role.DOCTOR &&
    assignee.doctor?.id !== doctorId
  ) {
    throw new ApplicationRuleError(
      "Atanan doktor ile hastanın sorumlu doktoru eşleşmelidir.",
    );
  }
}

export async function createFreeTreatmentApplicationAction(
  _previousState: FreeTreatmentApplicationActionState,
  formData: FormData,
): Promise<FreeTreatmentApplicationActionState> {
  const user = await requireRoles(...applicationManagementRoles);
  const validation = validateFreeTreatmentApplicationInput(
    freeTreatmentApplicationInputFromFormData(formData),
  );
  if (!validation.success) {
    return {
      message: "Lütfen başvuru bilgilerini kontrol edin.",
      fieldErrors: validation.errors,
    };
  }

  const assignee = readOptionalId(formData, "assignedToUserId");
  if (!assignee.valid) {
    return {
      message: "Sorumlu kullanıcı seçimini kontrol edin.",
      fieldErrors: { assignedToUserId: "Geçerli bir sorumlu seçin." },
    };
  }
  const assignedToUserId = assignee.id;

  let applicationId: string;
  try {
    const application = await prisma.$transaction(async (tx) => {
      await ensureAssigneeIsEligible(tx, assignedToUserId || null);
      const created = await tx.freeTreatmentApplication.create({
        data: {
          ...validation.data,
          assignedToUserId,
          createdByUserId: user.id,
        },
        select: { id: true },
      });
      await writeAuditLog(tx, {
        userId: user.id,
        action: "FREE_TREATMENT_APPLICATION_CREATED",
        entity: "FreeTreatmentApplication",
        entityId: created.id,
      });
      if (assignedToUserId) {
        await writeAuditLog(tx, {
          userId: user.id,
          action: "FREE_TREATMENT_APPLICATION_ASSIGNED",
          entity: "FreeTreatmentApplication",
          entityId: created.id,
          metadata: { previousAssigneeUserId: null, assignedToUserId },
        });
      }
      return created;
    });
    applicationId = application.id;
  } catch (error) {
    if (error instanceof ApplicationRuleError) {
      return { message: error.message };
    }
    console.error("Ücretsiz tedavi planı başvurusu oluşturulamadı.", {
      errorCode: getPrismaErrorCode(error) ?? "UNKNOWN",
    });
    return { message: "Başvuru kaydedilirken bir hata oluştu." };
  }

  revalidatePath("/free-treatment-applications");
  redirect(`/free-treatment-applications/${applicationId}`);
}

export async function updateFreeTreatmentApplicationAction(
  _previousState: FreeTreatmentApplicationActionState,
  formData: FormData,
): Promise<FreeTreatmentApplicationActionState> {
  const user = await requireRoles(...applicationManagementRoles);
  const applicationId = readId(formData, "applicationId");
  if (!applicationId) return { message: "Başvuru bulunamadı." };

  const validation = validateFreeTreatmentApplicationInput(
    freeTreatmentApplicationInputFromFormData(formData),
  );
  if (!validation.success) {
    return {
      message: "Lütfen başvuru bilgilerini kontrol edin.",
      fieldErrors: validation.errors,
    };
  }

  const assignee = readOptionalId(formData, "assignedToUserId");
  if (!assignee.valid) {
    return {
      message: "Sorumlu kullanıcı seçimini kontrol edin.",
      fieldErrors: { assignedToUserId: "Geçerli bir sorumlu seçin." },
    };
  }
  const assignedToUserId = assignee.id;

  try {
    await prisma.$transaction(async (tx) => {
      const current = await tx.freeTreatmentApplication.findUnique({
        where: { id: applicationId },
        select: {
          firstName: true,
          lastName: true,
          phone: true,
          email: true,
          requestDescription: true,
          applicationNotes: true,
          applicationDate: true,
          assignedToUserId: true,
          patientId: true,
        },
      });
      if (!current) throw new ApplicationRuleError("Başvuru bulunamadı.");
      const nextAssignee = assignedToUserId || null;
      if (current.assignedToUserId !== nextAssignee) {
        await ensureAssigneeIsEligible(tx, nextAssignee);
        await ensureAssigneeMatchesPatient(
          tx,
          nextAssignee,
          current.patientId,
        );
      }
      const changedFields = getChangedFields(current, validation.data);
      const assigneeChanged = current.assignedToUserId !== nextAssignee;
      if (changedFields.length === 0 && !assigneeChanged) return;

      await tx.freeTreatmentApplication.update({
        where: { id: applicationId },
        data: {
          ...validation.data,
          assignedToUserId: nextAssignee,
        },
        select: { id: true },
      });
      if (changedFields.length > 0) {
        await writeAuditLog(tx, {
          userId: user.id,
          action: "FREE_TREATMENT_APPLICATION_UPDATED",
          entity: "FreeTreatmentApplication",
          entityId: applicationId,
          metadata: { changedFields },
        });
      }
      if (assigneeChanged) {
        await writeAuditLog(tx, {
          userId: user.id,
          action: "FREE_TREATMENT_APPLICATION_ASSIGNED",
          entity: "FreeTreatmentApplication",
          entityId: applicationId,
          metadata: {
            previousAssigneeUserId: current.assignedToUserId,
            assignedToUserId: nextAssignee,
          },
        });
      }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof ApplicationRuleError) {
      return { message: error.message };
    }
    if (isPrismaError(error, "P2034")) {
      return {
        message: "Başvuru aynı anda değiştirildi. Yenileyip tekrar deneyin.",
      };
    }
    console.error("Ücretsiz tedavi planı başvurusu güncellenemedi.", {
      errorCode: getPrismaErrorCode(error) ?? "UNKNOWN",
    });
    return { message: "Başvuru güncellenirken bir hata oluştu." };
  }

  revalidatePath("/free-treatment-applications");
  revalidatePath(`/free-treatment-applications/${applicationId}`);
  redirect(`/free-treatment-applications/${applicationId}`);
}

export async function changeFreeTreatmentApplicationStatusAction(
  _previousState: FreeTreatmentApplicationActionState,
  formData: FormData,
): Promise<FreeTreatmentApplicationActionState> {
  const user = await requireRoles(...applicationRoles);
  const applicationId = readId(formData, "applicationId");
  const statusValue = formData.get("status");
  const status =
    typeof statusValue === "string"
      ? parseFreeTreatmentApplicationStatus(statusValue)
      : null;
  if (!applicationId) return { message: "Başvuru bulunamadı." };
  if (!status) {
    return {
      message: "Geçerli bir başvuru durumu seçin.",
      fieldErrors: { status: "Geçerli bir durum seçin." },
    };
  }

  const accessWhere = await freeTreatmentApplicationWhereForUser(user);
  try {
    await prisma.$transaction(async (tx) => {
      const current = await tx.freeTreatmentApplication.findFirst({
        where: { AND: [{ id: applicationId }, accessWhere] },
        select: { status: true },
      });
      if (!current) throw new ApplicationRuleError("Başvuru bulunamadı.");
      if (current.status === status) return;

      await tx.freeTreatmentApplication.update({
        where: { id: applicationId },
        data: { status },
        select: { id: true },
      });
      await writeAuditLog(tx, {
        userId: user.id,
        action: "FREE_TREATMENT_APPLICATION_STATUS_CHANGED",
        entity: "FreeTreatmentApplication",
        entityId: applicationId,
        metadata: { previousStatus: current.status, status },
      });
    });
  } catch (error) {
    if (error instanceof ApplicationRuleError) {
      return { message: error.message };
    }
    console.error("Ücretsiz tedavi planı başvuru durumu değiştirilemedi.", {
      errorCode: getPrismaErrorCode(error) ?? "UNKNOWN",
    });
    return { message: "Başvuru durumu değiştirilirken bir hata oluştu." };
  }

  revalidatePath("/free-treatment-applications");
  revalidatePath(`/free-treatment-applications/${applicationId}`);
  return { message: "Başvuru durumu güncellendi.", messageType: "success" };
}

export async function updateFreeTreatmentApplicationAssessmentAction(
  _previousState: FreeTreatmentApplicationActionState,
  formData: FormData,
): Promise<FreeTreatmentApplicationActionState> {
  const user = await requireRoles(...applicationRoles);
  const applicationId = readId(formData, "applicationId");
  const assessmentValue = formData.get("assessmentNotes");
  const assessmentNotes =
    typeof assessmentValue === "string" ? assessmentValue.trim() : "";
  if (!applicationId) return { message: "Başvuru bulunamadı." };
  if (assessmentNotes.length > 10000) {
    return {
      message: "Değerlendirme notunu kontrol edin.",
      fieldErrors: {
        assessmentNotes: "Değerlendirme notu en fazla 10000 karakter olabilir.",
      },
    };
  }

  const accessWhere = await freeTreatmentApplicationWhereForUser(user);
  try {
    await prisma.$transaction(async (tx) => {
      const current = await tx.freeTreatmentApplication.findFirst({
        where: { AND: [{ id: applicationId }, accessWhere] },
        select: { assessmentNotes: true },
      });
      if (!current) throw new ApplicationRuleError("Başvuru bulunamadı.");
      const nextValue = assessmentNotes || null;
      if (current.assessmentNotes === nextValue) return;

      await tx.freeTreatmentApplication.update({
        where: { id: applicationId },
        data: { assessmentNotes: nextValue },
        select: { id: true },
      });
      await writeAuditLog(tx, {
        userId: user.id,
        action: "FREE_TREATMENT_APPLICATION_ASSESSMENT_UPDATED",
        entity: "FreeTreatmentApplication",
        entityId: applicationId,
      });
    });
  } catch (error) {
    if (error instanceof ApplicationRuleError) {
      return { message: error.message };
    }
    console.error("Başvuru değerlendirme notu kaydedilemedi.", {
      errorCode: getPrismaErrorCode(error) ?? "UNKNOWN",
    });
    return { message: "Değerlendirme notu kaydedilirken bir hata oluştu." };
  }

  revalidatePath(`/free-treatment-applications/${applicationId}`);
  return { message: "Değerlendirme notu kaydedildi.", messageType: "success" };
}

export async function assignFreeTreatmentApplicationAction(
  _previousState: FreeTreatmentApplicationActionState,
  formData: FormData,
): Promise<FreeTreatmentApplicationActionState> {
  const user = await requireRoles(...applicationManagementRoles);
  const applicationId = readId(formData, "applicationId");
  const assignee = readOptionalId(formData, "assignedToUserId");
  if (!applicationId) return { message: "Başvuru bulunamadı." };
  if (!assignee.valid) {
    return {
      message: "Sorumlu kullanıcı seçimini kontrol edin.",
      fieldErrors: { assignedToUserId: "Geçerli bir sorumlu seçin." },
    };
  }
  const assignedToUserId = assignee.id;

  try {
    await prisma.$transaction(async (tx) => {
      const current = await tx.freeTreatmentApplication.findUnique({
        where: { id: applicationId },
        select: { assignedToUserId: true, patientId: true },
      });
      if (!current) throw new ApplicationRuleError("Başvuru bulunamadı.");
      const nextAssignee = assignedToUserId || null;
      if (current.assignedToUserId === nextAssignee) return;
      await ensureAssigneeIsEligible(tx, nextAssignee);
      await ensureAssigneeMatchesPatient(tx, nextAssignee, current.patientId);

      await tx.freeTreatmentApplication.update({
        where: { id: applicationId },
        data: { assignedToUserId: nextAssignee },
        select: { id: true },
      });
      await writeAuditLog(tx, {
        userId: user.id,
        action: "FREE_TREATMENT_APPLICATION_ASSIGNED",
        entity: "FreeTreatmentApplication",
        entityId: applicationId,
        metadata: {
          previousAssigneeUserId: current.assignedToUserId,
          assignedToUserId: nextAssignee,
        },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof ApplicationRuleError) {
      return { message: error.message };
    }
    if (isPrismaError(error, "P2034")) {
      return {
        message: "Başvuru aynı anda değiştirildi. Yenileyip tekrar deneyin.",
      };
    }
    console.error("Başvuru sorumlusu atanamadı.", {
      errorCode: getPrismaErrorCode(error) ?? "UNKNOWN",
    });
    return { message: "Sorumlu atanırken bir hata oluştu." };
  }

  revalidatePath("/free-treatment-applications");
  revalidatePath(`/free-treatment-applications/${applicationId}`);
  return { message: "Sorumlu kullanıcı güncellendi.", messageType: "success" };
}

export async function linkFreeTreatmentApplicationPatientAction(
  _previousState: FreeTreatmentApplicationActionState,
  formData: FormData,
): Promise<FreeTreatmentApplicationActionState> {
  const user = await requireRoles(...applicationManagementRoles);
  const applicationId = readId(formData, "applicationId");
  const patientId = readId(formData, "patientId");
  if (!applicationId) return { message: "Başvuru bulunamadı." };
  if (!patientId) {
    return {
      message: "Geçerli bir hasta seçin.",
      fieldErrors: { patientId: "Geçerli bir hasta seçin." },
    };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const [application, patient] = await Promise.all([
        tx.freeTreatmentApplication.findUnique({
          where: { id: applicationId },
          select: { patientId: true, assignedToUserId: true },
        }),
        tx.patient.findUnique({
          where: { id: patientId },
            select: { id: true, isActive: true, doctorId: true },
        }),
      ]);
      if (!application) throw new ApplicationRuleError("Başvuru bulunamadı.");
      if (!patient?.isActive) {
        throw new ApplicationRuleError("Aktif bir hasta kaydı seçin.");
      }
      if (application.patientId === patient.id) return;
      await ensureAssigneeMatchesPatient(
        tx,
        application.assignedToUserId,
        patient.id,
      );

      await tx.freeTreatmentApplication.update({
        where: { id: applicationId },
        data: { patientId: patient.id },
        select: { id: true },
      });
      await writeAuditLog(tx, {
        userId: user.id,
        action: "FREE_TREATMENT_APPLICATION_PATIENT_LINKED",
        entity: "FreeTreatmentApplication",
        entityId: applicationId,
        metadata: {
          previousPatientId: application.patientId,
          patientId: patient.id,
        },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof ApplicationRuleError) {
      return { message: error.message };
    }
    if (isPrismaError(error, "P2034")) {
      return {
        message: "Başvuru aynı anda değiştirildi. Yenileyip tekrar deneyin.",
      };
    }
    console.error("Başvuru hasta kaydıyla ilişkilendirilemedi.", {
      errorCode: getPrismaErrorCode(error) ?? "UNKNOWN",
    });
    return { message: "Hasta kaydı ilişkilendirilirken bir hata oluştu." };
  }

  revalidatePath("/free-treatment-applications");
  revalidatePath(`/free-treatment-applications/${applicationId}`);
  return { message: "Hasta kaydı başvuruya ilişkilendirildi.", messageType: "success" };
}

export async function createPatientFromFreeTreatmentApplicationAction(
  _previousState: FreeTreatmentApplicationActionState,
  formData: FormData,
): Promise<FreeTreatmentApplicationActionState> {
  const user = await requireRoles(...applicationManagementRoles);
  const applicationId = readId(formData, "applicationId");
  const doctorValue = formData.get("doctorId");
  const doctorId = typeof doctorValue === "string" ? doctorValue.trim() : "";
  if (!applicationId) return { message: "Başvuru bulunamadı." };
  if (!FREE_TREATMENT_APPLICATION_ID_PATTERN.test(doctorId)) {
    return {
      message: "Sorumlu doktor seçin.",
      fieldErrors: { doctorId: "Geçerli bir doktor seçin." },
    };
  }

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await prisma.$transaction(
        async (tx) => {
          const application =
            await tx.freeTreatmentApplication.findUnique({
              where: { id: applicationId },
              select: {
                firstName: true,
                lastName: true,
                phone: true,
                email: true,
                patientId: true,
                assignedToUserId: true,
              },
            });
          if (!application) {
            throw new ApplicationRuleError("Başvuru bulunamadı.");
          }
          if (application.patientId) return;

          const doctor = await tx.doctor.findFirst({
            where: { id: doctorId, isActive: true },
            select: { id: true },
          });
          if (!doctor) {
            throw new ApplicationRuleError("Aktif sorumlu doktor seçin.");
          }
          await ensureAssigneeMatchesDoctor(
            tx,
            application.assignedToUserId,
            doctor.id,
          );

          const patientInput: PatientFormInput = {
            firstName: application.firstName,
            lastName: application.lastName,
            doctorId: doctor.id,
            phone: application.phone,
            email: application.email ?? "",
            dateOfBirth: "",
            address: "",
            notes: "",
          };
          const patientValidation = validatePatientInput(patientInput);
          if (!patientValidation.success) {
            throw new ApplicationRuleError(
              "Başvuru iletişim bilgileri hasta kaydına uygun değil; başvuruyu düzenleyin.",
            );
          }

          const patient = await tx.patient.create({
            data: patientValidation.data,
            select: { id: true },
          });
          const linked = await tx.freeTreatmentApplication.updateMany({
            where: { id: applicationId, patientId: null },
            data: { patientId: patient.id },
          });
          if (linked.count !== 1) throw new ApplicationLinkRaceError();

          await writeAuditLog(tx, {
            userId: user.id,
            action: "PATIENT_CREATED",
            entity: "Patient",
            entityId: patient.id,
          });
          await writeAuditLog(tx, {
            userId: user.id,
            action: "FREE_TREATMENT_APPLICATION_PATIENT_CREATED",
            entity: "FreeTreatmentApplication",
            entityId: applicationId,
            metadata: { patientId: patient.id },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
      break;
    } catch (error) {
      if (error instanceof ApplicationLinkRaceError) continue;
      if (error instanceof ApplicationRuleError) {
        return { message: error.message };
      }
      if (isPrismaError(error, "P2034") && attempt < 2) continue;
      if (isPrismaError(error, "P2034")) {
        return {
          message: "Başvuru eşzamanlı değiştirildi. Yenileyip tekrar deneyin.",
        };
      }
      console.error("Başvurudan hasta kaydı oluşturulamadı.", {
        errorCode: getPrismaErrorCode(error) ?? "UNKNOWN",
      });
      return { message: "Hasta kaydı oluşturulurken bir hata oluştu." };
    }
  }

  revalidatePath("/patients");
  revalidatePath("/free-treatment-applications");
  revalidatePath(`/free-treatment-applications/${applicationId}`);
  redirect(`/free-treatment-applications/${applicationId}?patientCreated=1`);
}
