import { academicSelection } from "@/lib/academics/calendar";
import Link from "next/link";
import { Plus, UserPlus } from "lucide-react";
import { PortalCount, PortalPageHeader } from "@/components/portal/page-header";
import { Button } from "@/components/ui/button";
import { requireSuperAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getEmployeeFullName } from "@/lib/employees/names";
import { classStudentPreviewSelection, serializeClassStudentPreviews } from "@/lib/classes/student-preview";
import { ClassesTable } from "./classes-table";
import { assignableTeacherEmployeeWhere, visibleClassTeacherWhere } from "@/lib/teachers/records";

export default async function ClassesManagementPage() {
  const admin = await requireSuperAdmin();
  const [classes, teacherCount] = await Promise.all([
    prisma.class.findMany({
      where: { teacher: visibleClassTeacherWhere },
      orderBy: [{ schoolYear: "desc" }, { academicTerm: { position: "asc" } }, { program: { label: "asc" } }, { programId: "asc" }, { yearLevel: "asc" }, { sectionName: "asc" }, { subjectName: "asc" }],
      select: {
        id: true, classCode: true, status: true, branchId: true, programId: true, schoolYear: true, ...academicSelection, sectionName: true, yearLevel: true,
        subjectName: true, spreadsheetUrl: true,
        teacher: { select: { employee: { select: { firstName: true, middleName: true, lastName: true, suffix: true, emailAddress: true } }, user: { select: { email: true } } } },
        branch: { select: { title: true } },
        program: { select: { code: true, label: true } },
        ...classStudentPreviewSelection,
      },
    }),
    prisma.employee.count({ where: assignableTeacherEmployeeWhere(admin.email) }),
  ]);

  return (
    <main className="flex flex-1 flex-col gap-6 p-4 md:p-6">
      <PortalPageHeader label="Management" title="Manage Classes" description="Classes are grouped by school year, term, program, and year level. Assign teachers and track each class's status.">
        <div className="flex flex-wrap items-center gap-3">
          <PortalCount count={classes.length} label="classes" />
          <Button asChild><Link href="/portal/classes/new"><Plus aria-hidden="true" />Add class</Link></Button>
        </div>
      </PortalPageHeader>
      {teacherCount === 0 && (
        <section className="rounded-lg border border-border bg-card p-5 shadow-sm" aria-label="Add a teacher first">
          <h2 className="text-base font-semibold">Add a Teacher employee to assign classes</h2>
          <p className="mt-2 text-sm text-muted-foreground">Save an employee with the Teacher role first. Classes can be assigned before the employee creates or verifies their account.</p>
          <Button asChild variant="outline" className="mt-4"><Link href="/portal/employees/new"><UserPlus aria-hidden="true" />Add employee</Link></Button>
        </section>
      )}
      <section className="overflow-hidden rounded-lg border border-border bg-card shadow-sm" aria-label="Class assignments">
        <ClassesTable classes={classes.map((classRecord) => ({
          id: classRecord.id.toString(), classCode: classRecord.classCode, status: classRecord.status, schoolYear: classRecord.schoolYear, term: classRecord.academicTerm.name, termId:String(classRecord.academicTermId), termPosition:classRecord.academicTerm.position,
          sectionName: classRecord.sectionName, yearLevel: classRecord.yearLevel,
          subjectName: classRecord.subjectName, teacherEmail: classRecord.teacher.user?.email ?? classRecord.teacher.employee.emailAddress,
          teacherName: getEmployeeFullName(classRecord.teacher.employee), studentCount: classRecord._count.students,
          studentPreviews: serializeClassStudentPreviews(classRecord.students),
          branchId: classRecord.branchId?.toString() ?? null,
          programId: classRecord.programId?.toString() ?? null,
          programCode: classRecord.program?.code ?? null,
          branchTitle: classRecord.branch?.title ?? null,
          programLabel: classRecord.program ? classRecord.program.code + " — " + classRecord.program.label : null,
          spreadsheetLinked: Boolean(classRecord.spreadsheetUrl),
        }))} />
      </section>
    </main>
  );
}
