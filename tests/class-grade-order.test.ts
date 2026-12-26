import assert from "node:assert/strict";
import test from "node:test";
import { loadAppsScript, loadModule } from "./load-module";
import * as calendar from "../lib/academics/calendar";
import * as grouping from "../lib/classes/grouping";
import * as visibility from "../lib/classes/period-visibility";
import * as names from "../lib/employees/names";
import * as utils from "../lib/utils";
import * as presentation from "../lib/classes/presentation";
import { reviewGrades } from "../lib/classes/archive-validation";
import type * as spreadsheet from "../lib/classes/spreadsheet";
import * as archivedGrades from "../lib/classes/archived-grades";
import * as previews from "../lib/classes/student-preview";
import * as validation from "../lib/classes/validation";
import * as spreadsheetErrors from "../lib/classes/spreadsheet-errors";
import type * as studentModule from "../lib/classes/student";
import type { StudentAssignedClass } from "../lib/classes/student";
import type * as gradesModule from "../lib/classes/student-grades";
import type * as todosModule from "../lib/classes/student-todos";

function row({ id = 1, schoolYear = "2026-2027", position = 1, termId = 11,
  termName = "First term", yearLevel = "FirstYear", code = "ACT", subject = "Zoology", status = "ongoing" }:
  { id?: number; schoolYear?: string; position?: number; termId?: number; termName?: string;
    yearLevel?: StudentAssignedClass["yearLevel"]; code?: string; subject?: string; status?: StudentAssignedClass["status"] } = {}): StudentAssignedClass {
  return {
    archives: [], id: BigInt(id), classCode: `CLS-${id}`, status, subjectName: subject, sectionName: "A", schoolYear,
    yearLevel, programId: code === "ACT" ? 1n : 2n, spreadsheetUrl: "https://docs.google.com/spreadsheets/d/synthetic/edit",
    academicTermId: BigInt(termId),
    academicTerm: {
      name: termName, position, schemeId: 3n, averageColumn: 7, equivalentColumn: 8,
      scheme: { name: "Custom curriculum", legacySpreadsheet: false },
      periods: [
        { id: 101n, key: "period_101", name: "Opening", worksheetName: "First", reportColumn: 3, position: 1 },
        { id: 102n, key: "period_102", name: "Completion", worksheetName: "Last", reportColumn: 4, position: 2 },
      ],
    },
    gradingPeriods: [{ gradingPeriodId: 101n, visible: true }, { gradingPeriodId: 102n, visible: true }],
    program: { code, label: code === "ACT" ? "Associate Computing" : "Bachelor Computing" },
    branch: { title: "Main" }, subject: { name: subject, code: `SUB-${id}`, units: null },
    teacher: { employee: { firstName: "Ana", middleName: null, lastName: "Cruz", suffix: null } },
  };
}

const student = { id: 7n, firstName: "Maria", middleName: null, lastName: "Santos", suffix: null, studentNumber: "0001" };

function sampleClasswork(_url: string, studentNumber: string, { periods }: calendar.ClassCalendar) {
  return {
    success: true,
    record: { studentNumber, studentName: "Santos, Maria", periods,
      periodGrades: { period_101: "94", period_102: "0" }, average: "47", remarks: "5.00", note: null },
    periods: periods.map((period) => ({ key: period.key, period: period.name,
      categories: [{ name: "Tasks", weight: 60, activities: [
        { name: "Pending", maxScore: 100, isExcludable: false, score: null },
        { name: "Scored zero", maxScore: 100, isExcludable: false, score: "0" },
        { name: "Additional Points", maxScore: 1, isExcludable: false, score: null },
      ] }],
    })),
  };
}

