import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Role } from "@/generated/prisma/enums";
import { TravelSupportForm } from "@/components/travel-support/travel-support-form";
import { requireRoles } from "@/lib/auth/authorization";
import { prisma } from "@/lib/prisma";

const ROLE_LABELS: Record<Role, string> = {
  ADMIN: "Yönetici",
  STAFF: "Personel",
  DOCTOR: "Doktor",
};

export default async function NewTravelSupportPage() {
  await requireRoles(Role.ADMIN, Role.STAFF);
  const users = await prisma.user.findMany({
    where: {
      isActive: true,
      role: { in: [Role.ADMIN, Role.STAFF, Role.DOCTOR] },
      OR: [{ role: { not: Role.DOCTOR } }, { doctor: { is: { isActive: true } } }],
    },
    select: { id: true, name: true, role: true },
    orderBy: { name: "asc" },
  });

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <header className="border-b border-[var(--line)] pb-5">
        <Link
          className="mb-4 inline-flex min-h-9 items-center gap-2 rounded-sm text-sm font-medium text-[var(--muted)] outline-none hover:text-[var(--accent-strong)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          href="/travel-support"
        >
          <ArrowLeft aria-hidden="true" size={16} />
          Seyahat destek kayıtlarına dön
        </Link>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
          Seyahat ve Transfer Desteği
        </p>
        <h1 className="mt-1 text-2xl font-semibold text-[var(--ink)]">
          Yeni Seyahat Destek Kaydı
        </h1>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Hastanın seyahat ve organizasyon ihtiyaçlarını kaydedin.
        </p>
      </header>
      <section className="min-w-0 rounded-md border border-[var(--line)] bg-white p-5 sm:p-7">
        <TravelSupportForm
          assignees={users.map((user) => ({
            id: user.id,
            label: user.name,
            roleLabel: ROLE_LABELS[user.role],
          }))}
          mode="create"
        />
      </section>
    </div>
  );
}
