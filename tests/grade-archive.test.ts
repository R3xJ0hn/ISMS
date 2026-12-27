import assert from "node:assert/strict";
import test from "node:test";
import * as crypto from "node:crypto";
import { Prisma } from "../lib/generated/prisma/client";
import { loadModule } from "./load-module";
import * as savedGrades from "../lib/classes/archived-grades";
import * as academic from "../lib/academics/calendar";
import * as validation from "../lib/classes/archive-validation";
import * as rosterTools from "../lib/classes/roster-cross-match";
import type * as archive from "../lib/classes/grade-archive";
import * as utils from "../lib/utils";
import * as XLSX from "xlsx";
import type { ClassCalendar } from "../lib/academics/calendar";
import { readGradeFile, reviewGrades, type GradeInput } from "../lib/classes/archive-validation";
import { getGradeEquivalent } from "../lib/grade-equivalence";
import { gradeRosterStudent, mergeEnrolledStudentGrades } from "../lib/classes/enrolled-grades";
import { createClassGradesWorkbook } from "../lib/classes/grade-export";
import { parseClassRosterWorkbook } from "../lib/classes/roster-import";

const roster = [{ id: "8", studentNumber: "0001", name: "Cruz, Ana", firstName: "Ana", lastName: "Cruz" }];
const calendar: ClassCalendar = {
  termId: "1", name: "First", position: 1, scheme: "Custom", averageColumn: 7, equivalentColumn: 8,
  periods: Array.from({ length: 4 }, (_, i) => ({
    id: String(i + 1), key: "period_" + (i + 1), name: "Q" + (i + 1),
    worksheetName: "Sheet " + i, reportColumn: 3 + i, visible: true,
  })),
};
const row: GradeInput = {
  studentNumber: "0001", studentName: "Cruz, Ana", periodGrades: {}, remarks: "1.5", average: null, note: null,
};

test("historical CSV needs only the student identity and equivalent, without derived grades", async () => {
  const csv = new File(['Student Number,Name,Equivalent\n0001,"Cruz, Ana",1.5'], "grades.csv");
  const rows = await readGradeFile(csv, calendar.periods);
  const report = reviewGrades(rows, roster, calendar, true);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.warnings, []);
  const grade = report.grades[0];
  assert.equal(grade.studentId, "8");
  assert.equal(grade.average, null);
  assert.ok(Object.values(grade.periodGrades).every(value => value === null));
  assert.equal(getGradeEquivalent(grade.average, grade.remarks, true).equivalent, "1.50");
  assert.equal(getGradeEquivalent("100", "2.50", true).equivalent, "2.50");
});

test("grade exports keep structured names and can be uploaded for corrections", async () => {
  const records = [
    { id: 8n, studentNumber: "0001", lastName: "De la Cruz", firstName: "Juan Carlos", middleName: "San Jose", suffix: "Jr." },
    { id: 9n, studentNumber: "0002", lastName: "Santos", firstName: "Ana", middleName: null, suffix: null },
  ];
  const students = records.map(student => gradeRosterStudent({ student: { ...student, userImage: null } }));
  const summary = students.map(student => ({
    ...row, studentNumber: student.studentNumber!, studentName: "Combined spreadsheet name",
    periods: calendar.periods, periodGrades: { period_1: "91", period_2: "0" }, average: "93.5", remarks: "1.50",
  }));
  const book = createClassGradesWorkbook({
    periods: calendar.periods, classCode: "CLS-1", subjectName: "Math", schoolYear: "2026-2027",
    term: "First", program: "ACT", yearLevel: "First", sectionName: "A", branch: "Main", teacher: "Teacher", gradeAvailability: "Available",
  }, mergeEnrolledStudentGrades(students, summary));
  const sheet = book.Sheets["Student grades"];
  const rows = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1 });
  assert.deepEqual(rows[0].slice(0, 5), ["Student number", "Last name", "First name", "Middle name", "Q1"]);
  assert.deepEqual(rows[1].slice(0, 4), ["0001", "De la Cruz Jr.", "Juan Carlos", "San Jose"]);
  assert.deepEqual(rows[2].slice(0, 4), ["0002", "Santos", "Ana", ""]);
  assert.equal(sheet["!cols"]?.length, rows[0].length);
  assert.equal(sheet["!autofilter"]?.ref, "A1:L3");
  const file = new File([XLSX.write(book, { type: "array", bookType: "xlsx" })], "grades.xlsx");
  const selection = await parseClassRosterWorkbook(file, students);
  assert.ok(selection.success);
  assert.deepEqual(selection.rows.map(item => item.studentId), ["8", "9"]);
  const report = reviewGrades(await readGradeFile(file, calendar.periods), students, calendar, true);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.warnings, []);
  assert.equal(report.grades[0].studentName, "De la Cruz Jr., Juan Carlos San Jose");
  assert.equal(report.grades[1].periodGrades.period_2, "0");
  assert.equal(report.grades[0].average, "93.5");
});

