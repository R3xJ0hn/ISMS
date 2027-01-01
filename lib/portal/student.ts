import { requireAdmin, requireSession } from "@/lib/auth";
import type { Prisma } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { literalInsensitiveEquality, normalizeEmail } from "@/lib/utils";
import { redirect } from "next/navigation";
import { studentClassTeacherWhere, visibleClassTeacherWhere } from "@/lib/teachers/records";

const studentIdentitySelection = {
  id: true, firstName: true, middleName: true, lastName: true, suffix: true, studentNumber: true,
} as const;

/** Resolve one literal email; case-only legacy duplicates never identify an arbitrary student. */
export async function findStudentByEmail<const Selection extends Prisma.StudentSelect>(
  emailAddress: string,
  select: Selection,
) {
  const email = normalizeEmail(emailAddress);
  if (!email) return null;
  const students = await prisma.student.findMany({
    where: { studentStatus: "Active", email: literalInsensitiveEquality(email) }, select, take: 2,
  });
  return students.length === 1 ? students[0] : null;
}

/** Uses the verified session only; route parameters cannot choose another student's identity. */
export async function getCurrentStudent() {
  const session = await requireSession();
  if (session.role !== "student") redirect("/portal");
  return findStudentByEmail(session.email, studentIdentitySelection);
}

/** Admin records also cover former students and students without a portal account. */
export async function getManagedGradeStudent(studentId: bigint) {
  await requireAdmin();
  return prisma.student.findUnique({ where: { id: studentId }, select: studentIdentitySelection });
}

export function studentClassMembershipWhere(studentId: bigint, viewer: "student" | "admin" = "student") {
  const students = { some: { studentId } };
  if (viewer === "admin") return { students, teacher: visibleClassTeacherWhere };
  return {
    students,
    OR: [
      { teacher: studentClassTeacherWhere },
      { archives: { some: { grades: { some: { studentId } } } } },
    ],
  };
}
