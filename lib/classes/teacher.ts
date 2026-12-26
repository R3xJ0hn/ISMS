import { archiveWithGrades, withOfficialGrades } from "./archived-grades";
import { getClassCalendar } from "@/lib/academics/calendar";
import { requireTeacher } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { refreshClassPages } from "./cache";
import { redirect } from "next/navigation";
import {
  normalizeSpreadsheetUrl,
  parseClassId,
  parseTeacherSpreadsheetForm,
  parseTeacherSpreadsheetRemovalForm,
  type TeacherSpreadsheetFormState,
  type TeacherSpreadsheetRemovalFormState,
} from "./validation";
import {
  parseClassPeriodVisibilityForm,
  type ClassPeriodVisibilityFormState,
} from "./period-visibility";
import { classListItem, classListSelection, classSummarySelection } from "./student-preview";
import { classListOrderBy, compareClassRecords } from "./grouping";

const rosterSelection = {
  students: {
    orderBy: { student: { lastName: "asc" as const } },
    select: {
      student: {
        select: {
          id: true,
          studentNumber: true,
          firstName: true,
          middleName: true,
          lastName: true,
          suffix: true,
          userImage: true,
        },
      },
    },
  },
} as const;

async function currentTeacher() {
  const session = await requireTeacher();
  const id = parseClassId(session.id);
  if (id === null) redirect("/login");
  const teacher = await prisma.teacher.findUnique({
    where: { userId: id },
    select: { employeeId: true },
  });
  return teacher ? { employeeId: teacher.employeeId, userId: id } : null;
}

function assignmentWhere(teacher: { employeeId: bigint; userId: bigint }) {
  return {
    teacherId: teacher.employeeId,
    teacher: { userId: teacher.userId, user: { role: "teacher" as const } },
  };
}

const missingTeacher = {
  success: false,
  message: "Your account has no linked teacher profile. Contact your administrator.",
} as const;
const unavailableClass = {
  success: false,
  message: "This class is no longer available to your account.",
  fieldErrors: { classId: "Choose a class assigned to your account." },
} as const;

export async function getAssignedClasses() {
  const teacher = await currentTeacher();
  if (!teacher) return [];
  const rows = await prisma.class.findMany({
    where: assignmentWhere(teacher),
    select: classListSelection,
    orderBy: classListOrderBy,
  });
  return rows.sort(compareClassRecords).map((row) => ({
    ...classListItem(row),
    href: `/portal/my-classes/${row.id}`,
    programLabel: row.program ? `${row.program.code} — ${row.program.label}` : null,
    spreadsheetLinked: Boolean(row.spreadsheetUrl && normalizeSpreadsheetUrl(row.spreadsheetUrl)),
  }));
}

export async function getAssignedClass(classId: string) {
  const teacher = await currentTeacher();
  const id = parseClassId(classId);
  if (!teacher || id === null) return null;
  const row = await prisma.class.findFirst({
    where: { id, ...assignmentWhere(teacher) },
    select: {
      ...classSummarySelection, ...rosterSelection, updatedAt: true, archives: archiveWithGrades(),
      teacher: { select: { employee: { select: { firstName: true, middleName: true, lastName: true, suffix: true } } } },
    },
  });
  if (!row) return null;
  return { ...withOfficialGrades(row), term: row.academicTerm.name, calendar: getClassCalendar(row) };
}

export async function updateClassSpreadsheet(
  _previousState: TeacherSpreadsheetFormState,
  formData: FormData,
): Promise<TeacherSpreadsheetFormState> {
  const teacher = await currentTeacher();
  const parsed = parseTeacherSpreadsheetForm(formData);
  if (!parsed.success) return parsed;
  if (!teacher) return missingTeacher;

  let updated: { count: number };
  try {
    updated = await prisma.class.updateMany({
      where: { id: parsed.id, ...assignmentWhere(teacher), status: { not: "locked" } },
      data: { spreadsheetUrl: parsed.spreadsheetUrl },
    });
  } catch {
    console.error("Failed to save class spreadsheet link.");
    return {
      success: false,
      message: "Unable to save the spreadsheet link. Please try again.",
    };
  }
  if (updated.count !== 1) return unavailableClass;

  refreshClassPages(parsed.id, "spreadsheet");
  return { success: true, message: "Spreadsheet link saved successfully." };
}

