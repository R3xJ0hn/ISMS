import { studentGradeStatus } from "./archived-grades";
import { getStudentGradeIndex, type StudentClassInfo } from "./student";
import { getClassCalendar } from "@/lib/academics/calendar";
import { getEmployeeFullName } from "@/lib/employees/names";
import { normalizeEquivalent } from "@/lib/grade-equivalence";
import { firstQueryValue, formatStudentName } from "@/lib/utils";
import type { StudentClassworkResult } from "./spreadsheet";

type GradeIndex = Awaited<ReturnType<typeof getStudentGradeIndex>>;

function subjectDetails(row: StudentClassInfo, viewer: GradeIndex["viewer"]) {
  return {
    classId: String(row.id),
    classCode: row.classCode,
    schoolYear: row.schoolYear,
    gradeStatus: studentGradeStatus(row),
    subject: row.subject?.name ?? row.subjectName,
    code: row.subject?.code ?? null,
    units: row.subject?.units?.toString() ?? null,
    instructorName: getEmployeeFullName(row.teacher.employee),
    sectionName: row.sectionName,
    calendar: getClassCalendar(row, viewer),
  };
}

function classGrade(row: StudentClassInfo, result: StudentClassworkResult, viewer: GradeIndex["viewer"]) {
  const subject = subjectDetails(row, viewer);
  return {
    ...subject,
    archived: row.archives.length > 0,
    periodGrades: result.success ? result.record.periodGrades : {},
    average: result.success ? result.record.average : null,
    remarks: result.success ? normalizeEquivalent(result.record.remarks) ?? result.record.remarks : null,
    note: result.success ? result.record.note : null,
    availability: result.success ? "available"
      : !subject.calendar.periods.some(p => p.visible) ? "hidden"
      : !row.spreadsheetUrl && row.status !== "locked" && !row.archives.length ? "not_connected"
      : "unavailable",
    message: result.success ? null : result.message,
  } as const;
}

export type StudentClassGrade = ReturnType<typeof classGrade>;
export type GradeFilters = { schoolYear: string; term: string; classId: string };
export type GradeQuery = Partial<Record<keyof GradeFilters, string | string[]>>;

/** Self-service always derives identity from the session, never from query parameters. */
export async function getStudentClassGrades(query?: GradeQuery) {
  return buildReport(await getStudentGradeIndex(), query);
}

export async function getManagedStudentGrades(studentId: bigint, query?: GradeQuery) {
  return buildReport(await getStudentGradeIndex(studentId), query);
}

function buildReport(index: GradeIndex, { schoolYear, term, classId }: GradeQuery = {}) {
  const { student, rows, viewer } = index;
  const schoolYears = [...new Set(rows.map(row => row.schoolYear))];
  const selectedYear = firstQueryValue(schoolYear).trim();
  const selectedTerm = firstQueryValue(term).trim();
  const selectedClass = firstQueryValue(classId).trim();
  const termOptions = new Map<string, { value: string; label: string; scheme: string }>();
  const subjects = rows.map(row => {
    const { academicTerm } = row;
    const value = String(row.academicTermId);
    termOptions.set(value, { value, label: academicTerm.name, scheme: academicTerm.scheme.name });
    return {
      value: String(row.id),
      label: `${row.classCode} · ${row.subject?.name ?? row.subjectName}`,
      schoolYear: row.schoolYear,
      term: value,
    };
  });
  const terms = [...termOptions.values()];
  const selected = rows.filter(row =>
    (!selectedYear || row.schoolYear === selectedYear) &&
    (!selectedTerm || String(row.academicTermId) === selectedTerm) &&
    (!selectedClass || String(row.id) === selectedClass),
  );
  const load = index.load(selected);

  // Each result stays on the server and is awaited only inside its own Suspense boundary.
  const grades = load ? selected.map(row => ({
    ...subjectDetails(row, viewer),
    result: load(row)
      .then(entry => entry && classGrade(entry.row, entry.result, viewer))
      .catch(() => classGrade(row, { success: false, message: "Unable to load this grade. Refresh to try again." }, viewer)),
  })) : [];

  return {
    viewer,
    student: student ? { id: student.id, name: formatStudentName(student), studentNumber: student.studentNumber } : null,
    schoolYears,
    schoolYear: selectedYear,
    term: selectedTerm,
    classId: selectedClass,
    terms,
    subjects,
    grades,
    message: !student ? "The student record is not available. Contact the registrar."
      : !rows.length ? "No classes are assigned to this student yet."
      : !grades.length ? "No classes match these filters. Clear the filters to see all grades."
      : null,
  };
}

export type StudentGradesReport = Awaited<ReturnType<typeof getStudentClassGrades>>;
export type StudentGradeRow = StudentGradesReport["grades"][number];
