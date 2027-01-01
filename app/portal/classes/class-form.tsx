"use client";

import Link from "next/link";
import {
  useActionState,
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { BookOpen, CalendarDays, Check, ChevronDown, LoaderCircle, Plus, Save, Search } from "lucide-react";
import { PortalFormPage } from "@/components/portal/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePortalFormFeedback } from "@/components/portal/toasts";
import type { ClassFormState, ClassFormValues } from "@/lib/classes/validation";
import { generateSchoolYears } from "@/lib/utils";
import { filterTableRows } from "@/lib/table";
import { createClassAction, updateClassAction } from "./actions";
import { ClassStudentPicker } from "./class-student-picker";
import type { getClassFormOptions } from "@/lib/classes/options";
import {
  academicLevelOptions,
  isAcademicLevelAllowedForProgram,
} from "@/lib/academic-levels";
import {
  classStatusOptions,
  getClassStatusOption,
} from "@/lib/classes/presentation";

type ClassFormProps = Awaited<ReturnType<typeof getClassFormOptions>> & {
  existingTerm?: { id: string; name: string };
} & (
  | { mode: "create" }
  | {
      mode: "edit";
      classId: string;
      classCode: string;
      subjectName: string;
      values: ClassFormValues;
    }
);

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

function ClassField({ name, label, values, errors, onChange, placeholder, help, disabled, children }: {
  name: Exclude<keyof ClassFormValues, "studentIds" | "subjectId">;
  label: string;
  values: ClassFormValues;
  errors: ClassFormState["fieldErrors"];
  onChange: (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => void;
  placeholder?: string;
  help?: ReactNode;
  disabled?: boolean;
  children?: ReactNode;
}) {
  const id = "class-" + name;
  const error = errors?.[name];
  const control = {
    id, name, value: values[name], onChange, required: true, disabled,
    "aria-invalid": Boolean(error),
    "aria-describedby": [help && id + "-help", error && id + "-error"].filter(Boolean).join(" ") || undefined,
  };
  return (
    <div className="min-w-0 space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-slate-700">
        {label} <span className="text-destructive">*</span>
      </label>
      {name === "sectionName" ? (
        <Input {...control} className="h-10 rounded-lg" type="text" placeholder={placeholder} maxLength={150} autoComplete="off" />
      ) : (
        <div className="relative">
          <select {...control} className="h-10 w-full cursor-pointer appearance-none truncate rounded-lg border border-input bg-background pr-9 pl-3 text-sm shadow-xs outline-none invalid:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:bg-muted/60 disabled:text-muted-foreground aria-invalid:border-destructive">
            {placeholder && <option value="">{placeholder}</option>}
            {children}
          </select>
          <ChevronDown aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" />
        </div>
      )}
      {help && <p id={id + "-help"} className="text-xs leading-5 text-muted-foreground">{help}</p>}
      {error && <p id={id + "-error"} role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  );
}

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
          className="h-10 truncate rounded-lg px-9"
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
          className="absolute inset-x-0 top-full z-20 mt-1 max-h-64 overflow-y-auto overscroll-contain rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-lg"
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

  const fieldProps = { values, errors, onChange: changeValue };

  const formId = useId();
  const busy = pending || state.success;
  const submitLabel = creating ? "Add class" : "Save changes";
  const status = getClassStatusOption(values.status);

  return (
    <PortalFormPage
      label="Classes"
      title={creating ? "Add class" : "Edit class"}
      description={creating ? "Assign a teacher, choose a subject and add students." : `${props.classCode} · ${props.subjectName} · ${props.values.sectionName}`}
      backHref="/portal/classes"
      backLabel="Back to classes"
      className="min-w-0 bg-slate-50/70 p-3 md:p-6"
      inlineActions
      headerActions={
        <>
          <Button asChild variant="outline" className="hidden rounded-lg sm:inline-flex">
            <Link href="/portal/classes">Cancel</Link>
          </Button>
          <Button
            type="submit"
            form={formId}
            disabled={busy || !selectedProgram || !values.subjectId || !availableTerms.length}
            title={submitLabel}
            className="rounded-lg bg-violet-700 text-white shadow-sm hover:bg-violet-800 max-sm:px-3 max-[380px]:size-9 max-[380px]:p-0"
          >
            {pending ? <LoaderCircle aria-hidden="true" className="animate-spin" />
              : creating ? <Plus aria-hidden="true" /> : <Save aria-hidden="true" />}
            <span className="max-sm:sr-only">{pending ? "Saving…" : submitLabel}</span>
            <span aria-hidden="true" className="hidden min-[380px]:max-sm:inline">{creating ? "Add" : "Save"}</span>
          </Button>
        </>
      }
    >
      <form ref={formRef} id={formId} action={formAction} aria-busy={pending}
        className="@container mx-auto w-full max-w-7xl">
        {props.mode === "edit" && <input type="hidden" name="classId" value={props.classId} />}
        <div className="grid min-w-0 gap-4 @[48rem]:grid-cols-2 @[64rem]:gap-5">
          <fieldset disabled={busy} aria-labelledby="class-details"
            className="min-w-0 rounded-2xl border border-slate-200 bg-card shadow-sm">
            <div className="flex min-h-16 flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 @sm:px-5">
              <h2 id="class-details" className="flex items-center gap-2.5 font-semibold tracking-tight">
                <span className="grid size-9 place-items-center rounded-xl bg-violet-50 text-violet-700 max-[380px]:hidden">
                  <BookOpen aria-hidden="true" className="size-[18px]" />
                </span>
                Class details
              </h2>
              <div className="relative">
                <select id="class-status" name="status" value={values.status} onChange={changeValue}
                  aria-label="Class status" aria-invalid={Boolean(errors?.status)}
                  title="Class status. Lock this class from Manage Classes after saving."
                  className={`h-8 cursor-pointer appearance-none rounded-full border pr-7 pl-3 text-xs font-medium outline-none [field-sizing:content] focus-visible:ring-2 focus-visible:ring-ring ${status?.badgeClassName}`}>
                  {classStatusOptions.filter((option) => option.value !== "locked").map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
                <ChevronDown aria-hidden="true" className="pointer-events-none absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2" />
              </div>
            </div>
            <div className="space-y-5 p-4 @sm:p-5">
              {errors?.status && <p role="alert" className="text-sm text-destructive">{errors.status}</p>}
              <div className="grid gap-3.5">
                <ClassField {...fieldProps} name="branchId" label="Branch" placeholder="Select a branch"
                  help={!props.branches.length && "No saved branches are available. Add a branch before assigning this class."}
                >
                  {props.branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.title}</option>)}
                </ClassField>
                <ClassField {...fieldProps} name="programId" label="Program"
                  placeholder={values.branchId ? "Select a program" : "Select a branch first"}
                  disabled={!values.branchId || !availablePrograms.length}
                  help={values.branchId && !availablePrograms.length && (
                    <>No programs are offered by this branch. Assign programs in{" "}
                      <Link className="font-medium text-primary hover:underline" href="/portal/branch-programs">
                        Manage Branch Programs
                      </Link>.
                    </>
                  )}
                >
                  {availablePrograms.map((program) => (
                    <option key={program.id} value={program.id}>{program.code} — {program.label}</option>
                  ))}
                </ClassField>
                <div className="min-w-0 space-y-1.5">
                  <label
                    htmlFor="class-subjectId"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Subject <span className="text-destructive">*</span>
                  </label>
                  <SubjectSearch
                    key={selectedProgram?.id ?? "no-program"}
                    subjects={availableSubjects}
                    value={values.subjectId}
                    disabled={busy || !selectedProgram || !availableSubjects.length}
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
                    className="sr-only"
                  >
                    Search by subject name or code, then choose a saved subject.
                  </p>
                  {selectedProgram && availableSubjects.length === 0 && (
                    <p className="text-xs leading-5 text-muted-foreground">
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
                    <p className="text-xs leading-5 text-muted-foreground">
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
                <ClassField {...fieldProps} name="teacherId" label="Teacher" placeholder="Select a teacher">
                  {props.teachers.map((teacher) => (
                    <option key={teacher.id} value={teacher.id}>
                      {teacher.name ? teacher.name + " (" + teacher.email + ")" : teacher.email}
                      {teacher.accountStatus && teacher.accountStatus !== "Active" ? " — " + teacher.accountStatus : ""}
                    </option>
                  ))}
                </ClassField>
              </div>
              <div className="border-t border-slate-100 pt-4">
                <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                  <CalendarDays aria-hidden="true" className="size-4 text-violet-600" />
                  Term &amp; section
                </h3>
                <div className="grid gap-3.5 @[20rem]:grid-cols-2">
                  <ClassField {...fieldProps} name="schoolYear" label="School year" placeholder="Select year">
                    {generateSchoolYears({ selectedValue: values.schoolYear }).map((year) => (
                      <option key={year} value={year}>{year}</option>
                    ))}
                  </ClassField>
                  <ClassField {...fieldProps} name="term" label="Term" disabled={!availableTerms.length}
                    placeholder={selectedProgram ? "Select term" : "Program first"}
                    help={selectedProgram && !availableTerms.length && "No terms are set up for this program."}>
                    {availableTerms.map((term) => <option key={term.id} value={term.id}>{term.name}</option>)}
                  </ClassField>
                  <ClassField {...fieldProps} name="yearLevel" label="Year level" disabled={!selectedProgram}
                    placeholder={selectedProgram ? "Select level" : "Program first"}>
                    {availableLevels.map((level) => <option key={level.value} value={level.value}>{level.label}</option>)}
                  </ClassField>
                  <ClassField {...fieldProps} name="sectionName" label="Section name" placeholder="BSIT 1-A" />
                </div>
              </div>
            </div>
          </fieldset>

          <ClassStudentPicker
            students={props.students}
            selectedIds={values.studentIds ?? []}
            originalIds={creating ? [] : props.values.studentIds ?? []}
            disabled={busy}
            error={errors?.studentIds}
            onChange={(studentIds) => setValues((current) => ({ ...current, studentIds }))}
          />
        </div>
      </form>
    </PortalFormPage>
  );
}
