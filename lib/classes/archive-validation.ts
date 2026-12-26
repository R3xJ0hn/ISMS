import type { GradeVersion } from "./archived-grades";
import type { ClassCalendar } from "@/lib/academics/calendar";
import { GRADE_SCALE } from "@/lib/grade-equivalence";
import { normalizeHeader } from "@/lib/utils";
import { compareClassRoster, formatClassRosterName, type DatabaseRosterStudent } from "./roster-cross-match";
import type { ClassSummaryStudent } from "./spreadsheet";

export type GradeInput = Omit<ClassSummaryStudent, "periods" | "studentId" | "archived">;
type SavedGrade = GradeVersion["grades"][number];

function sameScore(saved: SavedGrade["average"], incoming: string | null) {
  return saved === null ? incoming === null : incoming !== null && saved.equals(incoming);
}

type GradeChange = { field: string; before: string | null; after: string | null };
type GradeWrite = ArchiveReview["grades"][number] & { changes: GradeChange[] };

/** Use the same comparisons for the preview and writes. Empty changes denote an initial full record. */
export function changedGrades(review: ArchiveReview, previous: readonly SavedGrade[]): GradeWrite[] {
  if (!previous.length || review.errors.length) return review.grades.map(row => ({ ...row, changes: [] }));
  const saved = new Map(previous.map(row => [String(row.studentId), row]));
  const writes: GradeWrite[] = [];
  for (const row of review.grades) {
    const old = saved.get(row.studentId);
    if (!old) throw new ArchiveError("A student is missing from the official archive. Check enrollment before correcting grades.");
    const changes: GradeChange[] = [];
    function compareScore(field: string, before: SavedGrade["average"], after: string | null) {
      if (!sameScore(before, after)) changes.push({ field, before: before?.toFixed() ?? null, after });
    }
    const periods = new Map(old.periods.map(p => [p.gradingPeriod.key, p.grade]));
    for (const [key, value] of Object.entries(row.periodGrades)) compareScore(key, periods.get(key) ?? null, value);
    compareScore("average", old.average, row.average);
    if (old.equivalent !== row.remarks) changes.push({ field: "equivalent", before: old.equivalent, after: row.remarks });
    if (old.notes?.replace(/\r\n?/g, "\n") !== row.note?.replace(/\r\n?/g, "\n")) {
      changes.push({ field: "notes", before: old.notes, after: row.note });
    }
    if (changes.some(change => change.after === null)) {
      review.warnings.push({ severity: "warning", message: row.studentNumber + " · " + row.studentName + " will lose previously saved scores or notes. Verify the blank cells." });
    }
    if (changes.length) writes.push({ ...row, changes });
  }
  return writes;
}
export type ArchiveReview = {
  errors: string[];
  warnings: { severity: "warning" | "critical"; message: string }[];
  grades: (GradeInput & { studentId: string })[];
};
export class ArchiveError extends Error {}

export function normalizeEquivalent(raw: string | null) {
  const value = raw?.trim() ?? "";
  if (/^(inc\.?|incomplete)$/i.test(value)) return "INC";
  if (!/^\d+(?:\.\d+)?$/.test(value)) return null;
  return GRADE_SCALE.find((entry) => Number(entry.equivalent) === Number(value))?.equivalent ?? null;
}

