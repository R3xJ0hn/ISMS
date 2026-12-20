import assert from "node:assert/strict";
import test from "node:test";
import { AcademicLevel } from "../lib/generated/prisma/enums";
import { classFilterOptions, classListOrderBy, classTableGrouping, compareClassRecords, compareClassYearLevels } from "../lib/classes/grouping";
import { termOptions } from "../lib/academics/calendar";

type GroupRow = Parameters<typeof classTableGrouping.compare>[0] & { id: string; programCode: string | null };
function row(id: string, changes: Partial<GroupRow> = {}): GroupRow {
  return {
    id, schoolYear: "2026-2027", term: "1st Semester", termId: "11", termPosition: 1,
    yearLevel: AcademicLevel.FirstYear, programId: "1", programCode: "ACT", programLabel: "Associate in Computer Technology",
    ...changes,
  };
}
const sortedIds = (rows: GroupRow[]) => [...rows].sort(classTableGrouping.compare).map(({ id }) => id);

test("the newest school year takes precedence over all other class grouping fields", () => {
  const rows = [
    row("old-high", { schoolYear: "2024-2025", termPosition: 9, yearLevel: AcademicLevel.FourthYear, programCode: "AAA" }),
    row("new-low", { schoolYear: "2026-2027", termPosition: 1, yearLevel: AcademicLevel.FirstYear, programCode: "ZZZ" }),
    row("middle", { schoolYear: "2025-2026", termPosition: 3, yearLevel: AcademicLevel.ThirdYear }),
  ];
  assert.deepEqual(sortedIds(rows), ["new-low", "middle", "old-high"]);
});

test("semester and trimester groups use descending saved position rather than ascending or alphabetical term names", () => {
  assert.deepEqual(sortedIds([
    row("first", { term: "1st Semester", termId: "11", termPosition: 1 }),
    row("third", { term: "Foundation practicum", termId: "13", termPosition: 3 }),
    row("second", { term: "2nd Semester", termId: "12", termPosition: 2 }),
    row("unassigned", { term: null, termId: undefined, termPosition: undefined }),
  ]), ["third", "second", "first", "unassigned"]);
});

test("higher year levels appear before lower year levels and before alphabetical program ordering", () => {
  assert.deepEqual(sortedIds([
    row("first-A", { yearLevel: AcademicLevel.FirstYear, programCode: "AAA" }),
    row("fourth-Z", { yearLevel: AcademicLevel.FourthYear, programCode: "ZZZ" }),
    row("second-A", { yearLevel: AcademicLevel.SecondYear, programCode: "AAA" }),
    row("third-Z", { yearLevel: AcademicLevel.ThirdYear, programCode: "ZZZ" }),
  ]), ["fourth-Z", "third-Z", "second-A", "first-A"]);
  assert.ok(compareClassYearLevels(AcademicLevel.Grade12, AcademicLevel.Grade11) < 0);
  assert.ok(compareClassYearLevels(AcademicLevel.FirstYear, "Unknown" as AcademicLevel) < 0);
});

test("program codes sort A to Z independently of their full descriptions", () => {
  assert.deepEqual(sortedIds([
    row("code-Z", { programId: "3", programCode: "ZZZ", programLabel: "A description" }),
    row("code-A", { programId: "1", programCode: "AAA", programLabel: "Z description" }),
    row("code-B", { programId: "2", programCode: "BBB", programLabel: "M description" }),
    row("none", { programId: null, programCode: null, programLabel: null }),
  ]), ["code-A", "code-B", "code-Z", "none"]);
});

test("natural alphabetical program ordering is case insensitive and does not reorder its input", () => {
  const rows = [
    row("ten", { programId: "10", programCode: "ACT10" }),
    row("two", { programId: "2", programCode: "act2" }),
    row("one", { programId: "1", programCode: "ACT1" }),
  ];
  const before = structuredClone(rows);
  assert.deepEqual(sortedIds(rows), ["one", "two", "ten"]);
  assert.deepEqual(rows, before);
});

