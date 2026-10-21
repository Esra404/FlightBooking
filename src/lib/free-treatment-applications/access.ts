import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { Role } from "@/generated/prisma/enums";
import type { CurrentUser } from "@/lib/auth/session";
import { getActiveDoctorId } from "@/lib/auth/doctor-access";
import { freeTreatmentApplicationWhere } from "@/lib/free-treatment-applications/access-scope";

export async function freeTreatmentApplicationWhereForUser(
  user: CurrentUser,
): Promise<Prisma.FreeTreatmentApplicationWhereInput> {
  if (user.role !== Role.DOCTOR) {
    return freeTreatmentApplicationWhere(user, null);
  }
  const doctorId = await getActiveDoctorId(user.id);
  return freeTreatmentApplicationWhere(user, doctorId);
}
