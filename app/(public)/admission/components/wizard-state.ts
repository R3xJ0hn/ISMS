import { steps, type Step, type StepId } from "./config";
import {
  currentStudentFields,
  detailsSteps,
  type CurrentStudentFieldName,
  type DetailsFieldName,
} from "./form-schema";
import type { CurrentStudentVerification } from "./current-student-step";
import { EXISTING_STUDENT } from "@/lib/admission/constants";
import { normalizeName } from "@/lib/utils";

export { EXISTING_STUDENT } from "@/lib/admission/constants";

const detailFields = Object.values(detailsSteps).flatMap((step) =>
  step.sections.flatMap((section) => section.fields),
);

const emptyVerification = {
  current_student_record_id: "",
  current_student_verified_name: "",
  current_student_verified_program: "",
  current_student_verified_branch: "",
};

export const emptyProgramSelection = {
  branch_code: "",
  branch_title: "",
  program_type: "",
  program_id: "",
  program_code: "",
  program_label: "",
  academic_level: "",
  academic_level_label: "",
};

export const initialFormValues = {
  ...(Object.fromEntries(detailFields.map(({ id }) => [id, ""])) as Record<
    DetailsFieldName,
    string
  >),
  ...(Object.fromEntries(
    currentStudentFields.map(({ id }) => [id, ""]),
  ) as Record<CurrentStudentFieldName, string>),
  ...emptyVerification,
  ...emptyProgramSelection,
  applicant_type: "",
  branch_id: "",
  last_school_record_id: "",
};

export type AdmissionFormValues = typeof initialFormValues;
export type FieldName = keyof AdmissionFormValues;
export type AdmissionConfirmation = {
  message: string;
  submissionId: string;
  submittedAt: string;
};

const admissionIdentityFields: readonly FieldName[] = [
  "applicant_type",
  "branch_id",
  "student_first_name",
  "student_last_name",
  "student_birth_date",
];

export function changesAdmissionIdentity(field: FieldName) {
  return admissionIdentityFields.includes(field);
}

/** Cache only the exact details that were checked; changing branches starts a fresh check. */
export function admissionIdentityKey(form: AdmissionFormValues) {
  return JSON.stringify(
    admissionIdentityFields.map((field) =>
      normalizeName(form[field]).toLowerCase(),
    ),
  );
}

type AdmissionIdentityCheck = {
  key: string;
  requestId: number;
  status: "checking" | "clear" | "matched";
};

const requiredFields: Partial<Record<StepId, readonly FieldName[]>> = {
  applicant: ["applicant_type", "branch_id"],
  program: ["program_type", "program_id", "academic_level"],
  currentStudent: [
    ...currentStudentFields.map(({ id }) => id),
    "current_student_record_id",
  ],
  ...Object.fromEntries(
    Object.entries(detailsSteps).map(([id, step]) => [
      id,
      step.sections.flatMap((section) =>
        section.fields
          .filter((field) => field.required)
          .map((field) => field.id),
      ),
    ]),
  ),
};

export function getVisibleSteps(applicantType: string) {
  return steps.filter((step) =>
    applicantType === EXISTING_STUDENT
      ? step.id === "applicant" || step.id === "currentStudent"
      : step.id !== "currentStudent",
  );
}

export function stepIsComplete(
  stepId: StepId,
  form: AdmissionFormValues,
  consent: boolean,
) {
  if (stepId === "review") return consent;
  if (stepId === "currentStudent" && form.applicant_type !== EXISTING_STUDENT)
    return true;
  return (requiredFields[stepId] ?? []).every((field) => Boolean(form[field]));
}

export function currentStudentInputsComplete(
  form: Pick<AdmissionFormValues, "applicant_type" | CurrentStudentFieldName>,
) {
  return (
    form.applicant_type !== EXISTING_STUDENT ||
    currentStudentFields.every(({ id }) => Boolean(form[id]))
  );
}

export function firstIncompleteStepIndex(
  form: AdmissionFormValues,
  consent: boolean,
  visibleSteps: Step[],
) {
  return visibleSteps.findIndex(
    (step) => !stepIsComplete(step.id, form, consent),
  );
}

export function updateFormField(
  form: AdmissionFormValues,
  field: FieldName,
  value: string,
): AdmissionFormValues {
  const next = { ...form, [field]: value };
  if (field === "branch_id")
    return { ...next, ...emptyProgramSelection, ...emptyVerification };
  if (
    currentStudentFields.some(({ id }) => id === field) ||
    (field === "applicant_type" && value !== EXISTING_STUDENT)
  ) {
    return { ...next, ...emptyVerification };
  }
  return next;
}

export function createWizardState() {
  return {
    currentIndex: 0,
    form: { ...initialFormValues },
    consent: false,
    verifyingCurrentStudent: false,
    submissionStatus: "idle" as "idle" | "submitting" | "submitted",
    submissionError: "",
    confirmation: null as AdmissionConfirmation | null,
    existingStudentNotice: null as { message: string } | null,
    admissionIdentityCheck: null as AdmissionIdentityCheck | null,
    recoveringAdmission: false,
  };
}

