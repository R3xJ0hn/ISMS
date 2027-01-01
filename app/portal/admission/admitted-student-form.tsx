"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, BadgeCheck, BookOpen, FileSpreadsheet, House, Plus, Save, School, UploadCloud, UserRound, UsersRound } from "lucide-react";
import { useActionState, useEffect, useId, useRef, useState, type ReactElement } from "react";

import {
  addAdmittedStudentAction,
  bulkAdmitStudentsAction,
  editAdmittedStudentAction,
  type AddAdmittedStudentState,
  type EditAdmittedStudentState,
  type BulkAdmitStudentsState,
} from "@/app/portal/admission/actions";
import {
  AdmissionField,
  AdmissionModal,
  AdmissionSelect,
  StudentPhotoEditor,
  type StudentPhotoChange,
  type AdmissionOptions,
} from "@/app/portal/admission/admission-ui";
import type { AdmittedStudentPayload } from "@/lib/admission/records";
import {
  historicalStatuses, studentStatuses, isCapitalizedStudentField, lastSchoolFieldsFromRecord, normalizeStudentField,
  readStudentEditFields, studentEditRequirements, studentUpdateFields, validateStudentEdit, type StudentEditErrors, type StudentUpdateField,
} from "@/lib/admission/student-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useActionToast, usePortalFormFeedback, usePreservedFormDraft } from "@/components/portal/toasts";
import { ProfileImageField } from "@/components/portal/profile-image-field";
import { isAcademicLevelAllowedForProgram } from "@/lib/academic-levels";
import type { AdmissionEditOptions } from "@/lib/portal/admission-options";
import type { AdmissionLastSchool } from "@/lib/last-schools/types";
import { cn, formatDate, generateSchoolYears, normalizeEmail, sanitizeInputText } from "@/lib/utils";

export type AdmittedStudentEditRecord = Omit<AdmittedStudentPayload, "reviewForm">;
export type AdmittedStudentEditOptions = AdmissionEditOptions;
export type AdmittedStudentDefaults = Partial<Pick<AdmittedStudentEditRecord,
  "studentNumber" | "applicantType" | "branchId" | "programId" | "academicLevel">>;
export type SpreadsheetAdmissionContext = {
  classId: string;
  classCode: string;
  studentName: string;
  sheetRow?: number;
  classVersion?: string;
};

const initialState = { success: false, message: "" } satisfies AddAdmittedStudentState;

type StudentField = {
  name: StudentUpdateField | "studentNumber";
  label: string;
  required?: boolean;
  type?: "date" | "email";
  choices?: string[];
  placeholder?: string;
};

const personalFields: StudentField[] = [
  { name: "studentNumber", label: "Student number", required: true },
  { name: "email", label: "Student email", type: "email", required: true },
  { name: "firstName", label: "First name", required: true },
  { name: "lastName", label: "Last name", required: true },
  { name: "middleName", label: "Middle name" },
  { name: "suffix", label: "Suffix" },
  { name: "birthDate", label: "Birth date", type: "date", required: true },
  { name: "gender", label: "Gender", choices: ["Female", "Male"], placeholder: "Select gender", required: true },
  { name: "civilStatus", label: "Civil status", choices: ["Single", "Married"], placeholder: "Not specified" },
  { name: "citizenship", label: "Citizenship" },
  { name: "birthplace", label: "Birthplace", required: true },
  { name: "religion", label: "Religion" },
  { name: "phone", label: "Phone", required: true },
  { name: "facebookAccount", label: "Facebook account" },
];

const addFieldNames = new Set([
  "studentNumber", "email", "firstName", "lastName", "birthDate", "gender", "birthplace", "phone",
]);

const historicalRequired = studentEditRequirements("historical");
const historicalFields = personalFields.filter(({ name }) => addFieldNames.has(name) || name === "middleName" || name === "suffix")
  .map((field) => ({ ...field, required: historicalRequired.has(field.name) }));

function RecordTypeFields({ historical, onChange, bulk = false }: {
  historical: boolean; onChange: (historical: boolean) => void; bulk?: boolean;
}) {
  return (
    <div className="grid gap-3 rounded-lg border bg-muted/30 p-4 sm:grid-cols-2">
      <AdmissionField label="Record type" required>
        <AdmissionSelect name="recordType" value={historical ? "historical" : "regular"}
          onChange={(event) => onChange(event.target.value === "historical")}>
          <option value="regular">Regular admission</option>
          <option value="historical">Historical student</option>
        </AdmissionSelect>
      </AdmissionField>
      {historical && <>
        <AdmissionField label={bulk ? "Default student status" : "Student status"} required>
          <AdmissionSelect name="studentStatus" defaultValue="Inactive" required>
            {historicalStatuses.map((status) => <option key={status}>{status}</option>)}
          </AdmissionSelect>
        </AdmissionField>
        <p className="text-xs leading-5 text-slate-600 sm:col-span-2">
          Saves directly to Manage Students. Email and birth date are optional. No account or email will be created or sent.
        </p>
      </>}
    </div>
  );
}

function addressFields(prefix: "address" | "lastSchool"): StudentField[] {
  return [
    { name: "HouseNumber", label: "House number / unit" },
    { name: "Subdivision", label: "Subdivision / village" },
    { name: "Street", label: "Street" },
    { name: "Barangay", label: "Barangay", required: true },
    { name: "City", label: "City / municipality", required: true },
    { name: "Province", label: "Province", required: true },
    { name: "PostalCode", label: "Postal code" },
  ].map((field) => ({
    ...field,
    name: `${prefix}${field.name}` as StudentField["name"],
  }));
}