// Exercise the real loader, including the second membership and visibility check after a read.
function harness(rows: StudentAssignedClass[], afterRead = rows) {
  const queries: { status?: string; studentId: bigint }[] = [];
  let reads = 0;
  const modules: Record<string, unknown> = {
    "server-only": {}, "@/lib/academics/calendar": calendar, "./period-visibility": visibility,
    "@/lib/employees/names": names, "@/lib/utils": utils, "./student-preview": previews, "./archived-grades": archivedGrades,
    "./grouping": grouping, "./presentation": presentation, "./validation": validation,
    "./spreadsheet-errors": spreadsheetErrors,
    "@/lib/portal/student": { getCurrentStudent: async () => student, studentClassMembershipWhere: (studentId: bigint) => ({ studentId }) },
    "@/lib/prisma": { prisma: { class: { findMany: async ({ where }: { where: typeof queries[number] }) => {
      queries.push(where);
      return (reads ? afterRead : rows).filter((item) => !where.status || item.status === where.status);
    } } } },
    "./spreadsheet": { getStudentClasswork: (...args: Parameters<typeof sampleClasswork>) => {
      reads++;
      return sampleClasswork(...args);
    } },
  };
  modules["./student"] = loadModule<typeof studentModule>("../lib/classes/student.ts", modules);
  return {
    grades: loadModule<typeof gradesModule>("../lib/classes/student-grades.ts", modules),
    todos: loadModule<typeof todosModule>("../lib/classes/student-todos.ts", modules),
    queries,
    get reads() { return reads; },
  };
}

test("My Grades defaults to the highest saved term position in the newest school year even when records arrive unsorted", async () => {
  const records = [
    row({ id: 1, position: 1, termId: 11 }),
    row({ id: 2, schoolYear: "2025-2026", position: 3, termId: 33 }),
    row({ id: 3, position: 2, termId: 22, termName: "Second term" }),
  ];
  const before = structuredClone(records);
  const report = await harness(records).grades.getStudentClassGrades();
  assert.equal(report.schoolYear, "2026-2027");
  assert.equal(report.term, "22");
  assert.deepEqual(Array.from(report.schoolYears), ["2026-2027", "2025-2026"]);
  assert.deepEqual(Array.from(report.terms, (term) => term.value), ["22", "11"]);
  assert.deepEqual(Array.from(report.grades, (grade) => grade.classCode), ["CLS-3"]);
  assert.deepEqual(records, before);
});

test("custom three-term curricula use the saved position rather than a hardcoded semester name", async () => {
  const report = await harness([
    row({ id: 1, termId: 11, position: 1, termName: "Autumn" }),
    row({ id: 2, termId: 33, position: 3, termName: "Capstone" }),
    row({ id: 3, termId: 22, position: 2, termName: "Winter" }),
  ]).grades.getStudentClassGrades();
  assert.equal(report.term, "33");
  assert.deepEqual(Array.from(report.terms, (term) => term.value), ["33", "22", "11"]);
  assert.match(report.terms[0].label, /Capstone/);
  assert.deepEqual(Array.from(report.grades[0].calendar.periods, (period) => period.name), ["Opening", "Completion"]);
  assert.equal(report.grades[0].periodGrades.period_102, "0");
});

test("explicit school year and term selections remain authoritative", async () => {
  const subject = harness([
    row({ id: 1, schoolYear: "2025-2026", position: 1, termId: 11 }),
    row({ id: 2, position: 3, termId: 33 }),
  ]);
  const report = await subject.grades.getStudentClassGrades({ schoolYear: ["2025-2026", "ignored"], term: ["11", "ignored"] });
  assert.equal(report.schoolYear, "2025-2026");
  assert.equal(report.term, "11");
  assert.deepEqual(Array.from(report.grades, (grade) => grade.classCode), ["CLS-1"]);
  const unavailable = await subject.grades.getStudentClassGrades({ schoolYear: "2025-2026", term: "999" });
  assert.equal(unavailable.term, "999");
  assert.equal(unavailable.grades.length, 0);
  assert.match(unavailable.message ?? "", /No classes/);
});

test("grade subjects follow higher year level, alphabetical program, then alphabetical subject within the selected term", async () => {
  const report = await harness([
    row({ id: 1, yearLevel: "FirstYear", subject: "A first-year course" }),
    row({ id: 2, yearLevel: "ThirdYear", code: "BSIT", subject: "Zoology" }),
    row({ id: 3, yearLevel: "ThirdYear", code: "ACT", subject: "Zoology" }),
    row({ id: 4, yearLevel: "ThirdYear", code: "ACT", subject: "Algorithms" }),
  ]).grades.getStudentClassGrades();
  assert.deepEqual(Array.from(report.grades, (grade) => grade.classCode), ["CLS-4", "CLS-3", "CLS-2", "CLS-1"]);
});

