import assert from "node:assert/strict";
import test from "node:test";
import { loadAppsScript, loadModule } from "./load-module";
import * as calendar from "../lib/academics/calendar";
import * as grouping from "../lib/classes/grouping";
import * as visibility from "../lib/classes/period-visibility";
import * as names from "../lib/employees/names";
import * as utils from "../lib/utils";
import * as equivalence from "../lib/grade-equivalence";
import * as presentation from "../lib/classes/presentation";
import { reviewGrades } from "../lib/classes/archive-validation";
import type * as spreadsheet from "../lib/classes/spreadsheet";
import * as archivedGrades from "../lib/classes/archived-grades";
import * as previews from "../lib/classes/student-preview";
import * as validation from "../lib/classes/validation";
import * as spreadsheetErrors from "../lib/classes/spreadsheet-errors";
import type * as studentModule from "../lib/classes/student";
import type { StudentAssignedClass } from "../lib/classes/student";
import { createGradePdf, type GradePdfInput } from "../lib/classes/grade-pdf";
import { formatClassRosterName } from "../lib/classes/roster-cross-match";
import { formatAcademicLevel } from "../lib/academic-levels";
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
function harness(
  rows: StudentAssignedClass[],
  afterRead = rows,
  read: (...args: [...Parameters<typeof sampleClasswork>, boolean?]) => unknown = sampleClasswork,
) {
  const queries: { status?: string; studentId: bigint; id?: { in: bigint[] } }[] = [];
  const managed = { student: { ...student, id: 18n, studentNumber: "0023" }, allowed: true, checks: 0 };
  let reads = 0;
  const modules: Record<string, unknown> = {
    "server-only": {}, "@/lib/academics/calendar": calendar, "./period-visibility": visibility,
    "@/lib/employees/names": names, "@/lib/utils": utils, "./student-preview": previews, "./archived-grades": archivedGrades,
    "@/lib/grade-equivalence": equivalence,
    "./grouping": grouping, "./presentation": presentation, "./validation": validation,
    "./spreadsheet-errors": spreadsheetErrors,
    "@/lib/portal/student": {
      getCurrentStudent: async () => student,
      getManagedGradeStudent: async (id: bigint) => {
        managed.checks++;
        if (!managed.allowed) throw new Error("Admin required");
        return id === managed.student.id ? { ...managed.student } : null;
      },
      studentClassMembershipWhere: (studentId: bigint) => ({ studentId }),
    },
    "@/lib/prisma": { prisma: { class: { findMany: async ({ where }: { where: typeof queries[number] }) => {
      queries.push(where);
      return (reads ? afterRead : rows).filter(item => (!where.status || item.status === where.status) && (!where.id || where.id.in.includes(item.id)));
    } } } },
    "./spreadsheet": { getStudentClasswork: (...args: Parameters<typeof read>) => {
      reads++;
      return read(...args);
    } },
  };
  modules["./student"] = loadModule<typeof studentModule>("../lib/classes/student.ts", modules);
  return {
    grades: loadModule<typeof gradesModule>("../lib/classes/student-grades.ts", modules),
    todos: loadModule<typeof todosModule>("../lib/classes/student-todos.ts", modules),
    queries, managed,
    get reads() { return reads; },
  };
}

test("admin grades target the saved student, including hidden periods, without changing student visibility", async () => {
  const course = row();
  course.gradingPeriods.forEach(period => { period.visible = false; });
  const portal = harness([course], [course], (url, number, mapping, gradesOnly) => {
    assert.equal(number, "0023");
    assert.equal(gradesOnly, true);
    return sampleClasswork(url, number, mapping);
  });
  const hidden = await portal.grades.getStudentClassGrades({ ...{ studentId: "18", viewer: "admin" }, classId: "1" });
  assert.equal(hidden.student?.id, student.id);
  assert.equal((await hidden.grades[0].result)?.availability, "hidden");
  assert.equal(portal.reads, 0);
  const report = await portal.grades.getManagedStudentGrades(18n, { term: "11" });
  const grade = await report.grades[0].result;
  assert.equal(report.student?.id, 18n);
  assert.equal(grade?.periodGrades.period_101, "94");
  assert.equal(grade?.remarks, "5.00");
  assert.equal(portal.managed.checks, 2);
  assert.deepEqual(portal.queries.map(query => query.studentId), [7n, 18n, 18n]);
  assert.equal(portal.reads, 1);
});

