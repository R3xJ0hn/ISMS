import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import test from "node:test";
import * as xlsx from "xlsx";
import * as levels from "../lib/academic-levels";
import { parseScheme } from "../lib/academics/validation";
import type * as actions from "../lib/admission/admin";
import * as fields from "../lib/admission/student-fields";
import type * as auth from "../lib/auth";
import { parseEmployeeForm } from "../lib/employees/validation";
import { Prisma } from "../lib/generated/prisma/client";
import * as enums from "../lib/generated/prisma/enums";
import * as utils from "../lib/utils";
import * as validation from "../lib/validation";
import { loadModule } from "./load-module";

const initial = { success: false, message: "" };

test("admission submissions and profile edits use the same casing for all saved details", () => {
  const profile = fields.studentProfileFromSubmission({
    student_first_name: "  <b>MARÍA</b>  aNnE-lou ",
    student_last_name: "DE LA CRUZ", student_middle_name: "o'NEILL", student_suffix: "iii",
    student_citizenship: "FILIPINO", student_birthplace: "QUEZON CITY", student_religion: "roman catholic",
    contact_email: " Maria+Test@EXAMPLE.TEST ", contact_facebook: "https://example.test/MyProfile",
    address_street: "21ST STREET", address_city: "MEYCAUAYAN", address_house_number: "8-b",
    guardian_first_name: "JOSE", guardian_last_name: "McDonald", guardian_relationship: "GRAND MOTHER",
    guardian_occupation: "IT SPECIALIST", guardian_suffix: "N/a",
    last_school_name: "ST. MARY'S HIGH SCHOOL", last_school_short_name: "SMHS", last_school_id: "scH-001",
    last_school_type: "Private", last_school_year_level: "GRADE 12",
  });
  const student = fields.studentDataFromProfile(profile, null);
  assert.deepEqual([student.firstName, student.middleName, student.lastName, student.suffix],
    ["María Anne-Lou", "O'Neill", "De La Cruz", "III"]);
  assert.deepEqual([student.citizenship, student.birthplace, student.religion], ["Filipino", "Quezon City", "Roman Catholic"]);
  assert.equal(student.email, "maria+test@example.test");
  assert.equal(student.facebookAccount, "https://example.test/MyProfile");
  const guardian = fields.guardianDataFromProfile(profile);
  assert.deepEqual([guardian.firstName, guardian.lastName, guardian.occupation, guardian.suffix, profile.guardianRelationship],
    ["Jose", "McDonald", "IT Specialist", null, "Grand Mother"]);
  const address = fields.addressDataFromProfile(profile, "address");
  assert.deepEqual([address.street, address.city, address.houseNumber], ["21st Street", "Meycauayan", "8-b"]);
  assert.deepEqual(fields.lastSchoolDataFromProfile(profile),
    { schoolName: "St. Mary's High School", shortName: "SMHS", schoolId: "scH-001", schoolType: "Private" });
  assert.equal(profile.lastSchoolYearLevel, "Grade 12");
  const normalized = fields.normalizeStudentUpdateInput(profile);
  assert.deepEqual(fields.normalizeStudentUpdateInput(normalized), normalized);
});

