"use client";

import Link from "next/link";
import { startTransition, useId, useOptimistic, useRef, useState, type ReactNode } from "react";
import { CalendarDays, Check, ChevronDown, ChevronRight, FileSpreadsheet, LoaderCircle, Pencil, RefreshCw, SlidersHorizontal, TriangleAlert, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePortalToast } from "@/components/portal/toasts";
import { InteractivePortalTable, type InteractiveTableColumn } from "@/components/portal/interactive-table";
import { StudentThumbnails } from "@/components/portal/student-thumbnails";
import { formatAcademicLevel, formatTerm, termOptions } from "@/lib/academic-levels";
import { classFilterOptions, classTableGrouping } from "@/lib/classes/grouping";
import { classStatusOptions, getClassStatusOption } from "@/lib/classes/presentation";
import type { ClassStudentPreview } from "@/lib/classes/student-preview";
import type { AcademicLevel, ClassStatus } from "@/lib/generated/prisma/enums";
import type { ClassRosterReview } from "@/lib/classes/roster-review";
import { useClassRosterReviews } from "./use-class-roster-reviews";
import { updateClassStatusAction } from "./actions";

export type ClassTableRow = {
  id: string;
  classCode: string;
  status: ClassStatus;
  schoolYear: string;
  term?: string | null;
  termId?: string;
  termPosition?: number;
  branchId: string | null;
  branchTitle: string | null;
  programId: string | null;
  programCode?: string | null;
  programLabel?: string | null;
  sectionName: string;
  yearLevel: AcademicLevel;
  subjectName: string;
  teacherEmail: string;
  teacherName?: string;
  studentCount?: number;
  studentPreviews?: ClassStudentPreview[];
  spreadsheetLinked: boolean;
};

type ReviewProps = {
  record: ClassTableRow;
  review: ClassRosterReview | undefined;
  loading: boolean;
  error: string | null;
};

function RosterReviewMark({ record, review, loading, error }: ReviewProps) {
  if (!record.spreadsheetLinked) return null;
  const href = `/portal/classes/${record.id}?tab=cross-match`;
  const linkClass = "inline-flex w-fit items-center gap-1.5 rounded-md text-xs font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring";
  if (error || review?.state === "unavailable") return (
    <Link href={href} title={error ?? review?.message ?? undefined}
      aria-label={`Unable to check roster for ${record.classCode}`} className={`${linkClass} text-amber-800`}>
      <TriangleAlert className="size-3.5 shrink-0" aria-hidden="true" />Unable to check
    </Link>
  );
  if (review?.state === "needs_review") {
    const label = `Needs review${review.issueCount === null ? "" : ` (${review.issueCount})`}`;
    return <Link href={href} aria-label={`${label} for ${record.classCode}`}
      className={`${linkClass} ${review.severity === "warning" ? "text-amber-800" : "text-red-700"}`}>
      <TriangleAlert className="size-3.5 shrink-0" aria-hidden="true" />{label}
    </Link>;
  }
  if (review?.state === "matched") return <span className="inline-flex items-center gap-1.5 text-xs text-emerald-700"><Check className="size-3.5 shrink-0" aria-hidden="true" />Roster matched</span>;
  return <span className="text-xs text-muted-foreground">{loading ? "Checking roster…" : review?.state === "not_connected" ? "Not connected" : "Not checked"}</span>;
}

function ClassStatusSelect({ record, saving, onChange }: {
  record: ClassTableRow;
  saving: boolean;
  onChange: (record: ClassTableRow, status: ClassStatus) => void;
}) {
  const option = getClassStatusOption(record.status) ?? classStatusOptions[0];
  const Icon = saving ? LoaderCircle : ChevronDown;
  return <div className="relative w-fit max-w-full @4xl:w-full @4xl:max-w-44" aria-busy={saving}>
    <select aria-label={`Status for ${record.classCode}`} value={record.status} disabled={saving}
      onChange={(event) => {
        const selected = getClassStatusOption(event.target.value);
        if (selected) onChange(record, selected.value);
      }}
      className={`h-8 w-full min-w-0 appearance-none rounded-md border pl-2 pr-6 text-[11px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-wait disabled:opacity-70 ${option.badgeClassName}`}>
      {classStatusOptions.map((status) => <option key={status.value} value={status.value} className="bg-background text-foreground">{status.label}</option>)}
    </select>
    <Icon className={`pointer-events-none absolute right-2 top-1/2 size-3 -translate-y-1/2 ${saving ? "animate-spin motion-reduce:animate-none" : ""}`} aria-hidden="true" />
    {saving && <span className="sr-only" role="status">Saving status for {record.classCode}…</span>}
  </div>;
}

