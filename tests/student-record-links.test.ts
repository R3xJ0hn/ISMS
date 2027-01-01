import assert from "node:assert/strict";
import test from "node:test";
import { loadModule } from "./load-module";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import * as icons from "lucide-react";
import { StudentIdentity } from "../components/portal/student-identity";
import { formatAcademicLevel } from "../lib/academic-levels";
import { getApplicationStatusLabel } from "../lib/admission/status";
import { formatClassRosterName } from "../lib/classes/roster-cross-match";
import { studentThumbnailColor } from "../lib/portal/classroom-colors";
import * as utils from "../lib/utils";
import { ApplicationStatus } from "../lib/generated/prisma/enums";
import type * as recordRoute from "../app/portal/students/record/[studentId]/page";
import type * as studentListRoute from "../app/portal/students/page";
import type { StudentTableRow } from "../app/portal/students/students-table";
import type * as applicationRoute from "../app/portal/students/[applicationId]/page";
import type * as admissions from "../lib/admission/managed-students";

const sharedUi = {
  "react/jsx-runtime": jsxRuntime,
  "next/link": { default: ({ href, children, "aria-current": current }: { href: string; children: React.ReactNode; "aria-current"?: "page" }) =>
    React.createElement("a", { href, "aria-current": current }, children) },
  "lucide-react": icons,
  "@/lib/utils": utils,
};
const details = loadModule<typeof import("../components/portal/student-details")>("../components/portal/student-details.tsx", {
  ...sharedUi,
  "next/image": { default: ({ src, alt }: { src: string; alt: string }) => React.createElement("img", { src, alt }) },
  "@/lib/academic-levels": { formatAcademicLevel },
  "@/lib/classes/roster-cross-match": { formatClassRosterName },
  "@/lib/portal/classroom-colors": { studentThumbnailColor },
});
const sections = loadModule<typeof import("../components/portal/student-record")>("../components/portal/student-record.tsx", {
  ...sharedUi, react: React,
  "./grades-table-skeleton": { GradesTableSkeleton: () => null },
  "./student-grades": { StudentGrades: () => null },
  "@/lib/classes/student-grades": { getManagedStudentGrades: async (id: bigint) => ({ id }) },
});

function PageShell({ title, description, children, backHref, backLabel, headerActions }: {
  title: string; description: string; children: React.ReactNode; backHref: string; backLabel: string; headerActions?: React.ReactNode;
}) {
  return React.createElement("main", null, React.createElement("h1", null, title), React.createElement("p", null, description),
    React.createElement("a", { href: backHref }, backLabel), headerActions, children);
}

function studentFixture() {
  return {
    id: 25807n, studentNumber: "00025807", firstName: "Maria", middleName: "Clara", lastName: "Santos", suffix: "Jr.",
    birthDate: new Date("2006-11-09T00:00:00Z"), gender: "Female", email: "maria@example.test", phone: "09123456789",
    birthplace: "Manila", citizenship: "Filipino", userImage: "https://res.cloudinary.com/demo/image/upload/student-photo.webp",
    address: { houseNumber: "8", street: "Main Street", subdivision: null, barangay: "Central", city: "Manila", province: "Metro Manila", postalCode: null },
    applications: [] as Array<{ id: bigint }>,
  };
}
type StudentFixture = ReturnType<typeof studentFixture>;

function recordHarness() {
  const events: string[] = [];
  const queries: Array<{ where: { id: bigint }; include: unknown }> = [];
  const state = { denied: false, student: studentFixture() as StudentFixture | null };
  const denied = new Error("Admin access required");
  const missing = new Error("Not found");
  const page = loadModule<typeof recordRoute>("../app/portal/students/record/[studentId]/page.tsx", {
    "react/jsx-runtime": jsxRuntime,
    "next/navigation": { notFound: () => { throw missing; }, redirect: (url: string) => { throw Object.assign(new Error("Redirect"), { location: url }); } },
    "@/components/portal/page-header": { PortalFormPage: PageShell },
    "@/components/portal/student-identity": { StudentIdentity },
    "@/components/portal/student-record": sections,
    "@/lib/utils": utils,
    "@/lib/auth": { requireAdmin: async () => { events.push("authorize"); if (state.denied) throw denied; return { role: "admin" }; } },
    "@/lib/prisma": { prisma: { student: { findUnique: async (query: { where: { id: bigint }; include: unknown }) => {
      events.push("read-student"); queries.push(query); return state.student;
    } } } },
  }).default;
  return { page: (studentId: string, tab?: string) => page({ params: Promise.resolve({ studentId }), searchParams: Promise.resolve({ tab }) }), state, events, queries, denied, missing };
}

