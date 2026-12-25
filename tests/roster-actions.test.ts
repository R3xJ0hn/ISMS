import assert from "node:assert/strict";
import test from "node:test";
import { loadModule } from "./load-module";
import { Prisma } from "../lib/generated/prisma/client";
import { canAdmitRosterRow, canEnrollRosterRow, compareClassRoster, type DatabaseRosterStudent } from "../lib/classes/roster-cross-match";
import { normalizeSpreadsheetUrl, parseClassForm } from "../lib/classes/validation";
import { visibleClassTeacherWhere } from "../lib/teachers/records";
import { parseRecordId, readFormRecordIds, readSingleFormValue } from "../lib/utils";
import type * as actions from "../lib/classes/roster-actions";

const sheetUrl = "https://docs.google.com/spreadsheets/d/roster-test-sheet/edit";
const person = (id: bigint, number: string | null, firstName: string, lastName: string) => ({
  id, studentNumber: number, firstName, lastName, middleName: null, suffix: null,
});
const maria = person(1n, "0001", "Maria", "Santos");
const ana = person(2n, "0002", "Ana", "Cruz");
const jose = person(3n, "0003", "Jose", "Reyes");

function harness() {
  const events: string[] = [];
  const paths: string[] = [];
  const tags: unknown[] = [];
  let authCalls = 0;
  const denial = Object.assign(new Error("Redirect: administrator access required"), { redirect: true });
  const state = {
    denyAt: 0, sheetFailure: false, failWrite: false, deletedCount: 1,
    record: {
      id: 51n, status: "ongoing", updatedAt: new Date("2026-11-14T01:00:00Z"), spreadsheetUrl: sheetUrl,
      students: [{ student: structuredClone(maria) }],
    },
    candidates: [structuredClone(maria), structuredClone(ana), structuredClone(jose)],
    rows: [
      { rowNumber: 11, studentNumber: "0001", studentName: "Santos, Maria" },
      { rowNumber: 12, studentNumber: "0002", studentName: "Cruz, Ana" },
    ],
    afterSheet: null as null | (() => void), afterCompare: null as null | (() => void),
    lockResult: true,
  };
  let transactionOptions: unknown;
  const dbStudents = async (rows: typeof state.rows, enrolled: typeof state.candidates, client?: object): Promise<DatabaseRosterStudent[]> => {
    events.push(client ? "compare-in-transaction" : "compare-before-transaction");
    if (client) assert.equal(client, tx);
    const numbers = new Set(rows.map((row) => row.studentNumber.trim()));
    const records = new Map([...enrolled, ...state.candidates.filter((student) => numbers.has(student.studentNumber?.trim() ?? ""))].map((student) => [student.id, student]));
    const result = [...records.values()].map((student) => ({
      id: String(student.id), studentNumber: student.studentNumber,
      name: `${student.lastName}, ${student.firstName}`, firstName: student.firstName, lastName: student.lastName,
    }));
    if (!client) state.afterCompare?.();
    return result;
  };
  const tx = {
    $queryRaw: async () => { events.push("lock-class"); return state.lockResult ? [{ id: 51n }] : []; },
    class: {
      findFirst: async () => { events.push("reread-class"); return structuredClone(state.record); },
      update: async () => {
        events.push("touch-class");
        if (state.failWrite) throw new Error("Private database details must stay private");
      },
    },
    classStudent: {
      create: async ({ data }: { data: { classId: bigint; studentId: bigint } }) => {
        events.push("enroll"); assert.equal(data.classId, 51n);
        const student = state.candidates.find((candidate) => candidate.id === data.studentId)!;
        state.record.students.push({ student: structuredClone(student) });
      },
      deleteMany: async ({ where }: { where: { classId: bigint; studentId: bigint } }) => {
        events.push("unenroll"); assert.equal(where.classId, 51n);
        state.record.students = state.record.students.filter(({ student }) => student.id !== where.studentId);
        return { count: state.deletedCount };
      },
    },
  };
  const modules: Record<string, unknown> = {
    "server-only": {},
    "next/cache": { revalidatePath: (path: string) => paths.push(path), revalidateTag: (...args: unknown[]) => tags.push(args) },
    "next/dist/client/components/redirect-error": { isRedirectError: (error: { redirect?: boolean }) => error?.redirect === true },
    "@/lib/auth": { requireSuperAdmin: async () => {
      events.push("authorize"); authCalls++;
      if (state.denyAt === authCalls) throw denial;
      return { id: "9", role: "superAdmin" };
    } },
    "@/lib/generated/prisma/client": { Prisma },
    "@/lib/teachers/records": { visibleClassTeacherWhere },
    "@/lib/utils": { parseRecordId, readSingleFormValue },
    "./validation": { normalizeSpreadsheetUrl },
    "./roster-cross-match": { canAdmitRosterRow, canEnrollRosterRow, compareClassRoster },
    "./roster-data": { getRosterDatabaseStudents: dbStudents, rosterStudentSelection: {} },
    "./spreadsheet": { getClassRoster: async (url: string) => {
      events.push("read-sheet"); assert.equal(url, sheetUrl);
      const result = structuredClone(state.rows);
      state.afterSheet?.();
      return state.sheetFailure ? { success: false, message: "The spreadsheet is restricted." } : { success: true, students: result };
    } },
    "@/lib/prisma": { prisma: {
      class: { findFirst: async (query: { where: unknown }) => {
        events.push("read-class");
        assert.deepEqual(structuredClone(query.where), {
          id: 51n, teacher: structuredClone(visibleClassTeacherWhere),
        });
        return structuredClone(state.record);
      } },
      $transaction: async (callback: (client: typeof tx) => Promise<void>, options: unknown) => {
        events.push("transaction"); transactionOptions = options;
        const original = structuredClone(state.record.students);
        try { await callback(tx); events.push("commit"); }
        catch (error) { state.record.students = original; events.push("rollback"); throw error; }
      },
    } },
  };
  modules["./cache"] = loadModule("../lib/classes/cache.ts", modules);
  const service = loadModule<typeof actions>("../lib/classes/roster-actions.ts", modules, { Date, console: { error() {} } });
  return { service, state, events, paths, tags, denial, tx: tx as unknown as Prisma.TransactionClient, get transactionOptions() { return transactionOptions; } };
}