function ClassRecords(props: ReviewProps) {
  return <div className="flex flex-col items-start gap-1.5">
    <span className={`inline-flex items-center gap-1.5 text-xs ${props.record.spreadsheetLinked ? "text-muted-foreground" : "font-medium text-red-700"}`}>
      <FileSpreadsheet className="size-3.5 shrink-0" aria-hidden="true" />{props.record.spreadsheetLinked ? "Sheet connected" : "No spreadsheet"}
    </span>
    <RosterReviewMark {...props} />
  </div>;
}

function TeacherDetails({ record }: { record: ClassTableRow }) {
  return <div className="min-w-0">
    <p className="break-words text-sm font-medium leading-5">{record.teacherName || record.teacherEmail}</p>
    {record.teacherName && <p className="mt-1 break-all text-xs text-muted-foreground @4xl:truncate" title={record.teacherEmail}>{record.teacherEmail}</p>}
  </div>;
}

function ClassStudents({ record }: { record: ClassTableRow }) {
  const count = record.studentCount ?? record.studentPreviews?.length ?? 0;
  return <div className="flex flex-col items-start gap-1.5">
    {record.studentPreviews?.length ? <StudentThumbnails students={record.studentPreviews.slice(0, 3)} count={count}
      className="[&_[data-slot=avatar]]:size-7 [&>span]:size-7 [&_span[data-slot=avatar-fallback]]:text-[10px]" /> : null}
    <span className="whitespace-nowrap text-xs text-muted-foreground">{count ? `${count} ${count === 1 ? "student" : "students"}` : "No students"}</span>
  </div>;
}

function EditClassLink({ record, compact = false }: { record: ClassTableRow; compact?: boolean }) {
  return <Button asChild variant="ghost" size={compact ? "icon-sm" : "sm"} className="text-muted-foreground hover:text-violet-700">
    <Link href={`/portal/classes/${record.id}/edit`} title={`Edit ${record.classCode}`}
      aria-label={`Edit ${record.subjectName} for ${record.sectionName}, ${record.schoolYear}`}>
      <Pencil className="size-3.5" aria-hidden="true" />{!compact && "Edit class"}
    </Link>
  </Button>;
}

function ClassIdentity(props: ReviewProps & { statusControl: ReactNode }) {
  const { record } = props;
  return <div className="min-w-0">
    <Link href={`/portal/classes/${record.id}`} aria-label={`View ${record.subjectName}, ${record.classCode}`}
      className="group inline-flex max-w-full items-start gap-2 rounded-sm text-sm font-semibold leading-5 text-violet-800 outline-none transition-colors hover:text-violet-600 focus-visible:ring-2 focus-visible:ring-violet-400">
      <span className="min-w-0 break-words">{record.subjectName}</span>
      <ChevronRight className="mt-0.5 size-4 shrink-0 text-violet-400 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
    </Link>
    <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
      <span className="rounded border border-border bg-muted/40 px-1.5 py-0.5 font-mono text-[11px] font-medium text-foreground">{record.classCode}</span>
      <span>{record.sectionName}</span>
    </div>
    {record.branchTitle && <p className="mt-1.5 text-xs text-muted-foreground">{record.branchTitle}</p>}
    <div className="mt-4 space-y-3 @4xl:hidden">
      <div className="border-l-2 border-violet-100 pl-3">
        <p className="mb-1 text-[11px] text-muted-foreground">Teacher</p>
        <TeacherDetails record={record} />
      </div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        {props.statusControl}
        <ClassRecords {...props} />
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-border/70 pt-3">
        <ClassStudents record={record} />
        <EditClassLink record={record} />
      </div>
    </div>
  </div>;
}

function ClassGroupHeading({ record }: { record: ClassTableRow }) {
  return <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
    <span className="inline-flex items-center gap-1.5 font-semibold text-foreground"><CalendarDays className="size-3.5 text-muted-foreground" aria-hidden="true" />{record.schoolYear}</span>
    <span className="text-muted-foreground">{formatTerm(record.term)}</span>
    <span title={record.programLabel ?? undefined} className="rounded bg-violet-100/70 px-2 py-0.5 font-semibold text-violet-800">{record.programCode ?? record.programLabel ?? "Program not assigned"}</span>
    <span className="text-muted-foreground">{formatAcademicLevel(record.yearLevel)}</span>
  </span>;
}

