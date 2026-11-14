"use client";

import Link from "next/link";
import {
  useActionState,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
} from "react";
import { Check, ChevronDown, Plus, Save, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePortalFormFeedback } from "@/components/portal/toasts";
import type { ClassFormState, ClassFormValues } from "@/lib/classes/validation";
import { generateSchoolYears } from "@/lib/utils";
import { filterTableRows } from "@/lib/table";
import { createClassAction, updateClassAction } from "./actions";
import { ClassRosterImportDialog } from "./class-roster-import-dialog";
import {
  ClassStudentPicker,
  type ClassStudentOption,
} from "./class-student-picker";
import {
  academicLevelOptions,
  isAcademicLevelAllowedForProgram,
} from "@/lib/academic-levels";
import {
  classStatusOptions,
  getClassStatusOption,
} from "@/lib/classes/presentation";

type ClassFormProps = {
  teachers: Array<{
    id: string;
    email: string;
    name?: string;
    accountStatus?: string;
  }>;
  branches: Array<{ id: string; title: string }>;
  programs: Array<{
    id: string;
    code: string;
    label: string;
    programType: string;
    schemeId: string | null;
    branchIds: string[];
    subjectIds: string[];
  }>;
  schemes: Array<{
    id: string;
    name: string;
    terms: { id: string; name: string }[];
  }>;
  subjects: Array<{ id: string; name: string; code: string | null }>;
  students?: ClassStudentOption[];
  existingTerm?: { id: string; name: string };
} & (
  | { mode: "create" }
  | {
      mode: "edit";
      classId: string;
      classCode?: string;
      values: ClassFormValues;
    }
);

type ClassField = {
  name: Exclude<
    keyof ClassFormValues,
    | "teacherId"
    | "studentIds"
    | "branchId"
    | "programId"
    | "subjectId"
    | "status"
  >;
  label: string;
  placeholder?: string;
  help?: string;
  maxLength: number;
};

const initialState: ClassFormState = { success: false, message: "" };
const emptyValues: ClassFormValues = {
  teacherId: "",
  branchId: "",
  programId: "",
  subjectId: "",
  schoolYear: "",
  term: "",
  sectionName: "",
  yearLevel: "",
  status: "ongoing",
  studentIds: [],
};
const fields: ClassField[] = [
  {
    name: "schoolYear",
    label: "School year",
    placeholder: "Select school year",
    maxLength: 20,
    help: "Select the school year for this class.",
  },
  { name: "term", label: "Term", placeholder: "Select term", maxLength: 20 },
  {
    name: "sectionName",
    label: "Section name",
    placeholder: "BSIT 1-A",
    maxLength: 150,
  },
  {
    name: "yearLevel",
    label: "Year level",
    placeholder: "Select year level",
    maxLength: 100,
  },
];