test("roster import matches separate names with optional middle names and rejects invalid rows", async () => {
  const saved = [{ id: "8", studentNumber: "0001", lastName: "De la Cruz", firstName: "Ana Marie", middleName: "Reyes", suffix: "Jr." }];
  const headers = ["Student Number", "Last Name", "First Name", "Middle Name"];
  const student = ["0001", "DE LA CRUZ", "Ana   Marie"];
  const read = (cells: unknown[][], bookType: "xlsx" | "xls" = "xlsx") => {
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(cells), "Roster");
    const file = new File([XLSX.write(book, { type: "array", bookType })], "roster." + bookType);
    return parseClassRosterWorkbook(file, saved);
  };
  for (const [columns, ...data] of [
    [headers.slice(0, 3), student], [headers, student], [headers, [...student, "N/A"]], [headers, [...student, "Reyes"]],
  ]) {
    const result = await read([columns, ...data], columns.length === 3 ? "xls" : "xlsx");
    assert.ok(result.success);
    assert.equal(result.rows[0].studentId, "8");
  }
  for (const columns of [["Student Number", "Name"], headers.slice(1), [...headers, "LastName"]]) {
    assert.equal((await read([columns, student])).success, false);
  }
  const duplicate = await read([headers, student, student]);
  assert.ok(duplicate.success);
  assert.ok(duplicate.rows.every(r => !r.studentId && r.message.includes("more than once")));
  for (const invalid of [
    [...student, "Other"], [...student, { t: "s", v: "Reyes", f: '"Reyes"' }],
    ["0001", "", "Ana Marie"], ["0001", "De la Cruz", "Ana"], ["0002", "De la Cruz", "Ana Marie"],
  ]) {
    const result = await read([headers, invalid]);
    assert.ok(result.success);
    assert.equal(result.rows[0].studentId, null);
  }
});

test("Excel uses the formatted student number, the numeric result, and the overall note", async () => {
  const sheet = XLSX.utils.aoa_to_sheet([
    ["Student No.", "Name", "Equivalent", "Q2", "Average", "Notes", "Q1"],
    [],
    [1, "Cruz, Ana", 1.75, 0.895, 89.625, "Reviewed", 0],
  ]);
  sheet.A3.z = "0000";
  sheet.D3.z = "0%";
  sheet.E3.z = "0";
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Grades");
  const file = new File([XLSX.write(book, { type: "array", bookType: "xlsx" })], "grades.xlsx");
  const rows = await readGradeFile(file, calendar.periods);
  const report = reviewGrades(rows, roster, calendar, true);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.grades[0].periodGrades, { period_1: "0", period_2: "89.5", period_3: null, period_4: null });
  assert.equal(report.grades[0].average, "89.625");
  assert.equal(report.grades[0].note, "Reviewed");
});

test("sheet publication requires each curriculum period and average except for explicit INC", () => {
  for (const count of [1, 2, 3, 4]) {
    const periods = calendar.periods.slice(0, count);
    const source = { ...row, average: "94", periodGrades: Object.fromEntries(periods.map(p => [p.key, "94"])) };
    const scheme = { ...calendar, periods };
    assert.deepEqual(reviewGrades([source], roster, scheme, false).errors, []);
    delete source.periodGrades.period_1;
    assert.equal(reviewGrades([source], roster, scheme, false).errors.length, 1);
  }
  const inc = reviewGrades([{ ...row, remarks: "Incomplete" }], roster, calendar, false);
  assert.deepEqual(inc.errors, []);
  assert.equal(inc.warnings.length, 1);
  assert.equal(inc.grades[0].remarks, "INC");
});

