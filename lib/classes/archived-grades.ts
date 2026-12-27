import type { Prisma } from "@/lib/generated/prisma/client";
import type { ClassSummaryStudent } from "./spreadsheet";
import { formatClassRosterName } from "./roster-cross-match";

export const currentArchive = {
  where: { isCurrent: true }, take: 1,
  select: { id: true, version: true, source: true, lockedAt: true, reopenedAt: true },
} as const satisfies Prisma.Class$archivesArgs;

/** Read versions within one class. Student requests always filter the nested grades. */
export function archiveWithGrades(studentId?: bigint, throughVersion?: number) {
  return {
    ...(throughVersion === undefined ? {} : { where: { version: { lte: throughVersion } } }),
    orderBy: { version: "desc" },
    select: {
      ...currentArchive.select, isCurrent: true,
      grades: {
        orderBy: { studentId: "asc" },
        ...(studentId === undefined ? {} : { where: { studentId } }),
        select: {
          studentId: true, average: true, equivalent: true, notes: true, changedFields: true,
          student: { select: { firstName: true, middleName: true, lastName: true, suffix: true, studentNumber: true } },
          periods: { orderBy: { position: "asc" }, select: {
            grade: true, position: true, periodName: true, gradingPeriod: { select: { key: true } },
          } },
        },
      },
    },
  } as const satisfies Prisma.Class$archivesArgs;
}

export type GradeVersion = Prisma.GradeArchiveGetPayload<{ select: ReturnType<typeof archiveWithGrades>["select"] }>;

/** Start with full rows, then apply only the fields published in each correction.
 * A listed period with no score row explicitly clears its previous score. */
export function resolveArchive(archives: readonly GradeVersion[], version?: number) {
  const target = archives.find(a => version === undefined ? a.isCurrent : a.version === version);
  if (!target) return null;
  const grades = new Map<bigint, GradeVersion["grades"][number]>();
  for (const archive of [...archives].sort((a, b) => a.version - b.version)) {
    if (archive.version > target.version) continue;
    for (const grade of archive.grades) {
      if (!grade.changedFields.length) {
        grades.set(grade.studentId, grade);
        continue;
      }
      const previous = grades.get(grade.studentId);
      if (!previous) throw new Error("A grade correction is missing its original record.");
      const fields = new Set(grade.changedFields);
      const retained = previous.periods.filter(p => !fields.has(p.gradingPeriod.key));
      grades.set(grade.studentId, {
        ...previous,
        average: fields.has("average") ? grade.average : previous.average,
        equivalent: fields.has("equivalent") ? grade.equivalent : previous.equivalent,
        notes: fields.has("notes") ? grade.notes : previous.notes,
        periods: [...retained, ...grade.periods].sort((a, b) => a.position - b.position),
      });
    }
  }
  return { ...target, grades: [...grades.values()] };
}

/** Present the same single official archive to every current-grade reader. */
export function withOfficialGrades<T extends { archives: GradeVersion[] }>(record: T) {
  const official = resolveArchive(record.archives);
  return { ...record, archives: official ? [official] : [] };
}

export function archivedRecord(grade: GradeVersion["grades"][number]): ClassSummaryStudent {
  return {
    archived: true, studentId: String(grade.studentId), studentName: formatClassRosterName(grade.student),
    studentNumber: grade.student.studentNumber ?? "", average: grade.average?.toFixed() ?? null,
    remarks: grade.equivalent, note: grade.notes,
    periods: grade.periods.map(p => ({ key: p.gradingPeriod.key, name: p.periodName })),
    periodGrades: Object.fromEntries(grade.periods.map(p => [p.gradingPeriod.key, p.grade.toFixed()])),
  };
}

export function archiveLabel(row: {status: string; archives: {source: string; version: number}[]}) {
  const archive = row.archives[0];
  if (!archive) return row.status === "locked" ? "Archive required" : null;
  if (row.status !== "locked") return "Under correction";
  return (archive.source === "excel" ? "Excel archive" : "Archived grades") + " · v" + archive.version;
}

/** Students need the release status without the import source or version. */
export function studentGradeStatus(row: { status: string; archives: readonly unknown[] }) {
  if (row.status === "locked") return row.archives.length ? "Grades published" : "Grades pending";
  if (row.archives.length) return "Under correction";
  return row.status === "ongoing" ? "In progress" : "Provisional";
}
