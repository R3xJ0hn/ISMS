import { notFound, redirect } from "next/navigation";
import { visibleClassTeacherWhere } from "@/lib/teachers/records";
import { requireAdmin } from "@/lib/auth";
import { parseClassId } from "@/lib/classes/validation";
import { getClassFormOptions } from "@/lib/classes/options";
import { prisma } from "@/lib/prisma";
import { ClassFormUnavailable } from "../../teacher-prompt";
import { ClassForm } from "../../class-form";

export default async function EditClassPage({ params }: { params: Promise<{ classId: string }> }) {
  await requireAdmin();
  const id = parseClassId((await params).classId);
  if (id === null) notFound();

  const [classRecord, options] = await Promise.all([
    prisma.class.findUnique({
      where: { id, teacher: visibleClassTeacherWhere },
      select: {
        id: true,
        classCode: true,
        status: true,
        schoolYear: true,
        academicTermId: true,
        academicTerm: { select: { name: true } },
        sectionName: true,
        yearLevel: true,
        teacherId: true,
        branchId: true,
        programId: true,
        subjectId: true,
        subjectName: true,
        students: {
          orderBy: [{ student: { lastName: "asc" } }, { student: { firstName: "asc" } }, { studentId: "asc" }],
          select: { studentId: true },
        },
        archives: { select: { id: true }, take: 1 },
      },
    }),
    getClassFormOptions(),
  ]);
  if (!classRecord) notFound();
  if (classRecord.status === "locked" || classRecord.archives.length) redirect("/portal/classes/" + id);
  if (!options.teachers.length) return <ClassFormUnavailable title="Edit class" />;

  const termId = String(classRecord.academicTermId);
  return (
    <ClassForm
      {...options}
      mode="edit"
      classId={String(classRecord.id)}
      classCode={classRecord.classCode}
      subjectName={classRecord.subjectName}
      existingTerm={{ id: termId, name: classRecord.academicTerm.name }}
      values={{
        schoolYear: classRecord.schoolYear,
        term: termId,
        yearLevel: classRecord.yearLevel,
        sectionName: classRecord.sectionName,
        status: classRecord.status,
        teacherId: String(classRecord.teacherId),
        branchId: classRecord.branchId?.toString() ?? "",
        programId: classRecord.programId?.toString() ?? "",
        subjectId: classRecord.subjectId?.toString() ?? "",
        studentIds: classRecord.students.map(({ studentId }) => String(studentId)),
      }}
    />
  );
}