export async function removeClassSpreadsheet(
  _previousState: TeacherSpreadsheetRemovalFormState,
  formData: FormData,
): Promise<TeacherSpreadsheetRemovalFormState> {
  const teacher = await currentTeacher();
  if (!teacher) return missingTeacher;
  const parsed = parseTeacherSpreadsheetRemovalForm(formData);
  if (!parsed.success) return parsed;

  try {
    const assignedClass = await prisma.class.findFirst({
      where: { id: parsed.id, ...assignmentWhere(teacher) },
      select: { classCode: true, spreadsheetUrl: true, updatedAt: true },
    });
    if (!assignedClass) return unavailableClass;
    if (parsed.confirmation !== `${assignedClass.classCode}/remove-link`)
      return {
        success: false,
        message: "Type the confirmation exactly as shown.",
        fieldErrors: {
          confirmation: "Type the confirmation exactly as shown.",
        },
      };
    if (
      !assignedClass.spreadsheetUrl ||
      assignedClass.updatedAt.toISOString() !== parsed.classVersion
    )
      return {
        success: false,
        message:
          "The spreadsheet link changed. Reload the class before removing it.",
        fieldErrors: {
          classVersion:
            "Reload the class to confirm its current spreadsheet link.",
        },
      };
    const removed = await prisma.class.updateMany({
      where: {
        id: parsed.id,
        ...assignmentWhere(teacher),
        status: { not: "locked" },
        classCode: assignedClass.classCode,
        updatedAt: assignedClass.updatedAt,
        spreadsheetUrl: assignedClass.spreadsheetUrl,
      },
      data: { spreadsheetUrl: null },
    });
    if (removed.count !== 1)
      return {
        success: false,
        message:
          "The class or spreadsheet link changed. Reload the class and try again.",
        fieldErrors: {
          classVersion:
            "Reload the class to confirm its current spreadsheet link.",
        },
      };
  } catch {
    console.error("Failed to remove class spreadsheet link.");
    return {
      success: false,
      message: "Unable to remove the spreadsheet link. Please try again.",
    };
  }
  refreshClassPages(parsed.id, "spreadsheet");
  return { success: true, message: "Spreadsheet link removed successfully." };
}

export async function updateClassPeriodVisibility(
  _previousState: ClassPeriodVisibilityFormState,
  formData: FormData,
): Promise<ClassPeriodVisibilityFormState> {
  const teacher = await currentTeacher();
  const parsed = parseClassPeriodVisibilityForm(formData);
  if (!parsed.success) return parsed;
  if (!teacher) return missingTeacher;

  let updated: { count: number };
  try {
    // Check the current assignment in the write itself. Updating one field lets
    // independently saved periods retain their values, even across browser tabs.
    updated = await prisma.classGradingPeriod.updateMany({
      where: {
        classId: parsed.id,
        class: { ...assignmentWhere(teacher), academicTermId: parsed.termId },
        gradingPeriod: { key: parsed.period, termId: parsed.termId },
      },
      data: { visible: parsed.visible },
    });
  } catch {
    console.error("Failed to save class grading period visibility.");
    return {
      success: false,
      message: "Unable to save grading period visibility. Please try again.",
    };
  }
  if (updated.count !== 1) return unavailableClass;

  refreshClassPages(parsed.id, "visibility");
  return {
    success: true,
    message: `${parsed.period} records are now ${parsed.visible ? "visible to" : "hidden from"} students.`,
    period: parsed.period,
    visible: parsed.visible,
  };
}