const detailSections: Array<{ id: string; title: string; icon: typeof UserRound; fields: StudentField[] }> = [
  { id: "personal", title: "Personal details", icon: UserRound, fields: personalFields },
  { id: "address", title: "Home address", icon: House, fields: addressFields("address") },
  {
    id: "guardian", title: "Parent or guardian", icon: UsersRound,
    fields: [
      { name: "guardianFirstName", label: "First name", required: true },
      { name: "guardianLastName", label: "Last name", required: true },
      { name: "guardianMiddleName", label: "Middle name" },
      { name: "guardianSuffix", label: "Suffix" },
      { name: "guardianRelationship", label: "Relationship", required: true },
      { name: "guardianContactNumber", label: "Contact number", required: true },
      { name: "guardianOccupation", label: "Occupation" },
    ],
  },
  {
    id: "school", title: "Last school attended", icon: School,
    fields: [
      { name: "lastSchoolName", label: "School name", required: true },
      { name: "lastSchoolShortName", label: "Short name" },
      { name: "lastSchoolId", label: "School ID" },
      { name: "lastSchoolType", label: "School type", choices: ["Public", "Private", "Other"], placeholder: "Select school type", required: true },
      ...addressFields("lastSchool"),
      { name: "lastSchoolYear", label: "Last school year", required: true },
      { name: "lastSchoolYearLevel", label: "Year level completed", required: true },
      { name: "lastSchoolGraduationDate", label: "Graduation date", type: "date" },
    ],
  },
];

function errorAttributes(name: keyof StudentEditErrors, errors?: StudentEditErrors, hintId?: string) {
  return {
    "aria-invalid": errors?.[name] ? true : undefined,
    "aria-describedby": [errors?.[name] && `student-${name}-error`, hintId].filter(Boolean).join(" ") || undefined,
  };
}

function AdmissionProgramFields({
  options,
  student,
  defaults,
  requiredFields = true,
  historical = false,
  errors,
  requirements,
}: {
  options: AdmissionOptions;
  student?: AdmittedStudentEditRecord;
  defaults?: AdmittedStudentDefaults;
  requiredFields?: boolean;
  historical?: boolean;
  errors?: StudentEditErrors;
  requirements?: ReadonlySet<string>;
}) {
  const [programId, setProgramId] = useState(student?.programId ?? defaults?.programId ?? "");
  const [levelValue, setLevelValue] = useState<string>(student?.academicLevel ?? defaults?.academicLevel ?? "");
  const [applicantType, setApplicantType] = useState(student?.applicantType ?? defaults?.applicantType ?? "");
  const [branchId, setBranchId] = useState(student?.branchId ?? defaults?.branchId ?? "");

  const applicantRequired = requirements?.has("applicantType") ?? requiredFields;
  function levelsForProgram(id: string) {
    const program = options.programs.find((item) => item.id === id);
    if (!program) return [];
    return options.academicLevels.filter((level) => isAcademicLevelAllowedForProgram(program.programType, level.value));
  }

  const levels = levelsForProgram(programId || (!requiredFields ? student?.programId ?? "" : ""));
  const academicLevel = levels.some((level) => level.value === levelValue) ? levelValue : "";

  return (
    <div className={student ? "grid gap-4 @[32rem]/section:grid-cols-2" : "grid gap-4 md:grid-cols-2"}>
      {!historical && <AdmissionField name="applicantType" error={errors?.applicantType} label="Applicant type" required={applicantRequired}>
        <AdmissionSelect name="applicantType" {...errorAttributes("applicantType", errors)} value={applicantType} onChange={(event) => setApplicantType(event.target.value)} required={applicantRequired}>
          {!student || !applicantRequired ? <option value="">{student ? "Keep current applicant type" : "Select applicant type"}</option> : null}
          <option value="new">New</option>
          <option value="existing">Existing</option>
        </AdmissionSelect>
      </AdmissionField>}
      <AdmissionField name="branchId" error={errors?.branchId} label="Branch" required={requiredFields}>
        <AdmissionSelect name="branchId" {...errorAttributes("branchId", errors)} value={branchId} onChange={(event) => setBranchId(event.target.value)} required={requiredFields}>
          {!student || !requiredFields ? <option value="">{student ? "Keep current branch" : "Select branch"}</option> : null}
          {options.branches.map((branch) => (
            <option key={branch.id} value={branch.id}>{branch.title}</option>
          ))}
        </AdmissionSelect>
      </AdmissionField>
      <AdmissionField name="programId" error={errors?.programId} label="Program" required={requiredFields}>
        <AdmissionSelect
          name="programId"
          {...errorAttributes("programId", errors)}
          value={programId}
          onChange={(event) => {
            const id = event.target.value;
            setProgramId(id);
            const nextLevels = levelsForProgram(id || (!requiredFields ? student?.programId ?? "" : ""));
            setLevelValue((current) => nextLevels.some((level) => level.value === current) ? current : "");
          }}
          required={requiredFields}
        >
          <option value="">{student && !requiredFields ? "Keep current program" : "Select program"}</option>
          {options.programs.map((program) => (
            <option key={program.id} value={program.id}>
              {program.code} - {program.label} ({program.programType})
            </option>
          ))}
        </AdmissionSelect>
      </AdmissionField>
      <AdmissionField name="academicLevel" error={errors?.academicLevel} label="Academic level" required={requiredFields}>
        <AdmissionSelect name="academicLevel" {...errorAttributes("academicLevel", errors)} value={academicLevel} onChange={(event) => setLevelValue(event.target.value)} required={requiredFields}>
          <option value="">{student && !requiredFields ? "Keep current academic level" : programId ? "Select academic level" : "Select program first"}</option>
          {levels.map((level) => <option key={level.value} value={level.value}>{level.label}</option>)}
        </AdmissionSelect>
      </AdmissionField>
    </div>
  );
}

const profileFieldNames: ReadonlySet<string> = new Set(studentUpdateFields);

function normalizeStudentFormField(name: StudentField["name"], value: string) {
  return profileFieldNames.has(name) ? normalizeStudentField(name as StudentUpdateField, value) : sanitizeInputText(value);
}

