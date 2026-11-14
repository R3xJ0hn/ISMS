import { capitalizeInputText, parseRecordId, readFormFields, readFormText } from "@/lib/utils";
import { validateSchoolYear } from "@/lib/validation";
import { getAcademicLevelOption } from "@/lib/academic-levels";
import { ClassStatus, type AcademicLevel } from "@/lib/generated/prisma/enums";

export const classFields = [
  "schoolYear", "term", "sectionName", "yearLevel", "teacherId", "programId", "subjectId", "branchId",
] as const;

export type ClassFormValues = Record<typeof classFields[number], string> & { studentIds?: string[]; status?: string };
export type ClassFormState = {
  success: boolean;
  message: string;
  fieldErrors?: Partial<Record<keyof ClassFormValues | "classId", string>>;
};

export type ClassStatusFormState = {
  success: boolean;
  message: string;
  status?: ClassStatus;
};

export type TeacherSpreadsheetFormState = {
  success: boolean;
  message: string;
  fieldErrors?: Partial<Record<"classId" | "spreadsheetUrl", string>>;
};

export type TeacherSpreadsheetRemovalFormState = {
  success: boolean;
  message: string;
  fieldErrors?: Partial<Record<"classId" | "confirmation" | "expectedSpreadsheetUrl", string>>;
};

type ClassFormFailure = ClassFormState & { success: false };
type ClassFormSuccess = {
  success: true;
  id?: bigint;
  data: { schoolYear: string; academicTermId: bigint; sectionName: string; teacherId: bigint; branchId: bigint; programId: bigint; subjectId: bigint; yearLevel: AcademicLevel; status?: ClassStatus };
  studentIds?: bigint[];
};

export const parseClassId = parseRecordId;

export function parseClassStatusForm(formData: FormData):
  | (ClassStatusFormState & { success: false })
  | { success: true; id: bigint; status: ClassStatus; expectedStatus: ClassStatus } {
  const fields = ["classId", "status", "expectedStatus"] as const;
  if (fields.some((field) => formData.getAll(field).length !== 1 || typeof formData.get(field) !== "string")) {
    return { success: false, message: "Choose a valid class and status." };
  }
  const id = parseClassId(readFormText(formData, "classId"));
  const status = readFormText(formData, "status");
  const expectedStatus = readFormText(formData, "expectedStatus");
  const isStatus = (value: string): value is ClassStatus => Object.values(ClassStatus).some((option) => option === value);
  if (id === null || !isStatus(status) || !isStatus(expectedStatus)) {
    return { success: false, message: "Choose a valid class and status." };
  }
  return { success: true, id, status, expectedStatus };
}

function parseSpreadsheetUrl(value: string) {
  const normalized = value.trim();
  if (!normalized || normalized.length > 2048 || /[\u0000-\u001f\u007f-\u009f\p{Cf}\\]/u.test(normalized)) return null;

  try {
    const url = new URL(normalized);
    if (url.protocol !== "https:" || url.hostname !== "docs.google.com" || url.port || url.username || url.password) {
      return null;
    }
    const match = /^\/spreadsheets\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]+)(?:\/(?:edit|view|preview|copy|export|htmlview|gviz\/tq))?\/?$/.exec(url.pathname);
    return match ? { url, spreadsheetId: match[1] } : null;
  } catch {
    return null;
  }
}

export function getSpreadsheetId(value: string): string | null {
  return parseSpreadsheetUrl(value)?.spreadsheetId ?? null;
}

export function normalizeSpreadsheetUrl(value: string): string | null {
  return parseSpreadsheetUrl(value)?.url.href ?? null;
}

export function parseTeacherSpreadsheetForm(formData: FormData):
  | (TeacherSpreadsheetFormState & { success: false })
  | { success: true; id: bigint; spreadsheetUrl: string } {
  const id = parseClassId(readFormText(formData, "classId"));
  const spreadsheetUrl = normalizeSpreadsheetUrl(readFormText(formData, "spreadsheetUrl"));
  const fieldErrors: NonNullable<TeacherSpreadsheetFormState["fieldErrors"]> = {};

  if (id === null) fieldErrors.classId = "Choose a valid class.";
  if (!spreadsheetUrl) fieldErrors.spreadsheetUrl = "Enter an HTTPS Google Sheets link from docs.google.com.";
  if (Object.keys(fieldErrors).length || id === null || !spreadsheetUrl) {
    return { success: false, message: "Check the highlighted fields.", fieldErrors };
  }
  return { success: true, id, spreadsheetUrl };
}

