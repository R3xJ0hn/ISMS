import assert from "node:assert/strict";
import test from "node:test";
import { loadModule } from "./load-module";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import { StudentIdentity } from "../components/portal/student-identity";
import * as utils from "../lib/utils";
import { ApplicationStatus } from "../lib/generated/prisma/enums";
import type * as recordRoute from "../app/portal/students/record/[studentId]/page";
import type * as applicationRoute from "../app/portal/students/[applicationId]/page";
import type * as admissions from "../lib/admission/managed-students";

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
    "@/lib/utils": utils,
    "@/lib/auth": { requireAdmin: async () => { events.push("authorize"); if (state.denied) throw denied; return { role: "admin" }; } },
    "@/lib/prisma": { prisma: { student: { findUnique: async (query: { where: { id: bigint }; include: unknown }) => {
      events.push("read-student"); queries.push(query); return state.student;
    } } } },
  }).default;
  return { page: (studentId: string) => page({ params: Promise.resolve({ studentId }) }), state, events, queries, denied, missing };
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
  assert.match(markup, /00025807/);
  assert.ok(markup.includes("student+&lt;tag&gt;@example.test"));
  assert.ok(markup.includes("North &amp; &lt;South&gt;"));
  assert.ok(markup.includes("&lt;script&gt;"));
  assert.doesNotMatch(markup, /<script>|<form|<input|Edit student|\/edit/);
});

test("missing optional basics keep useful fallbacks without inventing an admission or edit link", async () => {
  const subject = recordHarness();
  Object.assign(subject.state.student!, { userImage: null, phone: null, address: null, birthplace: null, gender: null, studentNumber: null });
  const tree = await subject.page("25807");
  assert.equal(allElements(tree).find((element) => element.type === StudentIdentity)?.props.imageUrl, null);
  const markup = renderToStaticMarkup(tree);
  assert.match(markup, /Not provided/);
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
    const application = { id: 740n, applicationStatus: status, student: studentFixture() };
    const page = loadModule<typeof applicationRoute>("../app/portal/students/[applicationId]/page.tsx", {
      "react/jsx-runtime": jsxRuntime,
      "next/link": { default: ({ href, children }: { href: string; children: React.ReactNode }) => React.createElement("a", { href }, children) },
      "next/image": { default: ({ src, alt }: { src: string; alt: string }) => React.createElement("img", { src, alt }) },
      "lucide-react": { Pencil: () => null },
      "next/navigation": { notFound: () => { throw new Error("Not found"); } },
      "@/components/portal/page-header": { PortalFormPage: PageShell },
      "@/components/ui/button": { Button: ({ children }: { children: React.ReactNode }) => React.createElement(React.Fragment, null, children) },
      "@/app/(public)/admission/components/review-step": { AdmissionReviewDetails: () => React.createElement("section", null, "Read-only admission details") },
      "@/lib/admission/managed-students": { getManagedStudentApplication: async (id: string, options: unknown) => { calls.push({ id, options }); return application; },
        getStudentProfileImage: async () => application.student.userImage },
      "@/lib/admission/records": { serializeAdmittedStudent: () => ({ reviewForm: {} }) },
      "@/lib/utils": { formatStudentName: utils.formatStudentName },
    }).default;
    const markup = renderToStaticMarkup(await page({ params: Promise.resolve({ applicationId: "740" }) }));
    assert.deepEqual(structuredClone(calls), [{ id: "740", options: { approvedOnly: false } }]);
    assert.ok(markup.includes(`href="/portal/${status === "approved" ? "students" : "admission"}/740/edit"`), status);
    assert.ok(markup.includes(application.student.userImage));
    assert.doesNotMatch(markup, /<form|<input/);
  }
});
