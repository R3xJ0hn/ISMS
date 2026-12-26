import { archiveLabel } from "./archived-grades";
import { getStudentRecordReport } from "./student";
import { getClassCalendar, type ClassCalendar } from "@/lib/academics/calendar";
import { getClassPeriodVisibility } from "./period-visibility";
import { getEmployeeFullName } from "@/lib/employees/names";
import { firstQueryValue, formatStudentName } from "@/lib/utils";
import type { ClassSummaryStudent } from "./spreadsheet";

export type StudentClassGrade = Pick<
  ClassSummaryStudent,
  "periodGrades" | "average" | "remarks" | "note"
> & {
  classId: string;
  classCode: string;
  archiveLabel: string | null;
  subject: string;
  code: string | null;
  units: string | null;
  instructorName: string;
  sectionName: string;
  schoolYear: string;
  term: string;
  calendar: ClassCalendar;
  periodVisibility: Record<string, boolean>;
  availability: "available" | "hidden" | "not_connected" | "unavailable";
  message: string | null;
};

export async function getStudentClassGrades({
  schoolYear,
  term,
}: { schoolYear?: string | string[]; term?: string | string[] } = {}) {
  let selectedYear = firstQueryValue(schoolYear).trim(),
    selectedTerm = firstQueryValue(term).trim();
  const report = await getStudentRecordReport({
    choose: (rows) => {
      selectedYear ||= rows[0]?.schoolYear ?? "";
      const matching = rows.filter((r) => r.schoolYear === selectedYear);
      selectedTerm ||= matching[0] ? String(matching[0].academicTermId) : "";
      return matching.filter((r) => String(r.academicTermId) === selectedTerm);
    },
  });
  const schoolYears = [...new Set(report.allClasses.map((row) => row.schoolYear))];
  const termLabels = new Map<string, string>();
  for (const row of report.allClasses) {
    if (row.schoolYear === selectedYear) {
      termLabels.set(String(row.academicTermId), `${row.academicTerm.scheme.name} / ${row.academicTerm.name}`);
    }
  }
  const terms = [...termLabels].map(([value, label]) => ({ value, label }));
  const grades: StudentClassGrade[] = report.classes.map(({ row, result }) => {
    const calendar = getClassCalendar(row);
    return {
      classId: String(row.id),
      classCode: row.classCode,
      archiveLabel: archiveLabel(row),
      subject: row.subject?.name ?? row.subjectName,
      code: row.subject?.code ?? null,
      units: row.subject?.units?.toString() ?? null,
      instructorName: getEmployeeFullName(row.teacher.employee),
      sectionName: row.sectionName,
      schoolYear: row.schoolYear,
      term: row.academicTerm.name,
      calendar,
      periodVisibility: getClassPeriodVisibility(calendar),
      ...(result.success
        ? {
            periodGrades: result.record.periodGrades,
            average: result.record.average,
            remarks: result.record.remarks,
            note: result.record.note,
          }
        : { periodGrades: {}, average: null, remarks: null, note: null }),
      availability: result.success
        ? "available"
        : !calendar.periods.some((p) => p.visible)
          ? "hidden"
          : !row.spreadsheetUrl && !archiveLabel(row)
            ? "not_connected"
            : "unavailable",
      message: result.success ? null : result.message,
    };
  });
  return {
    student: report.student
      ? {
          name: formatStudentName(report.student),
          studentNumber: report.student.studentNumber,
        }
      : null,
    schoolYears,
    schoolYear: selectedYear || null,
    term: selectedTerm,
    terms,
    grades,
    message:
      report.message ??
      (!grades.length
        ? "No classes are assigned to you for this school year and term."
        : null),
  };
}
export type StudentClassGradesReport = Awaited<
  ReturnType<typeof getStudentClassGrades>
>;
