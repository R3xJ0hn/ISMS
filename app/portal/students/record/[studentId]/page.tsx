import { notFound, redirect } from "next/navigation";
import { PortalFormPage } from "@/components/portal/page-header";
import { StudentIdentity } from "@/components/portal/student-identity";
import { StudentRecordSections, type StudentRecordQuery } from "@/components/portal/student-record";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatAddress, formatAge, formatDate, formatStudentName, parseRecordId } from "@/lib/utils";

/** Cross-match identities use student IDs; management detail routes use application IDs. */
export default async function StudentRecordPage({ params, searchParams }: {
  params: Promise<{ studentId: string }>;
  searchParams?: Promise<StudentRecordQuery>;
}) {
  await requireAdmin();
  const id = parseRecordId((await params).studentId, { canonical: true });
  if (!id) notFound();
  const student = await prisma.student.findUnique({
    where: { id },
    include: { address: true, applications: { orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 1, select: { id: true } } },
  });
  if (!student) notFound();
  const query = await searchParams;
  if (student.applications[0]) {
    const href = `/portal/students/${student.applications[0].id}`;
    redirect(query?.tab === "grades" ? `${href}?tab=grades` : href);
  }
  const name = formatStudentName(student);
  const fields = [
    ["Student number", student.studentNumber], ["Email", student.email],
    ["Birth date", formatDate(student.birthDate)], ["Age", formatAge(student.birthDate)],
    ["Gender", student.gender], ["Phone", student.phone], ["Place of birth", student.birthplace],
    ["Citizenship", student.citizenship], ["Address", formatAddress(student.address)],
  ];
  return (
    <PortalFormPage label="Student record" title={name} description="Saved student information. No admission application is linked to this record yet."
      backHref="/portal/students" backLabel="Back to students" className="p-3 pt-0 md:p-4 md:pt-0">
      <div className="mx-auto w-full min-w-0 max-w-7xl">
        <StudentRecordSections
          studentId={student.id}
          href={`/portal/students/record/${student.id}`}
          query={query}
          details={
            <dl className="grid gap-5 rounded-2xl border bg-card p-5 shadow-xs sm:grid-cols-2">
              {fields.map(([label, value]) => <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 wrap-anywhere text-sm font-medium">{value || "Not provided"}</dd></div>)}
            </dl>
          }
        >
          <StudentIdentity id={String(student.id)} name={name} imageUrl={student.userImage}
            secondary={<span className="block text-xs text-muted-foreground">Student No. {student.studentNumber || "Pending"}</span>} />
        </StudentRecordSections>
      </div>
    </PortalFormPage>
  );
}
