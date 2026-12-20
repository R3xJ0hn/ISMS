import { studentSubmissionFields, type StudentUpdateField } from "@/lib/admission/student-fields";
import type { StudentUpdateRecord } from "@/lib/admission/student-update";
import { generateSchoolYears } from "@/lib/utils";
import { civilStatusOptions, genderOptions, schoolTypeOptions } from "./config";
import type { FormFieldDefinition } from "./form-fields";

type AdmissionField = FormFieldDefinition & {
  updateId: keyof StudentUpdateRecord;
  updateLabel?: string;
  updateRequired?: boolean;
  hideFromUpdate?: boolean;
};

function fieldIds<Key extends StudentUpdateField>(updateId: Key) {
  return { id: studentSubmissionFields[updateId], updateId };
}

const studentFields = [
  { ...fieldIds("firstName"), label: "First name", autoComplete: "given-name", required: true },
  { ...fieldIds("lastName"), label: "Last name", autoComplete: "family-name", required: true },
  { ...fieldIds("middleName"), label: "Middle name", autoComplete: "additional-name" },
  { ...fieldIds("suffix"), label: "Suffix", placeholder: "Example: Jr, III" },
  { ...fieldIds("birthDate"), label: "Birth date", type: "date", autoComplete: "bday", required: true },
  { ...fieldIds("gender"), label: "Gender", placeholder: "Select gender", options: genderOptions, required: true, updateRequired: false },
  { ...fieldIds("civilStatus"), label: "Civil status", placeholder: "Select civil status", options: civilStatusOptions, required: true, updateRequired: false },
  { ...fieldIds("citizenship"), label: "Citizenship", placeholder: "Example: Filipino", required: true, updateRequired: false },
  { ...fieldIds("birthplace"), label: "Birthplace", placeholder: "City / Province / Country", required: true, updateRequired: false },
  { ...fieldIds("religion"), label: "Religion" },
] as const satisfies readonly AdmissionField[];

const contactFields = [
  { ...fieldIds("email"), label: "Email address", updateLabel: "Email", type: "email", placeholder: "name@example.com", autoComplete: "email", required: true },
  { ...fieldIds("phone"), label: "Mobile number", updateLabel: "Phone", type: "tel", placeholder: "09xx xxx xxxx", autoComplete: "tel", required: true, updateRequired: false },
  { ...fieldIds("facebookAccount"), label: "Facebook profile", updateLabel: "Facebook account", placeholder: "Optional" },
] as const satisfies readonly AdmissionField[];

const addressFields = [
  { ...fieldIds("addressHouseNumber"), label: "House number / unit", autoComplete: "address-line1" },
  { ...fieldIds("addressSubdivision"), label: "Subdivision / village" },
  { ...fieldIds("addressStreet"), label: "Street", autoComplete: "address-line2" },
  { ...fieldIds("addressBarangay"), label: "Barangay", required: true },
  { ...fieldIds("addressCity"), label: "City / municipality", autoComplete: "address-level2", required: true },
  { ...fieldIds("addressProvince"), label: "Province", autoComplete: "address-level1", required: true },
  { ...fieldIds("addressPostalCode"), label: "Postal code", autoComplete: "postal-code" },
] as const satisfies readonly AdmissionField[];

const guardianFields = [
  { ...fieldIds("guardianFirstName"), label: "First name", autoComplete: "given-name", required: true },
  { ...fieldIds("guardianLastName"), label: "Last name", autoComplete: "family-name", required: true },
  { ...fieldIds("guardianMiddleName"), label: "Middle name", autoComplete: "additional-name" },
  { ...fieldIds("guardianSuffix"), label: "Suffix", placeholder: "Optional" },
  { ...fieldIds("guardianRelationship"), label: "Relationship to student", placeholder: "Example: Mother, Father, Aunt", required: true },
  { ...fieldIds("guardianContactNumber"), label: "Contact number", type: "tel", placeholder: "09xx xxx xxxx", autoComplete: "tel", required: true },
  { ...fieldIds("guardianOccupation"), label: "Occupation", placeholder: "Optional" },
] as const satisfies readonly AdmissionField[];

const schoolFields = [
  { ...fieldIds("lastSchoolName"), label: "School name", required: true },
  { ...fieldIds("lastSchoolShortName"), label: "Short name", placeholder: "Optional" },
  { ...fieldIds("lastSchoolId"), label: "School ID", placeholder: "Optional" },
  { ...fieldIds("lastSchoolType"), label: "School type", placeholder: "Select school type", options: schoolTypeOptions, required: true },
] as const satisfies readonly AdmissionField[];

