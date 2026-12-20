import Link from "next/link";
import { Plus } from "lucide-react";
import { PortalCount, PortalPageHeader } from "@/components/portal/page-header";
import { Button } from "@/components/ui/button";
import { requireSuperAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getEmployeeFullName } from "@/lib/employees/names";
import { classListItem, classListSelection } from "@/lib/classes/student-preview";
import { classListOrderBy, compareClassRecords } from "@/lib/classes/grouping";
import { AddTeacherPrompt } from "./teacher-prompt";
import { ClassesTable } from "./classes-table";
import { assignableTeacherEmployeeWhere, visibleClassTeacherWhere } from "@/lib/teachers/records";

export default async function ClassesManagementPage() {
  const admin = await requireSuperAdmin();
  const [classes, teacherCount] = await Promise.all([
    prisma.class.findMany({
      where: { teacher: visibleClassTeacherWhere },
      orderBy: classListOrderBy,
      select: {
        ...classListSelection,
        branchId: true,
        teacher: { select: { employee: { select: { firstName: true, middleName: true, lastName: true, suffix: true, emailAddress: true } }, user: { select: { email: true } } } },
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
      {teacherCount === 0 && <AddTeacherPrompt />}
      <section className="overflow-hidden rounded-lg border border-border bg-card shadow-sm" aria-label="Class assignments">
        <ClassesTable classes={classes.sort(compareClassRecords).map((classRecord) => ({
          ...classListItem(classRecord),
          teacherEmail: classRecord.teacher.user?.email ?? classRecord.teacher.employee.emailAddress,
          teacherName: getEmployeeFullName(classRecord.teacher.employee),
          branchId: classRecord.branchId?.toString() ?? null,
          programLabel: classRecord.program ? classRecord.program.code + " — " + classRecord.program.label : null,
        }))} />
      </section>
    </main>
  );
}