function form(operation = "enroll", studentId = "2") {
  const data = new FormData();
  for (const [key, value] of Object.entries({ classId: "51", studentId, operation, expectedSpreadsheetUrl: sheetUrl })) data.set(key, value);
  return data;
}

test("historical admission can only enroll a unique, still-missing sheet number in an unlocked class", async () => {
  const data = form();
  data.set("sheetRow", "13");
  for (const scenario of ["valid", "locked", "changed number", "already saved", "duplicate", "lost permission"]) {
    const { service, state, tx, events } = harness();
    state.rows.push({ rowNumber: 13, studentNumber: "0004", studentName: "Lim, Daniel" });
    if (scenario === "duplicate") state.rows.push({ ...state.rows[2], rowNumber: 14 });
    if (scenario === "lost permission") state.denyAt = 2;
    if (scenario === "locked") state.afterSheet = () => { state.record.status = "locked"; };
    if (scenario === "already saved") state.afterSheet = () => state.candidates.push(person(4n, "0004", "Daniel", "Lim"));
    const prepare = async () => {
      const enrollment = await service.prepareHistoricalEnrollment(data, scenario === "changed number" ? "0005" : "0004");
      assert.equal(enrollment.id, 51n);
      await enrollment.check(tx);
    };
    if (scenario === "valid") {
      await prepare();
      assert.deepEqual(events, ["authorize", "read-class", "read-sheet", "authorize", "lock-class", "reread-class", "compare-in-transaction"]);
    } else {
      await assert.rejects(prepare, /locked|changed|administrator access/, scenario);
    }
  }
});

test("cross-match enrollment authorizes before every read and reauthorizes after the sheet responds", async () => {
  const denied = harness(); denied.state.denyAt = 1;
  await assert.rejects(denied.service.updateCrossMatchEnrollment(form()), /administrator access/);
  assert.deepEqual(denied.events, ["authorize"]);
  const revoked = harness(); revoked.state.denyAt = 2;
  await assert.rejects(revoked.service.updateCrossMatchEnrollment(form()), /administrator access/);
  assert.ok(!revoked.events.includes("transaction"));
});