function StudentFields({ fields, student, defaults, requirements, errors, readOnly = false }: {
  fields: StudentField[];
  student?: AdmittedStudentEditRecord;
  defaults?: AdmittedStudentDefaults;
  requirements?: ReadonlySet<string>;
  errors?: StudentEditErrors;
  readOnly?: boolean;
}) {
  const [values, setValues] = useState(() => Object.fromEntries(fields.map(({ name, choices }) => [name,
    choices || name === "lastSchoolYear" ? student?.[name] ?? "" : normalizeStudentFormField(name, student?.[name] ?? (name === "studentNumber" ? defaults?.studentNumber : undefined) ?? ""),
  ])));
  return fields.map(({ name, label, required: requiredOnAdd, type, choices, placeholder }) => {
    const required = !readOnly && (requirements?.has(name) ?? requiredOnAdd);
    const selectChoices = name === "lastSchoolYear"
      ? generateSchoolYears({ selectedValue: student?.lastSchoolYear })
      : choices;
    const selectPlaceholder = name === "lastSchoolYear" ? "Select school year" : placeholder;
    const emailChanged = name === "email" && student && (required || normalizeEmail(values[name])) && normalizeEmail(values[name]) !== normalizeEmail(student.email);
    const emailHintId = emailChanged ? `student-email-change-${student.applicationId}` : undefined;
    const schoolTypeHintId = !readOnly && !required && name === "lastSchoolType" ? `student-school-type-${student?.applicationId}` : undefined;
    return (
      <AdmissionField
        key={name}
        label={label}
        name={name}
        error={errors?.[name]}
        required={required}
        className={!student && (name === "birthDate" || name === "gender") ? "md:col-span-2" : undefined}
      >
        {selectChoices && !readOnly ? (
          <AdmissionSelect name={name} value={values[name]} onChange={(event) => setValues((current) => ({ ...current, [name]: event.target.value }))} required={required} {...errorAttributes(name, errors, schoolTypeHintId)}>
            <option value="" disabled={Boolean(student) && required}>{selectPlaceholder}</option>
            {selectChoices.map((choice) => <option key={choice} value={choice}>{choice}</option>)}
          </AdmissionSelect>
        ) : (
          <><Input name={name} type={type} value={values[name] ?? ""} readOnly={readOnly} required={required}
            {...errorAttributes(name, errors, emailHintId)} inputMode={name === "phone" || name === "guardianContactNumber" ? "tel" : undefined}
            onChange={(event) => setValues((current) => ({ ...current, [name]: event.target.value }))}
            onBlur={(event) => {
              const value = normalizeStudentFormField(name, event.currentTarget.value);
              setValues((current) => ({ ...current, [name]: value }));
            }}
            autoCapitalize={isCapitalizedStudentField(name) ? "words" : "none"}
            spellCheck={type === "email" ? false : undefined}
          />
          {emailChanged ? <p id={emailHintId} className="text-xs leading-5 text-muted-foreground">
            If the student has a portal account, its sign-in email will also change and the new address must be verified before portal access.
          </p> : null}</>
        )}
        {schoolTypeHintId ? <p id={schoolTypeHintId} className="text-xs leading-5 text-muted-foreground">An unspecified school type uses the saved type, or Other for a new school.</p> : null}
      </AdmissionField>
    );
  });
}

function LastSchoolSearch({ schools, value, onChange, error, fieldError, resetLabel = "Keep current school details" }: {
  schools: AdmissionLastSchool[];
  value: string;
  onChange: (value: string) => void;
  error?: string;
  fieldError?: string;
  resetLabel?: string;
}) {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [activeValue, setActiveValue] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const activeOptionRef = useRef<HTMLButtonElement>(null);
  const inputId = useId();
  const listId = `${inputId}-schools`;
  const selectedSchool = schools.find((school) => school.id === value);
  const query = search.normalize("NFC").trim().toLocaleLowerCase();
  const matches = schools.filter((school) => !query || [school.schoolName, school.shortName, school.formattedAddress]
    .some((text) => text?.normalize("NFC").toLocaleLowerCase().includes(query)));
  const resetValue = "current";
  const optionValues = error ? [] : [...matches.map((school) => school.id), ...(value ? [resetValue] : [])];
  const activeOption = activeValue && optionValues.includes(activeValue) ? activeValue : null;
  const expanded = open && !error;

  useEffect(() => { activeOptionRef.current?.scrollIntoView({ block: "nearest" }); }, [activeOption]);

  function closeMenu() {
    setOpen(false);
    setSearch("");
    setActiveValue(null);
  }

  function selectSchool(id: string) {
    if (!optionValues.includes(id)) return;
    onChange(id === resetValue ? "" : id);
    inputRef.current?.focus();
    closeMenu();
  }

  return (
    <div className="min-w-0 space-y-2" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) closeMenu(); }}>
      <input type="hidden" name="lastSchoolRecordId" value={value} />
      <label htmlFor={inputId} className="block text-sm font-medium">Find a saved school</label>
      <div className="relative min-w-0">
        <Input ref={inputRef} id={inputId} type="search" role="combobox" value={expanded ? search : selectedSchool?.schoolName ?? ""}
          disabled={Boolean(error)} autoComplete="off" placeholder="Search school name or location"
          aria-autocomplete="list" aria-haspopup="listbox" aria-expanded={Boolean(expanded)}
          aria-controls={expanded ? listId : undefined} aria-activedescendant={expanded && activeOption ? `${listId}-${activeOption}` : undefined}
          aria-invalid={Boolean(fieldError)} aria-describedby={error || fieldError ? `${inputId}-error` : undefined}
          onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
          onChange={(event) => { setSearch(event.target.value); setActiveValue(null); setOpen(true); }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              setOpen(true);
              if (!optionValues.length) { setActiveValue(null); return; }
              const index = expanded && activeOption ? optionValues.indexOf(activeOption) : -1;
              const next = event.key === "ArrowDown" ? (index + 1) % optionValues.length : index <= 0 ? optionValues.length - 1 : index - 1;
              setActiveValue(optionValues[next]);
            } else if (event.key === "Enter") {
              event.preventDefault();
              const id = activeOption ?? matches[0]?.id;
              if (expanded && id) selectSchool(id);
              else setOpen(true);
            } else if (event.key === "Escape" && expanded) {
              event.preventDefault();
              event.stopPropagation();
              closeMenu();
            }
          }} />
        {expanded && <div id={listId} role="listbox" aria-label="Saved schools" className="absolute inset-x-0 top-full z-30 mt-1 max-h-64 overflow-y-auto overscroll-contain rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg">
          {matches.length ? matches.map((school) => <button type="button" key={school.id} id={`${listId}-${school.id}`} role="option" tabIndex={-1}
            ref={activeOption === school.id ? activeOptionRef : undefined} aria-selected={value === school.id}
            onMouseDown={(event) => event.preventDefault()} onMouseEnter={() => setActiveValue(school.id)} onClick={() => selectSchool(school.id)}
            className={`flex min-h-12 w-full min-w-0 flex-col gap-1 rounded-md px-3 py-2 text-left text-sm hover:bg-accent ${activeOption === school.id ? "bg-accent" : ""}`}>
            <span className="break-words font-medium">{school.schoolName}</span>
            <span className="break-words text-xs text-muted-foreground">{school.formattedAddress}</span>
          </button>) : <p role="status" className="px-3 py-3 text-sm text-muted-foreground">{query ? "No verified schools match your search." : "No verified schools are available yet."}</p>}
          {value && <button type="button" id={`${listId}-${resetValue}`} role="option" aria-selected={false} tabIndex={-1}
            ref={activeOption === resetValue ? activeOptionRef : undefined} onMouseDown={(event) => event.preventDefault()}
            onMouseEnter={() => setActiveValue(resetValue)} onClick={() => selectSchool(resetValue)}
            className={`mt-1 min-h-11 w-full rounded-md border-t border-border px-3 py-2 text-left text-sm font-medium hover:bg-accent ${activeOption === resetValue ? "bg-accent" : ""}`}>{resetLabel}</button>}
        </div>}
      </div>
      {(error || fieldError) && <p id={`${inputId}-error`} role="status" className="text-sm text-destructive">{fieldError || "Saved schools are unavailable. Reload the page to try again."}</p>}
    </div>
  );
}

