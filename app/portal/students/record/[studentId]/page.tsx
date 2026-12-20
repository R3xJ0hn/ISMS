import { notFound, redirect } from "next/navigation";
import { PortalFormPage } from "@/components/portal/page-header";
import { StudentIdentity } from "@/components/portal/student-identity";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatAddress, formatDate, formatStudentName, parseRecordId } from "@/lib/utils";

/** Cross-match identities use student IDs; management detail routes use application IDs. */
export default async function StudentRecordPage({ params }: { params: Promise<{ studentId: string }> }) {
  await requireAdmin();
  const id = parseRecordId((await params).studentId, { canonical: true });
  if (!id) notFound();
  const student = await prisma.student.findUnique({
    where: { id },
    include: { address: true, applications: { orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 1, select: { id: true } } },
  });
  if (!student) notFound();
  if (student.applications[0]) redirect(`/portal/students/${student.applications[0].id}`);
  const name = formatStudentName(student);
  const fields = [
    ["Student number", student.studentNumber], ["Email", student.email], ["Birth date", formatDate(student.birthDate)],
    ["Gender", student.gender], ["Phone", student.phone], ["Place of birth", student.birthplace],
    ["Citizenship", student.citizenship], ["Address", formatAddress(student.address)],
  ];
  return (
    <PortalFormPage label="Student record" title={name} description="Saved student information. No admission application is linked to this record yet."
      backHref="/portal/students" backLabel="Back to students">
      <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
        <StudentIdentity id={String(student.id)} name={name} imageUrl={student.userImage} />
        <dl className="mt-6 grid gap-5 sm:grid-cols-2">
          {fields.map(([label, value]) => <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 break-words text-sm font-medium">{value || "Not provided"}</dd></div>)}
        </dl>
      </section>
    </PortalFormPage>
  );
}