test("archives reject ambiguous numbers, missing students, malformed grades and unrelated uploads", async () => {
  const extra = { ...row, studentName: "Reyes, Eve", studentNumber: "0002" };
  for (const records of [[], [row, row], [row, extra], [{ ...row, average: "101" }], [{ ...row, remarks: "4" }]]) {
    assert.ok(reviewGrades(records, roster, calendar, true).errors.length);
  }
  const sheet = reviewGrades([{ ...row, remarks: "INC" }, extra], roster, calendar, false);
  assert.equal(sheet.grades.length, 1);
  assert.deepEqual(sheet.errors, []);
  assert.deepEqual(sheet.warnings, [
    { severity: "critical", message: "0002 · Reyes, Eve is not enrolled and will be skipped." },
    { severity: "warning", message: "0001 · Cruz, Ana is marked incomplete." },
  ]);
  assert.equal(reviewGrades([{ ...row, studentName: "Cruz, Zoe" }], roster, calendar, true).warnings.length, 1);
  const bad = new File(["Name,Student Number,Equivalent,Equivalent\nAna,0001,1,2"], "bad.csv");
  await assert.rejects(readGradeFile(bad, calendar.periods), /exactly one Equivalent/);
});

test("only authorized staff can publish and the confirmation must match the latest report", async t => {
  let role = "registrar";
  let calls = 0;
  let transactions = 0;
  let note = "Initial note";
  const record = {
    id: 2n, status: "ongoing", classCode: "CLS-2", updatedAt: new Date(), spreadsheetUrl: "connected",
    academicTermId: 1n, academicTerm: { ...calendar, scheme: { name: "Custom" } }, gradingPeriods: [],
    students: [{ student: { id: 8n, firstName: "Ana", lastName: "Cruz", studentNumber: "0001" } }],
    archives: [] as { id: bigint; version: number; isCurrent: boolean; reopenedAt: Date | null; grades: unknown[] }[],
  };
  const writes: string[] = [];
  let savedRows: Prisma.StudentGradeCreateManyInput[] = [];
  let savedScores: Prisma.StudentPeriodGradeCreateManyInput[] = [];
  const tx = {
    $queryRaw: async () => [{ id: record.id }],
    class: {
      findFirst: async () => record,
      update: async ({ data }: { data: { status: string } }) => {
        record.status = data.status;
        writes.push("class:" + data.status);
      },
    },
    gradeArchive: {
      create: async () => { writes.push("version"); return { id: 1n }; },
      update: async () => { writes.push("supersede"); },
    },
    studentGrade: {
      createManyAndReturn: async ({ data }: { data: Prisma.StudentGradeCreateManyInput[] }) => {
        savedRows = data;
        writes.push("students:" + data.length);
        return data.map((g, i) => ({ studentId: g.studentId, id: BigInt(i + 1) }));
      },
    },
    studentPeriodGrade: {
      createMany: async ({ data }: { data: Prisma.StudentPeriodGradeCreateManyInput[] }) => { savedScores = data; },
    },
  };
  const { publishClassGrades } = loadModule<typeof archive>("../lib/classes/grade-archive.ts", {
    "server-only": {}, "node:crypto": crypto, "next/dist/client/components/redirect-error": { isRedirectError: () => false },
    "@/lib/academics/calendar": academic, "@/lib/auth": { requireGradeStaff: async () => ({ id: "4", role }) },
    "@/lib/generated/prisma/client": { Prisma },
    "@/lib/prisma": { prisma: {
      class: tx.class,
      $transaction: async (write: (db: typeof tx) => Promise<void>) => { transactions++; await write(tx); },
    } },
    "@/lib/teachers/records": { visibleClassTeacherWhere: {} }, "@/lib/utils": utils,
    "./archived-grades": savedGrades, "./archive-validation": validation, "./cache": { refreshClassPages: () => {} }, "./roster-cross-match": rosterTools,
    "./roster-data": { rosterStudentSelection: {} },
    "./spreadsheet": { getClassSummary: async () => {
      calls++;
      return { success: true, students: [{ ...row, studentName: "Cruz, Zoe", remarks: "INC", note }] };
    } },
  }, { File });
  const data = new FormData();
  data.set("classId", "2");
  data.set("source", "googleSheets");
  data.set("expectedStatus", "ongoing");
  data.set("expectedVersion", "0");
  assert.equal((await publishClassGrades(data)).success, false);
  assert.equal(calls, 0);
  role = "admin";
  const preview = await publishClassGrades(data);
  assert.ok(preview.review?.fingerprint);
  assert.equal(preview.review.grades[0].lastName, "Cruz");
  assert.equal(preview.review.grades[0].firstName, "Ana");
  assert.equal(preview.review.warnings.length, 2);
  data.set("fingerprint", preview.review.fingerprint);
  await t.test("each warning needs its own valid confirmation before a lock", async () => {
    data.set("acknowledge", "yes");
    for (const indices of [[], ["0"], ["0", "0"], ["0", "2"], ["0", "1", "1"]]) {
      data.delete("confirmedWarning");
      for (const index of indices) data.append("confirmedWarning", index);
      assert.match((await publishClassGrades(data)).message, /each flagged item/);
    }
    assert.equal(transactions, 0);
    data.delete("acknowledge");
  });
  data.set("confirmedWarning", "1");
  data.append("confirmedWarning", "0");
  note = "Changed after validation";
  const stale = await publishClassGrades(data);
  assert.equal(stale.success, false);
  assert.notEqual(stale.review?.fingerprint, preview.review.fingerprint);
  assert.equal(transactions, 0);
  data.set("fingerprint", stale.review!.fingerprint);
  assert.equal((await publishClassGrades(data)).success, true);
  assert.equal(transactions, 1);

  assert.deepEqual(writes, ["version", "students:1", "class:locked"]);
  record.archives.push({ id: 1n, version: 1, isCurrent: true, reopenedAt: null, grades: [] });
  data.set("expectedStatus", "locked");
  data.set("expectedVersion", "1");
  assert.match((await publishClassGrades(data)).message, /Reopen/);
  data.set("source", "reopen");
  assert.match((await publishClassGrades(data)).message, /reason/);
  role = "registrar";
  data.set("reason", "Correction");
  assert.equal((await publishClassGrades(data)).success, false);
  data.set("source", "excel");
  assert.equal((await publishClassGrades(data)).success, false);
  assert.equal(transactions, 1);

  await t.test("an unchanged re-lock writes only the class status and keeps the official version", async () => {
    writes.length = 0;
    role = "admin";
    record.status = "gradeFinalization";
    record.archives[0].reopenedAt = new Date();
    record.archives[0].grades = [{ ...savedStudent(8n, "INC"), average: null, notes: note, periods: [] }];
    data.set("source", "googleSheets");
    data.set("expectedStatus", record.status);
    data.delete("fingerprint");
    const same = await publishClassGrades(data);
    assert.ok(same.review);
    assert.equal(same.review.version, 1);
    assert.equal(same.review.changes.length, 0);
    data.set("fingerprint", same.review.fingerprint);
    assert.equal((await publishClassGrades(data)).success, true);
    assert.deepEqual(writes, ["class:locked"]);
  });

  await t.test("a correction file previews and writes just the changed score", async () => {
    role = "admin";
    record.status = "gradeFinalization";
    record.archives[0].reopenedAt = new Date();
    const saved = savedStudent(8n);
    record.archives[0].grades = [{ ...saved, student: { ...saved.student, studentNumber: "0001" } }];
    data.set("source", "excel");
    data.set("expectedStatus", record.status);
    data.delete("fingerprint");
    data.delete("confirmedWarning");
    data.set("file", new File(['Student Number,Name,Q1,Q2,Equivalent\n0001,"Cruz, Ana",0.0,95,1.5'], "fix.csv"));
    const result = await publishClassGrades(data);
    assert.ok(result.review, result.message);
    assert.deepEqual(result.review.changes.map(change => ({ ...change })), [
      { studentId: "8", field: "Q2", before: "93.125", after: "95" },
    ]);
    data.set("fingerprint", result.review.fingerprint);
    assert.equal((await publishClassGrades(data)).success, true);
    assert.equal(savedRows.length, 1);
    const { changedFields, equivalent, average, notes } = savedRows[0];
    assert.deepEqual(changedFields, ["period_2"]);
    assert.deepEqual([equivalent, average, notes], [null, null, null]);
    assert.equal(savedScores.length, 1);
    assert.equal(savedScores[0].grade, "95");
    assert.equal(savedScores[0].periodName, "Q2");
  });
});

