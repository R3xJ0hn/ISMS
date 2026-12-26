import { archiveWithGrades, archivedRecord, withOfficialGrades } from "./archived-grades";
import { getEmployeeFullName } from "@/lib/employees/names";
import { forEachConcurrent, formatStudentName } from "@/lib/utils";
import { classListItem, classListSelection, classSummary, classSummarySelection } from "./student-preview";
import "server-only";
import {
  getClassCalendar,
  calendarVersion,
} from "@/lib/academics/calendar";
import { prisma } from "@/lib/prisma";
import {
  getCurrentStudent,
  studentClassMembershipWhere,
} from "@/lib/portal/student";
import { classListOrderBy, compareClassRecords } from "./grouping";
import {
  getStudentClasswork,
  type ClassSummaryStudent,
  type StudentClassworkResult,
} from "./spreadsheet";
import {
  getSpreadsheetId,
  normalizeSpreadsheetUrl,
  parseClassId,
} from "./validation";
import {
  getClassPeriodVisibility,
  getVisiblePeriodGrades,
} from "./period-visibility";
import { getStudentSpreadsheetErrorMessage } from "./spreadsheet-errors";
import type { Prisma } from "@/lib/generated/prisma/client";

const studentClassSelection = {
  ...classSummarySelection,
  archives: archiveWithGrades(),
  subject: { select: { name: true, code: true, units: true } },
  teacher: {
    select: {
      employee: {
        select: {
          firstName: true,
          middleName: true,
          lastName: true,
          suffix: true,
        },
      },
    },
  },
} satisfies Prisma.ClassSelect;
export type StudentAssignedClass = Prisma.ClassGetPayload<{
  select: typeof studentClassSelection;
}>;
const unavailable =
  "Your class records are unavailable right now. Ask your teacher to check the spreadsheet and your student number, then try again.";