const grouping = { ...classTableGrouping, label: (record: ClassTableRow) => <ClassGroupHeading record={record} /> };
const desktopCell = "hidden @4xl:table-cell";

function classColumns(reviews: Map<string, ClassRosterReview>, loading: boolean, error: string | null, renderStatus: (record: ClassTableRow) => ReactNode): InteractiveTableColumn<ClassTableRow>[] {
  const reviewProps = (record: ClassTableRow): ReviewProps => ({ record, review: reviews.get(record.id), loading, error });
  return [
    { header: "Class", sortValue: (record) => record.subjectName, className: "w-full @4xl:w-auto", headerClassName: "w-full @4xl:w-[27%]", cell: (record) => <ClassIdentity {...reviewProps(record)} statusControl={renderStatus(record)} /> },
    { header: "Teacher", sortValue: (record) => record.teacherName || record.teacherEmail, className: desktopCell, headerClassName: `${desktopCell} w-[19%]`, cell: (record) => <TeacherDetails record={record} /> },
    { header: "Students", sortValue: (record) => record.studentCount ?? 0, className: desktopCell, headerClassName: `${desktopCell} w-[14%]`, cell: (record) => <ClassStudents record={record} /> },
    { header: "Status", sortValue: (record) => classStatusOptions.findIndex((option) => option.value === record.status), className: desktopCell, headerClassName: `${desktopCell} w-[19%]`, cell: renderStatus },
    { header: "Records", sortValue: (record) => record.spreadsheetLinked, className: desktopCell, headerClassName: `${desktopCell} w-[15%]`, cell: (record) => <ClassRecords {...reviewProps(record)} /> },
    { header: "Actions", headerContent: <span className="sr-only">Actions</span>, className: `${desktopCell} text-right`, headerClassName: `${desktopCell} w-[6%] px-2`, cell: (record) => <EditClassLink record={record} compact /> },
  ];
}

function searchValue(record: ClassTableRow) {
  return [record.classCode, getClassStatusOption(record.status)?.label ?? "Ongoing", record.branchTitle ?? "Not assigned", record.programCode, record.programLabel, record.schoolYear, formatTerm(record.term), record.sectionName, formatAcademicLevel(record.yearLevel), record.subjectName, record.teacherName, record.teacherEmail, record.spreadsheetLinked ? "Linked" : "Not linked"].join(" ");
}

const emptyFilters = { branch: "", schoolYear: "", yearLevel: "", program: "", term: "", status: "" };