function VerifiedSchoolMark() {
  return <span role="status" className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"><BadgeCheck aria-hidden="true" className="size-3.5" />Verified school</span>;
}

export function AddAdmittedStudentModal({ options, lastSchools = [], lastSchoolsError, defaults, openInitially = false, spreadsheetContext, trigger, onOpen, optionsError }: {
  options: AdmissionOptions | null;
  lastSchools?: AdmissionLastSchool[];
  lastSchoolsError?: string;
  defaults?: AdmittedStudentDefaults;
  openInitially?: boolean;
  spreadsheetContext?: SpreadsheetAdmissionContext;
  trigger?: ReactElement;
  onOpen?: () => void;
  optionsError?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(openInitially);
  const [historical, setHistorical] = useState(false);
  const enroll = historical && spreadsheetContext?.sheetRow && spreadsheetContext.classVersion;
  const [photoValid, setPhotoValid] = useState(true);
  const [lastSchoolId, setLastSchoolId] = useState("");
  const formRef = usePreservedFormDraft();
  const [state, formAction, pending] = useActionState(
    async (previous: AddAdmittedStudentState, formData: FormData) => {
      const next = await addAdmittedStudentAction(previous, formData);
      if (next.success) {
        setOpen(false);
        setLastSchoolId("");
        if (spreadsheetContext) {
          if (openInitially) router.push(`/portal/classes/${spreadsheetContext.classId}?tab=cross-match`);
          router.refresh();
        }
      }
      return next;
    },
    initialState
  );

  useActionToast(state);

  return (
    <AdmissionModal
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (nextOpen) {
          setHistorical(false);
          setPhotoValid(true);
          setLastSchoolId("");
          onOpen?.();
        }
      }}
      trigger={trigger ?? <Button type="button"><Plus />Add Student</Button>}
      title={spreadsheetContext ? "Admit spreadsheet student" : "Add Admitted Student"}
      description="Enter the student details to add them to admissions."
    >
      {open && (options ? <form ref={formRef} action={formAction} className="space-y-4 overflow-y-auto p-5">
        {spreadsheetContext && <div className="space-y-2 rounded-lg border border-violet-200 bg-violet-50/60 p-4 text-sm text-violet-950">
          <p className="wrap-anywhere font-medium">{spreadsheetContext.classCode}{spreadsheetContext.studentName ? ` · ${spreadsheetContext.studentName}` : ""}</p>
          <p className="leading-6">Names are not split automatically. {enroll ? "Confirm the name and number before enrolling this student." : "Complete the student’s details, then select Enroll in cross-match after saving."}</p>
        </div>}
        <fieldset disabled={pending} className="min-w-0 space-y-4">
          <legend className="sr-only">New student details</legend>
          <RecordTypeFields historical={historical} onChange={setHistorical} />
          {enroll && <>
            <input type="hidden" name="classId" value={spreadsheetContext.classId} />
            <input type="hidden" name="sheetRow" value={spreadsheetContext.sheetRow} />
            <input type="hidden" name="classVersion" value={spreadsheetContext.classVersion} />
          </>}
          <AdmissionProgramFields options={options} defaults={defaults} historical={historical} />
          <div className="grid gap-4 md:grid-cols-2">
            <StudentFields fields={historical ? historicalFields : personalFields.filter((field) => addFieldNames.has(field.name))} defaults={defaults} />
          </div>
          <details className="rounded-lg border p-3" open={state.fieldErrors?.image ? true : undefined}>
            <summary className="cursor-pointer text-sm font-medium">Profile photo (optional)</summary>
            <ProfileImageField disabled={pending} error={state.fieldErrors?.image} onValidityChange={setPhotoValid} />
          </details>
          <section className="min-w-0 space-y-3 rounded-lg border border-border bg-muted/30 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Last School Attended</h3>
              {lastSchools.some((school) => school.id === lastSchoolId) && <VerifiedSchoolMark />}
            </div>
            <p className="text-sm text-muted-foreground">Optionally search and select a verified school for this admission.</p>
            <LastSchoolSearch schools={lastSchools} value={lastSchoolId} onChange={setLastSchoolId} error={lastSchoolsError} resetLabel="Do not link a school" />
          </section>
        </fieldset>
        <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button type="submit" name="intent" value="save" variant={enroll ? "outline" : "default"} disabled={pending || !photoValid}>
            {pending ? "Saving..." : enroll ? "Save only" : historical ? "Save record" : "Add to Admit"}
          </Button>
          {enroll && <Button type="submit" name="intent" value="saveAndEnroll" disabled={pending || !photoValid}>Save and enroll</Button>}
        </div>
      </form> : optionsError ? (
        <div className="flex flex-wrap items-center justify-between gap-3 p-5">
          <p role="alert" className="text-sm text-red-800">Could not load the admission options.</p>
          <Button type="button" variant="outline" size="sm" onClick={onOpen}>Try again</Button>
        </div>
      ) : <p role="status" className="p-5 text-sm text-muted-foreground">Loading admission options…</p>)}
    </AdmissionModal>
  );
}