function allElements(tree: React.ReactNode) {
  const result: Array<React.ReactElement<Record<string, unknown>>> = [];
  const visit = (node: React.ReactNode) => React.Children.forEach(node, (child) => {
    if (!React.isValidElement<Record<string, unknown>>(child)) return;
    result.push(child); visit(child.props.children as React.ReactNode);
  });
  visit(tree);
  return result;
}

test("Manage Students authorizes before loading accounts and matches by student ID across approved applications", async () => {
  const StudentsTable = () => null;
  const reads: string[] = [];
  let authorized = false;
  const page = loadModule<typeof studentListRoute>("../app/portal/students/page.tsx", {
    "react/jsx-runtime": jsxRuntime,
    "@/components/portal/page-header": { PortalPageHeader: () => null, PortalCount: () => null },
    "./students-table": { StudentsTable },
    "@/lib/utils": utils,
    "@/lib/generated/prisma/enums": { ApplicationStatus },
    "@/lib/auth": { requireAdmin: async () => { if (!authorized) throw new Error("Admin required"); } },
    "@/lib/prisma": { prisma: {
      admissionApplication: { findMany: async ({ where }: { where: { applicationStatus: string } }) => {
        reads.push("applications");
        assert.equal(where.applicationStatus, "approved");
        return [20n, 30n, 40n, 50n, 20n].map((studentId, index) => ({
          studentId, id: BigInt(index + 1), updatedAt: new Date("2026-12-28"),
        }));
      } },
      $queryRaw: async () => {
        reads.push("accounts");
        return [
          { id: 40n, verified: true, ambiguous: true },
          { id: 30n, verified: false, ambiguous: false },
          { id: 20n, verified: true, ambiguous: false },
        ];
      },
    } },
  }).default;
  await assert.rejects(page(), /Admin required/);
  assert.deepEqual(reads, []);
  authorized = true;
  const table = allElements(await page()).find((node) => node.type === StudentsTable);
  const rows = table?.props.students as StudentTableRow[];
  assert.deepEqual(Array.from(rows, (row) => row.account), ["verified", "unverified", "ambiguous", "none", "verified"]);
  assert.deepEqual(reads.sort(), ["accounts", "applications"]);
});

test("the student-ID route authorizes before validating or querying and never leaks records to denied accounts", async () => {
  for (const id of ["25807", "invalid"]) {
    const subject = recordHarness(); subject.state.denied = true;
    await assert.rejects(subject.page(id), (error) => error === subject.denied);
    assert.deepEqual(subject.events, ["authorize"]);
    assert.deepEqual(subject.queries, []);
  }
});

test("a cross-match student ID resolves its latest admission ID before navigating to the student details page", async () => {
  const subject = recordHarness(); subject.state.student!.applications = [{ id: 9007199254740993n }];
  await assert.rejects(subject.page("25807"), (error: unknown) => (error as { location?: string }).location === "/portal/students/9007199254740993");
  assert.deepEqual(subject.events, ["authorize", "read-student"]);
  assert.equal(subject.queries[0].where.id, 25807n, "The lookup must use a student ID, not an application ID");
  assert.deepEqual(structuredClone(subject.queries[0].include), {
    address: true, applications: { orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 1, select: { id: true } },
  });
});

test("students without an application have a Grades tab and keep it when an application is linked later", async () => {
  const subject = recordHarness();
  const markup = renderToStaticMarkup(await subject.page("25807"));
  assert.match(markup, /href="\/portal\/students\/record\/25807\?tab=grades"/);
  const tree = await subject.page("25807", "grades");
  const record = allElements(tree).find(node => node.type === sections.StudentRecordSections);
  assert.equal(record?.props.studentId, 25807n);
  subject.state.student!.applications = [{ id: 740n }];
  await assert.rejects(subject.page("25807", "grades"), (error: unknown) =>
    (error as { location?: string }).location === "/portal/students/740?tab=grades");
});

test("record navigation preserves PostgreSQL bigint IDs and rejects malformed or out-of-range route IDs before reading", async () => {
  const large = recordHarness();
  await large.page("9223372036854775807");
  assert.equal(large.queries[0].where.id, 9223372036854775807n);
  for (const id of ["0", "-1", "25807x", " 25807", "025807", "9223372036854775808", "null", ""]) {
    const subject = recordHarness();
    await assert.rejects(subject.page(id), (error) => error === subject.missing);
    assert.deepEqual(subject.events, ["authorize"], id);
    assert.deepEqual(subject.queries, [], id);
  }
  const absent = recordHarness(); absent.state.student = null;
  await assert.rejects(absent.page("25807"), (error) => error === absent.missing);
  assert.deepEqual(absent.events, ["authorize", "read-student"]);
});

