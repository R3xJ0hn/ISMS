import { archiveWithGrades, archivedRecord, withOfficialGrades, type GradeVersion } from "./archived-grades";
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
  getManagedGradeStudent,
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
import { getSpreadsheetErrorMessage, getStudentSpreadsheetErrorMessage } from "./spreadsheet-errors";
import type { Prisma } from "@/lib/generated/prisma/client";

const studentClassSelection = {
  ...classSummarySelection,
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
export type StudentClassInfo = Prisma.ClassGetPayload<{
  select: typeof studentClassSelection;
}>;
export type StudentAssignedClass = Omit<StudentClassInfo, "archives"> & { archives: GradeVersion[] };
const unavailable =
  "Your class records are unavailable right now. Ask your teacher to check the spreadsheet and your student number, then try again.";
const studentChanged =
  "Your student record changed while records were loading. Refresh the page.";

type Student = NonNullable<Awaited<ReturnType<typeof getCurrentStudent>>>;
type RecordEntry = { row: StudentAssignedClass; result: StudentClassworkResult };
type GradeViewer = "student" | "admin";

async function loadRecords(studentId: bigint, filter: Prisma.ClassWhereInput, viewer: GradeViewer = "student") {
  const rows = await prisma.class.findMany({
    where: { ...studentClassMembershipWhere(studentId, viewer), ...filter },
    select: { ...studentClassSelection, archives: archiveWithGrades(studentId) },
    orderBy: classListOrderBy,
  });
  return rows.sort(compareClassRecords);
}

function requestKey(row: StudentClassInfo, number: string | null, viewer: GradeViewer = "student") {
  if (!number || row.archives.length || row.status === "locked") return null;
  const sheetId = row.spreadsheetUrl && getSpreadsheetId(row.spreadsheetUrl);
  const calendar = getClassCalendar(row, viewer);
  return sheetId && calendar.periods.some(p => p.visible)
    ? JSON.stringify([sheetId, number, calendarVersion(calendar)])
    : null;
}

async function readSheet(row: StudentClassInfo, number: string, gradesOnly = false): Promise<StudentClassworkResult> {
  try {
    return await getStudentClasswork(row.spreadsheetUrl!, number, getClassCalendar(row), gradesOnly);
  } catch {
    return { success: false, message: unavailable };
  }
}

async function recheckStudent(student: Student, viewer: GradeViewer = "student") {
  const current = viewer === "admin" ? await getManagedGradeStudent(student.id) : await getCurrentStudent();
  return current?.id === student.id && current.studentNumber?.trim() === student.studentNumber?.trim()
    ? current : null;
}

// Project only the student's currently visible results, even if access changed during a read.
function studentRecord(
  row: StudentAssignedClass,
  student: Student,
  original?: StudentClassInfo,
  response?: StudentClassworkResult,
  viewer: GradeViewer = "student",
): RecordEntry {
  const calendar = getClassCalendar(row, viewer);
  const id = student.id, number = student.studentNumber?.trim();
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
      message: "No spreadsheet is connected to this class yet.",
    };
  else if (!number)
    result = {
      success: false,
      message:
        "A student number is required to retrieve grades from the class spreadsheet.",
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
    if (!response) result = { success: false, message: unavailable };
    else if (!response.success)
      result = {
        success: false,
        message: viewer === "admin"
          ? getSpreadsheetErrorMessage(response.code) ?? "Unable to load this grade. Check the class spreadsheet and student number."
          : getStudentSpreadsheetErrorMessage(response.code) ?? unavailable,
        ...(response.code ? { code: response.code } : {}),
      };
    else if (response.record.studentNumber.trim() !== number)
      result = {
        success: false,
        message:
          "The spreadsheet record does not match the enrolled student number.",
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
}

/** Classwork and To-dos consume a complete report with one shared membership recheck. */
export async function getStudentRecordReport(options: { classId?: bigint; ongoing?: boolean } = {}) {
  let student = await getCurrentStudent();
  if (!student) return {
    student: null, classes: [] as RecordEntry[],
    message: "Your student record is not available. Contact the registrar.",
  };
  const number = student.studentNumber?.trim() || null;
  const filter = {
    ...(options.classId ? { id: options.classId } : {}),
    ...(options.ongoing ? { status: "ongoing" as const } : {}),
  };
  const load = async (id: bigint) => (await loadRecords(id, filter)).map(withOfficialGrades);
  let rows = await load(student.id);
  const initial = new Map(rows.map(row => [row.id, row]));
  const requests = new Map<string, StudentAssignedClass>();
  for (const row of rows) {
    const key = requestKey(row, number);
    if (key) requests.set(key, row);
  }
  const results = new Map<string, StudentClassworkResult>();
  if (requests.size) {
    await forEachConcurrent([...requests], 3, async ([key, row]) => {
      results.set(key, await readSheet(row, number!));
    });
    student = await recheckStudent(student);
    if (!student) return { student: null, classes: [], message: studentChanged };
    rows = await load(student.id);
  }
  const classes = rows.map(row => studentRecord(row, student, initial.get(row.id), results.get(requestKey(row, number) ?? "")));
  return { student, classes, message: null };
}

/** Fetch enrollment and current archive labels only. No historical grades or Google reads here. */
export async function getStudentGradeIndex(managedStudentId?: bigint) {
  const viewer = managedStudentId === undefined ? "student" : "admin";
  const student = managedStudentId === undefined ? await getCurrentStudent() : await getManagedGradeStudent(managedStudentId);
  const rows = student ? await prisma.class.findMany({
    where: studentClassMembershipWhere(student.id, viewer),
    select: studentClassSelection,
    orderBy: classListOrderBy,
  }) : [];
  return {
    student, viewer, rows: rows.sort(compareClassRecords),
    load: (selected: StudentClassInfo[]) => student && loadStudentGrades(student, selected, viewer),
  } as const;
}

/** One promise per class, with a shared read for matching spreadsheets and a separate
 * database read for published grades. A slow sheet never holds up an unrelated result. */
function loadStudentGrades(student: Student, rows: StudentClassInfo[], viewer: GradeViewer) {
  const number = student.studentNumber?.trim() || null;
  const pending = new Map(rows.map(row => [row.id, Promise.withResolvers<RecordEntry | null>()]));
  const sheets = new Map<string, StudentClassInfo[]>();
  const archived: StudentClassInfo[] = [];
  for (const row of rows) {
    const key = requestKey(row, number, viewer);
    if (key) {
      const group = sheets.get(key) ?? [];
      group.push(row);
      sheets.set(key, group);
    } else if (row.archives.length) {
      archived.push(row);
    } else {
      pending.get(row.id)!.resolve(studentRecord({ ...row, archives: [] }, student, row, undefined, viewer));
    }
  }

  async function resolveGroup(group: StudentClassInfo[], live: boolean) {
    try {
      const response = live ? await readSheet(group[0], number!, true) : undefined;
      const [current, latest] = await Promise.all([
        live ? recheckStudent(student, viewer) : student,
        loadRecords(student.id, { id: { in: group.map(row => row.id) } }, viewer),
      ]);
      const byId = new Map(latest.map(row => [row.id, row]));
      for (const original of group) {
        const row = byId.get(original.id);
        const target = pending.get(original.id)!;
        if (!current || !row || row.schoolYear !== original.schoolYear || row.academicTermId !== original.academicTermId) {
          target.resolve(null);
          continue;
        }
        try {
          target.resolve(studentRecord(withOfficialGrades(row), current, original, response, viewer));
        } catch (error) {
          target.reject(error);
        }
      }
    } catch (error) {
      for (const row of group) pending.get(row.id)!.reject(error);
    }
  }

  if (archived.length) void resolveGroup(archived, false);
  void forEachConcurrent([...sheets.values()], 3, group => resolveGroup(group, true));
  return (row: StudentClassInfo) => pending.get(row.id)!.promise;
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
    ...classListItem(row, "student"),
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
    ...classSummary(row, "student"),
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