test("malformed, duplicate and file-valued fields cannot initiate a roster request", async () => {
  for (const change of [
    (data: FormData) => data.set("studentId", "0"),
    (data: FormData) => data.set("classId", "9223372036854775808"),
    (data: FormData) => data.set("operation", "delete"),
    (data: FormData) => data.append("studentId", "3"),
    (data: FormData) => data.set("expectedSpreadsheetUrl", "https://example.invalid/sheet"),
    (data: FormData) => data.set("studentId", new Blob(["2"]), "student.txt"),
  ]) {
    const subject = harness(), data = form(); change(data);
    assert.equal((await subject.service.updateCrossMatchEnrollment(data)).success, false);
    assert.deepEqual(subject.events, ["authorize"]);
  }
});

test("a unique not-enrolled student is added after fresh comparison and transaction recheck", async () => {
  const subject = harness();
  const result = await subject.service.updateCrossMatchEnrollment(form());
  assert.equal(result.success, true);
  assert.deepEqual(subject.state.record.students.map(({ student }) => student.id), [1n, 2n]);
  assert.ok(subject.events.indexOf("read-sheet") < subject.events.indexOf("transaction"));
  assert.ok(subject.events.indexOf("lock-class") < subject.events.indexOf("compare-in-transaction"));
  assert.ok(subject.events.indexOf("compare-in-transaction") < subject.events.indexOf("enroll"));
  assert.deepEqual(structuredClone(subject.transactionOptions), { isolationLevel: "Serializable", timeout: 15000 });
  for (const path of ["/portal/classes/51", "/portal/my-classes/51", "/portal/classroom/51", "/portal/grades", "/portal/to-dos", "/portal/dashboard"]) assert.ok(subject.paths.includes(path));
  assert.deepEqual(structuredClone(subject.tags), [["class-roster-review", { expire: 0 }]]);
});

test("a name difference can be acknowledged while enrolling a unique saved student number", async () => {
  const subject = harness(); subject.state.rows[1].studentName = "Different, Person";
  assert.equal((await subject.service.updateCrossMatchEnrollment(form())).success, true);
});

test("missing numbers, duplicate rows, ambiguous saved numbers and already-enrolled targets are rejected", async () => {
  for (const scenario of ["missing-number", "duplicate-number", "duplicate-name", "ambiguous-database", "already-enrolled", "wrong-student"]) {
    const subject = harness();
    if (scenario === "missing-number") subject.state.rows[1].studentNumber = "";
    if (scenario === "duplicate-number") subject.state.rows.push({ ...subject.state.rows[1], rowNumber: 13 });
    if (scenario === "duplicate-name") subject.state.rows[0].studentName = subject.state.rows[1].studentName;
    if (scenario === "ambiguous-database") subject.state.candidates.push(person(8n, " 0002 ", "Other", "Student"));
    if (scenario === "already-enrolled") subject.state.record.students.push({ student: structuredClone(ana) });
    const result = await subject.service.updateCrossMatchEnrollment(form("enroll", scenario === "wrong-student" ? "3" : "2"));
    assert.equal(result.success, false, scenario);
    assert.ok(!subject.events.includes("transaction"), scenario);
  }
});

test("only a currently enrolled student missing from the fresh sheet may be unenrolled", async () => {
  const subject = harness(); subject.state.record.students.push({ student: structuredClone(jose) });
  const result = await subject.service.updateCrossMatchEnrollment(form("unenroll", "3"));
  assert.equal(result.success, true);
  assert.deepEqual(subject.state.record.students.map(({ student }) => student.id), [1n]);
  assert.match(result.message, /student record was kept/);
  const present = harness();
  assert.equal((await present.service.updateCrossMatchEnrollment(form("unenroll", "1"))).success, false);
  assert.ok(!present.events.includes("transaction"));
});

