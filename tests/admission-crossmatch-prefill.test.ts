import assert from "node:assert/strict";
import test from "node:test";
import { loadModule } from "./load-module";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import * as icons from "lucide-react";
import * as utils from "../lib/utils";
import * as academicLevels from "../lib/academic-levels";
import { detailsSteps, studentUpdateSections } from "../app/(public)/admission/components/form-schema";
import * as studentFields from "../lib/admission/student-fields";
import * as enums from "../lib/generated/prisma/enums";
import { visibleClassTeacherWhere } from "../lib/teachers/records";
import type { AdmissionOptions } from "../lib/portal/admission-options";
import type * as admissionPage from "../app/portal/admission/page";
import type * as admissionForm from "../app/portal/admission/admitted-student-form";

const options: AdmissionOptions = {
  branches: [{ id: "7", title: "North Campus" }],
  programs: [{ id: "3", code: "STEM", label: "STEM", programType: "SeniorHigh" }],
  academicLevels: [{ value: "Grade12", label: "Grade 12" }],
};
const sourceClass = { id: 91n, classCode: "CLS-91", branchId: 7n, programId: 3n, yearLevel: "Grade12" };
const context = { classId: "91", classCode: "CLS-91", studentName: "Dela Cruz Jr., Juan Carlos" };
const defaults = { studentNumber: "00025807", applicantType: "existing" as const, branchId: "7", programId: "3", academicLevel: "Grade12" as const };
const query = { classId: "91", openAddStudent: "1", sheetStudentNumber: "00025807", sheetStudentName: "Dela Cruz Jr., Juan Carlos" };

function pageHarness(role = "superAdmin", found = true, denied = false) {
  const events: string[] = [];
  const added: Array<Parameters<typeof admissionForm.AddAdmittedStudentModal>[0]> = [];
  const classQueries: Array<{ where: unknown }> = [];
  const page = loadModule<typeof admissionPage>("../app/portal/admission/page.tsx", {
    "react/jsx-runtime": jsxRuntime, "next/link": { __esModule: true, default: ({ children, ...props }: React.ComponentProps<"a">) => React.createElement("a", props, children) },
    "lucide-react": icons, "@/lib/utils": utils, "@/lib/generated/prisma/enums": enums,
    "@/lib/teachers/records": { visibleClassTeacherWhere },
    "@/components/ui/button": { Button: ({ children }: { children: React.ReactNode }) => React.createElement("div", null, children) },
    "@/components/portal/page-header": {
      PortalCount: () => null,
      PortalPageHeader: ({ children }: { children: React.ReactNode }) => React.createElement("header", null, children),
    },
    "@/lib/auth": { requireAdmin: async () => { events.push("authorize"); if (denied) throw new Error("Denied"); return { role }; } },
    "@/lib/admission/catalog": { getAdmissionLastSchools: async () => ({ schools: [] }) },
    "@/lib/portal/admission-options": { getPortalAdmissionOptions: async () => options },
    "@/lib/prisma": { prisma: {
      class: { findFirst: async (value: { where: unknown }) => { events.push("class"); classQueries.push(value); return found ? sourceClass : null; } },
      admissionApplication: { findMany: async () => { events.push("admissions"); return []; } },
    } },
    "@/app/portal/admission/admitted-student-form": { BulkAdmitStudentsModal: () => null,
      AddAdmittedStudentModal: (props: Parameters<typeof admissionForm.AddAdmittedStudentModal>[0]) => { added.push(props); return null; } },
    "./admissions-table": { AdmissionsTable: () => null },
  }).default;
  return { page, events, added, classQueries };
}

test("authorized class context supplies only safe admission defaults and a local cross-match return link", async () => {
  const subject = pageHarness();
  const markup = renderToStaticMarkup(await subject.page({ searchParams: Promise.resolve(query) }));
  assert.equal(subject.events[0], "authorize");
  assert.deepEqual(structuredClone(subject.added[0].defaults), defaults);
  assert.equal(subject.added[0].openInitially, true);
  assert.deepEqual(structuredClone(subject.added[0].spreadsheetContext), context);
  assert.equal(Object.keys(subject.added[0].defaults!).some((key) => /firstName|lastName|middleName|email|birthDate/.test(key)), false);
  assert.match(markup, /href="\/portal\/classes\/91\?tab=cross-match"/);
  assert.deepEqual(structuredClone(subject.classQueries)[0].where, {
    id: 91n, teacher: structuredClone(visibleClassTeacherWhere),
  });
});