test("managed grades require admin access and discard a stale student number or enrollment", async () => {
  const denied = harness([row()]);
  denied.managed.allowed = false;
  await assert.rejects(denied.grades.getManagedStudentGrades(18n), /Admin required/);
  assert.equal(denied.queries.length, 0);
  const removed = harness([row()], []);
  assert.equal(await (await removed.grades.getManagedStudentGrades(18n)).grades[0].result, null);
  const changed = harness([row()], [row()], (url, number, mapping) => {
    changed.managed.student.studentNumber = "0099";
    return sampleClasswork(url, number, mapping);
  });
  assert.equal(await (await changed.grades.getManagedStudentGrades(18n)).grades[0].result, null);
});

test("managed grade archives use student IDs even without a current student number", async () => {
  const course = row({ status: "locked" });
  course.archives = [{
    id: 1n, isCurrent: true, version: 1, source: "excel", lockedAt: new Date(), reopenedAt: null,
    grades: [student.id, 18n].map(studentId => ({
      studentId, student, average: null, equivalent: studentId === 18n ? "1.75" : "2.50",
      notes: null, periods: [], changedFields: [],
    })),
  }];
  const portal = harness([course]);
  Object.assign(portal.managed.student, { studentNumber: null });
  const report = await portal.grades.getManagedStudentGrades(18n);
  assert.equal((await report.grades[0].result)?.remarks, "1.75");
  assert.equal(portal.reads, 0);
});

test("My Grades defaults to all years and terms, newest first even when records arrive unsorted", async () => {
  const records = [
    row({ id: 1, position: 1, termId: 11 }),
    row({ id: 2, schoolYear: "2025-2026", position: 3, termId: 33 }),
    row({ id: 3, position: 2, termId: 22, termName: "Second term" }),
  ];
  const before = structuredClone(records);
  const report = await harness(records).grades.getStudentClassGrades();
  assert.equal(report.schoolYear, "");
  assert.equal(report.term, "");
  assert.equal(report.classId, "");
  assert.deepEqual(Array.from(report.schoolYears), ["2026-2027", "2025-2026"]);
  assert.deepEqual(Array.from(report.terms, (term) => term.value), ["22", "11", "33"]);
  assert.deepEqual(Array.from(report.grades, (grade) => grade.classCode), ["CLS-3", "CLS-1", "CLS-2"]);
  assert.deepEqual(Array.from(report.grades, (grade) => grade.schoolYear), ["2026-2027", "2026-2027", "2025-2026"]);
  assert.deepEqual(records, before);
});

