import {
  academicLevelOptions,
  formatAcademicLevel,
  formatTerm,
} from "@/lib/academic-levels";
import { termPosition } from "@/lib/academics/calendar";
import { compareNaturalText } from "@/lib/utils";
import type { Prisma } from "@/lib/generated/prisma/client";
import type { AcademicLevel } from "@/lib/generated/prisma/enums";
import { classStatusOptions } from "./presentation";

/** Class browsing everywhere: latest year/term/level, then programs and subjects A–Z. */
export const classListOrderBy = [
  { schoolYear: "desc" },
  { academicTerm: { position: "desc" } },
  { yearLevel: "desc" },
  { program: { code: "asc" } },
  { program: { label: "asc" } },
  { programId: "asc" },
  { academicTermId: "asc" },
  { subjectName: "asc" },
  { status: "asc" },
  { sectionName: "asc" },
  { classCode: "asc" },
  { id: "asc" },
] satisfies Prisma.ClassOrderByWithRelationInput[];

type ClassGroupRow = {
  schoolYear: string;
  term?: string | null;
  termId?: string;
  termPosition?: number;
  programId: string | null;
  programCode?: string | null;
  programLabel?: string | null;
  yearLevel: AcademicLevel;
};

const yearLevelOrder = (value: AcademicLevel) => academicLevelOptions.findIndex((option) => option.value === value);

export function compareClassYearLevels(left: AcademicLevel, right: AcademicLevel) {
  return yearLevelOrder(right) - yearLevelOrder(left);
}

export function classFilterOptions(rows: readonly Pick<ClassGroupRow, "schoolYear" | "yearLevel">[]) {
  const levels = new Set(rows.map((row) => row.yearLevel));
  return {
    schoolYears: [...new Set(rows.map((row) => row.schoolYear))].sort((a, b) => compareNaturalText(b, a)),
    yearLevels: academicLevelOptions.filter((level) => levels.has(level.value))
      .sort((a, b) => compareClassYearLevels(a.value, b.value)),
  };
}

export const classTableGrouping = {
  key: (row: ClassGroupRow) =>
    JSON.stringify([
      row.schoolYear,
      row.termId ?? row.term ?? null,
      row.programId,
      row.yearLevel,
    ]),
  label: (row: ClassGroupRow) =>
    [
      row.schoolYear,
      formatTerm(row.term),
      row.programLabel ?? "Program not assigned",
      formatAcademicLevel(row.yearLevel),
    ].join(" / "),
  compare: (left: ClassGroupRow, right: ClassGroupRow) =>
    compareNaturalText(right.schoolYear, left.schoolYear) ||
    termPosition(right) - termPosition(left) ||
    (termPosition(left) < 0 && termPosition(right) < 0 ? compareNaturalText(right.term ?? "", left.term ?? "") : 0) ||
    compareClassYearLevels(left.yearLevel, right.yearLevel) ||
    Number(left.programId === null) - Number(right.programId === null) ||
    compareNaturalText(left.programCode ?? left.programLabel ?? "", right.programCode ?? right.programLabel ?? "") ||
    compareNaturalText(left.programLabel ?? "", right.programLabel ?? "") ||
    compareNaturalText(left.programId ?? "", right.programId ?? "") ||
    compareNaturalText(right.term ?? "", left.term ?? "") ||
    compareNaturalText(left.termId ?? "", right.termId ?? ""),
};

type ClassDetails = {
  id: bigint | string;
  classCode: string;
  subjectName: string;
  sectionName: string;
  status?: string;
};

type ClassRecordOrder = ClassDetails & {
  schoolYear: string;
  academicTermId: bigint | string;
  academicTerm: { name: string; position: number };
  programId: bigint | string | null;
  program?: { code?: string | null; label?: string | null } | null;
  yearLevel: AcademicLevel;
};
const groupMetadata = (row: ClassRecordOrder): ClassGroupRow => ({
  schoolYear: row.schoolYear, term: row.academicTerm.name,
  termId: String(row.academicTermId), termPosition: row.academicTerm.position,
  programId: row.programId === null ? null : String(row.programId),
  programCode: row.program?.code, programLabel: row.program?.label, yearLevel: row.yearLevel,
});
const statusOrder = (value: string | undefined) => {
  const index = classStatusOptions.findIndex((option) => option.value === value);
  return index < 0 ? classStatusOptions.length : index;
};

/** The same comparator for Prisma rows, independent of database collation. */
export function compareClassRecords(left: ClassRecordOrder, right: ClassRecordOrder) {
  return classTableGrouping.compare(groupMetadata(left), groupMetadata(right)) || compareClassDetails(left, right);
}

export function compareClassDetails(left: ClassDetails, right: ClassDetails) {
  return compareNaturalText(left.subjectName, right.subjectName) || statusOrder(left.status) - statusOrder(right.status) ||
    compareNaturalText(left.sectionName, right.sectionName) || compareNaturalText(left.classCode, right.classCode) ||
    compareNaturalText(String(left.id), String(right.id));
}