/** One bounded loader for Grades, Classwork and To-dos. Revalidate identity and enrollment after remote reads. */
export async function getStudentRecordReport(
  options: {
    classId?: bigint;
    ongoing?: boolean;
    choose?: (rows: StudentAssignedClass[]) => StudentAssignedClass[];
  } = {},
) {
  let student = await getCurrentStudent();
  if (!student)
    return {
      student: null,
      allClasses: [] as StudentAssignedClass[],
      classes: [] as {
        row: StudentAssignedClass;
        result: StudentClassworkResult;
      }[],
      message: "Your student record is not available. Contact the registrar.",
    };
  const id = student.id,
    number = student.studentNumber?.trim() || null;
  const load = async () => {
    const rows = await prisma.class.findMany({
      where: {
        ...studentClassMembershipWhere(id),
        ...(options.classId ? { id: options.classId } : {}),
        ...(options.ongoing ? { status: "ongoing" as const } : {}),
      },
      select: { ...studentClassSelection, archives: archiveWithGrades(id) },
      orderBy: classListOrderBy,
    });
    return rows.sort(compareClassRecords).map(withOfficialGrades);
  };
  const choose = options.choose ?? ((rows) => rows);
  let allClasses = await load();
  let selected = choose(allClasses);
  const initial = new Map(selected.map((row) => [String(row.id), row]));
  function requestKey(row: StudentAssignedClass) {
    if (row.archives.length || row.status === "locked") return null;
    const sheetId = row.spreadsheetUrl && getSpreadsheetId(row.spreadsheetUrl);
    return number && sheetId ? JSON.stringify([sheetId, number, calendarVersion(getClassCalendar(row))]) : null;
  }
  const requests = new Map<string, StudentAssignedClass>();
  for (const row of initial.values()) {
    const id = requestKey(row);
    if (id && getClassCalendar(row).periods.some((p) => p.visible))
      requests.set(id, row);
  }
  const results = new Map<string, StudentClassworkResult>();
  await forEachConcurrent([...requests], 3, async ([id, row]) => {
    try {
      results.set(id, await getStudentClasswork(row.spreadsheetUrl!, number!, getClassCalendar(row)));
    } catch {
      results.set(id, { success: false, message: unavailable });
    }
  });
  if (requests.size) {
    const current = await getCurrentStudent();
    if (
      !current ||
      current.id !== id ||
      (current.studentNumber?.trim() || null) !== number
    )
      return {
        student: null,
        allClasses: [],
        classes: [],
        message:
          "Your student record changed while records were loading. Refresh the page.",
      };
    student = current;
    allClasses = await load();
    selected = choose(allClasses);
  }
  const classes = selected.map((row) => {
    const calendar = getClassCalendar(row),
      original = initial.get(String(row.id));
    let result: StudentClassworkResult;
    if (!calendar.periods.some((p) => p.visible))
      result = {
        success: false,
        message: "Your teacher has hidden all grading periods for this class.",
      };
    else if (row.archives.length || row.status === "locked") {
      const saved = row.archives[0]?.grades.find(g => g.studentId === id);
      if (!saved) result = { success: false, message: "The registrar has not published an official grade for this class yet." };
      else {
        const grade = archivedRecord(saved);
        result = { success: true, record: { ...grade, ...getVisiblePeriodGrades(grade, getClassPeriodVisibility(calendar)) }, periods: [] };
      }
    }
    else if (!row.spreadsheetUrl)
      result = {
        success: false,
        message: "Your teacher has not connected this class spreadsheet yet.",
      };
    else if (!number)
      result = {
        success: false,
        message:
          "Your student number is not available yet. Contact the registrar.",
      };
    else if (
      !original ||
      calendarVersion(getClassCalendar(original)) !==
        calendarVersion(calendar) ||
      normalizeSpreadsheetUrl(original.spreadsheetUrl ?? "") !==
        normalizeSpreadsheetUrl(row.spreadsheetUrl)
    )
      result = {
        success: false,
        message:
          "The class changed while records were loading. Refresh the page.",
      };
    else {
      const response = results.get(requestKey(row) ?? "");
      if (!response) result = { success: false, message: unavailable };
      else if (!response.success)
        result = {
          success: false,
          message:
            getStudentSpreadsheetErrorMessage(response.code) ?? unavailable,
          ...(response.code ? { code: response.code } : {}),
        };
      else if (response.record.studentNumber.trim() !== number)
        result = {
          success: false,
          message:
            "Your spreadsheet record cannot be matched safely. Contact your teacher.",
        };
      else {
        const visibility = getClassPeriodVisibility(calendar);
        result = {
          success: true,
          record: {
            studentNumber: response.record.studentNumber,
            studentName: response.record.studentName,
            periods: calendar.periods.map(({ key, name }) => ({ key, name })),
            ...getVisiblePeriodGrades(response.record, visibility),
          },
          periods: response.periods.filter((p) => visibility[p.key]),
        };
      }
    }
    return { row, result };
  });
  return { student, allClasses, classes, message: null };
}

export async function getStudentClasses() {
  const student = await getCurrentStudent();
  if (!student) return [];
  const rows = await prisma.class.findMany({
    where: studentClassMembershipWhere(student.id),
    select: { ...classListSelection, teacher: studentClassSelection.teacher },
    orderBy: classListOrderBy,
  });
  return rows.sort(compareClassRecords).map((row) => ({
    ...classListItem(row),
    teacherName: getEmployeeFullName(row.teacher.employee),
  }));
}
export type StudentClassGrades =
  | { success: true; record: ClassSummaryStudent | null }
  | { success: false; message: string };
export async function getStudentClass(classId: string) {
  const id = parseClassId(classId);
  if (!id) return null;
  const report = await getStudentRecordReport({ classId: id });
  const entry = report.classes[0];
  if (!entry || !report.student) return null;
  const { row, result } = entry;
  return {
    ...classSummary(row),
    teacherName: getEmployeeFullName(row.teacher.employee),
    student: {
      name: formatStudentName(report.student),
      studentNumber: report.student.studentNumber,
    },
    calendar: getClassCalendar(row),
    periodVisibility: getClassPeriodVisibility(row),
    grades: result.success
      ? { success: true as const, record: result.record }
      : result,
    classwork: row.archives.length || row.status === "locked"
      ? { success: false as const, message: "Only final grade records are retained. Activities are not archived." }
      : result.success
      ? { success: true as const, periods: result.periods }
      : result,
  };
}
