import { currentArchive, archiveLabel, studentGradeStatus } from "./archived-grades";
import { academicSelection } from "@/lib/academics/calendar";
import type { Prisma } from "@/lib/generated/prisma/client";
import { formatStudentName } from "@/lib/utils";

export const classStudentPreviewLimit = 4;

export type ClassStudentPreview = { id: string; name: string; imageUrl: string | null };

export type ClassRosterProfile = { id: string; name: string; studentNumber: string | null; imageUrl?: string | null };

/** Photos may be joined only by a unique exact student number within the assigned class. */
export function matchClassStudentProfiles(
  rows: readonly { studentNumber: string }[],
  roster: readonly ClassRosterProfile[],
): Map<string, ClassRosterProfile> {
  const rowCounts = new Map<string, number>();
  for (const row of rows) {
    const number = row.studentNumber.trim();
    if (number) rowCounts.set(number, (rowCounts.get(number) ?? 0) + 1);
  }
  const profiles = new Map<string, ClassRosterProfile>();
  const ambiguous = new Set<string>();
  for (const student of roster) {
    const number = student.studentNumber?.trim();
    if (!number || rowCounts.get(number) !== 1 || ambiguous.has(number)) continue;
    const previous = profiles.get(number);
    if (previous && previous.id !== student.id) {
      profiles.delete(number);
      ambiguous.add(number);
    } else if (!previous) profiles.set(number, student);
  }
  return profiles;
}

// Class cards and tables need only a few display profiles, even with a large roster.
const classStudentPreviewSelection = {
  students: {
    take: classStudentPreviewLimit,
    orderBy: [
      { student: { lastName: "asc" } },
      { student: { firstName: "asc" } },
      { studentId: "asc" },
    ],
    select: { student: { select: {
      id: true, firstName: true, middleName: true, lastName: true, suffix: true, userImage: true,
    } } },
  },
  _count: { select: { students: true } },
} satisfies Prisma.ClassSelect;

type PreviewMembership = Prisma.ClassGetPayload<{ select: typeof classStudentPreviewSelection }>["students"][number];

function serializeClassStudentPreviews(students: readonly PreviewMembership[]): ClassStudentPreview[] {
  return students.slice(0, classStudentPreviewLimit).map(({ student }) => ({
    id: student.id.toString(),
    name: formatStudentName(student),
    imageUrl: student.userImage,
  }));
}

export const classSummarySelection = {
  archives: currentArchive,
  id: true,
  classCode: true,
  status: true,
  programId: true,
  program: { select: { code: true, label: true } },
  schoolYear: true,
  ...academicSelection,
  sectionName: true,
  yearLevel: true,
  subjectName: true,
  spreadsheetUrl: true,
  branch: { select: { title: true } },
} as const satisfies Prisma.ClassSelect;

/** Only expose display fields here. Class cards never receive the spreadsheet URL. */
export function classSummary(row: Prisma.ClassGetPayload<{ select: typeof classSummarySelection }>, viewer: "student" | "staff" = "staff") {
  return {
    id: String(row.id),
    classCode: row.classCode,
    status: row.status,
    programId: row.programId ? String(row.programId) : null,
    programCode: row.program?.code ?? null,
    programLabel: row.program?.label ?? null,
    schoolYear: row.schoolYear,
    term: row.academicTerm.name,
    termId: String(row.academicTermId),
    termPosition: row.academicTerm.position,
    sectionName: row.sectionName,
    yearLevel: row.yearLevel,
    subjectName: row.subjectName,
    branchTitle: row.branch?.title ?? null,
    archiveLabel: viewer === "student" ? studentGradeStatus(row) : archiveLabel(row),
    ...(viewer === "staff" ? { archiveVersion: row.archives[0]?.version ?? 0 } : {}),
    spreadsheetLinked: Boolean(row.spreadsheetUrl),
  };
}

export const classListSelection = { ...classSummarySelection, ...classStudentPreviewSelection };

export function classListItem(row: Prisma.ClassGetPayload<{ select: typeof classListSelection }>, viewer: "student" | "staff" = "staff") {
  const summary = classSummary(row, viewer);
  return {
    ...summary,
    // Live class cards show the connection state instead of repeating the class status.
    archiveLabel: row.status === "locked" || row.archives.length ? summary.archiveLabel : null,
    studentPreviews: serializeClassStudentPreviews(row.students),
    studentCount: row._count.students,
  };
}
