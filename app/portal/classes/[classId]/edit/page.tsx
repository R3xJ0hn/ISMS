import { academicSelection } from "@/lib/academics/calendar";
import { notFound, redirect } from "next/navigation";
import { PortalFormPage } from "@/components/portal/page-header";
import { visibleClassTeacherWhere } from "@/lib/teachers/records";
import { requireAdmin } from "@/lib/auth";
import { parseClassId } from "@/lib/classes/validation";
import { getClassFormOptions } from "@/lib/classes/options";
import { prisma } from "@/lib/prisma";
import { AddTeacherPrompt } from "../../teacher-prompt";
import { ClassForm } from "../../class-form";

export default async function EditClassPage({ params }: { params: Promise<{ classId: string }> }) {
  await requireAdmin();
  const id = parseClassId((await params).classId);
  if (id === null) notFound();

  const [classRecord, options] = await Promise.all([
    prisma.class.findUnique({
      where: { id, teacher: visibleClassTeacherWhere },
      select: { archives: { select: { id: true }, take: 1 }, id: true, classCode: true, status: true, schoolYear: true, ...academicSelection, sectionName: true, yearLevel: true, teacherId: true, branchId: true, programId: true, subjectId: true, subjectName: true, students: { select: { studentId: true } } },
    }),
    getClassFormOptions(),
  ]);
  if (!classRecord) notFound();
  if (classRecord.status === "locked" || classRecord.archives.length) redirect("/portal/classes/" + id);
  const { id: classId, classCode, teacherId, branchId, programId, subjectId, subjectName, students: roster, ...values } = classRecord;

  return (
    <PortalFormPage backHref="/portal/classes" backLabel="Back to classes"
      label="Classes" title="Edit class" description={`Update the teacher and details for ${subjectName}, ${classRecord.sectionName}. The teacher manages their Google Sheets link.`}>
      {options.teachers.length > 0 ? (
        <ClassForm
          {...options}
          mode="edit"
          classId={classId.toString()}
          classCode={classCode}
          existingTerm={{ id: String(classRecord.academicTermId), name: classRecord.academicTerm.name }}
          values={{
            ...values,
            term: String(classRecord.academicTermId),
            teacherId: teacherId.toString(),
            branchId: branchId?.toString() ?? "",
            programId: programId?.toString() ?? "",
            subjectId: subjectId?.toString() ?? "",
            studentIds: roster.map(({ studentId }) => studentId.toString()),
          }}
        />
      ) : (
        <AddTeacherPrompt />
      )}
    </PortalFormPage>
  );
}