export type WizardState = ReturnType<typeof createWizardState>;
export type WizardAction =
  | { type: "fieldChanged"; field: FieldName; value: string }
  | { type: "navigated"; index: number }
  | { type: "back" }
  | { type: "consentChanged"; value: boolean }
  | { type: "verificationPending"; value: boolean }
  | { type: "verified"; verification: CurrentStudentVerification }
  | { type: "submissionStarted" }
  | { type: "submitted"; confirmation: AdmissionConfirmation; index: number }
  | { type: "submissionFailed"; message: string }
  | { type: "errorChanged"; message: string }
  | { type: "admissionIdentityStarted"; key: string; requestId: number }
  | {
      type: "admissionIdentityChecked";
      key: string;
      requestId: number;
      exists: boolean;
      studentIndex: number;
    }
  | {
      type: "admissionIdentityFailed";
      key: string;
      requestId: number;
      message: string;
    }
  | { type: "admissionIdentityReset" }
  | {
      type: "admissionDuplicateDetected";
      key: string;
      requestId: number;
      studentIndex: number;
    }
  | { type: "admissionRecoveryPending"; value: boolean }
  | { type: "reset" };

export function wizardReducer(
  state: WizardState,
  action: WizardAction,
): WizardState {
  switch (action.type) {
    case "fieldChanged":
      return {
        ...state,
        form: updateFormField(state.form, action.field, action.value),
        currentIndex:
          action.field === "applicant_type"
            ? Math.min(
                state.currentIndex,
                getVisibleSteps(action.value).length - 1,
              )
            : state.currentIndex,
        consent: false,
        verifyingCurrentStudent: false,
        submissionError: "",
        existingStudentNotice: null,
        admissionIdentityCheck: changesAdmissionIdentity(action.field)
          ? null
          : state.admissionIdentityCheck,
        recoveringAdmission: changesAdmissionIdentity(action.field)
          ? false
          : state.recoveringAdmission,
      };
    case "navigated":
      return { ...state, currentIndex: action.index };
    case "back":
      return { ...state, currentIndex: Math.max(state.currentIndex - 1, 0) };
    case "consentChanged":
      return { ...state, consent: action.value };
    case "verificationPending":
      return { ...state, verifyingCurrentStudent: action.value };
    case "verified": {
      const { verification } = action;
      const form = state.form;
      return {
        ...state,
        consent: false,
        existingStudentNotice: {
          message:
            verification.message ??
            "Student record verified. Please check your email inbox or spam folder for the update link.",
        },
        form: {
          ...form,
          current_student_record_id: verification.recordId,
          current_student_verified_name: verification.displayName,
          current_student_verified_program: verification.program,
          current_student_verified_branch: verification.branch,
          contact_email: form.contact_email || form.current_student_email,
          student_first_name:
            form.student_first_name || form.current_student_first_name,
          student_last_name:
            form.student_last_name || form.current_student_last_name,
          student_birth_date:
            form.student_birth_date || form.current_student_birth_date,
        },
      };
    }
    case "submissionStarted":
      return { ...state, submissionStatus: "submitting" };
    case "submitted":
      return {
        ...state,
        confirmation: action.confirmation,
        submissionStatus: "submitted",
        currentIndex: action.index,
      };
    case "submissionFailed":
      return {
        ...state,
        submissionStatus: "idle",
        submissionError: action.message,
      };
    case "errorChanged":
      return { ...state, submissionError: action.message };
    case "admissionIdentityStarted":
      if (admissionIdentityKey(state.form) !== action.key) return state;
      return {
        ...state,
        admissionIdentityCheck: {
          key: action.key,
          requestId: action.requestId,
          status: "checking",
        },
        submissionError: "",
      };
    case "admissionIdentityChecked":
      if (
        admissionIdentityKey(state.form) !== action.key ||
        state.admissionIdentityCheck?.requestId !== action.requestId
      )
        return state;
      return {
        ...state,
        admissionIdentityCheck: {
          key: action.key,
          requestId: action.requestId,
          status: action.exists ? "matched" : "clear",
        },
        ...(action.exists
          ? { currentIndex: action.studentIndex, consent: false }
          : {}),
        submissionError: "",
      };
    case "admissionIdentityFailed":
      if (
        admissionIdentityKey(state.form) !== action.key ||
        state.admissionIdentityCheck?.requestId !== action.requestId
      )
        return state;
      return {
        ...state,
        admissionIdentityCheck: null,
        submissionError: action.message,
      };
    case "admissionIdentityReset":
      return {
        ...state,
        admissionIdentityCheck: null,
        recoveringAdmission: false,
        submissionError: "",
      };
    case "admissionDuplicateDetected":
      if (admissionIdentityKey(state.form) !== action.key) return state;
      return {
        ...state,
        admissionIdentityCheck: {
          key: action.key,
          requestId: action.requestId,
          status: "matched",
        },
        currentIndex: action.studentIndex,
        submissionStatus: "idle",
        submissionError: "",
        consent: false,
      };
    case "admissionRecoveryPending":
      return { ...state, recoveringAdmission: action.value };
    case "reset":
      return createWizardState();
  }
}