function savedStudent(id: bigint, equivalent = "1.50"): savedGrades.GradeVersion["grades"][number] {
  return {
    studentId: id, student: { studentNumber: String(id), firstName: "Ana", middleName: null, lastName: "Cruz", suffix: null },
    average: new Prisma.Decimal("93.50"), equivalent, notes: "Checked", changedFields: [],
    periods: [
      { gradingPeriod: { key: "period_1" }, grade: new Prisma.Decimal("0"), position: 1, periodName: "Q1" },
      { gradingPeriod: { key: "period_2" }, grade: new Prisma.Decimal("93.125"), position: 2, periodName: "Q2" },
    ],
  };
}

test("incremental versions carry forward each student's last result and respect cleared values", () => {
  const version = (n: number, grades: savedGrades.GradeVersion["grades"]): savedGrades.GradeVersion => ({
    id: BigInt(n), version: n, isCurrent: n === 3, source: "excel", lockedAt: new Date(), reopenedAt: null, grades,
  });
  const versions = [
    version(3, [{ ...savedStudent(2n, "INC"), average: null, notes: null, periods: [] }]),
    version(2, [savedStudent(1n, "1.75")]),
    version(1, [savedStudent(1n), savedStudent(2n), savedStudent(3n)]),
  ];
  const results = (n?: number) => new Map(savedGrades.resolveArchive(versions, n)?.grades.map(g => [g.studentId, g]));
  assert.equal(results(1).get(1n)?.equivalent, "1.50");
  assert.equal(results(2).get(1n)?.equivalent, "1.75");
  assert.equal(results(2).get(2n)?.notes, "Checked");
  const latest = results();
  assert.equal(latest.size, 3);
  assert.equal(latest.get(1n)?.equivalent, "1.75");
  assert.equal(latest.get(2n)?.notes, null);
  assert.equal(latest.get(2n)?.average, null);
  assert.deepEqual(latest.get(2n)?.periods, []);
  assert.equal(latest.get(3n)?.equivalent, "1.50");
  assert.equal(savedGrades.resolveArchive(versions, 4), null);
  assert.deepEqual(savedGrades.archiveWithGrades(3n).select.grades.where, { studentId: 3n });
});

