import { PortalCount, PortalPageHeader } from "@/components/portal/page-header";
import { requireAdmin } from "@/lib/auth";
import { ApplicationStatus } from "@/lib/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { formatDateTime } from "@/lib/utils";
import { StudentsTable, type StudentTableRow } from "./students-table";

// Check both sides of the email match, including students outside this page.
// Multiple applications for the same student must not create a false conflict.
async function getStudentAccounts() {
  const matches = await prisma.$queryRaw<{ id: bigint; ambiguous: boolean; verified: boolean }[]>`
    SELECT s.id, u.email_verified AS verified,
      COUNT(*) OVER (PARTITION BY lower(trim(s.email))) > 1 AS ambiguous
    FROM students s
    JOIN users u ON lower(trim(u.email)) = lower(trim(s.email))
    WHERE u.role = 'student' AND trim(s.email) <> ''
  `;
  const accounts = new Map<bigint, StudentTableRow["account"]>();
  for (const { id, ambiguous, verified } of matches) {
    accounts.set(id, ambiguous ? "ambiguous" : verified ? "verified" : "unverified");
  }
  return accounts;
}

export default async function StudentsPage() {
  await requireAdmin();

  const [students, accounts] = await Promise.all([prisma.admissionApplication.findMany({
    where: { applicationStatus: ApplicationStatus.approved },
    orderBy: [{ updatedAt: "desc" }, { submittedAt: "desc" }],
    select: {
      id: true,
      studentId: true,
      applicantType: true,
      updatedAt: true,
      branch: { select: { title: true } },
      academicLevel: true,
      program: { select: { label: true, code: true } },
      student: {
        select: {
          email: true, firstName: true, lastName: true, middleName: true, studentStatus: true,
          phone: true, studentNumber: true, suffix: true, userImage: true,
        },
      },
    },
  }), getStudentAccounts()]);

  return (
    <main className="flex flex-1 flex-col gap-6 p-4 md:p-6">
      <PortalPageHeader
        label="Management"
        title="Manage Students"
        description="Find student records, update details, and reactivate returning students."
      >
        <PortalCount count={students.length} label="students" />
      </PortalPageHeader>

      <section className="@container min-w-0 overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <StudentsTable students={students.map(({ studentId, ...application }) => ({
          ...application, id: application.id.toString(), updatedAt: application.updatedAt.toISOString(),
          account: accounts.get(studentId) ?? "none",
          updatedDate: formatDateTime(application.updatedAt),
        }))} />
      </section>
    </main>
  );
}