test("locked classes, stale sheet links and failed sheet reads never change enrollment", async () => {
  for (const scenario of ["locked", "wrong-link", "sheet-failure"]) {
    const subject = harness(), data = form();
    if (scenario === "locked") subject.state.record.status = "locked";
    if (scenario === "wrong-link") data.set("expectedSpreadsheetUrl", sheetUrl.replace("roster-test-sheet", "different-sheet"));
    if (scenario === "sheet-failure") subject.state.sheetFailure = true;
    assert.equal((await subject.service.updateCrossMatchEnrollment(data)).success, false, scenario);
    assert.ok(!subject.events.includes("transaction"), scenario);
    assert.deepEqual(subject.state.record.students.map(({ student }) => student.id), [1n]);
  }
});

test("class, identity and enrollment races abort inside the transaction before writing", async () => {
  for (const scenario of ["updated-class", "changed-link", "changed-status", "changed-number", "enrolled-elsewhere", "missing-class"]) {
    const subject = harness();
    subject.state.afterCompare = () => {
      if (scenario === "updated-class") subject.state.record.updatedAt = new Date("2026-11-14T02:00:00Z");
      if (scenario === "changed-link") subject.state.record.spreadsheetUrl = sheetUrl.replace("roster-test-sheet", "other-sheet");
      if (scenario === "changed-status") subject.state.record.status = "locked";
      if (scenario === "changed-number") subject.state.candidates[1].studentNumber = "9999";
      if (scenario === "enrolled-elsewhere") subject.state.record.students.push({ student: structuredClone(ana) });
      if (scenario === "missing-class") subject.state.lockResult = false;
    };
    assert.equal((await subject.service.updateCrossMatchEnrollment(form())).success, false, scenario);
    assert.ok(subject.events.includes("rollback"), scenario);
    assert.ok(!subject.events.includes("enroll"), scenario);
    assert.deepEqual(subject.paths, [], scenario);
  }
});

test("failed writes roll back membership changes and hide private database errors", async () => {
  const subject = harness(); subject.state.failWrite = true;
  const result = await subject.service.updateCrossMatchEnrollment(form());
  assert.equal(result.success, false);
  assert.doesNotMatch(result.message, /Private database/);
  assert.deepEqual(subject.state.record.students.map(({ student }) => student.id), [1n]);
  assert.ok(subject.events.includes("rollback"));
  assert.deepEqual(subject.paths, []);
});

test("assignment fields distinguish missing, explicitly cleared, repeated and malformed values", () => {
  const form = new FormData();
  const ids = () => readFormRecordIds(form, "programIds");
  assert.equal(ids(), null);
  form.append("programIds", "");
  assert.deepEqual(ids(), []);
  for (const id of ["11", "12", "011"]) form.append("programIds", id);
  assert.deepEqual(ids(), [11n, 12n]);
  form.append("programIds", "");
  assert.equal(ids(), null);
  for (const malformed of ["0", "-1", "3.5", "9223372036854775808", "0".repeat(20) + "1", new Blob(["3"])]) {
    form.set("programIds", malformed);
    assert.equal(ids(), null);
  }
});

test("editing a class preserves an omitted roster and limits an explicit replacement to 1,000 entries", () => {
  const form = new FormData();
  const values = { schoolYear: "2026-2027", classId: "1", term: "2", sectionName: "act 2", yearLevel: "SecondYear",
    teacherId: "1", programId: "3", subjectId: "4", branchId: "5" };
  for (const [key, value] of Object.entries(values)) form.set(key, value);
  const untouched = parseClassForm(form, "edit");
  assert.ok(untouched.success);
  assert.equal(untouched.studentIds, undefined);
  form.append("studentIds", "");
  const cleared = parseClassForm(form, "edit");
  assert.ok(cleared.success);
  assert.deepEqual(cleared.studentIds, []);
  for (let i = 1; i <= 1000; i++) form.append("studentIds", String(i));
  const full = parseClassForm(form, "edit");
  assert.ok(full.success);
  assert.equal(full.studentIds?.length, 1000);
  form.append("studentIds", "1001");
  const overflow = parseClassForm(form, "edit");
  assert.equal(overflow.success, false);
  assert.ok(overflow.fieldErrors?.studentIds);
});