test("To-dos retain ongoing-only scope, newest class ordering, and the existing ungraded-task policy", async () => {
  const subject = harness([
    row({ id: 1, schoolYear: "2025-2026" }),
    row({ id: 2, position: 1, termId: 11 }),
    row({ id: 3, position: 2, termId: 22 }),
    row({ id: 4, position: 3, termId: 33, status: "gradeFinalization" }),
  ]);
  const report = await subject.todos.getStudentTodos();
  assert.equal(subject.queries.length, 2);
  for (const query of subject.queries) {
    assert.equal(query.status, "ongoing");
    assert.equal(query.studentId, student.id);
  }
  assert.deepEqual(Array.from(report.classes, (item) => item.classCode), ["CLS-3", "CLS-2", "CLS-1"]);
  for (const item of report.classes) {
    assert.equal(item.classwork.success, true);
    if (item.classwork.success) {
      assert.deepEqual(Array.from(item.classwork.periods, (period) => period.period), ["Opening", "Completion"]);
      assert.deepEqual(Array.from(item.classwork.periods).flatMap((period) => Array.from(period.categories).flatMap((category) => Array.from(category.activities, (activity) => activity.name))), ["Pending", "Pending"]);
    }
  }
});

test("a class removed during a spreadsheet read cannot return grades or filter options", async () => {
  const report = await harness([row()], []).grades.getStudentClassGrades();
  assert.equal(report.grades.length, 0);
  assert.equal(report.schoolYears.length, 0);
  assert.equal(report.terms.length, 0);
});

test("a period hidden while loading hides its score, final grade and activities", async () => {
  const updated = row();
  updated.gradingPeriods[1].visible = false;
  const subject = harness([row()], [updated]);
  const report = await subject.grades.getStudentClassGrades();
  assert.equal(report.grades[0].periodGrades.period_101, "94");
  assert.equal(report.grades[0].periodGrades.period_102, null);
  assert.equal(report.grades[0].average, null);
  const todo = await harness([row()], [updated]).todos.getStudentTodos();
  const work = todo.classes[0].classwork;
  assert.ok(work.success);
  assert.deepEqual(Array.from(work.periods, (period) => period.period), ["Opening"]);
});

test("one sheet and calendar shared by two classes only needs one read", async () => {
  const subject = harness([row({ id: 1 }), row({ id: 2 })]);
  const grades = await subject.grades.getStudentClassGrades();
  assert.equal(subject.reads, 1);
  assert.equal(grades.grades.length, 2);
});

test("class list items expose display fields and bounded thumbnails only", () => {
  const item = previews.classListItem({ ...row(), _count: { students: 10 },
    students: Array.from({ length: 10 }, (_, i) => ({ student: { ...student, id: BigInt(i + 1), userImage: null } })),
  });
  assert.equal(item.studentCount, 10);
  assert.equal(item.studentPreviews.length, previews.classStudentPreviewLimit);
  assert.equal(item.spreadsheetLinked, true);
  for (const key of ["spreadsheetUrl", "teacher", "students", "academicTerm", "gradingPeriods"]) {
    assert.equal(Object.hasOwn(item, key), false);
  }
});

