import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import * as xlsx from "xlsx";
import * as levels from "../lib/academic-levels";
import type * as actions from "../lib/admission/admin";
import * as fields from "../lib/admission/student-fields";
import type * as auth from "../lib/auth";
import { Prisma } from "../lib/generated/prisma/client";
import * as enums from "../lib/generated/prisma/enums";
import * as utils from "../lib/utils";
import * as validation from "../lib/validation";
import { loadModule } from "./load-module";

const initial = { success: false, message: "" };
function form(values: Record<string, string> = {}) {
  const data = new FormData();
  for (const [key, value] of Object.entries({
    recordType: "historical", studentStatus: "Graduated", studentNumber: "0001", firstName: "ana",
    lastName: "cruz", programId: "1", branchId: "2", academicLevel: "SecondYear", ...values,
  })) data.set(key, value);
  return data;
}

function harness() {
  type RecordData = Record<string, unknown>;
  const students: RecordData[] = [], admissions: RecordData[] = [], memberships: RecordData[] = [];
  const saved = { studentStatus: "Graduated", email: null, guardians: [], addressId: null };
  const tx = {
    branch: { findUnique: () => ({ id: 2n }) },
    program: { findUnique: () => ({ id: 1n, programType: "Associate" }) },
    student: {
      findMany: () => [], findFirst: () => null, findUnique: () => saved,
      create: ({ data }: { data: RecordData }) => ({ id: BigInt(students.push(data)) }),
      update: ({ data }: { data: RecordData }) => students.push(data),
      createManyAndReturn: ({ data }: { data: RecordData[] }) => data.map((row) =>
        ({ id: BigInt(students.push(row)), studentNumber: row.studentNumber })),
    },
    admissionApplication: {
      create: ({ data }: { data: RecordData }) => admissions.push(data),
      createMany: ({ data }: { data: RecordData[] }) => admissions.push(...data),
      findFirst: () => ({ applicationStatus: "approved", applicantType: "existing" }),
      update: ({ data }: { data: RecordData }) => admissions.push(data),
    },
    user: { findFirst: () => null },
    classStudent: { create: ({ data }: { data: RecordData }) => memberships.push(data) },
    class: { update() {} },
  };
  const transaction = (operation: (client: typeof tx) => unknown) => operation(tx);
  const service = loadModule<typeof actions>("../lib/admission/admin.ts", {
    "node:crypto": { randomUUID }, "next/cache": { revalidatePath() {}, revalidateTag() {} }, xlsx,
    "@/lib/academic-levels": levels, "@/lib/auth": { requireAdmin() {} },
    "@/lib/classes/roster-actions": {
      EnrollmentError: class extends Error {},
      prepareHistoricalEnrollment: () => ({ id: 4n, check: (client: unknown) => assert.equal(client, tx) }),
    },
    "@/lib/classes/cache": { refreshClassPages() {} },
    "@/lib/generated/prisma/client": { Prisma }, "@/lib/generated/prisma/enums": enums,
    "@/lib/prisma": { prisma: { ...tx, $transaction: transaction } },
    "@/lib/utils": utils, "@/lib/validation": validation,
    "./records": {}, "./student-fields": fields, "./last-school-identity": {},
    "./last-school-store": { runLastSchoolTransaction: transaction, resolveLastSchool: () => ({ id: 8n }) },
    "./student-relations": { saveStudentAddress: () => 9n, saveStudentGuardian() {} },
    "@/lib/users/profile-image": { prepareProfileImage: () => ({ success: true }), cleanupProfileImage() {} },
    "@/lib/users/profiles": { ProfileIdentityError: class extends Error {} },
  }, { File, Date, console });
  return { service, students, admissions, memberships };
}

test("historical admission saves minimal details without an account and optionally links a class", async () => {
  for (const intent of ["save", "saveAndEnroll"]) {
    const { service, students, admissions, memberships } = harness();
    const result = await service.addAdmittedStudentAction(initial, form({ intent }));
    assert.equal(result.success, true, result.message);
    assert.equal(students[0].studentNumber, "0001");
    assert.equal(students[0].firstName, "Ana");
    assert.equal(students[0].studentStatus, "Graduated");
    for (const key of ["email", "birthDate", "phone", "gender"]) assert.equal(students[0][key], null);
    assert.equal(admissions[0].applicationStatus, "approved");
    assert.equal(admissions[0].submittedAt, null);
    assert.deepEqual(structuredClone(memberships), intent === "save" ? [] : [{ studentId: 1n, classId: 4n }]);
  }
});

