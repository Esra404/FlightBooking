import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Role } from "@/generated/prisma/enums";
import { ApplicationForm } from "@/components/free-treatment-applications/application-form";
import { requireRoles } from "@/lib/auth/authorization";
import { prisma } from "@/lib/prisma";
import { FREE_TREATMENT_APPLICATION_ID_PATTERN } from "@/lib/validations/free-treatment-application";

const ASSIGNEE_ROLE_LABELS: Record<Role, string> = {
  ADMIN: "Yönetici",
  STAFF: "Personel",
  DOCTOR: "Doktor",
};

export default async function EditFreeTreatmentApplicationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireRoles(Role.ADMIN, Role.STAFF);
  const { id } = await params;
  if (!FREE_TREATMENT_APPLICATION_ID_PATTERN.test(id)) notFound();

  const [application, users] = await Promise.all([
    prisma.freeTreatmentApplication.findUnique({
      where: { id },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        phone: true,
        email: true,
        requestDescription: true,
        applicationNotes: true,
        applicationDate: true,
        assignedToUserId: true,
        assignedTo: {
          select: {
            id: true,
            name: true,
            role: true,
            isActive: true,
            doctor: { select: { isActive: true } },
          },
        },
      },
    }),
    prisma.user.findMany({
      where: {
        isActive: true,
        role: { in: [Role.ADMIN, Role.STAFF, Role.DOCTOR] },
        OR: [{ role: { not: Role.DOCTOR } }, { doctor: { is: { isActive: true } } }],
      },
      select: { id: true, name: true, role: true },
      orderBy: { name: "asc" },
    }),
  ]);
  if (!application) notFound();

  const assignees = users.map((assignee) => ({
    id: assignee.id,
    name: assignee.name,
    roleLabel: ASSIGNEE_ROLE_LABELS[assignee.role],
  }));
  if (
    application.assignedTo &&
    !assignees.some((assignee) => assignee.id === application.assignedTo?.id)
  ) {
    assignees.push({
      id: application.assignedTo.id,
      name: application.assignedTo.name,
      roleLabel: `${ASSIGNEE_ROLE_LABELS[application.assignedTo.role]}${
        !application.assignedTo.isActive ||
        (application.assignedTo.role === Role.DOCTOR &&
          !application.assignedTo.doctor?.isActive)
          ? " (Pasif)"
          : ""
      }`,
    });
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <header className="border-b border-[var(--line)] pb-5">
        <Link
          className="mb-4 inline-flex min-h-9 items-center gap-2 rounded-sm text-sm font-medium text-[var(--muted)] outline-none hover:text-[var(--accent-strong)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          href={`/free-treatment-applications/${id}`}
        >
          <ArrowLeft aria-hidden="true" size={16} />
          Başvuru detayına dön
        </Link>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
          Başvuru Yönetimi
        </p>
        <h1 className="mt-1 text-2xl font-semibold text-[var(--ink)]">
          Başvuruyu Düzenle
        </h1>
        <p className="mt-2 text-sm text-[var(--muted)]">
          {application.firstName} {application.lastName}
        </p>
      </header>
      <section className="rounded-md border border-[var(--line)] bg-white p-5 sm:p-7">
        <ApplicationForm
          applicationId={id}
          assignees={assignees}
          initialAssigneeId={application.assignedToUserId ?? ""}
          initialValues={{
            firstName: application.firstName,
            lastName: application.lastName,
            phone: application.phone,
            email: application.email ?? "",
            requestDescription: application.requestDescription,
            applicationNotes: application.applicationNotes ?? "",
            applicationDate: application.applicationDate.toISOString().slice(0, 10),
          }}
          mode="edit"
        />
      </section>
    </div>
  );
}