const schoolAddressFields = [
  { ...fieldIds("lastSchoolHouseNumber"), label: "House number / unit", hideFromUpdate: true },
  { ...fieldIds("lastSchoolSubdivision"), label: "Subdivision / village", hideFromUpdate: true },
  { ...fieldIds("lastSchoolStreet"), label: "Street", hideFromUpdate: true },
  { ...fieldIds("lastSchoolBarangay"), label: "Barangay", required: true },
  { ...fieldIds("lastSchoolCity"), label: "City / municipality", required: true },
  { ...fieldIds("lastSchoolProvince"), label: "Province", required: true },
  { ...fieldIds("lastSchoolPostalCode"), label: "Postal code" },
] as const satisfies readonly AdmissionField[];

const schoolAcademicFields = [
  { ...fieldIds("lastSchoolYear"), label: "Last school year attended", placeholder: "Select school year", options: (selectedValue: string) => generateSchoolYears({ selectedValue }), required: true },
  { ...fieldIds("lastSchoolYearLevel"), label: "Year level completed", placeholder: "Example: Grade 12 / First Year", required: true },
  { ...fieldIds("lastSchoolGraduationDate"), label: "Graduation date", type: "date", hint: "Leave blank if not yet graduated." },
] as const satisfies readonly AdmissionField[];

export type DetailsFieldName = (
  | typeof studentFields | typeof contactFields | typeof addressFields
  | typeof guardianFields | typeof schoolFields | typeof schoolAddressFields
  | typeof schoolAcademicFields
)[number]["id"];

export type DetailsStepId = "student" | "contact" | "guardian" | "lastSchool";

export const currentStudentFields = [
  { id: "current_student_number", label: "Student number", placeholder: "Example: 2612345", autoComplete: "off" },
  { id: "current_student_email", label: "Student email", type: "email", placeholder: "name@example.com", autoComplete: "email" },
  { id: "current_student_first_name", label: "First name", autoComplete: "given-name" },
  { id: "current_student_last_name", label: "Last name", autoComplete: "family-name" },
  { id: "current_student_birth_date", label: "Birth date", type: "date", autoComplete: "bday" },
] as const satisfies readonly FormFieldDefinition[];

export type CurrentStudentFieldName = (typeof currentStudentFields)[number]["id"];

export const detailsSteps: Record<DetailsStepId, {
  title: string;
  description: string;
  sections: { title?: string; fields: readonly FormFieldDefinition<DetailsFieldName>[] }[];
}> = {
  student: {
    title: "Student information",
    description: "Enter the applicant's legal and personal details exactly as they appear on school and government records.",
    sections: [{ fields: studentFields }],
  },
  contact: {
    title: "Contact and address",
    description: "Provide the active contact details and current home address the registrar should use for updates and document requests.",
    sections: [{ title: "Contact details", fields: contactFields }, { title: "Home address", fields: addressFields }],
  },
  guardian: {
    title: "Parent or guardian",
    description: "Enter the primary parent or guardian the school should contact for support, urgent matters, and admission follow-up.",
    sections: [{ fields: guardianFields }],
  },
  lastSchool: {
    title: "Previous school",
    description: "Provide the school most recently attended before this admission application. These details help the registrar review eligibility and admission requirements.",
    sections: [
      { title: "School details", fields: schoolFields },
      { title: "School address", fields: schoolAddressFields },
      { title: "Academic details", fields: schoolAcademicFields },
    ],
  },
};

function updateFields(fields: readonly AdmissionField[]): FormFieldDefinition<keyof StudentUpdateRecord>[] {
  return fields.filter((field) => !field.hideFromUpdate).map((field) => ({
    id: field.updateId,
    label: field.updateLabel ?? field.label,
    type: field.type,
    required: field.updateRequired ?? field.required,
    options: field.options,
    placeholder: field.options && (field.updateRequired ?? field.required) ? field.placeholder : undefined,
  }));
}

export const studentUpdateSections = [
  { title: "Personal details", fields: updateFields(studentFields) },
  { title: "Contact details", fields: updateFields(contactFields) },
  { title: "Home address", fields: updateFields(addressFields) },
  { title: "Parent or guardian", fields: updateFields(guardianFields) },
  { title: "Last school attended", fields: updateFields([...schoolFields, ...schoolAddressFields, ...schoolAcademicFields]) },
];