export function ClassesTable({ classes }: { classes: ClassTableRow[] }) {
  const filterId = useId();
  const notify = usePortalToast();
  const [records, updateStatus] = useOptimistic(classes, (current, update: { id: string; status: ClassStatus }) => current.map((record) => record.id === update.id ? { ...record, status: update.status } : record));
  const savingIds = useRef(new Set<string>());
  const [saving, setSaving] = useState<Set<string>>(() => new Set());
  const { report, loading, error, refresh } = useClassRosterReviews();
  const reviews = new Map(report?.classes.map((review) => [review.id, review]) ?? []);
  const [filters, setFilters] = useState(emptyFilters);
  const branches = [...new Map(classes.filter((row) => row.branchId !== null).map((row) => [row.branchId!, row.branchTitle ?? "Unnamed branch"])).entries()]
    .sort((a, b) => a[1].localeCompare(b[1])).map(([value, label]) => ({ value, label }));
  const programs = [...new Map(classes.filter((row) => row.programId !== null).map((row) => [row.programId!, row.programLabel ?? "Unnamed program"])).entries()]
    .sort((a, b) => a[1].localeCompare(b[1])).map(([value, label]) => ({ value, label }));
  const { schoolYears, yearLevels } = classFilterOptions(classes);
  const controls = [
    { name: "branch", label: "Branch", all: "All branches", options: [...branches, ...(classes.some((row) => row.branchId === null) ? [{ value: "unassigned", label: "Branch not assigned" }] : [])] },
    { name: "schoolYear", label: "School year", all: "All school years", options: schoolYears.map((value) => ({ value, label: value })) },
    { name: "yearLevel", label: "Year level", all: "All year levels", options: yearLevels },
    { name: "program", label: "Program", all: "All programs", options: [...programs, ...(classes.some((row) => row.programId === null) ? [{ value: "unassigned", label: "Program not assigned" }] : [])] },
    { name: "term", label: "Term", all: "All terms", options: [...termOptions(classes), ...(classes.some((row) => row.term == null) ? [{ value: "unassigned", label: "Term not assigned" }] : [])] },
    { name: "status", label: "Status", all: "All statuses", options: classStatusOptions },
  ] satisfies { name: keyof typeof filters; label: string; all: string; options: readonly { value: string; label: string }[] }[];
  const matches = (filter: string, value: string | null | undefined) => !filter || (filter === "unassigned" ? value == null : value === filter);
  const rows = records.filter((row) => matches(filters.branch, row.branchId) && matches(filters.program, row.programId)
    && matches(filters.schoolYear, row.schoolYear) && matches(filters.yearLevel, row.yearLevel) && matches(filters.term, row.term) && matches(filters.status, row.status));
  const activeFilters = Object.values(filters).filter(Boolean).length;
  const needsReview = report?.classes.filter((row) => row.state === "needs_review").length ?? 0;
  const unavailable = report?.classes.filter((row) => row.state === "unavailable").length ?? 0;
  const reviewSummary = [
    needsReview ? `${needsReview} ${needsReview === 1 ? "class needs" : "classes need"} a roster review` : "",
    unavailable ? `${unavailable} ${unavailable === 1 ? "roster check is" : "roster checks are"} unavailable` : "",
  ].filter(Boolean).join(" · ");

  function changeStatus(record: ClassTableRow, status: ClassStatus) {
    if (record.status === status || savingIds.current.has(record.id)) return;
    savingIds.current.add(record.id);
    setSaving(new Set(savingIds.current));
    startTransition(async () => {
      updateStatus({ id: record.id, status });
      const data = new FormData();
      data.set("classId", record.id);
      data.set("status", status);
      data.set("expectedStatus", record.status);
      try {
        const result = await updateClassStatusAction(data);
        notify(result.success ? `${record.classCode} is now ${getClassStatusOption(result.status ?? status)?.label ?? status}.` : result.message, result.success ? "success" : "error");
      } catch {
        notify("Unable to update the class status. Please try again.", "error");
      } finally {
        savingIds.current.delete(record.id);
        setSaving(new Set(savingIds.current));
      }
    });
  }

  const renderStatus = (record: ClassTableRow) => <ClassStatusSelect record={record} saving={saving.has(record.id)} onChange={changeStatus} />;

  const filterSelects = (mobile: boolean) => controls.map((control) => {
    const selected = filters[control.name];
    const selectedLabel = control.options.find((option) => option.value === selected)?.label ?? control.all;
    const id = `${filterId}-${mobile ? "mobile" : "desktop"}-${control.name}`;
    return <div key={control.name} className={mobile ? "relative min-w-0" : "relative w-36 shrink-0"}>
      <label htmlFor={id} className={`pointer-events-none absolute left-3 top-1.5 z-10 text-[10px] font-medium leading-3 ${selected ? "text-violet-600" : "text-slate-500"}`}>{control.label}</label>
      <select id={id} aria-label={`Filter by ${control.label.toLowerCase()}`} title={`${control.label}: ${selectedLabel}`}
        value={selected} onChange={(event) => setFilters((current) => ({ ...current, [control.name]: event.target.value }))}
        className={`h-11 w-full min-w-0 appearance-none truncate rounded-xl border pb-1 pl-3 pr-7 pt-4 text-xs font-medium outline-none transition-colors focus-visible:border-violet-400 focus-visible:ring-2 focus-visible:ring-violet-200 ${selected ? "border-violet-200 bg-violet-50/70 text-violet-900" : "border-slate-200 bg-white text-slate-700 hover:border-violet-300 hover:bg-slate-50/50"}`}>
        <option value="" className="bg-white text-slate-700">{control.all}</option>
        {control.options.map((option) => <option key={option.value} value={option.value} className="bg-white text-slate-700">{option.label}</option>)}
      </select>
      <ChevronDown className={`pointer-events-none absolute right-2.5 top-1/2 size-3 -translate-y-1/2 ${selected ? "text-violet-500" : "text-slate-400"}`} aria-hidden="true" />
    </div>;
  });

  return <div className="@container [&_[role=searchbox]]:h-11 [&_[data-table-sort]_select]:h-11">
    <div className="border-b border-border bg-muted/20 px-4 py-2.5">
      {error ? <p role="alert" className="text-xs text-amber-800">{error}</p> : <p role="status" className="text-xs text-muted-foreground">
        {loading ? "Checking connected class rosters…" : reviewSummary ? `Across all classes: ${reviewSummary}` : report?.classes.some((row) => row.state === "matched") ? "No roster differences found in checked classes." : "Check connected spreadsheets against enrolled students."}
      </p>}
    </div>
    <InteractivePortalTable
      resetKey={JSON.stringify(filters)} resetBehavior="page" toolbarLayout="single-row" grouping={grouping}
      rows={rows} columns={classColumns(reviews, loading, error, renderStatus)} rowKey={(record) => record.id} searchValue={searchValue}
      searchLabel="Search classes" searchPlaceholder="Search classes..." sortSelectClassName="col-start-2 row-start-1 w-28 @4xl:hidden"
      initialSort={{ column: "Class", direction: "asc" }} rowLabel="classes" emptyTitle={activeFilters ? "No classes match these filters" : "No class assignments yet"}
      className="table-fixed [&_thead]:bg-slate-50 [&_thead]:text-[11px] [&_th[scope=rowgroup]]:py-3"
      cellClassName="px-4 py-4 align-middle"
      toolbarControls={<div role="group" aria-label="Class filters" className="relative col-span-2 flex min-w-0 items-start gap-2 @4xl:flex-1">
        <div role="region" aria-label="Scrollable class filters" tabIndex={0} className="hidden min-w-0 flex-1 overflow-x-auto overscroll-x-contain p-0.5 [scrollbar-color:#ddd6fe_transparent] [scrollbar-width:thin] focus-visible:rounded-xl focus-visible:outline-2 focus-visible:outline-violet-400 @4xl:block">
          <div className="flex w-max items-center gap-2 pr-1">{filterSelects(false)}</div>
        </div>
        <details className="group min-w-0 flex-1 @4xl:hidden">
          <summary className={`flex h-11 w-fit cursor-pointer list-none items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-300 [&::-webkit-details-marker]:hidden ${activeFilters ? "border-violet-200 bg-violet-50 text-violet-800" : "border-slate-200 bg-white text-slate-700 hover:border-violet-300"}`}>
            <SlidersHorizontal className="size-3.5 text-violet-500" aria-hidden="true" />Filters
            {activeFilters > 0 && <span className="flex size-5 items-center justify-center rounded-md bg-violet-100 text-[11px] font-semibold tabular-nums text-violet-800">{activeFilters}</span>}
            <ChevronDown className="size-3 text-slate-400 transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <div className="mt-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3">
            <div className="mb-3 flex items-center justify-between gap-2"><p className="text-xs font-semibold text-slate-700">Narrow your classes</p><span className="text-[11px] text-slate-500">{activeFilters ? `${activeFilters} active` : "All classes"}</span></div>
            <div className="grid grid-cols-2 gap-2.5">{filterSelects(true)}</div>
          </div>
        </details>
        <div className="absolute right-0 top-0 flex shrink-0 items-center gap-2 bg-background pl-1 @4xl:static @4xl:pt-0.5">
        <Button type="button" variant="outline" size="icon" aria-label="Refresh roster reviews" title="Check class rosters"
          aria-disabled={loading} disabled={classes.length === 0} className="size-11 shrink-0 rounded-xl border-slate-200 text-slate-500 hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700 aria-disabled:cursor-wait aria-disabled:opacity-50"
          onClick={() => { if (!loading && classes.length > 0) void refresh(); }}>
          <RefreshCw aria-hidden="true" className={loading ? "animate-spin motion-reduce:animate-none" : undefined} />
        </Button>
        {activeFilters > 0 && <Button type="button" variant="ghost" size="sm" aria-label="Clear filters" title="Clear all class filters"
          className="h-11 shrink-0 gap-1.5 rounded-xl px-2.5 text-xs font-medium text-violet-700 hover:bg-violet-50 hover:text-violet-900" onClick={() => setFilters(emptyFilters)}><X className="size-3.5" aria-hidden="true" /><span>Clear</span></Button>}
        </div>
      </div>}
    />
  </div>;
}
