import { Role } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import type { CurrentUser } from "@/lib/auth/session";

const NO_MATCHING_APPLICATION_ID =
  "00000000-0000-0000-0000-000000000000";

export function freeTreatmentApplicationWhere(
  user: CurrentUser,
  doctorId: string | null,
): Prisma.FreeTreatmentApplicationWhereInput {
  if (user.role !== Role.DOCTOR) return {};
  if (!doctorId) return { id: NO_MATCHING_APPLICATION_ID };

  return {
    assignedToUserId: user.id,
    patient: { is: { doctorId } },
  };
}