test("employee identities and academic labels preserve IDs, suffixes and worksheet references", () => {
  const data = new FormData();
  for (const [key, value] of Object.entries({
    employeeId: "eMp-001", firstName: "ANA", lastName: "DELA CRUZ", suffix: "JR.", birthDate: "1990-01-01",
    gender: "Female", civilStatus: "Single", placeOfBirth: "MANILA", nationality: "filipino", address: "LUNA STREET",
    contactNumber: "09171234567", emailAddress: "Staff@Example.Test", dateStarted: "2021-01-01", role: "teacher", status: "Regular",
  })) data.set(key, value);
  const employee = parseEmployeeForm(data, "create");
  assert.ok(employee.success);
  assert.deepEqual([employee.data.employeeId, employee.data.firstName, employee.data.lastName, employee.data.suffix,
    employee.data.emailAddress, employee.data.address], ["eMp-001", "Ana", "Dela Cruz", "Jr.", "staff@example.test", "Luna Street"]);
  const scheme = parseScheme({ name: "SHS TERMS", terms: [{ name: "1ST SEMESTER", periods: [{ name: "FIRST PERIOD", worksheetName: "q1-GrADES" }] }] });
  assert.ok(scheme.success);
  assert.equal(scheme.values.name, "SHS Terms");
  assert.equal(scheme.values.terms[0].name, "1st Semester");
  assert.equal(scheme.values.terms[0].periods[0].name, "First Period");
  assert.equal(scheme.values.terms[0].periods[0].worksheetName, "q1-GrADES");
});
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
      findMany: () => students, findFirst: () => null, findUnique: () => saved,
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
    user: { findFirst: () => null, findMany: () => [{ email: "taken@example.test" }] },
    classStudent: { create: ({ data }: { data: RecordData }) => memberships.push(data) },
    class: { update() {} },
  };
  const transaction = (operation: (client: typeof tx) => unknown) => operation(tx);
  const service = loadModule<typeof actions>("../lib/admission/admin.ts", {
    "node:crypto": { createHmac, randomUUID }, "next/cache": { revalidatePath() {}, revalidateTag() {} }, xlsx,
    "@/lib/academic-levels": levels, "@/lib/auth": { requireAdmin() { return { id: "42" }; } },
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
  }, { File, Date, console, Uint8Array, process: { env: { JWT_SECRET: "bulk-admission-fixture" } } });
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
    ...regular, firstName: "ANA MARIA", lastName: "o'cruz", suffix: "IV", email: "ANA@EXAMPLE.TEST",
    birthDate: "2000-01-02", gender: "Female", birthplace: "MANILA", phone: "09123456789",
  }));
  assert.equal(result.success, true, result.message);
  assert.equal(students[0].studentStatus, "Active");
  assert.deepEqual([students[0].firstName, students[0].lastName, students[0].suffix, students[0].email, students[0].birthplace],
    ["Ana Maria", "O'Cruz", "IV", "ana@example.test", "Manila"]);
  assert.equal(admissions[0].applicationStatus, "draft");
});

test("historical imports preserve leading zeros, apply status overrides, and reject a bad batch", async () => {
  const { service, students, admissions } = harness();
  const bulk = (csv: string, verification?: string) => {
    const data = form({ intent: verification ? "save" : "verify", verification: verification ?? "" });
    data.set("studentsFile", new File([csv], "alumni.csv"));
    return service.bulkAdmitStudentsAction(data);
  };
  const headers = "Student Number,First Name,Last Name,Student Status\n0001,Ana,Cruz,\n";
  for (const row of ["0001,Ben,Lim,", "0002,Ben,Lim,Active", "0002,Ben,Lim,Other"]) {
    const invalid = await bulk(headers + row);
    assert.equal(invalid.preview, undefined);
    assert.match(invalid.errors?.[0] ?? "", /Row 3/);
  }
  const taken = await bulk("Student Number,First Name,Last Name,Email Address\n0001,Ana,Cruz,TAKEN@example.test");
  assert.match(taken.errors?.[0] ?? "", /Row 2: email is already in use/);
  const valid = headers + "0002,BEN,lim,transferred";
  const { preview } = await bulk(valid);
  assert.ok(preview);
  assert.equal(preview.rows[1].studentStatus, "Transferred");
  assert.equal(preview.rows[1].firstName, "Ben");
  assert.equal((await bulk(valid.replace("BEN", "JANE"), preview.verification)).success, false);
  assert.equal(students.length, 0);
  assert.equal(admissions.length, 0);
  const result = await bulk(valid, preview.verification);
  assert.equal(result.success, true, result.message);
  assert.deepEqual([students[1].firstName, students[1].lastName], ["Ben", "Lim"]);
  assert.deepEqual(students.map((s) => [s.studentNumber, s.studentStatus, s.email, s.birthDate]),
    [["0001", "Graduated", null, null], ["0002", "Transferred", null, null]]);
  assert.deepEqual(admissions.map((a) => a.applicationStatus), ["approved", "approved"]);
});