test("student age counts completed years at midnight in Manila", () => {
  const birthDate = new Date("2006-11-09");
  assert.equal(utils.formatAge(birthDate, new Date("2026-11-08T15:59:59Z")), "19 years old");
  assert.equal(utils.formatAge(birthDate, new Date("2026-11-08T16:00:00Z")), "20 years old");
  assert.equal(utils.formatAge(birthDate, new Date("2007-12-01")), "1 year old");
  assert.equal(utils.formatAge(birthDate, birthDate), "0 years old");
  assert.equal(utils.formatAge(new Date("2008-02-29"), new Date("2026-02-28")), "17 years old");
  assert.equal(utils.formatAge(new Date("2008-02-29"), new Date("2026-03-01")), "18 years old");
  assert.equal(utils.formatAge(birthDate, new Date("2006-11-08")), "Not provided");
  assert.equal(utils.formatAge(null), "Not provided");
  assert.equal(utils.formatAge(new Date(NaN)), "Not provided");
});

test("a student without an admission still has a read-only record with saved photo, calendar date and escaped details", async () => {
  const subject = recordHarness();
  const student = subject.state.student!;
  student.firstName = "<script>alert('name')</script>";
  student.email = "student+<tag>@example.test";
  student.address!.city = "North & <South>";
  const tree = await subject.page("25807");
  const identity = allElements(tree).find((element) => element.type === StudentIdentity);
  assert.equal(identity?.props.id, "25807");
  assert.equal(identity?.props.imageUrl, student.userImage);
  assert.equal(identity?.props.name, utils.formatStudentName(student));
  const markup = renderToStaticMarkup(tree);
  assert.match(markup, /No admission application is linked/);
  assert.match(markup, /Nov 9, 2006/);
  assert.match(markup, />Age<\/dt><dd[^>]*>\d+ years old<\/dd>/);
  assert.match(markup, /00025807/);
  assert.ok(markup.includes("student+&lt;tag&gt;@example.test"));
  assert.ok(markup.includes("North &amp; &lt;South&gt;"));
  assert.ok(markup.includes("&lt;script&gt;"));
  assert.doesNotMatch(markup, /<script>|<form|<input|Edit student|\/edit/);
});

test("missing optional basics keep useful fallbacks without inventing an admission or edit link", async () => {
  const subject = recordHarness();
  Object.assign(subject.state.student!, { userImage: null, phone: null, address: null, birthplace: null, birthDate: null, gender: null, studentNumber: null });
  const tree = await subject.page("25807");
  assert.equal(allElements(tree).find((element) => element.type === StudentIdentity)?.props.imageUrl, null);
  const markup = renderToStaticMarkup(tree);
  assert.match(markup, />Age<\/dt><dd[^>]*>Not provided<\/dd>/);
  assert.doesNotMatch(markup, /undefined|NaN|Invalid Date|<form|\/edit/);
});

function helperHarness() {
  const events: string[] = [];
  const queries: Array<{ where: unknown; include: unknown }> = [];
  const state = { denied: false, result: { id: 740n } as { id: bigint } | null };
  const include = { student: true, branch: true };
  const { getManagedStudentApplication: helper } = loadModule<typeof admissions>("../lib/admission/managed-students.ts", {
    "server-only": {},
    "@/lib/auth": { requireAdmin: async () => { events.push("authorize"); if (state.denied) throw new Error("Admin access required"); } },
    "@/lib/utils": utils,
    "@/lib/generated/prisma/enums": { ApplicationStatus },
    "@/lib/users/profiles": {},
    "@/lib/portal/admission-options": {},
    "./records": { admittedStudentInclude: include },
    "./catalog": {},
    "./status": { getApplicationStatusLabel },
    "@/lib/prisma": { prisma: { admissionApplication: { findFirst: async (query: { where: unknown; include: unknown }) => {
      events.push("read-application"); queries.push(query); return state.result;
    } } } },
  });
  return { helper, state, events, queries, include };
}

test("the managed-student helper keeps approved-only editing by default while allowing authorized read-only detail lookup", async () => {
  const subject = helperHarness();
  assert.equal((await subject.helper("740"))?.id, 740n);
  assert.deepEqual(structuredClone(subject.queries[0].where), { id: 740n, applicationStatus: "approved" });
  assert.equal(subject.queries[0].include, subject.include);
  await subject.helper("9007199254740993", { approvedOnly: false });
  assert.deepEqual(structuredClone(subject.queries[1].where), { id: 9007199254740993n });
  assert.deepEqual(subject.events, ["authorize", "read-application", "authorize", "read-application"]);
});

