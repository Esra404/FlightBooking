import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { Role } from "@/generated/prisma/enums";
import type { CurrentUser } from "@/lib/auth/session";
import { getActiveDoctorId } from "@/lib/auth/doctor-access";
import { travelSupportWhereForUser } from "@/lib/travel-support/access-scope";

export async function travelSupportWhereForCurrentUser(
  user: CurrentUser,
): Promise<Prisma.PatientTravelSupportWhereInput> {
  const doctorId =
    user.role === Role.DOCTOR ? await getActiveDoctorId(user.id) : null;
  return travelSupportWhereForUser(user, doctorId);
}