test("custom three-term curricula use the saved position rather than a hardcoded semester name", async () => {
  const report = await harness([
    row({ id: 1, termId: 11, position: 1, termName: "Autumn" }),
    row({ id: 2, termId: 33, position: 3, termName: "Capstone" }),
    row({ id: 3, termId: 22, position: 2, termName: "Winter" }),
  ]).grades.getStudentClassGrades();
  assert.equal(report.term, "");
  assert.deepEqual(Array.from(report.grades, (grade) => grade.calendar.name), ["Capstone", "Winter", "Autumn"]);
  assert.deepEqual(Array.from(report.terms, (term) => term.value), ["33", "22", "11"]);
  assert.match(report.terms[0].label, /Capstone/);
  assert.deepEqual(Array.from(report.grades[0].calendar.periods, (period) => period.name), ["Opening", "Completion"]);
  assert.equal((await report.grades[0].result)?.periodGrades.period_102, "0");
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

test("school year, term and individual class filters can be used independently across repeated subjects", async () => {
  const records = [
    row({ id: 1, schoolYear: "2025-2026", termId: 11 }),
    row({ id: 2, termId: 11 }),
    row({ id: 3, termId: 22, position: 2, termName: "Second term" }),
  ].map(record => ({
    ...record, spreadsheetUrl: `https://docs.google.com/spreadsheets/d/class${record.id}/edit`,
  }));
  const { getStudentClassGrades } = harness(records).grades;
  const year = await getStudentClassGrades({ schoolYear: "2026-2027" });
  assert.deepEqual(Array.from(year.grades, grade => grade.classId), ["3", "2"]);
  const term = await getStudentClassGrades({ term: "11" });
  assert.deepEqual(Array.from(term.grades, grade => grade.classId), ["2", "1"]);
  assert.equal(term.terms.length, 2);
  const portal = harness(records);
  const single = await portal.grades.getStudentClassGrades({ classId: "1" });
  assert.deepEqual(Array.from(single.grades, grade => grade.classId), ["1"]);
  assert.equal((await single.grades[0].result)?.availability, "available");
  assert.equal(portal.reads, 1);
  assert.equal(single.subjects.length, 3);
  assert.match(single.subjects.find(subject => subject.value === "1")?.label ?? "", /^CLS-1 · /);
  assert.ok(single.subjects.every(subject => !Object.hasOwn(subject, "spreadsheetUrl")));
  for (const filter of [{ classId: "999" }, { classId: "1", schoolYear: "2026-2027" }, { classId: "2", term: "22" }]) {
    const empty = await portal.grades.getStudentClassGrades(filter);
    assert.equal(empty.grades.length, 0);
    assert.match(empty.message ?? "", /Clear the filters/);
  }
  assert.equal(portal.reads, 1);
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

test("a class removed during a spreadsheet read cannot return grades and disappears from the refreshed filters", async () => {
  const portal = harness([row()], []);
  const report = await portal.grades.getStudentClassGrades();
  assert.equal(await report.grades[0].result, null);
  const refreshed = await portal.grades.getStudentClassGrades();
  assert.equal(refreshed.grades.length, 0);
  assert.equal(refreshed.schoolYears.length, 0);
  assert.equal(refreshed.terms.length, 0);
});

test("My Grades streams independent results while a slow sheet is still pending", { timeout: 3000 }, async () => {
  const records = ["slow", "ready", "failed", "published"].map((subject, index) => ({
    ...row({ id: index + 1, subject }),
    spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${subject}/edit`,
  }));
  records[3].status = "locked";
  records[3].archives = [{
    id: 1n, isCurrent: true, version: 1, source: "excel", lockedAt: new Date(), reopenedAt: null,
    grades: [{ studentId: student.id, student, average: null, equivalent: "1.25", notes: null, periods: [], changedFields: [] }],
  }];
  const gate = Promise.withResolvers<void>();
  const modes: (boolean | undefined)[] = [];
  const portal = harness(records, records, async (url, number, mapping, gradesOnly) => {
    modes.push(gradesOnly);
    if (url.includes("/failed/")) throw new Error("private connection error");
    if (url.includes("/slow/")) await gate.promise;
    const result = sampleClasswork(url, number, mapping);
    result.record.remarks = "5";
    return result;
  });
  const { grades } = await portal.grades.getStudentClassGrades();
  const byName = new Map(grades.map(item => [item.subject, item.result]));
  assert.equal(grades.length, 4);
  assert.equal((await byName.get("ready"))?.average, "47");
  assert.equal((await byName.get("ready"))?.remarks, "5.00");
  assert.equal((await byName.get("published"))?.remarks, "1.25");
  const failed = await byName.get("failed");
  assert.equal(failed?.availability, "unavailable");
  assert.doesNotMatch(failed?.message ?? "", /private connection error/);
  assert.deepEqual(modes, [true, true, true]);
  gate.resolve();
  assert.equal((await byName.get("slow"))?.periodGrades.period_101, "94");
});

test("a period hidden while loading hides its score, final grade and activities", async () => {
  const updated = row();
  updated.gradingPeriods[1].visible = false;
  const subject = harness([row()], [updated]);
  const report = await subject.grades.getStudentClassGrades();
  const grade = await report.grades[0].result;
  assert.equal(grade?.periodGrades.period_101, "94");
  assert.equal(grade?.periodGrades.period_102, null);
  assert.equal(grade?.average, null);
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
  const gradesOnly = script.getStudentRecord(book, input, {}, "0002", scheme, true);
  assert.deepEqual(gradesOnly.grades, individual.grades);
  assert.equal(gradesOnly.periods.length, 0);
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
      const request = JSON.parse(body);
      if (request.action === "student") {
        assert.equal(request.studentNum, "0002");
        assert.equal(request.gradesOnly, true);
        return Response.json({
          action: "student", success: true, calendar_version: 2, data: gradesOnly,
          settings: { view_records_in_web_portal: true, view_excluded_columns_in_web_portal: false },
        });
      }
      assert.equal(request.action, "all_students");
      return Response.json({ action: "all_students", success: true, calendar_version: 2, data: all });
    },
  });
  const mapping = calendar.getClassCalendar(row());
  mapping.periods.forEach((period, i) => Object.assign(period, scheme.periods[i]));
  const single = await api.getStudentClasswork(row().spreadsheetUrl!, "0002", mapping, true);
  assert.ok(single.success, !single.success ? single.message : undefined);
  assert.equal(single.record.remarks, "5");
  assert.equal(single.record.note, "Second note");
  assert.equal(single.periods.length, 0);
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

test("student grades distinguish ongoing classes from finalization without changing connection indicators", async () => {
  for (const [status, label] of [["ongoing", "In progress"], ["gradeFinalization", "Provisional"]] as const) {
    const subject = row({ status });
    const { grades } = await harness([subject]).grades.getStudentClassGrades();
    assert.equal(grades[0].gradeStatus, label);
    const loaded = await grades[0].result;
    assert.equal(loaded?.gradeStatus, label);
    assert.equal(loaded?.archived, false);
    assert.equal(previews.classSummary(subject, "student").archiveLabel, label);
    const card = previews.classListItem({ ...subject, students: [], _count: { students: 0 } }, "student");
    assert.equal(card.archiveLabel, null);
    assert.equal(card.spreadsheetLinked, true);
    assert.equal(previews.classSummary(subject).archiveLabel, null);
    subject.spreadsheetUrl = null;
    const disconnected = await harness([subject]).grades.getStudentClassGrades();
    assert.equal((await disconnected.grades[0].result)?.availability, "not_connected");
  }
});

test("a grade locked during a sheet read uses the latest release status", async () => {
  const portal = harness([row()], [row({ status: "locked" })]);
  const { grades } = await portal.grades.getStudentClassGrades();
  assert.equal(grades[0].gradeStatus, "In progress");
  const locked = await grades[0].result;
  assert.equal(locked?.gradeStatus, "Grades pending");
  assert.equal(locked?.average, null);
});

test("locked and reopened grades use the last official version without a sheet read", async () => {
  const subject = row({ status: "locked" });
  const portal = harness([subject]);
  const getGrade = async () => {
    const grade = await (await portal.grades.getStudentClassGrades()).grades[0].result;
    assert.ok(grade);
    return grade;
  };
  assert.equal((await getGrade()).availability, "unavailable");
  subject.archives = [{
    id: 1n, isCurrent: true, version: 1, source: "excel", lockedAt: new Date(), reopenedAt: null,
    grades: [{ studentId: student.id, student, average: null, equivalent: "1.75", notes: "Overall", periods: [], changedFields: [] }],
  }];
  subject.archives[0].isCurrent = false;
  subject.archives.unshift({ ...subject.archives[0], id: 2n, version: 2, isCurrent: true, grades: [] });
  const grade = await getGrade();
  assert.equal(grade.gradeStatus, "Grades published");
  assert.equal(grade.archived, true);
  const studentView = previews.classSummary(subject, "student");
  assert.equal(studentView.archiveLabel, "Grades published");
  assert.equal(Object.hasOwn(studentView, "archiveVersion"), false);
  assert.equal(previews.classSummary(subject).archiveLabel, "Excel archive · v2");
  assert.equal(grade.average, null);
  assert.equal(grade.remarks, "1.75");
  assert.equal(grade.note, "Overall");
  subject.spreadsheetUrl = null;
  subject.status = "gradeFinalization";
  subject.archives[0].reopenedAt = new Date();
  assert.equal((await getGrade()).gradeStatus, "Under correction");
  assert.equal((await getGrade()).remarks, "1.75");
  subject.gradingPeriods[1].visible = false;
  const hidden = await getGrade();
  assert.equal(hidden.remarks, null);
  assert.equal(hidden.note, null);
  assert.equal(portal.reads, 0);
});

test("grade PDF uses the signed-in student's filtered records and rechecks access before printing", async () => {
  const enrolled = row(), other = row({ id: 2 });
  const { grades } = harness([enrolled, other]);
  const latest = structuredClone(enrolled);
  const reports: GradePdfInput[] = [];
  const profile = {
    email: "student@example.test", applications: [{
      branch: { id: 5n, title: "Admission branch", phone: "12345" },
      program: { id: 6n, label: "Admission program" },
    }],
    classes: [{ class: latest }],
  };
  const { GET } = loadModule<typeof import("../app/portal/grades/pdf/route")>("../app/portal/grades/pdf/route.ts", {
    "@/lib/academic-levels": { formatAcademicLevel },
    "@/lib/academics/calendar": calendar,
    "@/lib/admission/records": { addressSelect: {}, latestApplication: {} },
    "@/lib/classes/roster-cross-match": { formatClassRosterName },
    "@/lib/classes/student-grades": grades,
    "@/lib/classes/grade-pdf": { createGradePdf: async (data: GradePdfInput) => {
      reports.push(data);
      return createGradePdf(data);
    } },
    "@/lib/portal/student": { getCurrentStudent: () => student, studentClassMembershipWhere: () => ({}) },
    "@/lib/prisma": { prisma: { student: { findUnique: ({ where }: { where: { id: bigint } }) => {
      assert.equal(where.id, student.id);
      return profile;
    } } } },
    "@/lib/public/site": { schoolBrand: () => ({ fullName: "Example College", logoUrl: "" }) },
    "@/lib/site-settings/service": { getPublicSiteSettings: () => ({ contactPhone: "555", contactAddress: "Sample Street" }) },
    "@/lib/utils": utils,
  }, { URL, Response, Buffer });

  const download = (classId = "1") => GET(new Request(
    "https://example.test/portal/grades/pdf?studentId=99&schoolYear=2026-2027&term=11&classId=" + classId,
  ));
  const response = await download();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("Cache-Control")!, /private, no-store/);
  assert.equal(response.headers.get("Content-Type"), "application/pdf");
  assert.match(response.headers.get("Content-Disposition")!, /attachment/);
  assert.equal(Buffer.from(await response.arrayBuffer()).subarray(0, 5).toString(), "%PDF-");
  assert.equal(reports[0].student.number, "0001");
  assert.equal(reports[0].subjects.length, 1);
  const subject = reports[0].subjects[0];
  assert.equal(subject.branch, "Main");
  assert.equal(subject.address, "Sample Street");
  assert.equal(subject.equivalent, "5.00");
  latest.gradingPeriods[1].visible = false;
  latest.branch = null;
  latest.program = null;
  await download();
  assert.equal(reports[1].subjects[0].equivalent, "Hidden");
  assert.equal(reports[1].subjects[0].branch, "Admission branch");
  assert.equal(reports[1].subjects[0].phone, "12345");
  assert.equal(reports[1].subjects[0].program, "Admission program");
  profile.classes.length = 0;
  assert.equal((await download()).status, 409);
  assert.equal((await download("999")).status, 404);
  assert.equal(reports.length, 2);

  // A one-pixel PNG stands in for the school logo on both campus pages.
  const logo = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWNgYGgAAACEAIGcaMMkAAAAAElFTkSuQmCC", "base64");
  const pdf = await createGradePdf({ ...reports[0], logo, subjects: [subject, reports[1].subjects[0]] });
  const contents = pdf.toString("latin1");
  assert.equal(contents.match(/\/Type \/Page\b/g)?.length, 2);
  assert.match(contents, /\/ca 0\.1\b/);
  assert.equal(contents.match(/\/ExtGState <</g)?.length, 2);
  assert.equal(contents.match(/\/Subtype \/Image\b/g)?.length, 1);
});