test("regular bulk admission requires a verified selection and rechecks database conflicts on save", async () => {
  const { service, students, admissions } = harness();
  const data = form({ recordType: "regular", studentStatus: "", applicantType: "new", intent: "save" });
  const csv = "Student Number,First Name,Last Name,Email Address,Birth Date\n0012,MARIA,CRUZ,MARIA@example.test,2005-01-02";
  data.set("studentsFile", new File([csv], "admissions.csv"));
  assert.equal((await service.bulkAdmitStudentsAction(data)).success, false);
  data.set("intent", "verify");
  const { preview } = await service.bulkAdmitStudentsAction(data);
  assert.ok(preview);
  assert.equal(preview.rows[0].email, "maria@example.test");
  assert.equal(preview.rows[0].studentNumber, "0012");
  data.set("intent", "save");
  data.set("verification", preview.verification);
  data.set("academicLevel", "FirstYear");
  assert.equal((await service.bulkAdmitStudentsAction(data)).success, false);
  assert.equal(students.length, 0);
  data.set("academicLevel", "SecondYear");
  students.push({ studentNumber: "9999", email: "Maria@Example.test" });
  const conflict = await service.bulkAdmitStudentsAction(data);
  assert.match(conflict.errors?.[0] ?? "", /Row 2: email is already in use/);
  assert.equal(admissions.length, 0);
  students.pop();
  assert.equal((await service.bulkAdmitStudentsAction(data)).success, true);
  assert.equal(admissions[0].applicationStatus, "draft");
  assert.equal((await service.bulkAdmitStudentsAction(data)).success, false);
  assert.equal(admissions.length, 1);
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

test("student edits identify all missing and invalid fields, including guardian and school details", async () => {
  const { service, students, admissions } = harness();
  const result = await service.editManagedStudentAction(initial, form({
    applicationId: "1", studentId: "1", studentStatus: "Active", previousStatus: "Graduated",
    email: "ana@invalid", phone: "123", guardianContactNumber: "N/A", lastSchoolYear: "2022-2024",
    firstName: "  ", birthDate: "2010-02-30", academicLevel: "invalid", lastSchoolGraduationDate: "invalid",
  }));
  assert.equal(result.success, false);
  const errors = result.fieldErrors!;
  for (const name of ["firstName", "addressBarangay", "guardianRelationship", "lastSchoolProvince", "applicantType"] as const) {
    assert.match(errors[name]!, /required/);
  }
  for (const name of ["email", "phone", "guardianContactNumber", "birthDate", "academicLevel", "lastSchoolYear", "lastSchoolGraduationDate"] as const) {
    assert.ok(errors[name], name);
    assert.doesNotMatch(errors[name]!, /required/);
  }
  assert.equal(errors.studentNumber, undefined);
  assert.equal(errors.middleName, undefined);
  assert.equal(errors.image, undefined);
  assert.equal(students.length + admissions.length, 0);
});

test("partial admissions flag invalid supplied details without requiring the full student profile", async () => {
  const { service, students } = harness();
  const result = await service.editAdmittedStudentAction(initial, form({
    applicationId: "1", studentId: "1", studentNumber: "", firstName: "", lastName: "", branchId: "", programId: "",
    academicLevel: "", phone: "abc", guardianContactNumber: "1234", intent: "saveAndApprove",
  }));
  assert.equal(result.success, false);
  assert.deepEqual(Object.keys(result.fieldErrors!).sort(), ["guardianContactNumber", "phone"]);
  assert.equal(students.length, 0);
  const required = fields.studentEditRequirements("admission", { email: "student@example.test", birthDate: "" });
  assert.deepEqual([...required], ["birthDate"]);
  assert.equal(fields.studentEditRequirements("admission", { email: "student@example.test", birthDate: "2001-02-03" }).size, 0);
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