test("ordinary administrative accounts cannot read class context or receive spreadsheet admission defaults", async () => {
  for (const role of ["admin", "registrar"]) {
    const subject = pageHarness(role);
    const markup = renderToStaticMarkup(await subject.page({ searchParams: Promise.resolve(query) }));
    assert.equal(subject.classQueries.length, 0);
    assert.equal(subject.added[0].defaults, undefined);
    assert.equal(subject.added[0].spreadsheetContext, undefined);
    assert.equal(subject.added[0].openInitially, false);
    assert.doesNotMatch(markup, /CLS-91|Dela Cruz/);
  }
  const denied = pageHarness("superAdmin", true, true);
  await assert.rejects(denied.page({ searchParams: Promise.resolve(query) }), /Denied/);
  assert.deepEqual(denied.events, ["authorize"]);
});

test("invalid or unavailable classes and absent opening intent leave ordinary Add Student unchanged", async () => {
  for (const classId of ["0", "-1", "bad", "01", "9223372036854775808"]) {
    const subject = pageHarness();
    renderToStaticMarkup(await subject.page({ searchParams: Promise.resolve({ ...query, classId }) }));
    assert.equal(subject.classQueries.length, 0, classId);
    assert.equal(subject.added[0].defaults, undefined);
  }
  for (const parameters of [{ ...query, openAddStudent: "0" }, {}]) {
    const subject = pageHarness();
    renderToStaticMarkup(await subject.page({ searchParams: Promise.resolve(parameters) }));
    assert.equal(subject.classQueries.length, 0);
  }
  const missing = pageHarness("superAdmin", false);
  renderToStaticMarkup(await missing.page({ searchParams: Promise.resolve(query) }));
  assert.equal(missing.added[0].openInitially, false);
  assert.equal(missing.added[0].defaults, undefined);
});

test("URL sheet text is sanitized and bounded while names remain an unsplit hint", async () => {
  const subject = pageHarness();
  renderToStaticMarkup(await subject.page({ searchParams: Promise.resolve({ ...query,
    sheetStudentNumber: `  <b>${"0".repeat(140)}</b>  `,
    sheetStudentName: `<script>privateScript()</script><b>${"A".repeat(300)}</b>`,
  }) }));
  assert.equal(subject.added[0].defaults?.studentNumber, "0".repeat(100));
  assert.equal(subject.added[0].spreadsheetContext?.studentName, "A".repeat(240));
});

function formHarness(success = true) {
  const routes: string[] = [];
  const actions: Array<(state: { success: boolean; message: string }, form: FormData) => Promise<{ success: boolean; message: string }>> = [];
  let saves = 0;
  let refreshes = 0;
  const modal = loadModule<typeof admissionForm>("../app/portal/admission/admitted-student-form.tsx", {
    react: { ...React,
      useState: (initial: unknown) => [typeof initial === "function" ? initial() : initial, () => {}],
      useActionState: (action: (state: { success: boolean; message: string }, form: FormData) => Promise<{ success: boolean; message: string }>, state: unknown) => { actions.push(action); return [state, action, false]; },
      useEffect: () => {}, useRef: () => ({ current: null }), useId: () => "test-id",
    },
    "react/jsx-runtime": jsxRuntime, "lucide-react": icons,
    "next/link": { __esModule: true, default: "a" }, "next/navigation": { useRouter: () => ({ push: (href: string) => routes.push(href), refresh: () => { refreshes++; } }) },
    "@/lib/utils": utils, "@/lib/academic-levels": academicLevels, "@/lib/admission/student-fields": studentFields,
    "@/components/portal/toasts": { usePreservedFormDraft: () => () => {}, useActionToast: () => {}, usePortalFormFeedback: () => () => {} },
    "@/components/portal/profile-image-field": { ProfileImageField: () => null },
    "@/components/ui/button": { Button: ({ children, ...props }: React.ComponentProps<"button">) => React.createElement("button", props, children) },
    "@/components/ui/input": { Input: (props: React.ComponentProps<"input">) => React.createElement("input", props) },
    "@/app/portal/admission/admission-ui": {
      AdmissionField: ({ children }: { children: React.ReactNode }) => React.createElement("label", null, children),
      AdmissionSelect: (props: React.ComponentProps<"select">) => React.createElement("select", props),
      AdmissionModal: ({ children }: { children: React.ReactNode }) => React.createElement("section", null, children),
    },
    "@/app/portal/admission/actions": { addAdmittedStudentAction: async () => { saves++; return { success, message: success ? "Added" : "Complete the required details" }; }, bulkAdmitStudentsAction: () => {}, editAdmittedStudentAction: () => {} },
  }).AddAdmittedStudentModal;
  return { modal, actions, routes, get saves() { return saves; }, get refreshes() { return refreshes; } };
}