test("broader read-only lookups still authorize first and safely handle invalid IDs or missing applications", async () => {
  for (const options of [undefined, { approvedOnly: false }]) {
    const denied = helperHarness(); denied.state.denied = true;
    await assert.rejects(denied.helper("740", options), /Admin access required/);
    assert.deepEqual(denied.events, ["authorize"]);
    assert.deepEqual(denied.queries, []);
    for (const id of ["0", "-1", "bad", "9223372036854775808", ""]) {
      const invalid = helperHarness();
      assert.equal(await invalid.helper(id, options), null);
      assert.deepEqual(invalid.events, ["authorize"]);
      assert.deepEqual(invalid.queries, []);
    }
  }
  const absent = helperHarness(); absent.state.result = null;
  assert.equal(await absent.helper("740", { approvedOnly: false }), null);
});

test("the actual read-only admission page requests non-approved records and uses the matching edit destination", async () => {
  for (const status of ["approved", "draft", "reviewing", "rejected"]) {
    const calls: Array<{ id: string; options: unknown }> = [];
    const minimal = status === "draft";
    const application = {
      id: 740n, applicationStatus: status, applicantType: "existing", academicLevel: "SecondYear",
      branch: { title: "Western Campus" }, program: { code: "ACT", label: "Computer Technology", programType: "Associate" },
      updatedAt: new Date("2026-03-12T12:00:00Z"),
      student: {
        ...studentFixture(), studentStatus: "Active",
        guardians: minimal ? [] : [{ relationship: "Mother", guardian: { firstName: "Anna", lastName: "Santos" } }],
      },
      lastSchool: minimal ? null : { schoolName: "Central High", schoolType: "Public", verificationStatus: "verified" },
    };
    const page = loadModule<typeof applicationRoute>("../app/portal/students/[applicationId]/page.tsx", {
      ...sharedUi,
      "next/navigation": { notFound: () => { throw new Error("Not found"); } },
      "@/components/portal/page-header": { PortalFormPage: PageShell },
      "@/components/portal/student-details": details,
      "@/components/portal/student-record": sections,
      "@/components/ui/button": { Button: ({ children }: { children: React.ReactNode }) => React.createElement(React.Fragment, null, children) },
      "@/lib/admission/status": { getApplicationStatusLabel },
      "@/lib/admission/managed-students": { getManagedStudentApplication: async (id: string, options: unknown) => { calls.push({ id, options }); return application; },
        getStudentProfileImage: async () => minimal ? null : application.student.userImage },
    }).default;
    const markup = renderToStaticMarkup(await page({ params: Promise.resolve({ applicationId: "740" }) }));
    assert.deepEqual(structuredClone(calls), [{ id: "740", options: { approvedOnly: false } }]);
    assert.match(markup, /href="\/portal\/students\/740" aria-current="page"/);
    assert.match(markup, /href="\/portal\/students\/740\?tab=grades"/);
    const gradeTree = await page({ params: Promise.resolve({ applicationId: "740" }),
      searchParams: Promise.resolve({ tab: "grades", studentId: "999", term: "3" }) });
    const record = allElements(gradeTree).find(node => node.type === sections.StudentRecordSections);
    assert.ok(record);
    const content = sections.StudentRecordSections(record.props as React.ComponentProps<typeof sections.StudentRecordSections>);
    const gradeView = allElements(content).find(node => node.type === sections.ManagedStudentGrades);
    assert.ok(gradeView);
    assert.equal(gradeView.props.studentId, application.student.id);
    assert.equal(gradeView.props.href, "/portal/students/740?tab=grades");
    assert.ok(!allElements(content).some(node => node.type === details.StudentDetails));
    assert.ok(markup.includes(`href="/portal/${status === "approved" ? "students" : "admission"}/740/edit"`), status);
    assert.ok(markup.includes(`href="/portal/${status === "approved" ? "students" : "admission"}"`));
    assert.match(markup, />Age<\/dt><dd[^>]*>\d+ years old<\/dd>/);
    for (const text of ["Santos Jr., Maria Clara", "00025807", "Second Year", "Western Campus", "8, Main Street", "Nov 9, 2006"]) {
      assert.ok(markup.includes(text), text);
    }
    if (minimal) {
      assert.doesNotMatch(markup, /<img/);
      assert.match(markup, />MS<\/span>/);
      assert.match(markup, /No information on file/);
    } else {
      assert.ok(markup.includes(application.student.userImage));
      assert.match(markup, /Anna Santos/);
      assert.match(markup, /Central High/);
    }
    assert.doesNotMatch(markup, /<form|<input/);
  }
});
