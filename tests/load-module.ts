import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const compiled = new Map<string, string>();

/** Compile once per file, but isolate exports, mock dependencies and globals per test. */
export function loadModule<T>(file: string, modules: Record<string, unknown>, globals: Record<string, unknown> = {}): T {
  let source = compiled.get(file);
  if (source === undefined) {
    source = ts.transpileModule(readFileSync(new URL(file, import.meta.url), "utf8"), {
      fileName: file,
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2023,
        jsx: ts.JsxEmit.ReactJSX,
      },
    }).outputText;
    compiled.set(file, source);
  }
  const loaded = { exports: {} };
  runInNewContext(source, {
    ...globals,
    module: loaded,
    exports: loaded.exports,
    require(name: string) {
      assert.ok(Object.hasOwn(modules, name), "Unexpected import in " + file + ": " + name);
      return modules[name];
    },
  }, { filename: file });
  return loaded.exports as T;
}

/** Apps Script exposes global functions rather than module exports. Run the complete local file in isolation. */
export function loadAppsScript() {
  const script = readFileSync(new URL("../script/app-script.js", import.meta.url), "utf8");
  type RecordResult = { student_num: string; grades: { Label: string; Value: unknown }[] };
  type Periods = { periods: { period: string }[] };
  return runInNewContext(script + "\n({ getStudentRecord, getClassReport, getAllClassworks })", {}, { filename: "app-script.js" }) as {
    getStudentRecord(book: unknown, input: unknown, settings: unknown, number: string, calendar: unknown, gradesOnly?: boolean): RecordResult & Periods;
    getClassReport(book: unknown, input: unknown, calendar: unknown): { students: RecordResult[] };
    getAllClassworks(book: unknown, input: unknown, settings: unknown, calendar: unknown): Periods;
  };
}