test("spreadsheet admission keeps required personal fields empty and requires deliberate submission", async () => {
  const subject = formHarness();
  const tree = subject.modal({ options, defaults, openInitially: true, spreadsheetContext: context });
  assert.equal(tree.props.open, true);
  assert.equal(tree.props.title, "Admit spreadsheet student");
  const markup = renderToStaticMarkup(tree);
  assert.match(markup, /name="studentNumber"[^>]*value="00025807"/);
  for (const name of ["firstName", "lastName", "email", "birthDate", "birthplace", "phone"]) {
    const input = markup.match(new RegExp(`<input\\b[^>]*name="${name}"[^>]*>`))?.[0];
    assert.ok(input, name);
    assert.match(input, /required=""/, name);
    assert.match(input, /value=""/, name);
  }
  assert.match(markup, /Names are not split automatically/);
  assert.match(markup, /name="applicantType"[\s\S]*value="existing" selected=""/);
  assert.doesNotMatch(markup, /name="applicationStatus"|name="password"|name="classId"/);
  assert.equal(subject.saves, 0);
  await subject.actions[0]({ success: false, message: "" }, new FormData());
  assert.equal(subject.saves, 1);
  assert.deepEqual(subject.routes, ["/portal/classes/91?tab=cross-match"]);
  assert.equal(subject.refreshes, 1);
});

test("failed saves do not navigate, and ordinary Add Student retains its default behavior", async () => {
  const failed = formHarness(false);
  failed.modal({ options, defaults, openInitially: true, spreadsheetContext: context });
  await failed.actions[0]({ success: false, message: "" }, new FormData());
  assert.deepEqual(failed.routes, []);
  assert.equal(failed.refreshes, 0);
  const ordinary = formHarness();
  const tree = ordinary.modal({ options });
  assert.equal(tree.props.open, false);
  assert.equal(tree.props.title, "Add Admitted Student");
  await ordinary.actions[0]({ success: false, message: "" }, new FormData());
  assert.deepEqual(ordinary.routes, []);
  assert.equal(ordinary.refreshes, 0);
});

test("inline Admit preserves the cross-match route and refreshes only after a successful admission", async () => {
  for (const success of [true, false]) {
    const subject = formHarness(success);
    const trigger = React.createElement("button", { type: "button" }, "Admit");
    let requests = 0;
    const tree = subject.modal({ options, defaults, spreadsheetContext: context, trigger, onOpen: () => { requests++; } });
    assert.equal(tree.props.trigger, trigger);
    assert.equal(tree.props.open, false);
    assert.equal(requests, 0);
    tree.props.onOpenChange(true);
    assert.equal(requests, 1);
    assert.equal(subject.saves, 0);
    await subject.actions[0]({ success: false, message: "" }, new FormData());
    assert.deepEqual(subject.routes, []);
    assert.equal(subject.refreshes, success ? 1 : 0);
  }
});

test("public and update forms use the same student field map", () => {
  const publicIds = Object.values(detailsSteps).flatMap(({ sections }) => sections.flatMap(({ fields }) => fields.map(({ id }) => id)));
  assert.deepEqual(publicIds.sort(), Object.values(studentFields.studentSubmissionFields).sort());
  for (const { fields } of studentUpdateSections) {
    for (const { id } of fields) assert.ok(Object.hasOwn(studentFields.studentSubmissionFields, id));
  }
  const profile = studentFields.studentProfileFromSubmission({
    student_first_name: "ana maria", student_suffix: "n/a", contact_email: "ANA@example.COM",
  });
  assert.equal(profile.firstName, "Ana Maria");
  assert.equal(profile.suffix, "");
  assert.equal(profile.email, "ana@example.com");
  assert.deepEqual(studentFields.studentProfileFromSubmission(studentFields.toStudentSubmission(profile)), profile);
});
