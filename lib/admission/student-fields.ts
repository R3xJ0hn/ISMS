import { CivilStatus, Gender, SchoolType, StudentStatus } from "@/lib/generated/prisma/enums";
import { capitalizeInputText, capitalizePersonName, capitalizeShortLabel, normalizeEmail, normalizeSuffix, optionalText, sanitizeInputText, enumIncludes, readFormFields, readFormText } from "@/lib/utils";
import { parseDateInput, validateEmail, validatePhone, validateSchoolYear } from "@/lib/validation";
import type { LastSchoolIdentity } from "./last-school-identity";

export const NEW_STUDENT = "New Student";
export const EXISTING_STUDENT = "Existing Student";
export const studentStatuses = Object.values(StudentStatus);
export const historicalStatuses = studentStatuses.filter((status) => status !== "Active");

// The public application uses snake case; record edit forms use these camel case keys.
export const studentSubmissionFields = {
  firstName: "student_first_name",
  lastName: "student_last_name",
  middleName: "student_middle_name",
  suffix: "student_suffix",
  birthDate: "student_birth_date",
  gender: "student_gender",
  civilStatus: "student_civil_status",
  citizenship: "student_citizenship",
  birthplace: "student_birthplace",
  religion: "student_religion",
  email: "contact_email",
  phone: "contact_phone",
  facebookAccount: "contact_facebook",
  addressHouseNumber: "address_house_number",
  addressSubdivision: "address_subdivision",
  addressStreet: "address_street",
  addressBarangay: "address_barangay",
  addressCity: "address_city",
  addressProvince: "address_province",
  addressPostalCode: "address_postal_code",
  guardianFirstName: "guardian_first_name",
  guardianLastName: "guardian_last_name",
  guardianMiddleName: "guardian_middle_name",
  guardianSuffix: "guardian_suffix",
  guardianRelationship: "guardian_relationship",
  guardianContactNumber: "guardian_contact_number",
  guardianOccupation: "guardian_occupation",
  lastSchoolName: "last_school_name",
  lastSchoolId: "last_school_id",
  lastSchoolShortName: "last_school_short_name",
  lastSchoolType: "last_school_type",
  lastSchoolHouseNumber: "last_school_house_number",
  lastSchoolSubdivision: "last_school_subdivision",
  lastSchoolStreet: "last_school_street",
  lastSchoolBarangay: "last_school_barangay",
  lastSchoolCity: "last_school_city",
  lastSchoolProvince: "last_school_province",
  lastSchoolPostalCode: "last_school_postal_code",
  lastSchoolYear: "last_school_year",
  lastSchoolGraduationDate: "last_school_graduation_date",
  lastSchoolYearLevel: "last_school_year_level",
} as const;

export type StudentUpdateField = keyof typeof studentSubmissionFields;
export type StudentSubmissionProfile = Record<(typeof studentSubmissionFields)[StudentUpdateField], string>;
export const studentUpdateFields = Object.keys(studentSubmissionFields) as readonly StudentUpdateField[];

export const profileFieldBySubmissionField: ReadonlyMap<string, StudentUpdateField> = new Map(
  studentUpdateFields.map((field) => [studentSubmissionFields[field], field]),
);

export function studentFieldForInput(name: string) {
  return profileFieldBySubmissionField.get(name) ??
    (Object.hasOwn(studentSubmissionFields, name) ? name as StudentUpdateField : undefined);
}

export function toStudentSubmission(profile: Record<StudentUpdateField, string>): StudentSubmissionProfile {
  return Object.fromEntries(studentUpdateFields.map((field) => [studentSubmissionFields[field], profile[field]])) as StudentSubmissionProfile;
}

