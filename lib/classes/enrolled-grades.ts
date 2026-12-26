import type { ClassSummaryStudent } from "./spreadsheet";
import { matchClassStudentProfiles } from "./student-preview";
import type { RosterDatabaseRecord } from "./roster-data";
import { formatStudentName } from "@/lib/utils";

export type ClassStudentGrades = Pick<ClassSummaryStudent,
  "periodGrades" | "periods" | "average" | "remarks" | "note">;

export function gradeRosterStudent({ student }: { student: RosterDatabaseRecord & { userImage: string | null } }) {
  const { id, studentNumber, lastName, firstName, middleName, suffix, userImage } = student;
  return {
    id: String(id), studentNumber, lastName, firstName, middleName, suffix,
    name: formatStudentName(student), imageUrl: userImage,
  };
}

type GradeRosterStudent = ReturnType<typeof gradeRosterStudent>;
export type EnrolledClassStudent = GradeRosterStudent & {
  grades: ClassStudentGrades | null;
};

/** Keep enrollment authoritative; attach grades only through unambiguous student numbers. */
export function mergeEnrolledStudentGrades(
  roster: readonly GradeRosterStudent[], summary: readonly ClassSummaryStudent[],
): EnrolledClassStudent[] {
  const profiles = matchClassStudentProfiles(summary, roster);
  const byId = new Map(roster.map(student => [student.id, student]));
  const grades = new Map<string, ClassStudentGrades>();
  for (const row of summary) {
    const profile = row.archived ? byId.get(row.studentId ?? "") : profiles.get(row.studentNumber.trim());
    if (profile) grades.set(profile.id, {
      periodGrades: row.periodGrades, periods: row.periods, average: row.average, remarks: row.remarks, note: row.note,
    });
  }
  return roster.map((student) => ({
    ...student, grades: grades.get(student.id) ?? null,
  }));
}