function SubjectSearch({
  subjects,
  value,
  disabled,
  placeholder,
  error,
  onChange,
}: {
  subjects: ClassFormProps["subjects"];
  value: string;
  disabled: boolean;
  placeholder: string;
  error?: string;
  onChange: (id: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const selected = subjects.find((subject) => subject.id === value);
  const matches = filterTableRows(
    subjects,
    query,
    (subject) => `${subject.code ?? ""} ${subject.name}`,
  );
  const open = expanded && !disabled;
  const currentIndex = Math.min(activeIndex, matches.length - 1);
  const listId = "class-subjectId-options";
  const label = selected
    ? [selected.code, selected.name].filter(Boolean).join(" — ")
    : "";

  function closeMenu() {
    setExpanded(false);
    setQuery("");
    setActiveIndex(-1);
  }

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !rootRef.current?.contains(event.target)
      ) {
        setExpanded(false);
        setQuery("");
        setActiveIndex(-1);
      }
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);

  useEffect(() => {
    if (open && currentIndex >= 0)
      listRef.current?.children
        .item(currentIndex)
        ?.scrollIntoView({ block: "nearest" });
  }, [open, currentIndex, query]);

  function selectSubject(subjectId: string) {
    if (disabled || !subjects.some((subject) => subject.id === subjectId))
      return;
    onChange(subjectId);
    closeMenu();
  }

  function keyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setExpanded(true);
      const lastIndex = matches.length - 1;
      setActiveIndex(
        !open
          ? event.key === "ArrowDown"
            ? 0
            : lastIndex
          : event.key === "ArrowDown"
            ? Math.min(currentIndex + 1, lastIndex)
            : currentIndex <= 0
              ? lastIndex
              : currentIndex - 1,
      );
    } else if (event.key === "Enter") {
      event.preventDefault();
      const subject = matches[Math.max(currentIndex, 0)];
      if (open && subject) selectSubject(subject.id);
      else setExpanded(true);
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      closeMenu();
    } else if (event.key === "Tab") {
      closeMenu();
    } else if (open && (event.key === "Home" || event.key === "End")) {
      event.preventDefault();
      setActiveIndex(event.key === "Home" ? 0 : matches.length - 1);
    }
  }

  return (
    <div
      ref={rootRef}
      className="relative min-w-0"
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          closeMenu();
      }}
    >
      <input type="hidden" name="subjectId" value={selected?.id ?? ""} />
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          ref={inputRef}
          id="class-subjectId"
          type="text"
          role="combobox"
          required
          disabled={disabled}
          value={open ? query : label}
          title={label || undefined}
          placeholder={placeholder}
          autoComplete="off"
          aria-autocomplete="list"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-activedescendant={
            open && currentIndex >= 0
              ? `${listId}-${matches[currentIndex].id}`
              : undefined
          }
          aria-invalid={Boolean(error)}
          aria-describedby={
            error ? "class-subjectId-error" : "class-subjectId-help"
          }
          className="pl-9 pr-9"
          onFocus={() => {
            setExpanded(true);
            setActiveIndex(
              subjects.findIndex((subject) => subject.id === value),
            );
          }}
          onClick={() => setExpanded(true)}
          onChange={(event) => {
            setQuery(event.target.value);
            setExpanded(true);
            setActiveIndex(0);
          }}
          onKeyDown={keyDown}
        />
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          aria-label="Show subject options"
          aria-expanded={open}
          className="absolute inset-y-0 right-0 flex w-9 items-center justify-center rounded-r-md text-muted-foreground disabled:opacity-50"
          onPointerDown={(event) => event.preventDefault()}
          onClick={() => {
            if (open) closeMenu();
            else {
              inputRef.current?.focus();
              setExpanded(true);
            }
          }}
        >
          <ChevronDown className="size-4" aria-hidden="true" />
        </button>
      </div>
      {open && (
        <div
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label="Subjects matching your search"
          className="absolute inset-x-0 top-full z-30 mt-1 max-h-64 overflow-y-auto overscroll-contain rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-lg"
        >
          {matches.map((subject, index) => (
            <button
              type="button"
              key={subject.id}
              id={`${listId}-${subject.id}`}
              role="option"
              tabIndex={-1}
              aria-selected={value === subject.id}
              className={`flex w-full min-w-0 items-center gap-3 rounded-sm px-3 py-2 text-left text-sm ${currentIndex === index ? "bg-accent text-accent-foreground" : "hover:bg-accent"}`}
              onPointerDown={(event) => event.preventDefault()}
              onPointerMove={() => setActiveIndex(index)}
              onClick={() => selectSubject(subject.id)}
            >
              <span className="min-w-0 flex-1 wrap-anywhere">
                <span className="block font-medium">{subject.name}</span>
                {subject.code && (
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {subject.code}
                  </span>
                )}
              </span>
              {value === subject.id && (
                <Check className="size-4 shrink-0" aria-hidden="true" />
              )}
            </button>
          ))}
          {!matches.length && (
            <p
              role="status"
              className="px-3 py-4 text-sm text-muted-foreground"
            >
              No assigned subjects match your search.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function ClassForm(props: ClassFormProps) {
  const creating = props.mode === "create";
  const [values, setValues] = useState<ClassFormValues>(() => {
    if (props.mode === "create") return emptyValues;
    const branchId = props.branches.some(
      (branch) => branch.id === props.values.branchId,
    )
      ? props.values.branchId
      : "";
    const program = props.programs.find(
      (program) =>
        program.id === props.values.programId &&
        program.branchIds.includes(branchId),
    );
    const subjectId =
      program?.subjectIds.includes(props.values.subjectId) &&
      props.subjects.some((subject) => subject.id === props.values.subjectId)
        ? props.values.subjectId
        : "";
    return {
      ...props.values,
      teacherId: props.teachers.some(
        (teacher) => teacher.id === props.values.teacherId,
      )
        ? props.values.teacherId
        : "",
      branchId,
      programId: program?.id ?? "",
      subjectId,
      term: props.values.term,
      status: getClassStatusOption(props.values.status)?.value ?? "ongoing",
      yearLevel:
        program &&
        isAcademicLevelAllowedForProgram(
          program.programType,
          props.values.yearLevel as Parameters<
            typeof isAcademicLevelAllowedForProgram
          >[1],
        )
          ? props.values.yearLevel
          : "",
    };
  });
  const [state, formAction, pending] = useActionState(
    creating ? createClassAction : updateClassAction,
    initialState,
  );
  const formRef = usePortalFormFeedback(state, { returnTo: "/portal/classes" });
  const errors = state.fieldErrors;
  const selectedStudents = values.studentIds ?? [];
  const availablePrograms = props.programs.filter((program) =>
    program.branchIds.includes(values.branchId),
  );
  const selectedProgram = availablePrograms.find(
    (program) => program.id === values.programId,
  );
  const schemeTerms =
    props.schemes.find((s) => s.id === selectedProgram?.schemeId)?.terms ?? [];
  const availableTerms =
    props.mode === "edit" &&
    props.values.programId === values.programId &&
    props.existingTerm &&
    !schemeTerms.some((t) => t.id === props.existingTerm!.id)
      ? [...schemeTerms, props.existingTerm]
      : schemeTerms;
  const availableSubjects = selectedProgram
    ? props.subjects.filter((subject) =>
        selectedProgram.subjectIds.includes(subject.id),
      )
    : [];
  const availableLevels = selectedProgram
    ? academicLevelOptions.filter((level) =>
        isAcademicLevelAllowedForProgram(
          selectedProgram.programType,
          level.value,
        ),
      )
    : [];

  function changeValue(
    event: ChangeEvent<HTMLInputElement | HTMLSelectElement>,
  ) {
    const { name, value } = event.target;
    setValues((current) => ({
      ...current,
      [name]: value,
      ...(name === "branchId"
        ? { programId: "", subjectId: "", yearLevel: "", term: "" }
        : name === "programId"
          ? { subjectId: "", yearLevel: "", term: "" }
          : {}),
    }));
  }

  return (
    <form
      ref={formRef}
      action={formAction}
      aria-busy={pending}
      className="grid w-full max-w-7xl items-start gap-6 lg:grid-cols-2"
    >
      {props.mode === "edit" && (
        <input type="hidden" name="classId" value={props.classId} />
      )}
      <fieldset
        disabled={pending || state.success}
        className="min-w-0 rounded-lg border border-border bg-card p-5 shadow-sm"
      >
        <legend className="px-2 text-base font-semibold">
          Class assignment
        </legend>
        <p className="mb-5 text-sm text-muted-foreground">
          Choose a branch, one of its programs, and an assigned subject. The
          teacher adds their Google Sheets link in My Classes.
        </p>
        {props.mode === "edit" && props.classCode && (
          <div className="mb-5 space-y-2">
            <label htmlFor="class-code" className="block text-sm font-medium">
              Class code
            </label>
            <Input
              id="class-code"
              value={props.classCode}
              readOnly
              className="font-mono"
            />
            <p className="text-xs text-muted-foreground">
              Use this reference code to identify the class.
            </p>
          </div>
        )}
        <div className="grid gap-5 md:grid-cols-2">
          <div className="space-y-2 md:col-span-2">
            <label
              htmlFor="class-teacherId"
              className="block text-sm font-medium"
            >
              Teacher <span className="text-destructive">*</span>
            </label>
            <select
              id="class-teacherId"
              name="teacherId"
              value={values.teacherId}
              onChange={changeValue}
              required
              aria-invalid={Boolean(errors?.teacherId)}
              aria-describedby={
                errors?.teacherId ? "class-teacherId-error" : undefined
              }
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive"
            >
              <option value="">Select a teacher</option>
              {props.teachers.map((teacher) => (
                <option key={teacher.id} value={teacher.id}>
                  {teacher.name
                    ? teacher.name + " (" + teacher.email + ")"
                    : teacher.email}
                  {teacher.accountStatus && teacher.accountStatus !== "Active"
                    ? ` — ${teacher.accountStatus}`
                    : ""}
                </option>
              ))}
            </select>
            {errors?.teacherId && (
              <p
                id="class-teacherId-error"
                className="text-sm text-destructive"
              >
                {errors.teacherId}
              </p>
            )}
          </div>
          <div className="space-y-2 md:col-span-2">
            <label
              htmlFor="class-branchId"
              className="block text-sm font-medium"
            >
              Branch <span className="text-destructive">*</span>
            </label>
            <select
              id="class-branchId"
              name="branchId"
              value={values.branchId}
              onChange={changeValue}
              required
              aria-invalid={Boolean(errors?.branchId)}
              aria-describedby={
                errors?.branchId ? "class-branchId-error" : undefined
              }
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive"
            >
              <option value="">Select a branch</option>
              {props.branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.title}
                </option>
              ))}
            </select>
            {props.branches.length === 0 && (
              <p className="text-sm text-muted-foreground">
                No saved branches are available. Add a branch before assigning
                this class.
              </p>
            )}
            {errors?.branchId && (
              <p id="class-branchId-error" className="text-sm text-destructive">
                {errors.branchId}
              </p>
            )}
          </div>
          <div className="space-y-2 md:col-span-2">
            <label
              htmlFor="class-programId"
              className="block text-sm font-medium"
            >
              Program <span className="text-destructive">*</span>
            </label>
            <select
              id="class-programId"
              name="programId"
              value={values.programId}
              onChange={changeValue}
              required
              disabled={!values.branchId || availablePrograms.length === 0}
              aria-invalid={Boolean(errors?.programId)}
              aria-describedby={
                errors?.programId ? "class-programId-error" : undefined
              }
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 aria-invalid:border-destructive"
            >
              <option value="">
                {values.branchId ? "Select a program" : "Select a branch first"}
              </option>
              {availablePrograms.map((program) => (
                <option key={program.id} value={program.id}>
                  {program.code} — {program.label}
                </option>
              ))}
            </select>
            {values.branchId && availablePrograms.length === 0 && (
              <p className="text-sm text-muted-foreground">
                No programs are offered by this branch. Assign programs in{" "}
                <Link
                  className="font-medium text-primary hover:underline"
                  href="/portal/branch-programs"
                >
                  Manage Branch Programs
                </Link>
                .
              </p>
            )}
            {errors?.programId && (
              <p
                id="class-programId-error"
                className="text-sm text-destructive"
              >
                {errors.programId}
              </p>
            )}
          </div>
          <div className="space-y-2 md:col-span-2">
            <label
              htmlFor="class-subjectId"
              className="block text-sm font-medium"
            >
              Subject <span className="text-destructive">*</span>
            </label>
            <SubjectSearch
              key={selectedProgram?.id ?? "no-program"}
              subjects={availableSubjects}
              value={values.subjectId}
              disabled={
                pending ||
                state.success ||
                !selectedProgram ||
                availableSubjects.length === 0
              }
              placeholder={
                selectedProgram
                  ? "Search subject name or code..."
                  : "Select a program first"
              }
              error={errors?.subjectId}
              onChange={(subjectId) =>
                setValues((current) => ({ ...current, subjectId }))
              }
            />
            <p
              id="class-subjectId-help"
              className="text-xs text-muted-foreground"
            >
              Search by subject name or code, then choose a saved subject.
            </p>
            {selectedProgram && availableSubjects.length === 0 && (
              <p className="text-sm text-muted-foreground">
                This program has no assigned subjects. Add subjects in{" "}
                <Link
                  className="font-medium text-primary hover:underline"
                  href="/portal/subjects"
                >
                  Manage Subjects
                </Link>{" "}
                and assign them in{" "}
                <Link
                  className="font-medium text-primary hover:underline"
                  href={`/portal/programs/${selectedProgram.id}/subjects`}
                >
                  Manage Programs
                </Link>
                .
              </p>
            )}
            {props.mode === "edit" && !props.values.programId && (
              <p className="text-sm text-muted-foreground">
                Choose a program and subject to update this existing class.
              </p>
            )}
            {errors?.subjectId && (
              <p
                id="class-subjectId-error"
                className="text-sm text-destructive"
              >
                {errors.subjectId}
              </p>
            )}
          </div>
          {fields.map((field) => {
            const id = `class-${field.name}`;
            const error = errors?.[field.name];
            return (
              <div key={field.name} className="space-y-2">
                <label htmlFor={id} className="block text-sm font-medium">
                  {field.label} <span className="text-destructive">*</span>
                </label>
                {field.name === "schoolYear" ? (
                  <select
                    id={id}
                    name={field.name}
                    value={values.schoolYear}
                    onChange={changeValue}
                    required
                    aria-invalid={Boolean(error)}
                    aria-describedby={
                      [
                        field.help ? `${id}-help` : "",
                        error ? `${id}-error` : "",
                      ]
                        .filter(Boolean)
                        .join(" ") || undefined
                    }
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive"
                  >
                    <option value="">{field.placeholder}</option>
                    {generateSchoolYears({
                      selectedValue: values.schoolYear,
                    }).map((schoolYear) => (
                      <option key={schoolYear} value={schoolYear}>
                        {schoolYear}
                      </option>
                    ))}
                  </select>
                ) : field.name === "term" ? (
                  <select
                    id={id}
                    name={field.name}
                    value={values.term}
                    onChange={changeValue}
                    required
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? `${id}-error` : undefined}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive"
                  >
                    <option value="">{field.placeholder}</option>
                    {availableTerms.map((term) => (
                      <option key={term.id} value={term.id}>
                        {term.name}
                      </option>
                    ))}
                  </select>
                ) : field.name === "yearLevel" ? (
                  <select
                    id={id}
                    name={field.name}
                    value={values.yearLevel}
                    onChange={changeValue}
                    required
                    disabled={!selectedProgram}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? `${id}-error` : undefined}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive"
                  >
                    <option value="">
                      {selectedProgram
                        ? "Select year level"
                        : "Select a program first"}
                    </option>
                    {availableLevels.map((level) => (
                      <option key={level.value} value={level.value}>
                        {level.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <Input
                    id={id}
                    name={field.name}
                    type="text"
                    value={values[field.name]}
                    onChange={changeValue}
                    required
                    maxLength={field.maxLength}
                    placeholder={field.placeholder}
                    autoComplete="off"
                    aria-invalid={Boolean(error)}
                    aria-describedby={
                      [
                        field.help ? `${id}-help` : "",
                        error ? `${id}-error` : "",
                      ]
                        .filter(Boolean)
                        .join(" ") || undefined
                    }
                  />
                )}
                {field.help && (
                  <p
                    id={`${id}-help`}
                    className="text-xs leading-5 text-muted-foreground"
                  >
                    {field.help}
                  </p>
                )}
                {error && (
                  <p id={`${id}-error`} className="text-sm text-destructive">
                    {error}
                  </p>
                )}
              </div>
            );
          })}
          <div className="space-y-2 md:col-span-2">
            <label htmlFor="class-status" className="block text-sm font-medium">
              Class status <span className="text-destructive">*</span>
            </label>
            <select
              id="class-status"
              name="status"
              value={values.status}
              onChange={changeValue}
              required
              aria-invalid={Boolean(errors?.status)}
              aria-describedby={
                errors?.status ? "class-status-error" : undefined
              }
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive"
            >
              {classStatusOptions.map((status) => (
                <option key={status.value} value={status.value}>
                  {status.label}
                </option>
              ))}
            </select>
            {errors?.status && (
              <p
                id="class-status-error"
                role="alert"
                className="text-sm text-destructive"
              >
                {errors.status}
              </p>
            )}
          </div>
        </div>
      </fieldset>
      <fieldset
        disabled={pending || state.success}
        className="min-w-0 space-y-4 rounded-lg border border-border bg-card p-5 shadow-sm"
      >
        <legend className="px-2 text-base font-semibold">Class students</legend>
        <div className="flex flex-col items-start gap-3 sm:flex-row sm:justify-between">
          <p className="min-w-0 flex-1 text-sm text-muted-foreground">
            Manage the students in this class. Search to add a saved student or
            upload an Excel reference.
          </p>
          <ClassRosterImportDialog
            students={props.students ?? []}
            selectedIds={selectedStudents}
            disabled={pending || state.success}
            onApply={(studentIds) =>
              setValues((current) => ({
                ...current,
                studentIds: [
                  ...new Set([...(current.studentIds ?? []), ...studentIds]),
                ],
              }))
            }
          />
        </div>
        <input type="hidden" name="studentIds" value="" />
        {selectedStudents.map((studentId) => (
          <input
            key={studentId}
            type="hidden"
            name="studentIds"
            value={studentId}
          />
        ))}
        <ClassStudentPicker
          students={props.students ?? []}
          selectedIds={selectedStudents}
          disabled={pending || state.success}
          onChange={(studentIds) =>
            setValues((current) => ({
              ...current,
              studentIds: [...new Set(studentIds)],
            }))
          }
        />
        {errors?.studentIds && (
          <p
            id="class-studentIds-error"
            role="alert"
            className="text-sm text-destructive"
          >
            {errors.studentIds}
          </p>
        )}
      </fieldset>
      <div className="flex flex-wrap items-center justify-end gap-3 lg:col-span-2">
        <Button asChild variant="outline">
          <Link href="/portal/classes">Cancel</Link>
        </Button>
        {props.teachers.length > 0 && (
          <Button
            type="submit"
            disabled={
              pending ||
              !selectedProgram ||
              !values.subjectId ||
              props.branches.length === 0 ||
              state.success
            }
          >
            {creating ? (
              <Plus aria-hidden="true" />
            ) : (
              <Save aria-hidden="true" />
            )}
            {pending
              ? creating
                ? "Adding class..."
                : "Saving..."
              : creating
                ? "Add class"
                : "Save changes"}
          </Button>
        )}
      </div>
    </form>
  );
}