/** Copy the saved institution without changing this student's attendance history. */
export function lastSchoolFieldsFromRecord(school?: LastSchoolIdentity | null) {
  const address = school?.address;
  return {
    lastSchoolName: school?.schoolName ?? "",
    lastSchoolId: school?.schoolId ?? "",
    lastSchoolShortName: school?.shortName ?? "",
    lastSchoolType: school?.schoolType ?? "",
    lastSchoolHouseNumber: address?.houseNumber ?? "",
    lastSchoolSubdivision: address?.subdivision ?? "",
    lastSchoolStreet: address?.street ?? "",
    lastSchoolBarangay: address?.barangay ?? "",
    lastSchoolCity: address?.city ?? "",
    lastSchoolProvince: address?.province ?? "",
    lastSchoolPostalCode: address?.postalCode ?? "",
  };
}
const nullableFields = ["gender", "civilStatus", "citizenship", "birthplace", "phone"] as const;
type NullableStudentUpdateField = (typeof nullableFields)[number];
const nullableFieldSet: ReadonlySet<string> = new Set(nullableFields);
const nameFields: ReadonlySet<StudentUpdateField> = new Set([
  "firstName", "lastName", "middleName", "guardianFirstName", "guardianLastName", "guardianMiddleName",
]);
const capitalizedFields: ReadonlySet<StudentUpdateField> = new Set([
  ...nameFields, "suffix", "guardianSuffix", "citizenship", "birthplace", "religion",
  "addressSubdivision", "addressStreet", "addressBarangay", "addressCity", "addressProvince",
  "guardianRelationship", "guardianOccupation", "lastSchoolName", "lastSchoolShortName",
  "lastSchoolSubdivision", "lastSchoolStreet", "lastSchoolBarangay", "lastSchoolCity",
  "lastSchoolProvince", "lastSchoolYearLevel",
]);

export type UpdateStudentRecordInput = Record<Exclude<StudentUpdateField, NullableStudentUpdateField>, string> &
  Partial<Record<NullableStudentUpdateField, string | null>>;

export function isCapitalizedStudentField(field: string): field is StudentUpdateField {
  return capitalizedFields.has(field as StudentUpdateField);
}

/** Human-readable fields use capitalized words; enum, contact, date and identifier values retain their format. */
export function normalizeStudentField(field: StudentUpdateField, value: unknown) {
  if (field === "email") return normalizeEmail(typeof value === "string" ? value : "");
  if (nameFields.has(field)) return capitalizePersonName(value);
  if (field === "suffix" || field === "guardianSuffix") return normalizeSuffix(value) ?? "";
  if (field === "lastSchoolShortName") return capitalizeShortLabel(value);
  return capitalizedFields.has(field) ? capitalizeInputText(value) : sanitizeInputText(value);
}

export function studentProfileFromSubmission(form: Record<string, string>) {
  return Object.fromEntries(studentUpdateFields.map(
    (field) => [field, normalizeStudentField(field, form[studentSubmissionFields[field]])]
  )) as Record<StudentUpdateField, string>;
}

export function normalizeStudentUpdateInput(input: UpdateStudentRecordInput): UpdateStudentRecordInput {
  return Object.fromEntries(studentUpdateFields.map((field) => {
    const value = normalizeStudentField(field, input[field]);
    return [field, nullableFieldSet.has(field) ? value || null : value];
  })) as UpdateStudentRecordInput;
}

export function addressDataFromProfile(input: UpdateStudentRecordInput, prefix: "address" | "lastSchool") {
  input = normalizeStudentUpdateInput(input);
  return {
    houseNumber: optionalText(input[`${prefix}HouseNumber`]),
    subdivision: optionalText(input[`${prefix}Subdivision`]),
    street: optionalText(input[`${prefix}Street`]),
    barangay: input[`${prefix}Barangay`],
    city: input[`${prefix}City`],
    province: input[`${prefix}Province`],
    postalCode: optionalText(input[`${prefix}PostalCode`]),
  };
}

export function guardianDataFromProfile(input: UpdateStudentRecordInput) {
  input = normalizeStudentUpdateInput(input);
  return {
    firstName: input.guardianFirstName,
    lastName: input.guardianLastName,
    middleName: optionalText(input.guardianMiddleName),
    suffix: optionalText(input.guardianSuffix),
    contactNumber: input.guardianContactNumber,
    occupation: optionalText(input.guardianOccupation),
  };
}

export function lastSchoolDataFromProfile(input: UpdateStudentRecordInput) {
  input = normalizeStudentUpdateInput(input);
  return {
    schoolName: input.lastSchoolName,
    schoolId: optionalText(input.lastSchoolId),
    shortName: optionalText(input.lastSchoolShortName),
    schoolType: input.lastSchoolType as SchoolType,
  };
}

export function studentDataFromProfile(input: UpdateStudentRecordInput, birthDate: Date | null) {
  input = normalizeStudentUpdateInput(input);
  return {
    firstName: input.firstName,
    lastName: input.lastName,
    middleName: optionalText(input.middleName),
    suffix: optionalText(input.suffix),
    birthDate,
    gender: (input.gender || null) as Gender | null,
    civilStatus: (input.civilStatus || null) as CivilStatus | null,
    citizenship: optionalText(input.citizenship ?? ""),
    birthplace: input.birthplace,
    religion: optionalText(input.religion),
    email: input.email,
    phone: input.phone,
    facebookAccount: optionalText(input.facebookAccount),
  };
}