test("Apps Script returns the selected student's REPORT grades and the configured periods", async () => {
  const script = loadAppsScript();
  const inputRows = [
    ["", "Santos, Maria", "", "", "", "0001", "", "First note"],
    ["", "Cruz, Ana", "", "", "", "0002", "", "Second note"],
  ];
  const reportRows = [["Cruz, Ana", "0", "94", "47", "5.00"], ["Santos, Maria", "81", "91", "86", "2.00"]];
  const range = (rows: string[][]) => ({ getValues: () => rows, getDisplayValues: () => rows });
  const input = {
    getLastRow: () => 10 + inputRows.length,
    getRange: (start: number) => start === 3 ? range(Array.from({ length: 6 }, () => [""])) : range(inputRows),
  };
  const book = { getSheetByName: (name: string) => name === "REPORT"
    ? { getLastRow: () => 5 + reportRows.length, getRange: () => range(reportRows) } : null };
  const scheme = { averageColumn: 5, equivalentColumn: 6, periods: [
    { key: "p1", name: "Opening", sheet: "Opening", reportColumn: 3 },
    { key: "p2", name: "Closing", sheet: "Closing", reportColumn: 4 },
  ] };
  const individual = script.getStudentRecord(book, input, {}, "0002", scheme);
  const all = script.getClassReport(book, input, scheme);
  assert.equal(individual.student_num, "0002");
  assert.deepEqual(individual.grades, all.students.find((item) => item.student_num === "0002")?.grades);
  assert.deepEqual(Array.from(individual.grades, (grade) => grade.Value), [0, 94, 47, 5, "Second note"]);
  assert.deepEqual(Array.from(individual.periods, ({ period }) => period), ["Opening", "Closing"]);
  assert.deepEqual(individual.periods, script.getAllClassworks(book, input, {}, scheme).periods);
  // Feed an actual Apps Script report into the portal without calling Google.
  const api = loadModule<typeof spreadsheet>("../lib/classes/spreadsheet.ts", {
    "./validation": validation, "./presentation": presentation, "./spreadsheet-errors": spreadsheetErrors,
  }, {
    URL, AbortSignal, TextDecoder,
    process: { env: { GOOGLE_SCRIPT_URL: "https://script.google.com/macros/s/test/exec", GOOGLE_SCRIPT_SECRET: "test" } },
    fetch: async (_url: string, { body }: { body: string }) => {
      assert.equal(JSON.parse(body).action, "all_students");
      return Response.json({ action: "all_students", success: true, calendar_version: 2, data: all });
    },
  });
  const mapping = calendar.getClassCalendar(row());
  mapping.periods.forEach((period, i) => Object.assign(period, scheme.periods[i]));
  const report = await api.getClassSummary(row().spreadsheetUrl!, mapping);
  assert.ok(report.success, !report.success ? report.message : undefined);
  const review = reviewGrades(report.students, [
    { id: "5", name: "Santos, Maria", studentNumber: "0001" },
    { id: "6", name: "Cruz, Ana", studentNumber: "0002" },
  ], mapping, false);
  assert.deepEqual(review.errors, []);
  const ana = review.grades.find(grade => grade.studentId === "6");
  assert.equal(ana?.average, "47");
  assert.equal(ana?.remarks, "5.00");
  assert.equal(ana?.note, "Second note");
  assert.deepEqual(ana?.periodGrades, { p1: "0", p2: "94" });
  inputRows[0][5] = "0002";
  assert.throws(() => script.getStudentRecord(book, input, {}, "0002", scheme), /Spreadsheet request/);
});

test("locked and reopened grades use the last official version without a sheet read", async () => {
  const subject = row({ status: "locked" });
  const portal = harness([subject]);
  const getGrade = async () => (await portal.grades.getStudentClassGrades()).grades[0];
  assert.equal((await getGrade()).availability, "unavailable");
  subject.archives = [{
    id: 1n, isCurrent: true, version: 1, source: "excel", lockedAt: new Date(), reopenedAt: null,
    grades: [{ studentId: student.id, student, average: null, equivalent: "1.75", notes: "Overall", periods: [], changedFields: [] }],
  }];
  subject.archives[0].isCurrent = false;
  subject.archives.unshift({ ...subject.archives[0], id: 2n, version: 2, isCurrent: true, grades: [] });
  const grade = await getGrade();
  assert.equal(grade.archiveLabel, "Excel archive · v2");
  assert.equal(grade.average, null);
  assert.equal(grade.remarks, "1.75");
  assert.equal(grade.note, "Overall");
  subject.spreadsheetUrl = null;
  subject.status = "gradeFinalization";
  subject.archives[0].reopenedAt = new Date();
  assert.equal((await getGrade()).remarks, "1.75");
  subject.gradingPeriods[1].visible = false;
  const hidden = await getGrade();
  assert.equal(hidden.remarks, null);
  assert.equal(hidden.note, null);
  assert.equal(portal.reads, 0);
});
