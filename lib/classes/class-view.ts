import { archiveWithGrades, archivedRecord, archiveLabel, withOfficialGrades } from "./archived-grades";
import { academicSelection, getClassCalendar } from "@/lib/academics/calendar";
import { requireGradeStaff } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/lib/generated/prisma/client";
import { getClassRosterComparison, type ClassRosterCrossMatchResult } from "./roster-comparison";
import { rosterStudentSelection } from "./roster-data";
import { getClassSummary, type ClassSummaryResult } from "./spreadsheet";
import { parseClassId } from "./validation";
import { visibleClassTeacherWhere } from "@/lib/teachers/records";

const classViewSelection = {
  archives: archiveWithGrades(), updatedAt: true, id: true, classCode: true, status: true, subjectName: true, sectionName: true, branchId: true, programId: true,
  schoolYear: true, ...academicSelection, yearLevel: true, spreadsheetUrl: true,
  branch: { select: { title: true } },
  program: { select: { code: true, label: true } },
  teacher: { select: { employee: { select: { firstName: true, middleName: true, lastName: true, suffix: true } } } },
  students: {
    orderBy: [{ student: { lastName: "asc" } }, { student: { firstName: "asc" } }, { studentId: "asc" }],
    select: { student: { select: { ...rosterStudentSelection, userImage: true } } },
  },
} satisfies Prisma.ClassSelect;

export type ManagedClassCrossMatch = ClassRosterCrossMatchResult;

/** Both the roster and direct cross-match URLs require authorized grade staff before any class reads. */
export async function getManagedClassView(classId: string, includeCrossMatch = false) {
  const session = await requireGradeStaff();
  const id = parseClassId(classId);
  if (id === null) return null;

  const row = await prisma.class.findFirst({
    where: { id, teacher: visibleClassTeacherWhere },
    select: classViewSelection,
  });
  if (!row) return null;
  const record = withOfficialGrades(row);

  // The grade report and INPUT roster are independent. Stream the badge without delaying the grade table.
  const official = record.archives[0];
  const archived = Boolean(official) || record.status === "locked";
  const connected = Boolean(record.spreadsheetUrl?.trim());
  const comparison = includeCrossMatch || (!archived && connected)
    ? getClassRosterComparison(record.spreadsheetUrl, record.students.map(({ student }) => student), { includeProfiles: includeCrossMatch })
    : null;
  let summary: ClassSummaryResult | null = null;
  if (!includeCrossMatch && official) {
    summary = { success: true, students: official.grades.map(archivedRecord) };
  } else if (!includeCrossMatch && !archived && record.spreadsheetUrl?.trim()) {
    try {
      summary = await getClassSummary(record.spreadsheetUrl, getClassCalendar(record));
    } catch {
      console.error("Failed to load the class grade summary.");
      summary = { success: false, message: "Unable to load class grades right now. Please refresh to try again." };
    }
  }
  return {
    canManage: session.role !== "registrar", connected, label: archiveLabel(record),
    record: { ...record, spreadsheetUrl: session.role === "superAdmin" ? record.spreadsheetUrl : null, term: record.academicTerm.name, calendar: getClassCalendar(record) },
    crossMatch: includeCrossMatch ? await comparison : null,
    comparison, summary,
  };
}
