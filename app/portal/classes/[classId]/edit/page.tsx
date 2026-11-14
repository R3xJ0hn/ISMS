import { academicSelection } from "@/lib/academics/calendar";
import Link from "next/link";
import { notFound } from "next/navigation";
import { UserPlus } from "lucide-react";
import { PortalFormPage } from "@/components/portal/page-header";
import { Button } from "@/components/ui/button";
import { requireSuperAdmin } from "@/lib/auth";
import { parseClassId } from "@/lib/classes/validation";
import { getClassFormOptions } from "@/lib/classes/options";
import { prisma } from "@/lib/prisma";
import { ClassForm } from "../../class-form";

export default async function EditClassPage({ params }: { params: Promise<{ classId: string }> }) {
  await requireSuperAdmin();
  const id = parseClassId((await params).classId);
  if (id === null) notFound();

  const [classRecord, options] = await Promise.all([
    prisma.class.findUnique({
      where: { id },
      select: { id: true, classCode: true, status: true, schoolYear: true, ...academicSelection, sectionName: true, yearLevel: true, teacherId: true, branchId: true, programId: true, subjectId: true, subjectName: true, students: { select: { studentId: true } } },
    }),
    getClassFormOptions(),
  ]);
  if (!classRecord) notFound();
  const { id: classId, classCode, teacherId, branchId, programId, subjectId, subjectName, students: roster, ...values } = classRecord;
  const { teachers } = options;

  return (
    <PortalFormPage backHref="/portal/classes" backLabel="Back to classes"
      label="Classes" title="Edit class" description={`Update the teacher and details for ${subjectName}, ${classRecord.sectionName}. The teacher manages their Google Sheets link.`}>
      {teachers.length > 0 ? (
        <ClassForm existingTerm={{id:String(classRecord.academicTermId),name:classRecord.academicTerm.name}} mode="edit" classId={classId.toString()} classCode={classCode} values={{ ...values, term: String(classRecord.academicTermId), teacherId: teacherId.toString(), branchId: branchId?.toString() ?? "", programId: programId?.toString() ?? "", subjectId: subjectId?.toString() ?? "", studentIds: roster.map((entry) => entry.studentId.toString()) }} {...options} />
      ) : (
        <section className="max-w-3xl rounded-lg border border-border bg-card p-5 shadow-sm" aria-label="Add a teacher first">
          <h2 className="text-base font-semibold">Add a Teacher employee to update this assignment</h2>
          <p className="mt-2 text-sm text-muted-foreground">Choose a saved, non-resigned employee with the Teacher role. The employee does not need an activated account to receive a class assignment.</p>
          <Button asChild className="mt-4"><Link href="/portal/employees/new"><UserPlus aria-hidden="true" />Add employee</Link></Button>
        </section>
      )}
    </PortalFormPage>
  );
}