const schoolHistoryFields = new Set(["lastSchoolYear", "lastSchoolYearLevel", "lastSchoolGraduationDate"]);
const schoolInstitutionFields = detailSections.find(({ id }) => id === "school")!.fields
  .filter(({ name }) => !schoolHistoryFields.has(name)).map(({ name }) => name);

const editorSections = [
  { id: "enrollment", title: "Enrollment", icon: BookOpen, fields: [] },
  ...detailSections,
];

function focusIssue(root: HTMLElement | null) {
  const control = root?.querySelector<HTMLElement>('[aria-invalid="true"]:not(:disabled)');
  control?.focus({ preventScroll: true });
  control?.scrollIntoView({ block: "center" });
}

export function EditAdmittedStudentForm({ student, options, returnTo = "/portal/admission", action = editAdmittedStudentAction, allowIncomplete = false, allowApproval = false, currentSchoolVerified = false, lastSchools = [], lastSchoolsError }: {
  student: AdmittedStudentEditRecord;
  options: AdmittedStudentEditOptions;
  returnTo?: "/portal/admission" | "/portal/students";
  action?: typeof editAdmittedStudentAction;
  allowIncomplete?: boolean;
  allowApproval?: boolean;
  currentSchoolVerified?: boolean;
  lastSchools?: AdmissionLastSchool[];
  lastSchoolsError?: string;
}) {
  const [status, setStatus] = useState<string>(student.studentStatus);
  const historical = !allowIncomplete && status !== "Active";
  const requirements = studentEditRequirements(allowIncomplete ? "admission" : historical ? "historical" : "active", student);
  const [photo, setPhoto] = useState<StudentPhotoChange>(null);
  const [errors, setErrors] = useState<StudentEditErrors>({});
  const editor = useRef<HTMLFieldSetElement>(null);
  const [state, formAction, pending] = useActionState(
    async (previous: EditAdmittedStudentState, data: FormData): Promise<EditAdmittedStudentState> => {
      // The modal unmounts on close. Submit only the selection applied to the student header.
      if (photo === "remove") data.set("removeImage", "true");
      else if (photo) data.set("image", photo);
      const issues = validateStudentEdit(readStudentEditFields(data), requirements);
      const result = Object.keys(issues).length
        ? { success: false, message: "", fieldErrors: issues }
        : await action(previous, data);
      setErrors(result.fieldErrors ?? {});
      return result;
    },
    initialState,
  );
  const formRef = usePortalFormFeedback(state.fieldErrors && !state.success ? initialState : state, { returnTo });
  const busy = pending || state.success;
  const issueCount = Object.keys(errors).length;
  const [replacementSchoolId, setReplacementSchoolId] = useState("");
  const [schoolEdits, setSchoolEdits] = useState<Record<string, string>>({});
  const replacementSchool = lastSchools.find((school) => school.id === replacementSchoolId);
  const schoolVerified = Boolean(replacementSchool) || (currentSchoolVerified && schoolInstitutionFields.every((name) =>
    normalizeStudentFormField(name, schoolEdits[name] ?? student[name]) === normalizeStudentFormField(name, student[name])));
  const showApproval = allowApproval && allowIncomplete;

  useEffect(() => {
    if (state.fieldErrors && !pending) focusIssue(editor.current);
  }, [state, pending]);

  function chooseSchool(id: string) {
    setReplacementSchoolId(id);
    setSchoolEdits({});
    setErrors((previous) => {
      const next = { ...previous };
      delete next.lastSchoolRecordId;
      for (const name of schoolInstitutionFields) delete next[name];
      return next;
    });
  }

  function updateField(event: React.SyntheticEvent<HTMLFormElement>) {
    if (!(event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement)) return;
    if (event.target.form !== event.currentTarget) return;
    const { name, value } = event.target;
    if (schoolInstitutionFields.includes(name as StudentField["name"])) {
      setSchoolEdits((current) => ({ ...current, [name]: value }));
    }
    if (!issueCount || !name) return;
    const form = event.currentTarget;
    // Recheck dependent selects after React has applied the new program or status.
    queueMicrotask(() => {
      const data = new FormData(form);
      const mode = allowIncomplete ? "admission" : data.get("studentStatus") === "Active" ? "active" : "historical";
      const next = validateStudentEdit(readStudentEditFields(data), studentEditRequirements(mode, student));
      // Keep server-only errors (for example a duplicate email) until that field changes.
      if (state.message && state.fieldErrors) {
        for (const key of Object.keys(errors) as (keyof StudentEditErrors)[]) {
          if (key === name || (name === "programId" && key === "academicLevel")) continue;
          if (state.fieldErrors[key]) next[key] ??= state.fieldErrors[key];
        }
      }
      setErrors(next);
    });
  }

  function goToSection(id: string) {
    const section = document.getElementById(`edit-${id}`);
    if (section?.querySelector('[aria-invalid="true"]')) focusIssue(section);
    else section?.scrollIntoView({ block: "start" });
  }

  const sections = editorSections.map((section) => {
    const names: (keyof StudentEditErrors)[] = section.id === "enrollment"
      ? ["studentStatus", "applicantType", "branchId", "programId", "academicLevel"]
      : section.fields.map(({ name }) => name);
    if (section.id === "school") names.push("lastSchoolRecordId");
    return { ...section, issues: names.filter((name) => errors[name]).length };
  });

  return (
    <form ref={formRef} action={formAction} onChange={updateField} noValidate aria-busy={pending}
      className="@container mx-auto w-full max-w-7xl">
      <input name="studentId" type="hidden" value={student.studentId} />
      <input name="applicationId" type="hidden" value={student.applicationId} />
      <fieldset ref={editor} disabled={busy} className="min-w-0 space-y-4">
        <legend className="sr-only">Student admission details</legend>
        <StudentPhotoEditor imageUrl={student.userImage} studentNumber={student.studentNumber}
          name={`${student.lastName}, ${[student.firstName, student.middleName, student.suffix].filter(Boolean).join(" ")}`}
          disabled={busy} error={errors.image} value={photo} onChange={(change) => {
            setPhoto(change);
            setErrors((current) => {
              const next = { ...current };
              delete next.image;
              return next;
            });
          }} />

        <div className="grid min-w-0 items-start gap-4 @[51rem]:grid-cols-[13.5rem_minmax(0,1fr)] @[66rem]:gap-5">
          <div className="min-w-0 space-y-3 @[51rem]:sticky @[51rem]:top-28">
            <AdmissionSelect aria-label="Jump to section" className="h-10 rounded-xl shadow-xs @[51rem]:hidden"
              value="" onChange={(event) => goToSection(event.target.value)}>
              <option value="" disabled>Jump to section</option>
              {sections.map(({ id, title, issues }) => (
                <option key={id} value={id}>{title}{issues > 0 ? ` (${issues} to check)` : ""}</option>
              ))}
            </AdmissionSelect>
            <nav aria-label="Student form sections" className="hidden flex-col gap-1 rounded-2xl border bg-card p-2 shadow-xs @[51rem]:flex">
              {sections.map(({ id, title, icon: Icon, issues }) => (
                <button type="button" key={id} onClick={() => goToSection(id)}
                  className={cn("flex shrink-0 items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-left text-sm font-medium hover:bg-violet-50 hover:text-violet-800",
                  issues ? "bg-red-50 text-red-800" : "text-slate-600")}>
                  <Icon aria-hidden="true" className="size-4 shrink-0" />
                  {title}
                  {issues > 0 && <span className="ml-auto rounded-md bg-red-100 px-1.5 text-xs text-red-800">{issues}<span className="sr-only"> errors</span></span>}
                </button>
              ))}
            </nav>
            <div className="space-y-2 px-2 text-xs leading-5 text-slate-600">
              {requirements.size > 0 && <p><span className="font-bold text-red-600">*</span> Required to save</p>}
              {allowIncomplete && <p>You can save a partial application. Blank first and last names, email, birth date and enrollment choices keep their saved values.</p>}
              {issueCount > 0 && (
                <button type="button" className="flex items-center gap-2 text-left font-medium text-red-700 underline-offset-4 hover:underline"
                  onClick={() => focusIssue(editor.current)}>
                  <AlertCircle aria-hidden="true" className="size-4 shrink-0" />
                  Go to first issue
                </button>
              )}
            </div>
          </div>

          <div className="min-w-0 space-y-4">
            {sections.map(({ id, title, icon: Icon, fields, issues }) => (
              <section key={id} id={`edit-${id}`} aria-labelledby={`heading-${id}`}
                className={cn("@container/section min-w-0 scroll-mt-28 rounded-2xl border bg-card shadow-xs",
                  issues ? "border-red-200" : "border-slate-200")}>
                <div className="flex flex-wrap items-center gap-2.5 border-b border-slate-100 px-4 py-3 @xl/section:px-5">
                  <span className="grid size-8 place-items-center rounded-lg bg-violet-50 text-violet-700">
                    <Icon aria-hidden="true" className="size-[17px]" />
                  </span>
                  <h2 id={`heading-${id}`} className="font-semibold tracking-tight">{title}</h2>
                  {id === "school" && schoolVerified && <VerifiedSchoolMark />}
                  {issues > 0 && <button type="button" onClick={(event) => focusIssue(event.currentTarget.closest("section"))}
                    className="ml-auto rounded-full bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100">
                    {issues} {issues === 1 ? "issue" : "issues"}
                  </button>}
                </div>

                <div className="min-w-0 space-y-4 p-4 @xl/section:p-5 [&_input]:h-10 [&_input]:rounded-lg [&_input:read-only]:bg-slate-50 [&_select]:h-10 [&_select]:rounded-lg [&_select]:shadow-xs [&_[aria-invalid=true]]:border-red-500 [&_[aria-invalid=true]]:bg-red-50/60">
                  {id === "enrollment" ? (
                    <>
                      {!allowIncomplete && (
                        <div className="grid items-center gap-3 border-b border-slate-100 pb-4 @[32rem]/section:grid-cols-[1fr_1.5fr]">
                          <input name="previousStatus" type="hidden" value={student.studentStatus} />
                          <AdmissionField name="studentStatus" label="Student status" required error={errors.studentStatus}>
                            <AdmissionSelect name="studentStatus" required {...errorAttributes("studentStatus", errors)}
                              value={status} onChange={(event) => setStatus(event.target.value)}>
                              {studentStatuses.map((value) => <option key={value}>{value}</option>)}
                            </AdmissionSelect>
                          </AdmissionField>
                          <p className={cn("text-xs leading-5", historical ? "text-amber-800" : "text-muted-foreground")}>
                            {historical ? "Saving keeps class history, disables portal access and ends active sessions."
                              : "Active students need a complete profile. Portal access requires a verified account."}
                          </p>
                        </div>
                      )}
                      <AdmissionProgramFields options={options} student={student} errors={errors}
                        requiredFields={!allowIncomplete} requirements={requirements} />
                    </>
                  ) : id === "school" ? (
                    <>
                      <div className="space-y-2 rounded-xl border border-violet-100 bg-violet-50/40 p-3">
                        <LastSchoolSearch schools={lastSchools} value={replacementSchoolId} onChange={chooseSchool}
                          error={lastSchoolsError} fieldError={errors.lastSchoolRecordId} />
                        <p className="text-xs leading-5 text-muted-foreground">
                          {replacementSchool ? "School details come from the verified record. Attendance dates and year level remain editable."
                            : "Select a verified school to replace the school linked to this admission."}
                        </p>
                      </div>
                      <div className="grid gap-4 @[32rem]/section:grid-cols-2 @[48rem]/section:grid-cols-3">
                        <StudentFields key={replacementSchoolId || "current-school"}
                          fields={fields.filter(({ name }) => !schoolHistoryFields.has(name))}
                          student={replacementSchool ? { ...student, ...lastSchoolFieldsFromRecord(replacementSchool) } : student}
                          readOnly={Boolean(replacementSchool)} requirements={requirements} errors={errors} />
                      </div>
                      <div className="grid gap-4 border-t border-slate-100 pt-4 @[32rem]/section:grid-cols-2 @[48rem]/section:grid-cols-3">
                        <StudentFields fields={fields.filter(({ name }) => schoolHistoryFields.has(name))}
                          student={student} requirements={requirements} errors={errors} />
                      </div>
                    </>
                  ) : (
                    <div className="grid gap-4 @[32rem]/section:grid-cols-2 @[48rem]/section:grid-cols-3">
                      <StudentFields fields={fields} student={student} requirements={requirements} errors={errors} />
                    </div>
                  )}
                </div>
              </section>
            ))}
          </div>
        </div>

        <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-2 border-t bg-background/95 py-3 backdrop-blur-sm">
          {issueCount > 0 && <div role="alert" className="mr-auto text-sm font-medium text-red-700 max-sm:w-full">
            <button type="button" onClick={() => focusIssue(editor.current)} className="flex items-center gap-1.5 hover:underline">
              <AlertCircle className="size-4" aria-hidden="true" />
              {issueCount} {issueCount === 1 ? "field needs" : "fields need"} attention
            </button>
          </div>}
          <Button asChild variant="ghost" className="max-sm:hidden"><Link href={returnTo}>Cancel</Link></Button>
          <Button type="submit" name="intent" value="save" variant={showApproval ? "outline" : "default"}
            className={cn("rounded-lg", !showApproval && "bg-violet-700 text-white hover:bg-violet-800", showApproval && "max-sm:flex-1")}
            disabled={busy}>
            <Save aria-hidden="true" />{pending ? "Saving…" : <span>Save<span className="max-sm:sr-only"> changes</span></span>}
          </Button>
          {showApproval && <Button type="submit" name="intent" value="saveAndApprove"
            className="rounded-lg bg-violet-700 text-white hover:bg-violet-800 max-sm:flex-1" disabled={busy}>
            <BadgeCheck aria-hidden="true" />{pending ? "Saving…" : "Save and approve"}
          </Button>}
        </div>
      </fieldset>
    </form>
  );
}

