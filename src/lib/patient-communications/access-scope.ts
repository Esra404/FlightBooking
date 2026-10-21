import { Role } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import type { CurrentUser } from "@/lib/auth/session";

export function patientCommunicationWhereForUser(
  user: CurrentUser,
): Prisma.PatientCommunicationWhereInput {
  if (user.role !== Role.DOCTOR) return {};
  return { createdByUserId: user.id };
}

export function doctorCanManagePatientCommunication(input: {
  userId: string;
  doctorId: string | null;
  createdByUserId: string;
  patientDoctorId: string | null;
}): boolean {
  return Boolean(
    input.doctorId &&
    input.createdByUserId === input.userId &&
    input.patientDoctorId === input.doctorId,
  );
}
