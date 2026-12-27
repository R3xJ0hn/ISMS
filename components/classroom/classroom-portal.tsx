import type { ReactNode } from "react";
import { prisma } from "@/lib/prisma";
import { formatStudentName, getEmailDisplayName, normalizeEmail, parseId } from "@/lib/utils";
import { getEmployeeFullName } from "@/lib/employees/names";
import { ClassroomShell } from "./classroom-shell";
import type { SchoolBrand } from "@/lib/public/site";

export async function ClassroomPortal({ session, brand, children }: {
  brand: SchoolBrand;
  session: { id: string; email: string; role: "teacher" | "student" };
  children: ReactNode;
}) {
  const userId = parseId(session.id);
  const validId = userId !== null && userId > 0n && userId <= 9223372036854775807n;
  const profileSelection = { firstName: true, middleName: true, lastName: true, suffix: true, userImage: true } as const;
  const email = normalizeEmail(session.email);
  const [user, teacher, students] = await Promise.all([
    validId ? prisma.user.findUnique({ where: { id: userId }, select: { userImage: true } }) : null,
    validId && session.role === "teacher" ? prisma.teacher.findUnique({ where: { userId }, select: { employee: { select: profileSelection } } }) : null,
    session.role === "student" ? prisma.student.findMany({ where: { email: { equals: email.replace(/[\\%_]/g, (character) => `\\${character}`), mode: "insensitive" } }, select: profileSelection, take: 2 }) : [],
  ]);
  const profileName = teacher ? getEmployeeFullName(teacher.employee) : students.length === 1 ? formatStudentName(students[0]) : null;
  const displayName = profileName && profileName !== "Name not set" ? profileName : getEmailDisplayName(email, session.role === "teacher" ? "Teacher" : "Student");
  const profileImage = (teacher?.employee.userImage ?? (students.length === 1 ? students[0].userImage : null))?.trim();
  const avatarUrl = profileImage || user?.userImage?.trim() || null;
  return <ClassroomShell brand={brand} role={session.role} displayName={displayName} email={session.email} avatarUrl={avatarUrl}>{children}</ClassroomShell>;
}