test("regular admission keeps its requirements and historical records reject invalid identities", async () => {
  const { service, students, admissions } = harness();
  const regular = { recordType: "regular", studentStatus: "", applicantType: "existing" };
  const invalid: Record<string, string>[] = [regular, { studentStatus: "Active" }, { studentStatus: "Unknown" },
    { firstName: "" }, { studentNumber: "" }, { email: "invalid" }, { birthDate: "invalid" }, { academicLevel: "Grade12" }];
  for (const data of invalid) {
    assert.equal((await service.addAdmittedStudentAction(initial, form(data))).success, false);
  }
  assert.equal(students.length, 0);
  const result = await service.addAdmittedStudentAction(initial, form({
    ...regular, email: "ana@example.test", birthDate: "2000-01-02", gender: "Female", birthplace: "Manila", phone: "09123456789",
  }));
  assert.equal(result.success, true, result.message);
  assert.equal(students[0].studentStatus, "Active");
  assert.equal(admissions[0].applicationStatus, "draft");
});

test("historical imports preserve leading zeros, apply status overrides, and reject a bad batch", async () => {
  const { service, students, admissions } = harness();
  const bulk = (csv: string) => {
    const data = form();
    data.set("studentsFile", new File([csv], "alumni.csv"));
    return service.bulkAdmitStudentsAction(initial, data);
  };
  const headers = "Student Number,First Name,Last Name,Student Status\n0001,Ana,Cruz,\n";
  for (const row of ["0001,Ben,Lim,", "0002,Ben,Lim,Active", "0002,Ben,Lim,Other"]) {
    assert.equal((await bulk(headers + row)).success, false);
  }
  assert.equal(students.length, 0);
  const result = await bulk(headers + "0002,Ben,Lim,transferred");
  assert.equal(result.success, true, result.message);
  assert.deepEqual(students.map((s) => [s.studentNumber, s.studentStatus, s.email, s.birthDate]),
    [["0001", "Graduated", null, null], ["0002", "Transferred", null, null]]);
  assert.deepEqual(admissions.map((a) => a.applicationStatus), ["approved", "approved"]);
});

test("historical edits allow missing details and require a complete profile to reactivate", async () => {
  const { service, students } = harness();
  const edit = (studentStatus: string, previousStatus = "Graduated") => service.editManagedStudentAction(initial,
    form({ applicationId: "1", studentId: "1", studentStatus, previousStatus }));
  assert.equal((await edit("Active")).success, false);
  assert.equal((await edit("Withdrawn", "Inactive")).success, false);
  assert.equal(students.length, 0);
  const result = await edit("Inactive");
  assert.equal(result.success, true, result.message);
  assert.equal(students[0].studentStatus, "Inactive");
  assert.equal(students[0].email, null);
});

test("a complete profile reactivates the existing student without inserting an admission", async () => {
  const { service, students, admissions } = harness();
  const result = await service.editManagedStudentAction(initial, form({
    applicationId: "1", studentId: "1", applicantType: "existing", studentStatus: "Active", previousStatus: "Graduated",
    email: "ana@example.test", birthDate: "2000-01-02", gender: "Female", birthplace: "Manila", phone: "09123456789",
    addressBarangay: "South", addressCity: "Manila", addressProvince: "Metro Manila",
    guardianFirstName: "Maria", guardianLastName: "Cruz", guardianRelationship: "Mother", guardianContactNumber: "09123456788",
    lastSchoolName: "Example School", lastSchoolType: "Public", lastSchoolBarangay: "South", lastSchoolCity: "Manila",
    lastSchoolProvince: "Metro Manila", lastSchoolYear: "2020-2021", lastSchoolYearLevel: "Grade 12",
  }));
  assert.equal(result.success, true, result.message);
  assert.equal(students[0].studentStatus, "Active");
  assert.equal(students[0].email, "ana@example.test");
  assert.equal(admissions.length, 1);
  assert.equal(admissions[0].lastSchoolId, 8n);
  assert.equal(admissions[0].applicationStatus, undefined);
});

test("only an unambiguous active student can use a student portal account", async () => {
  const records: { studentStatus: string }[] = [];
  const { hasPortalAccess } = loadModule<typeof auth>("../lib/auth.ts", {
    "@/lib/auth/credentials": {}, "@/lib/utils": utils, jose: {}, "next/headers": {}, "next/navigation": {},
    "@/lib/prisma": { prisma: { student: { findMany: () => records } } },
  }, { TextEncoder });
  const user = { role: "student", email: "ana@example.test" } as const;
  assert.equal(await hasPortalAccess(user), false);
  for (const studentStatus of fields.studentStatuses) {
    records[0] = { studentStatus };
    assert.equal(await hasPortalAccess(user), studentStatus === "Active");
  }
  records.push({ studentStatus: "Active" });
  assert.equal(await hasPortalAccess(user), false);
  assert.equal(await hasPortalAccess({ ...user, role: "teacher" }), true);
});