export async function readGradeFile(
  file: File, periods: ClassCalendar["periods"], priorByNumber = new Map<string, GradeInput>(),
): Promise<GradeInput[]> {
  if (!file.size || file.size > 5 * 1024 * 1024 || !/\.(xlsx|xls|csv)$/i.test(file.name)) {
    throw new ArchiveError("Choose an Excel or CSV file up to 5 MB.");
  }
  const XLSX = await import("xlsx");
  const book = XLSX.read(await file.arrayBuffer(), { type: "array", raw: true, sheetRows: 2002, sheets: 0 });
  const sheet = book.Sheets[book.SheetNames[0]];
  if (!sheet?.["!ref"]) throw new ArchiveError("The first worksheet is empty.");
  const range = XLSX.utils.decode_range(sheet["!fullref"] ?? sheet["!ref"]);
  if (range.e.r > 2000 || range.e.c > 64) throw new ArchiveError("Use up to 2,000 students and 65 columns.");
  const [headers, ...rows] = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1, raw: false, defval: "", blankrows: true });
  if (!headers || !rows.length) throw new ArchiveError("Add at least one student below the headers.");
  const keys = headers.map(normalizeHeader);
  function column(label: string, aliases: string[], required = false) {
    const matches = keys.flatMap((key, i) => aliases.includes(key) ? [i] : []);
    if (matches.length > 1 || (required && !matches.length)) throw new ArchiveError("Include exactly one " + label + " column.");
    return matches[0] ?? -1;
  }
  const number = column("Student Number", ["studentnumber", "studentno", "studentnum"], true);
  const name = column("Student Name", ["studentname", "name"]);
  const last = column("Last Name", ["lastname"], name < 0);
  const first = column("First Name", ["firstname"], name < 0);
  const middle = column("Middle Name", ["middlename"]);
  if (name >= 0 && [last, first, middle].some(index => index >= 0)) {
    throw new ArchiveError("Use either Student Name or separate name columns.");
  }
  const equivalent = column("Equivalent", ["equivalent", "gradeequivalent"], true);
  const average = column("Average", ["average", "finalaverage"]);
  const notes = column("Notes", ["note", "notes"]);
  const periodColumns = periods.map(p => column(p.name, [normalizeHeader(p.name), normalizeHeader(p.key)]));
  const used = [number, name, last, first, middle, equivalent, average, notes, ...periodColumns].filter(i => i >= 0);
  if (new Set(used).size !== used.length) throw new ArchiveError("A period heading conflicts with another column. Use unique period keys.");
  const unknown = headers.filter((heading, i) => heading.trim() && !used.includes(i) && keys[i] !== "graderecordstatus");
  if (unknown.length) throw new ArchiveError("Unrecognized columns. Use the class template and check " + unknown.join(", ").slice(0, 180) + ".");
  const start = XLSX.utils.decode_range(sheet["!ref"]).s;
  return rows.flatMap((row, index) => {
    if (!row.some(value => value.trim())) return [];
    const read = (i: number) => row[i]?.trim() || null;
    // Keep formatted identifiers (including leading zeroes), but never round grades to the display format.
    const numeric = (i: number) => {
      if (i < 0) return null;
      const cell = sheet[XLSX.utils.encode_cell({ r: start.r + index + 1, c: start.c + i })];
      if (cell?.t === "e") throw new ArchiveError("Fix the cell error on row " + (start.r + index + 2) + ".");
      if (cell?.t !== "n") return read(i);
      if (read(i)?.endsWith("%")) return String(Number((cell.v * 100).toPrecision(15)));
      return String(cell.v);
    };
    const studentNumber = read(number) ?? "";
    const firstName = read(first), lastName = read(last);
    const studentName = name >= 0 ? read(name) ?? "" : firstName && lastName
      ? formatClassRosterName({ firstName, lastName, middleName: read(middle) }) : "";
    // A missing optional column carries forward. A blank cell in a supplied column clears it.
    const prior = priorByNumber.get(studentNumber);
    return {
      studentNumber, studentName,
      average: average < 0 ? prior?.average ?? null : numeric(average),
      remarks: numeric(equivalent), note: notes < 0 ? prior?.note ?? null : read(notes),
      periodGrades: Object.fromEntries(periods.map((p, i) => [
        p.key, periodColumns[i] < 0 ? prior?.periodGrades[p.key] ?? null : numeric(periodColumns[i]),
      ])),
    };
  });
}

export function reviewGrades(rows: GradeInput[], roster: DatabaseRosterStudent[], calendar: ClassCalendar, excel: boolean): ArchiveReview {
  const result: ArchiveReview = { grades: [], errors: [], warnings: [] };
  const { grades, errors, warnings } = result;
  if (!roster.length) errors.push("Enroll students in the class before archiving grades.");
  const comparison = compareClassRoster(rows.map((row, i) => ({ ...row, rowNumber: i+1 })), roster, roster.map(s => s.id));
  for (const missing of comparison.missingStudents) {
    errors.push(missing.name + " · " + (missing.studentNumber || "No student number") + " is missing from the grade report.");
  }
  for (const [i, row] of rows.entries()) {
    const match = comparison.rows[i];
    const label = (row.studentNumber || "Row " + (i+1)) + " · " + row.studentName;
    if (match.issues.some(issue => ["missing_number","duplicate_number","ambiguous_database","missing_name"].includes(issue))) {
      errors.push(label + " has a missing or ambiguous identity. Check the name and student number.");
      continue;
    }
    if (!match.databaseId || !match.enrolled) {
      if (excel) errors.push(label + " is not enrolled. Resolve enrollment or remove the row.");
      else warnings.push({ severity: "critical", message: label + " is not enrolled and will be skipped." });
      continue;
    }
    if (match.issues.includes("duplicate_name")) warnings.push({ severity: "warning", message: label + " shares a name with another row. Check the student numbers." });
    if (match.issues.includes("name_mismatch")) warnings.push({ severity: "warning", message: label + " differs from " + match.databaseName + ". Confirm the number belongs to this student." });
    const equivalent = normalizeEquivalent(row.remarks);
    if (!equivalent) errors.push(label + " needs a valid equivalent from the school scale or INC.");
    if (equivalent === "INC") warnings.push({ severity: "warning", message: label + " is marked incomplete." });
    const score = (raw: string | null | undefined, field: string) => {
      const value = raw?.trim().replace(/\s*%$/, "") ?? "";
      const incomplete = equivalent === "INC" && /^(inc\.?|incomplete)$/i.test(value);
      if (!value || incomplete) {
        if (!excel && equivalent !== "INC") errors.push(label + " is missing " + field + ".");
        return null;
      }
      if (!/^\d+(?:\.\d{1,15})?$/.test(value) || Number(value) > 100) {
        errors.push(label + " has an invalid " + field + ". Enter 0–100.");
        return null;
      }
      return value;
    };
    const periodGrades = Object.fromEntries(calendar.periods.map(p => [p.key, score(row.periodGrades[p.key], p.name)]));
    grades.push({ ...row, studentId: match.databaseId, remarks: equivalent, average: score(row.average, "average"), periodGrades });
  }
  if (!grades.length && !errors.length) errors.push("No enrolled students matched.");
  warnings.sort((a, b) => Number(b.severity === "critical") - Number(a.severity === "critical"));
  return result;
}