export function parseTeacherSpreadsheetRemovalForm(formData: FormData):
  | (TeacherSpreadsheetRemovalFormState & { success: false })
  | { success: true; id: bigint; confirmation: string; expectedSpreadsheetUrl: string } {
  const ids = formData.getAll("classId");
  const confirmations = formData.getAll("confirmation");
  const urls = formData.getAll("expectedSpreadsheetUrl");
  const id = ids.length === 1 && typeof ids[0] === "string" ? parseClassId(ids[0]) : null;
  const confirmation = confirmations.length === 1 && typeof confirmations[0] === "string" ? confirmations[0] : "";
  const expectedSpreadsheetUrl = urls.length === 1 && typeof urls[0] === "string" ? normalizeSpreadsheetUrl(urls[0]) : null;
  const fieldErrors: NonNullable<TeacherSpreadsheetRemovalFormState["fieldErrors"]> = {};
  if (id === null) fieldErrors.classId = "Choose a valid class.";
  if (!confirmation || confirmation.length > 128) fieldErrors.confirmation = "Type the confirmation exactly as shown.";
  if (!expectedSpreadsheetUrl) fieldErrors.expectedSpreadsheetUrl = "Reload the class before removing its spreadsheet link.";
  if (Object.keys(fieldErrors).length || id === null || !confirmation || !expectedSpreadsheetUrl) {
    return { success: false, message: "Check the highlighted fields.", fieldErrors };
  }
  return { success: true, id, confirmation, expectedSpreadsheetUrl };
}

export function parseClassForm(
  formData: FormData,
  mode: "edit",
): ClassFormFailure | (ClassFormSuccess & { id: bigint });
export function parseClassForm(
  formData: FormData,
  mode: "create" | "edit",
): ClassFormFailure | ClassFormSuccess;
export function parseClassForm(
  formData: FormData,
  mode: "create" | "edit",
): ClassFormFailure | ClassFormSuccess {
  const values = readFormFields(formData, classFields);
  values.sectionName = capitalizeInputText(values.sectionName);
  const fieldErrors: NonNullable<ClassFormState["fieldErrors"]> = {};
  const id = mode === "edit" ? parseClassId(readFormText(formData, "classId")) : null;
  const teacherId = parseClassId(values.teacherId);
  const branchId = parseClassId(values.branchId);
  const programId = parseClassId(values.programId);
  const subjectId = parseClassId(values.subjectId);
  const yearLevel = getAcademicLevelOption(values.yearLevel)?.value;
  const term = formData.getAll("term").length === 1 ? parseRecordId(values.term) : null;
  const statusEntries = formData.getAll("status");
  const statusInput = readFormText(formData, "status");
  const status = statusEntries.length === 0
    ? mode === "create" ? ClassStatus.ongoing : undefined
    : statusEntries.length === 1 && Object.values(ClassStatus).includes(statusInput as ClassStatus) ? statusInput as ClassStatus : undefined;
  if (statusEntries.length && !status) fieldErrors.status = "Select a valid class status.";
  let studentIds: bigint[] | undefined;
  if (formData.has("studentIds")) {
    const entries = formData.getAll("studentIds");
    const selected = entries.filter((entry) => entry !== "");
    const parsed = entries.length > 1001 ? [] : selected.map((entry) => typeof entry === "string" ? parseClassId(entry) : null);
    if (entries.length > 1001 || selected.length > 1000 || entries.length - selected.length > 1 || parsed.some((id) => id === null)) {
      fieldErrors.studentIds = "Select valid saved students, up to 1,000 per class.";
    } else {
      studentIds = [...new Set(parsed as bigint[])];
    }
  }

  if (mode === "edit" && id === null) fieldErrors.classId = "Choose a valid class.";
  if (teacherId === null) fieldErrors.teacherId = "Choose a saved teacher.";
  if (branchId === null) fieldErrors.branchId = "Choose an existing branch.";
  if (programId === null) fieldErrors.programId = "Choose a program offered by this branch.";
  if (subjectId === null) fieldErrors.subjectId = "Choose a subject assigned to this program.";
  if (!yearLevel) fieldErrors.yearLevel = "Select a valid year level.";
  if (!term) fieldErrors.term = "Select a valid term.";
  if (!validateSchoolYear(values.schoolYear)) {
    fieldErrors.schoolYear = "Select a valid school year.";
  }
  for (const [field, label, maximum] of [
    ["sectionName", "section name", 150],
  ] as const) {
    if (!values[field] || values[field].length > maximum || /[\u0000-\u001f\u007f]/.test(values[field])) {
      fieldErrors[field] = `Enter the ${label} using up to ${maximum} characters.`;
    }
  }
  if (Object.keys(fieldErrors).length || teacherId === null || branchId === null || programId === null || subjectId === null || !yearLevel || !term) {
    return { success: false, message: "Check the highlighted fields.", fieldErrors };
  }

  return {
    success: true,
    ...(id !== null ? { id } : {}),
    ...(studentIds !== undefined ? { studentIds } : {}),
    data: {
      schoolYear: values.schoolYear.replace(/\s*-\s*/g, "-"),
      academicTermId: term,
      ...(status !== undefined ? { status } : {}),
      sectionName: values.sectionName,
      yearLevel,
      teacherId,
      branchId,
      programId,
      subjectId,
    },
  };
}
