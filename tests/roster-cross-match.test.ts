import assert from "node:assert/strict";
import test from "node:test";
import { canAdmitRosterRow, compareClassRoster, formatClassRosterName, rosterReviewSummary, type DatabaseRosterStudent } from "../lib/classes/roster-cross-match";
import * as archivedGrades from "../lib/classes/archived-grades";
import type * as classView from "../lib/classes/class-view";
import { loadModule } from "./load-module";

test("direct cross-match requests require grade staff access before any class or sheet reads", async () => {
  const events: string[] = [];
  let permitted = false;
  let role = "superAdmin";
  const denied = new Error("Grade staff required");
  const { getManagedClassView } = loadModule<typeof classView>("../lib/classes/class-view.ts", {
    "@/lib/auth": { requireGradeStaff: async () => {
      events.push("authorize");
      if (!permitted) throw denied;
      return { role };
    } },
    "@/lib/academics/calendar": { academicSelection: {}, getClassCalendar: () => ({ periods: [] }) },
    "@/lib/teachers/records": { visibleClassTeacherWhere: {} },
    "@/lib/prisma": { prisma: { class: { findFirst: async () => {
      events.push("class");
      return { archives: [], academicTerm: { name: "First term" }, students: [], spreadsheetUrl: "sheet" };
    } } } },
    "./validation": { parseClassId: BigInt },
    "./archived-grades": archivedGrades,
    "./roster-data": { rosterStudentSelection: {} },
    "./spreadsheet": { getClassSummary: async () => { events.push("grades"); } },
    "./roster-comparison": { getClassRosterComparison: async (_url: string, _students: unknown, options: { includeProfiles: boolean }) => {
      events.push(options.includeProfiles ? "compare" : "badge");
      return { success: true };
    } },
  });
  await assert.rejects(getManagedClassView("19", true), (error) => error === denied);
  assert.deepEqual(events, ["authorize"]);

  events.length = 0;
  permitted = true;
  const view = await getManagedClassView("19", true);
  assert.equal(view?.crossMatch?.success, true);
  assert.equal(await view?.comparison, view?.crossMatch);
  assert.deepEqual(events, ["authorize", "class", "compare"]);
  events.length = 0;
  const roster = await getManagedClassView("19");
  assert.equal(roster?.crossMatch, null);
  assert.equal((await roster?.comparison)?.success, true);
  assert.deepEqual(events, ["authorize", "class", "badge", "grades"]);
  assert.equal(view?.record.spreadsheetUrl, "sheet");
  for (role of ["admin", "registrar"]) {
    const staffView = await getManagedClassView("19", true);
    assert.equal(staffView?.crossMatch?.success, true);
    assert.equal(staffView?.record.spreadsheetUrl, null);
    assert.equal(staffView?.canManage, role === "admin");
  }
});

function student(overrides: Partial<DatabaseRosterStudent> = {}): DatabaseRosterStudent {
  return {
    id: "17", studentNumber: "25807", name: "Dela Cruz Jr., Juan Carlos Miguel",
    firstName: "Juan Carlos", lastName: "Dela Cruz", suffix: "Jr.", ...overrides,
  };
}

const sheet = (studentName: string, studentNumber = "25807", rowNumber = 11) => ({ rowNumber, studentName, studentNumber });

test("Admit is available only for a missing record with a unique sheet identity", () => {
  const unknown = sheet("Santos, Lina", "000001");
  const rows = (items: typeof unknown[]) => compareClassRoster(items, [student()], []).rows;
  assert.equal(canAdmitRosterRow(rows([unknown])[0]), true);
  assert.equal(canAdmitRosterRow(rows([sheet("Dela Cruz, Juan Carlos")])[0]), false);
  assert.equal(canAdmitRosterRow(rows([sheet("Santos, Lina", "")])[0]), false);
  assert.equal(canAdmitRosterRow(rows([unknown, sheet("Other, Student", "000001", 12)])[0]), false);
  assert.equal(canAdmitRosterRow(rows([unknown, sheet("Santos, Lina", "000002", 12)])[0]), false);
});

test("class details and management count each flagged row once plus students missing from INPUT", () => {
  const missing = student({ id: "18", studentNumber: "002" });
  const report = compareClassRoster([sheet("Other, Student")], [student(), missing], ["18"]);
  assert.deepEqual(report.rows[0].issues, ["name_mismatch", "not_enrolled"]);
  assert.deepEqual(rosterReviewSummary(report), {
    issueRows: 1, missingStudents: 1, issueCount: 2, nameDifferences: 1, severity: "attention",
  });
  assert.equal(rosterReviewSummary(compareClassRoster([sheet("Other, Student")], [student()], ["17"])).severity, "warning");
  assert.equal(rosterReviewSummary(compareClassRoster([sheet("Dela Cruz, Juan Carlos")], [student()], ["17"])).severity, null);
});

test("database names keep the suffix in surname-first roster display", () => {
  assert.equal(formatClassRosterName({ firstName: " Juan Carlos ", middleName: " Miguel ", lastName: " Dela   Cruz ", suffix: " Jr. " }), "Dela Cruz Jr., Juan Carlos Miguel");
  assert.equal(formatClassRosterName({ firstName: "Juan", lastName: "Santos", suffix: "III" }), "Santos III, Juan");
  assert.equal(formatClassRosterName({ firstName: "Juan", lastName: "Santos Jr.", suffix: "JR" }), "Santos Jr., Juan");
  for (const suffix of [null, undefined, "", "N/a"]) {
    assert.equal(formatClassRosterName({ firstName: "Juan", lastName: "Santos", suffix }), "Santos, Juan");
  }
});