function BulkAdmitPreview({ rows }: NonNullable<BulkAdmitStudentsState["preview"]>) {
  return (
    <section aria-label="Verified students" className="space-y-3">
      <p role="status" className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2.5 text-sm text-emerald-900">
        <BadgeCheck className="size-5 shrink-0" aria-hidden="true" />
        {rows.length} {rows.length === 1 ? "student" : "students"} verified. Review the details below before saving.
      </p>
      <div className="max-h-[36dvh] overflow-auto rounded-lg border">
        <table className="w-full text-left text-sm whitespace-nowrap">
          <caption className="sr-only">Student records ready to save</caption>
          <thead className="sticky top-0 bg-muted text-xs text-muted-foreground">
            <tr>
              {["Row", "Student number", "Last name", "First name", "Middle name", "Suffix", "Status", "Email address", "Birth date", "Gender"].map((label) =>
                <th key={label} scope="col" className="px-3 py-2.5 font-medium">{label}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((row) => (
              <tr key={row.rowNumber} className="hover:bg-muted/40 [&>td]:px-3 [&>td]:py-2.5">
                <td className="text-muted-foreground">{row.rowNumber}</td>
                <td className="font-medium tabular-nums">{row.studentNumber}</td>
                <td>{row.lastName}</td><td>{row.firstName}</td><td>{row.middleName || "—"}</td><td>{row.suffix || "—"}</td>
                <td>{row.studentStatus}</td><td>{row.email || "—"}</td>
                <td>{row.birthDate ? formatDate(row.birthDate) : "—"}</td><td>{row.gender || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function BulkAdmitStudentsModal({ options }: { options: AdmissionOptions }) {
  const [open, setOpen] = useState(false);
  const [fileName, setFileName] = useState("");
  const [historical, setHistorical] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<BulkAdmitStudentsState>(initialState);
  const [pending, setPending] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);
  const preview = state.preview;
  useActionToast(state.success ? state : initialState);
  useEffect(() => {
    if (state.preview || state.message) resultRef.current?.scrollIntoView({ block: "nearest" });
  }, [state]);

  function changeOpen(value: boolean) {
    if (pending) return;
    setState(initialState);
    setFileName("");
    setHistorical(false);
    setOpen(value);
  }

  async function submit(form: HTMLFormElement) {
    if (pending) return;
    const data = new FormData(form);
    data.set("intent", preview ? "save" : "verify");
    if (preview) data.set("verification", preview.verification);
    setPending(true);
    try {
      const result = await bulkAdmitStudentsAction(data);
      setState(result);
      if (result.success) setOpen(false);
    } catch {
      setState({ success: false, message: preview
        ? "Could not confirm the save. Check Admissions and verify the file again."
        : "Could not verify the spreadsheet. Please try again." });
    } finally {
      setPending(false);
    }
  }

  return (
    <AdmissionModal
      open={open}
      onOpenChange={changeOpen}
      wide={Boolean(preview)}
      trigger={<Button type="button" variant="outline"><FileSpreadsheet />Bulk Admit</Button>}
      title="Bulk Admit Students"
      description={preview ? "Changing the file or admission details requires another verification." : "Verify your spreadsheet first. Students are added only when you save."}
    >
      <form className="flex min-h-0 flex-col overflow-hidden" aria-busy={pending}
        onSubmit={(event) => { event.preventDefault(); void submit(event.currentTarget); }}
        onChange={() => setState(initialState)}>
        <div className="min-h-0 overflow-y-auto">
          <fieldset disabled={pending} className="min-w-0 space-y-4 p-5">
            <RecordTypeFields historical={historical} onChange={setHistorical} bulk />
            <AdmissionProgramFields options={options} historical={historical} />
            {!preview && <details className="space-y-3 rounded-lg border border-border bg-muted/30 p-4 text-sm">
              <summary className="cursor-pointer font-semibold text-foreground">Spreadsheet instructions and example</summary>
              <ol className="list-decimal space-y-2 pl-5 text-muted-foreground">
                <li>Select the admission details above. These apply to every student in the file.</li>
                <li>Use these {historical ? "three" : "five"} required headers in the first row of the first worksheet. Add one student per row.</li>
              </ol>
              <div className="overflow-x-auto rounded-md border border-border bg-background">
                <table className="w-full min-w-[38rem] text-left text-xs">
                  <caption className="sr-only">Required spreadsheet columns and example student</caption>
                  <thead className="border-b border-border bg-muted/50 text-foreground">
                    <tr>
                      <th scope="col" className="whitespace-nowrap px-3 py-2 font-medium">Student Number</th>
                      {!historical && <th scope="col" className="whitespace-nowrap px-3 py-2 font-medium">Email Address</th>}
                      <th scope="col" className="whitespace-nowrap px-3 py-2 font-medium">First Name</th>
                      <th scope="col" className="whitespace-nowrap px-3 py-2 font-medium">Last Name</th>
                      {!historical && <th scope="col" className="whitespace-nowrap px-3 py-2 font-medium">Birth Date</th>}
                    </tr>
                  </thead>
                  <tbody className="text-muted-foreground">
                    <tr>
                      <td className="whitespace-nowrap px-3 py-2">000123</td>
                      {!historical && <td className="whitespace-nowrap px-3 py-2">student@example.com</td>}
                      <td className="whitespace-nowrap px-3 py-2">Maria</td>
                      <td className="whitespace-nowrap px-3 py-2">Santos</td>
                      {!historical && <td className="whitespace-nowrap px-3 py-2">2008-05-21</td>}
                    </tr>
                  </tbody>
                </table>
              </div>
              <ul className="list-disc space-y-2 pl-5 text-muted-foreground">
                <li>Format Student Number cells as Text to keep leading zeros.</li>
                {historical && <li>To override the default for a row, add a Student Status column and enter {historicalStatuses.join(", ")}. Email Address and Birth Date are optional.</li>}
                <li>Use YYYY-MM-DD for birth dates or Excel date cells. Optional columns include Middle Name, Suffix and Gender (Male or Female).</li>
                <li>Use a unique student number and, if provided, a unique email address. This import only adds new students.</li>
              </ul>
              <p className="text-xs text-muted-foreground">If any row has an error, no students are imported. Correct the reported errors and upload the file again.</p>
            </details>}
            <label
              className="flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-border bg-muted/30 px-4 py-3 transition hover:bg-muted/50 focus-within:ring-2 focus-within:ring-ring"
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                if (pending) return;
                const file = event.dataTransfer.files.item(0);
                if (fileInputRef.current && file) {
                  const transfer = new DataTransfer();
                  transfer.items.add(file);
                  fileInputRef.current.files = transfer.files;
                  setState(initialState);
                  setFileName(file.name);
                }
              }}
            >
              <UploadCloud className="size-6 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="min-w-0 text-sm font-medium wrap-anywhere">
                {fileName || "Drop a spreadsheet here or click to upload"}
                <span className="mt-1 block text-xs font-normal text-muted-foreground">
                  {fileName ? "Click to replace the file" : ".xlsx, .xls, or .csv · Up to 5 MB · Up to 999 students"}
                </span>
              </span>
              <input
                ref={fileInputRef}
                name="studentsFile"
                type="file"
                accept=".xlsx,.xls,.csv"
                required
                className="sr-only"
                onChange={(event) => setFileName(event.currentTarget.files?.item(0)?.name ?? "")}
              />
            </label>
            {preview && <div ref={resultRef}><BulkAdmitPreview {...preview} /></div>}
            {!state.success && state.message && (
              <div ref={resultRef} role="alert" className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">
                <p className="font-medium">{state.message}</p>
                {state.errors && <ul className="max-h-44 list-disc space-y-1 overflow-y-auto pl-5">
                  {state.errors.map((error) => <li key={error}>{error}</li>)}
                </ul>}
              </div>
            )}
          </fieldset>
        </div>
        <div className="flex shrink-0 justify-end gap-2 border-t border-border p-4">
          <Button type="button" variant="outline" disabled={pending} onClick={() => changeOpen(false)}>Cancel</Button>
          <Button type="submit" disabled={pending || !fileName}>
            {preview ? (pending ? "Saving…" : "Save students") : (pending ? "Verifying…" : "Verify")}
          </Button>
        </div>
      </form>
    </AdmissionModal>
  );
}