test("group identity remains separate for saved terms and levels while equal-group rows can retain their subject sort", () => {
  const base = row("base");
  assert.equal(classTableGrouping.compare(base, row("same")), 0);
  assert.equal(classTableGrouping.key(base), classTableGrouping.key(row("same")));
  assert.notEqual(classTableGrouping.key(base), classTableGrouping.key(row("different-term", { termId: "99" })));
  assert.notEqual(classTableGrouping.compare(base, row("different-term", { termId: "99" })), 0, "Separate saved term groups cannot interleave");
  assert.notEqual(classTableGrouping.key(base), classTableGrouping.key(row("different-level", { yearLevel: AcademicLevel.SecondYear })));
});

test("database ordering uses the same recency and alphabetical priorities as grouped class views", () => {
  const order = classListOrderBy;
  const index = (field: string) => order.findIndex((entry) => Object.hasOwn(entry, field));
  assert.deepEqual(order[0], { schoolYear: "desc" });
  assert.deepEqual(order[1], { academicTerm: { position: "desc" } });
  assert.deepEqual(order[index("yearLevel")], { yearLevel: "desc" });
  assert.ok(index("yearLevel") < index("program"));
  assert.deepEqual(order[index("program")], { program: { code: "asc" } });
  assert.deepEqual(order[index("subjectName")], { subjectName: "asc" });
  assert.ok(index("subjectName") < index("status"));
});

test("raw class records sort subjects alphabetically before lifecycle status within the same group", () => {
  const base = {
    schoolYear: "2026-2027", academicTermId: 13n, academicTerm: { name: "Foundation practicum", position: 3 },
    yearLevel: AcademicLevel.FourthYear, programId: 1n, program: { code: "ACT", label: "Associate in Computer Technology" },
    sectionName: "A",
  };
  const rows = [
    { ...base, id: 2n, classCode: "CLS-2", subjectName: "Zebra subject", status: "ongoing" },
    { ...base, id: 1n, classCode: "CLS-1", subjectName: "Alpha subject", status: "locked" },
    { ...base, id: 3n, classCode: "CLS-3", subjectName: "Alpha subject", status: "ongoing" },
  ];
  assert.deepEqual([...rows].sort(compareClassRecords).map(({ id }) => id), [3n, 1n, 2n]);
  assert.deepEqual(rows.map(({ id }) => id), [2n, 1n, 3n]);
});

test("term dropdowns use descending database positions, deduplicate labels, and keep unknown positions last", () => {
  const rows = [
    { term: "1st Semester", termPosition: 1 },
    { term: "Foundation practicum", termPosition: 3 },
    { term: "2nd Semester", termPosition: 2 },
    { term: "1st Semester", termPosition: 1 },
    { term: "10th Semester" }, { term: "2nd Legacy Term" }, { term: null }, {},
  ];
  const before = structuredClone(rows);
  assert.deepEqual(termOptions(rows), [
    { value: "Foundation practicum", label: "Foundation practicum" },
    { value: "2nd Semester", label: "2nd Semester" },
    { value: "1st Semester", label: "1st Semester" },
    { value: "10th Semester", label: "10th Semester" },
    { value: "2nd Legacy Term", label: "2nd Legacy Term" },
  ]);
  assert.deepEqual(rows, before);
});

test("the greatest saved position wins when a shared term label appears in more than one scheme", () => {
  assert.deepEqual(termOptions([
    { term: "Common term", termPosition: 1 },
    { term: "Other term", termPosition: 2 },
    { term: "Common term", termPosition: 3 },
  ]).map(({ value }) => value), ["Common term", "Other term"]);
});

test("class filter choices are unique and ordered newest year and highest level first", () => {
  const { schoolYears, yearLevels } = classFilterOptions([
    row("old", { schoolYear: "2024-2025" }), row("new"), row("advanced", { yearLevel: AcademicLevel.ThirdYear }),
  ]);
  assert.deepEqual(schoolYears, ["2026-2027", "2024-2025"]);
  assert.deepEqual(yearLevels.map(({ value }) => value), [AcademicLevel.ThirdYear, AcademicLevel.FirstYear]);
});
