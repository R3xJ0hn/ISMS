import Link from "next/link";
import { Plus } from "lucide-react";
import { PortalPageHeader } from "@/components/portal/page-header";
import { Button } from "@/components/ui/button";
import { requireGradeStaff } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getEmployeeFullName } from "@/lib/employees/names";
import { classListItem, classListSelection } from "@/lib/classes/student-preview";
import { classListOrderBy, compareClassRecords } from "@/lib/classes/grouping";
import { AddTeacherPrompt } from "./teacher-prompt";
import { ClassesTable } from "./classes-table";
import { classTeacherFilter } from "@/lib/classes/options";
import { visibleClassTeacherWhere } from "@/lib/teachers/records";

export default async function ClassesManagementPage() {
  const admin = await requireGradeStaff();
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
    admin.role === "registrar" ? null : classTeacherFilter(admin).then(where => prisma.employee.count({ where })),
  ]);

  return (
    <main className="flex min-w-0 flex-1 flex-col gap-4 p-3 sm:p-4 md:px-6">
      <PortalPageHeader label="Management" title="Manage Classes" inlineActions
        description={`${classes.length} ${classes.length === 1 ? "class" : "classes"} across all terms`}>
        {admin.role !== "registrar" && <Button asChild className="bg-violet-700 text-white hover:bg-violet-800">
          <Link href="/portal/classes/new" title="Add class"><Plus aria-hidden="true" /><span className="sr-only min-[380px]:not-sr-only">Add class</span></Link>
        </Button>}
      </PortalPageHeader>
      {admin.role !== "registrar" && teacherCount === 0 && <AddTeacherPrompt />}
      <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-card shadow-sm" aria-label="Class assignments">
        <ClassesTable classes={classes.sort(compareClassRecords).map((classRecord) => ({
          ...classListItem(classRecord),
          canManage: admin.role !== "registrar",
          teacherEmail: classRecord.teacher.user?.email ?? classRecord.teacher.employee.emailAddress,
          teacherName: getEmployeeFullName(classRecord.teacher.employee),
          branchId: classRecord.branchId?.toString() ?? null,
          programLabel: classRecord.program ? classRecord.program.code + " — " + classRecord.program.label : null,
        }))} />
      </section>
    </main>
  );
}
