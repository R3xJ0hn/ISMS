import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatClassRosterName } from "@/lib/classes/roster-cross-match";
import { getEmployeeFullName } from "@/lib/employees/names";
import { assignableTeacherEmployeeWhere } from "@/lib/teachers/records";

/** A regular administrator must exclude the same reserved account as the Super Admin. */
export async function classTeacherFilter(staff: { role: string; email: string }, db: Pick<typeof prisma, "user"> = prisma) {
  const owner = staff.role === "superAdmin" ? staff :
    await db.user.findFirst({ where: { role: "superAdmin" }, select: { email: true } });
  return assignableTeacherEmployeeWhere(owner?.email ?? "");
}

export async function getClassFormOptions() {
  const admin = await requireAdmin();
  const [teachers, students, branches, programs, subjects, schemes] =
    await Promise.all([
      prisma.employee.findMany({
        where: await classTeacherFilter(admin),
        orderBy: [{ lastName: "asc" }, { firstName: "asc" }, { id: "asc" }],
        select: {
          id: true,
          firstName: true,
          middleName: true,
          lastName: true,
          suffix: true,
          emailAddress: true,
          teacher: { select: { user: { select: { emailVerified: true } } } },
        },
      }),
      prisma.student.findMany({
        orderBy: [{ lastName: "asc" }, { firstName: "asc" }, { id: "asc" }],
        select: {
          id: true,
          studentNumber: true,
          firstName: true,
          middleName: true,
          lastName: true,
          suffix: true,
          userImage: true,
        },
      }),
      prisma.branch.findMany({
        orderBy: { title: "asc" },
        select: { id: true, title: true },
      }),
      prisma.program.findMany({
        orderBy: [{ label: "asc" }, { id: "asc" }],
        select: {
          id: true,
          code: true,
          label: true,
          programType: true,
          academicSchemeId: true,
          branchPrograms: { select: { branchId: true } },
          programSubjects: { select: { subjectId: true } },
        },
      }),
      prisma.subject.findMany({
        orderBy: [{ name: "asc" }, { id: "asc" }],
        select: { id: true, name: true, code: true },
      }),
      prisma.academicScheme.findMany({
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          terms: {
            orderBy: { position: "asc" },
            select: { id: true, name: true },
          },
        },
      }),
    ]);
  return {
    teachers: teachers.map((teacher) => ({
      id: teacher.id.toString(),
      name: getEmployeeFullName(teacher),
      email: teacher.emailAddress,
      accountStatus: teacher.teacher?.user
        ? teacher.teacher.user.emailVerified ? "Active" : "Email unverified"
        : "Account setup pending",
    })),
    students: students.map((student) => ({
      id: student.id.toString(),
      name: formatClassRosterName(student),
      lastName: student.lastName,
      firstName: student.firstName,
      middleName: student.middleName,
      suffix: student.suffix,
      studentNumber: student.studentNumber,
      userImage: student.userImage ?? null,
    })),
    branches: branches.map((branch) => ({
      id: branch.id.toString(),
      title: branch.title,
    })),
    programs: programs.map((program) => ({
      id: program.id.toString(),
      code: program.code,
      label: program.label,
      programType: program.programType,
      schemeId: program.academicSchemeId?.toString() ?? null,
      branchIds: program.branchPrograms.map((entry) =>
        entry.branchId.toString(),
      ),
      subjectIds: program.programSubjects.map((entry) =>
        entry.subjectId.toString(),
      ),
    })),
    schemes: schemes.map((s) => ({
      id: String(s.id),
      name: s.name,
      terms: s.terms.map((t) => ({ id: String(t.id), name: t.name })),
    })),
    subjects: subjects.map((subject) => ({
      id: subject.id.toString(),
      name: subject.name,
      code: subject.code,
    })),
  };
}
