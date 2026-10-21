import { Role } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import type { CurrentUser } from "@/lib/auth/session";

const NO_MATCHING_PATIENT_ID = "00000000-0000-0000-0000-000000000000";

export function travelSupportWhereForUser(
  user: CurrentUser,
  doctorId: string | null,
): Prisma.PatientTravelSupportWhereInput {
  if (user.role !== Role.DOCTOR) return {};
  if (!doctorId) return { patientId: NO_MATCHING_PATIENT_ID };

  return { patient: { is: { doctorId } } };
}