const requiredUpdateFields: StudentUpdateField[] = [
  "firstName", "lastName", "birthDate", "email", "addressBarangay", "addressCity", "addressProvince",
  "guardianFirstName", "guardianLastName", "guardianRelationship", "guardianContactNumber",
  "lastSchoolName", "lastSchoolType", "lastSchoolBarangay", "lastSchoolCity", "lastSchoolProvince",
  "lastSchoolYear", "lastSchoolYearLevel",
];

export const activeStudentProfileFields: StudentUpdateField[] = [...requiredUpdateFields, "gender", "birthplace", "phone"];

export function readStudentEditFields(form: FormData) {
  return {
    ...readFormFields(form, ["branchId", "programId", "academicLevel", "applicantType"]),
    studentNumber: sanitizeInputText(readFormText(form, "studentNumber")),
    profile: normalizeStudentUpdateInput(readFormFields(form, studentUpdateFields)),
  };
}

/** Admissions can keep the existing identity. Historical records need only identifying and enrollment details. */
export function studentEditRequirements(mode: "admission" | "historical" | "active", saved?: { email: string; birthDate: string }) {
  if (mode === "admission") {
    const required = new Set<string>();
    if (saved && !saved.email) required.add("email");
    if (saved && !saved.birthDate) required.add("birthDate");
    return required;
  }
  const enrollment = ["studentNumber", "branchId", "programId", "academicLevel"];
  return new Set(mode === "historical"
    ? [...enrollment, "firstName", "lastName"]
    : [...enrollment, "applicantType", ...activeStudentProfileFields]);
}

export type StudentEditErrors = Partial<Record<StudentUpdateField | "studentNumber" | "branchId" | "programId" |
  "academicLevel" | "applicantType" | "studentStatus" | "lastSchoolRecordId" | "image", string>>;

export function validateStudentEdit({ profile, ...enrollment }: ReturnType<typeof readStudentEditFields>, required: ReadonlySet<string>) {
  const values = { ...profile, ...enrollment };
  const errors: StudentEditErrors = {};
  for (const key of Object.keys(values) as (keyof typeof values)[]) {
    if (required.has(key) && !values[key]) errors[key] = "This field is required.";
  }
  if (values.email && !validateEmail(values.email)) errors.email = "Enter a valid email address, such as name@example.com.";
  for (const key of ["phone", "guardianContactNumber"] as const) {
    if (values[key] && !validatePhone(values[key])) errors[key] = "Enter 7–15 digits, such as 09171234567.";
  }
  if (values.birthDate && !parseDateInput(values.birthDate)) errors.birthDate = "Enter a valid birth date.";
  if (values.lastSchoolGraduationDate && !parseDateInput(values.lastSchoolGraduationDate)) {
    errors.lastSchoolGraduationDate = "Enter a valid graduation date.";
  }
  if (values.lastSchoolYear && !validateSchoolYear(values.lastSchoolYear)) {
    errors.lastSchoolYear = "Choose a valid school year, such as 2025-2026.";
  }
  if (values.gender && !enumIncludes(Gender, values.gender)) errors.gender = "Select a valid gender.";
  if (values.civilStatus && !enumIncludes(CivilStatus, values.civilStatus)) errors.civilStatus = "Select a valid civil status.";
  if (values.lastSchoolType && !enumIncludes(SchoolType, values.lastSchoolType)) errors.lastSchoolType = "Select a valid school type.";
  return errors;
}

export function firstInvalidStudentUpdateField(input: UpdateStudentRecordInput) {
  const missingField = requiredUpdateFields.find((field) => !input[field]);
  if (missingField) return missingField;

  if (!parseDateInput(input.birthDate)) return "birthDate";
  if (input.gender && !enumIncludes(Gender, input.gender)) return "gender";
  if (input.civilStatus && !enumIncludes(CivilStatus, input.civilStatus)) return "civilStatus";
  if (!validateEmail(input.email)) return "email";
  if (input.phone && !validatePhone(input.phone)) return "phone";
  if (!validatePhone(input.guardianContactNumber)) return "guardianContactNumber";
  if (!enumIncludes(SchoolType, input.lastSchoolType)) return "lastSchoolType";
  return null;
}