test("only changed students are saved, including note-only, equivalent-only and zero-score corrections", () => {
  const previous = [savedStudent(8n), savedStudent(9n)];
  const unchanged = previous.map(g => ({ ...savedGrades.archivedRecord(g), studentId: String(g.studentId) }));
  const first = { ...unchanged[0], studentName: "Ana Cruz", average: "093.500",
    periodGrades: { period_2: "93.1250", period_1: "0.00", period_3: null } };
  const review = (changes: Partial<GradeInput>): validation.ArchiveReview => ({
    errors: [], warnings: [], grades: [unchanged[1], { ...first, ...changes }],
  });
  assert.deepEqual(validation.changedGrades(review({}), previous), []);
  for (const changes of [
    { remarks: "2.00" }, { note: "Correction" }, { average: "93.500000000000001" },
    { periodGrades: { ...first.periodGrades, period_2: "93.25" } },
  ]) {
    assert.deepEqual(validation.changedGrades(review(changes), previous).map(g => g.studentId), ["8"]);
  }
  const clear = review({ periodGrades: { ...first.periodGrades, period_1: null } });
  assert.deepEqual(validation.changedGrades(clear, previous)[0].changes, [{ field: "period_1", before: "0", after: null }]);
  assert.equal(clear.warnings.length, 1);
});

test("field corrections preserve other periods and honor explicit clears across versions", () => {
  const original = savedStudent(8n);
  const version = (n: number, changes: Partial<typeof original>): savedGrades.GradeVersion => ({
    id: BigInt(n), version: n, isCurrent: n === 4, source: "excel", lockedAt: new Date(), reopenedAt: null,
    grades: [{ ...original, average: null, equivalent: null, notes: null, periods: [], ...changes }],
  });
  const versions = [
    version(4, { changedFields: ["period_1", "notes"], notes: "Corrected" }),
    version(3, { changedFields: ["average", "notes", "equivalent"], equivalent: "INC" }),
    version(2, { changedFields: ["period_2"], periods: [{ ...original.periods[1], grade: new Prisma.Decimal("95") }] }),
    version(1, original),
  ];
  const read = (n?: number) => savedGrades.archivedRecord(savedGrades.resolveArchive(versions, n)!.grades[0]);
  assert.deepEqual(read(2).periodGrades, { period_1: "0", period_2: "95" });
  assert.equal(read(2).remarks, "1.50");
  assert.equal(read(2).average, "93.5");
  assert.equal(read(2).note, "Checked");
  assert.equal(read(3).note, null);
  assert.equal(read().remarks, "INC");
  assert.equal(read().average, null);
  assert.equal(read().note, "Corrected");
  assert.deepEqual(read().periodGrades, { period_2: "95" });
  assert.deepEqual(read(1).periodGrades, { period_1: "0", period_2: "93.125" });
});

test("correction files carry omitted columns forward and distinguish explicitly cleared cells", async () => {
  const old = savedStudent(8n);
  const prior = new Map([["8", savedGrades.archivedRecord(old)]]);
  const file = new File(['Student Number,Name,Equivalent,Q2\n8,"Cruz, Ana",1.50,'], "correction.csv");
  const [updated] = await readGradeFile(file, calendar.periods, prior);
  assert.equal(updated.average, "93.5");
  assert.equal(updated.note, "Checked");
  assert.equal(updated.periodGrades.period_1, "0");
  assert.equal(updated.periodGrades.period_2, null);
});