test("a suffix does not create a false name mismatch for student-number 25807", () => {
  for (const name of [
    "Dela Cruz, Juan Carlos Miguel",
    "Dela Cruz Jr., Juan Carlos Miguel",
    "DELA CRUZ JR, JUAN CARLOS",
    "Dela Cruz J.R., Juan Carlos M.",
    "Dela Cruz, Juan Carlos Miguel Jr.",
    "Dela Cruz, Juan Carlos Miguel, Jr.",
    "Dela Cruz, Jr., Juan Carlos Miguel",
    "Dela Cruz,Jr.,Juan Carlos Miguel",
    "Dela Cruz, JR Juan Carlos",
  ]) {
    const comparison = compareClassRoster([sheet(name)], [student()], ["17"]);
    assert.deepEqual(comparison.rows[0].issues, [], name);
    assert.equal(comparison.matchedCount, 1, name);
    assert.equal(comparison.rows[0].databaseId, "17", name);
  }
});

test("common generational suffix punctuation and case are optional after a unique number match", () => {
  for (const suffix of ["JR", "Jr.", "Junior", "SR.", "Senior", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"]) {
    for (const name of [`Dela Cruz ${suffix}, Juan Carlos`, `Dela Cruz, ${suffix}, Juan Carlos`]) {
      assert.deepEqual(compareClassRoster([sheet(name)], [student()], ["17"]).rows[0].issues, [], name);
    }
  }
});

test("optional middle names never remove a required compound surname or first-name word", () => {
  for (const name of [
    "Cruz Jr., Juan Carlos Miguel", "Dela Jr., Juan Carlos Miguel",
    "Dela Cruz Jr., Juan Miguel", "Dela Cruz, Carlos Miguel Jr.",
    "Dela Cruz Jr., Juan Carlosson", "Dela Cruz Junior Doctor, Juan Carlos",
    "Dela Junior Cruz, Juan Carlos", "Dela Cruz Jr. Juan Carlos",
  ]) {
    assert.ok(compareClassRoster([sheet(name)], [student()], ["17"]).rows[0].issues.includes("name_mismatch"), name);
  }
  assert.deepEqual(compareClassRoster([sheet("Dela Cruz, Juan Carlos")], [student()], ["17"]).rows[0].issues, []);
});

test("structured surname and given-name suffix-like words remain authoritative", () => {
  const surname = student({ lastName: "Dela Cruz Junior", name: "Dela Cruz Junior, Juan Carlos" });
  assert.ok(compareClassRoster([sheet("Dela Cruz, Juan Carlos")], [surname], ["17"]).rows[0].issues.includes("name_mismatch"));
  const givenName = student({ firstName: "John Paul II", name: "Dela Cruz, John Paul II" });
  assert.deepEqual(compareClassRoster([sheet("Dela Cruz Jr., John Paul II")], [givenName], ["17"]).rows[0].issues, []);
  assert.ok(compareClassRoster([sheet("Dela Cruz Jr., John Paul")], [givenName], ["17"]).rows[0].issues.includes("name_mismatch"));
});

test("suffix normalization never matches a student by name instead of their exact student number", () => {
  const missing = compareClassRoster([sheet("Dela Cruz Jr., Juan Carlos", "025807")], [student()], ["17"]);
  assert.deepEqual(missing.rows[0].issues, ["not_found"]);
  assert.equal(missing.rows[0].databaseId, null);
  assert.equal(missing.missingStudents[0].id, "17");
  const other = student({ id: "18", studentNumber: "0002", firstName: "Maria", lastName: "Santos", name: "Santos, Maria" });
  const result = compareClassRoster([sheet("Dela Cruz Jr., Juan Carlos", "0002")], [student(), other], ["17", "18"]);
  assert.equal(result.rows[0].databaseId, "18");
  assert.deepEqual(result.rows[0].issues, ["name_mismatch"]);
});

test("ambiguous numbers, duplicate sheet rows and enrollment issues remain explicit", () => {
  const ambiguous = compareClassRoster([sheet("Dela Cruz Jr., Juan Carlos")], [student(), student({ id: "18" })], ["17"]);
  assert.deepEqual(ambiguous.rows[0].issues, ["ambiguous_database"]);
  assert.equal(ambiguous.rows[0].databaseId, null);
  const duplicate = compareClassRoster([sheet("Dela Cruz Jr., Juan Carlos"), sheet("Dela Cruz Jr., Juan Carlos", "25807", 12)], [student()], ["17"]);
  assert.ok(duplicate.rows.every((row) => row.issues.includes("duplicate_number") && row.issues.includes("duplicate_name")));
  assert.equal(duplicate.issueCount, 2);
  const unenrolled = compareClassRoster([sheet("Dela Cruz Jr., Juan Carlos")], [student()], []);
  assert.deepEqual(unenrolled.rows[0].issues, ["not_enrolled"]);
});

test("comparison retains sheet order, suffix display, missing enrollment and input immutability", () => {
  const database = [student(), student({ id: "18", studentNumber: "0002", name: "Santos III, Maria", firstName: "Maria", lastName: "Santos", suffix: "III" })];
  const rows = [sheet("Dela Cruz Jr., Juan Carlos")];
  const before = structuredClone({ database, rows });
  const comparison = compareClassRoster(rows, database, ["17", "18"]);
  assert.equal(comparison.rows[0].rowNumber, 11);
  assert.equal(comparison.rows[0].databaseName, "Dela Cruz Jr., Juan Carlos Miguel");
  assert.equal(comparison.missingStudents[0].name, "Santos III, Maria");
  assert.equal(comparison.issueCount, 1);
  assert.deepEqual({ database, rows }, before);
});
