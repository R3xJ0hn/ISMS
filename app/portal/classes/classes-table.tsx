"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { CalendarDays, Check, ChevronDown, ChevronRight, CircleAlert, FileSpreadsheet, Pencil, RefreshCw, SlidersHorizontal, TriangleAlert, X } from "lucide-react";
import { Popover } from "radix-ui";
import { Button } from "@/components/ui/button";
import { InteractivePortalTable, type InteractiveTableColumn } from "@/components/portal/interactive-table";
import { StudentThumbnails } from "@/components/portal/student-thumbnails";
import { formatAcademicLevel, formatTerm, termOptions } from "@/lib/academic-levels";
import { classFilterOptions, classTableGrouping } from "@/lib/classes/grouping";
import { classStatusOptions, getClassStatusOption } from "@/lib/classes/presentation";
import type { ClassStudentPreview } from "@/lib/classes/student-preview";
import type { AcademicLevel, ClassStatus } from "@/lib/generated/prisma/enums";
import type { ClassRosterReview } from "@/lib/classes/roster-review";
import { cn } from "@/lib/utils";
import { useClassRosterReviews } from "./use-class-roster-reviews";
import { useClassStatuses } from "./class-status-select";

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
  archiveLabel?: string | null;
  archiveVersion?: number;
  canManage?: boolean;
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

function ClassRecords(props: ReviewProps) {
  const { archiveLabel, id, archiveVersion } = props.record;
  if (archiveLabel) return <Link href={`/portal/classes/${id}`} className={cn("inline-flex rounded-md px-2 py-1 text-xs font-medium hover:underline", archiveVersion ? "bg-violet-50 text-violet-800" : "bg-amber-50 text-amber-900")}>{archiveLabel}</Link>;
  return <div className="flex flex-col items-start gap-1">
    <span className={`inline-flex items-center gap-1.5 text-xs ${props.record.spreadsheetLinked ? "text-muted-foreground" : "font-medium text-red-700"}`}>
      <FileSpreadsheet className="size-3.5 shrink-0" aria-hidden="true" />{props.record.spreadsheetLinked ? "Sheet connected" : "No spreadsheet"}
    </span>
    <RosterReviewMark {...props} />
  </div>;
}

function TeacherDetails({ record }: { record: ClassTableRow }) {
  return <div className="min-w-0">
    <p className="wrap-anywhere text-sm font-medium leading-5 text-slate-800">{record.teacherName || record.teacherEmail}</p>
    {record.teacherName && <p className="mt-0.5 break-all text-xs text-slate-500 @4xl:truncate" title={record.teacherEmail}>{record.teacherEmail}</p>}
  </div>;
}

function ClassStudents({ record }: { record: ClassTableRow }) {
  const count = record.studentCount ?? record.studentPreviews?.length ?? 0;
  return <div className="flex flex-col items-start gap-0.5">
    {record.studentPreviews?.length ? <StudentThumbnails students={record.studentPreviews.slice(0, 3)} count={count}
      className="[&_[data-slot=avatar]]:size-7 [&>span]:size-7 [&_span[data-slot=avatar-fallback]]:text-[10px]" /> : null}
    <span className="whitespace-nowrap text-xs text-muted-foreground">{count ? `${count} ${count === 1 ? "student" : "students"}` : "No students"}</span>
  </div>;
}

function EditClassLink({ record }: { record: ClassTableRow }) {
  if (!record.canManage || record.archiveLabel) return null;
  return <Button asChild variant="ghost" size="icon-sm" className="text-muted-foreground hover:text-violet-700">
    <Link href={`/portal/classes/${record.id}/edit`} title={`Edit ${record.classCode}`}
      aria-label={`Edit ${record.subjectName} for ${record.sectionName}, ${record.schoolYear}`}>
      <Pencil className="size-3.5" aria-hidden="true" />
    </Link>
  </Button>;
}

function ClassIdentity(props: ReviewProps & { statusControl: ReactNode }) {
  const { record } = props;
  return <div className="relative min-w-0">
    <div className="absolute -right-1 -top-1.5 @4xl:hidden"><EditClassLink record={record} /></div>
    <Link href={`/portal/classes/${record.id}`} aria-label={`View ${record.subjectName}, ${record.classCode}`}
      className="group inline-flex max-w-full items-start gap-1 rounded-sm pr-8 text-sm font-semibold leading-5 text-slate-900 outline-none transition-colors hover:text-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 @4xl:pr-0">
      <span className="min-w-0 wrap-anywhere">{record.subjectName}</span>
      <ChevronRight className="mt-0.5 size-4 shrink-0 text-violet-400 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
    </Link>
    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
      <span className="rounded bg-violet-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-violet-800">{record.classCode}</span>
      <span className="wrap-anywhere">{record.sectionName}</span>
      {record.branchTitle && <span className="wrap-anywhere border-l border-slate-200 pl-2">{record.branchTitle}</span>}
    </div>
    <div className="mt-3 grid items-center gap-x-5 gap-y-2.5 @2xl:grid-cols-[minmax(0,1fr)_auto] @4xl:hidden">
      <div className="flex min-w-0 items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="sr-only">Teacher</p>
          <TeacherDetails record={record} />
        </div>
        <div className="shrink-0"><ClassStudents record={record} /></div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 @xl:gap-4">
        {props.statusControl}
        <ClassRecords {...props} />
      </div>
    </div>
  </div>;
}

function ClassGroupHeading({ record }: { record: ClassTableRow }) {
  return <span className="inline-flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 wrap-anywhere text-xs text-slate-600">
    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800"><CalendarDays className="size-3.5 text-violet-600" aria-hidden="true" />{record.schoolYear}</span>
    <span>{formatTerm(record.term)}</span>
    <span title={record.programLabel ?? undefined} className="rounded bg-violet-100 px-2 py-0.5 font-semibold text-violet-900">{record.programCode ?? record.programLabel ?? "Program not assigned"}</span>
    <span>{formatAcademicLevel(record.yearLevel)}</span>
  </span>;
}

const grouping = { ...classTableGrouping, label: (record: ClassTableRow) => <ClassGroupHeading record={record} /> };
const desktopCell = "hidden @4xl:table-cell";

function classColumns(reviews: Map<string, ClassRosterReview>, loading: boolean, error: string | null, renderStatus: (record: ClassTableRow) => ReactNode): InteractiveTableColumn<ClassTableRow>[] {
  const reviewProps = (record: ClassTableRow): ReviewProps => ({ record, review: reviews.get(record.id), loading, error });
  return [
    { header: "Class", sortValue: (record) => record.subjectName, className: "w-full @4xl:w-auto", headerClassName: "w-full @4xl:w-[29%]", cell: (record) => <ClassIdentity {...reviewProps(record)} statusControl={renderStatus(record)} /> },
    { header: "Teacher", sortValue: (record) => record.teacherName || record.teacherEmail, className: desktopCell, headerClassName: `${desktopCell} w-[19%]`, cell: (record) => <TeacherDetails record={record} /> },
    { header: "Students", sortValue: (record) => record.studentCount ?? 0, className: desktopCell, headerClassName: `${desktopCell} w-[13%]`, cell: (record) => <ClassStudents record={record} /> },
    { header: "Status", sortValue: (record) => classStatusOptions.findIndex((option) => option.value === record.status), className: desktopCell, headerClassName: `${desktopCell} w-[19%]`, cell: renderStatus },
    { header: "Records", sortValue: (record) => record.spreadsheetLinked, className: desktopCell, headerClassName: `${desktopCell} w-[15%]`, cell: (record) => <ClassRecords {...reviewProps(record)} /> },
    { header: "Actions", headerContent: <span className="sr-only">Actions</span>, className: `${desktopCell} px-1 text-center`, headerClassName: `${desktopCell} w-[5%] px-1`, cell: (record) => <EditClassLink record={record} /> },
  ];
}

function searchValue(record: ClassTableRow) {
  return [record.classCode, getClassStatusOption(record.status)?.label ?? "Ongoing", record.branchTitle ?? "Not assigned", record.programCode, record.programLabel, record.schoolYear, formatTerm(record.term), record.sectionName, formatAcademicLevel(record.yearLevel), record.subjectName, record.teacherName, record.teacherEmail, record.spreadsheetLinked ? "Linked" : "Not linked"].join(" ");
}

const emptyFilters = { branch: "", schoolYear: "", yearLevel: "", program: "", term: "", status: "" };

type ClassFilters = typeof emptyFilters;
type ClassFilterControl = {
  name: keyof ClassFilters;
  label: string;
  all: string;
  options: readonly { value: string; label: string }[];
};

function ClassFilterMenu({ controls, filters, onChange }: {
  controls: ClassFilterControl[];
  filters: ClassFilters;
  onChange: (filters: ClassFilters) => void;
}) {
  const selections = controls.flatMap(({ name, options }) => {
    const selected = options.find((option) => option.value === filters[name]);
    return selected ? [selected.label] : [];
  });

  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button type="button" variant="outline" className={cn(
          "h-9 gap-1.5 rounded-lg border-slate-200 text-slate-700 hover:bg-slate-50 has-[>svg]:px-2.5",
          selections.length > 0 && "border-violet-200 bg-violet-50 text-violet-800 hover:bg-violet-100",
        )}>
          <SlidersHorizontal aria-hidden="true" className="size-3.5" />
          <span className={selections.length ? "sr-only @xs:not-sr-only" : undefined}>Filters</span>
          {selections.length > 0 && <span className="rounded bg-violet-700 px-1.5 text-xs font-semibold text-white">{selections.length}</span>}
          <ChevronDown aria-hidden="true" className="hidden size-3.5 text-slate-400 @md:block" />
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          aria-label="Filter classes"
          align="start"
          sideOffset={8}
          collisionPadding={12}
          className="z-50 max-h-[var(--radix-popover-content-available-height)] w-[min(28rem,calc(100vw-1.5rem))] overflow-y-auto overscroll-contain rounded-xl border border-slate-200 bg-white text-slate-900 shadow-xl shadow-slate-900/10"
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
            <h2 className="text-sm font-semibold">Filter classes</h2>
            <Popover.Close asChild>
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Close filters"><X aria-hidden="true" /></Button>
            </Popover.Close>
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-3.5 p-3 sm:p-4">
            {controls.map(({ name, label, all, options }) => (
              <label key={name} className="grid min-w-0 gap-1.5 text-xs font-medium text-slate-600">
                {label}
                <span className="relative min-w-0">
                  <select
                    aria-label={`Filter by ${label.toLowerCase()}`}
                    value={filters[name]}
                    onChange={(event) => onChange({ ...filters, [name]: event.target.value })}
                    className={cn(
                      "h-10 w-full appearance-none truncate rounded-lg border border-slate-200 bg-white pl-2 pr-6 text-xs text-slate-700 outline-none hover:border-violet-300 focus-visible:ring-2 focus-visible:ring-violet-400 sm:pl-3 sm:pr-8 sm:text-sm",
                      filters[name] && "border-violet-200 bg-violet-50 text-violet-900",
                    )}
                  >
                    <option value="">{all}</option>
                    {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                  <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-500" />
                </span>
              </label>
            ))}
          </div>
          <div className="sticky bottom-0 flex items-center justify-between border-t border-slate-100 bg-white px-4 py-3">
            <Button type="button" variant="ghost" size="sm" disabled={!selections.length} onClick={() => onChange(emptyFilters)}>Reset filters</Button>
            <Popover.Close asChild>
              <Button type="button" size="sm" className="bg-violet-700 text-white hover:bg-violet-800">Done</Button>
            </Popover.Close>
          </div>
        </Popover.Content>
      </Popover.Portal>
      {selections.length > 0 && (
        <span className="hidden min-w-0 truncate text-xs text-slate-600 @4xl:block" title={selections.join(" · ")}>
          {selections.join(" · ")}
        </span>
      )}
    </Popover.Root>
  );
}

export function ClassesTable({ classes }: { classes: ClassTableRow[] }) {
  const { records, renderStatus, archiveDialog } = useClassStatuses(classes);
  const { report, loading, error, refresh } = useClassRosterReviews();
  const reviews = new Map(report?.classes.map((review) => [review.id, review]) ?? []);
  const [filters, setFilters] = useState(emptyFilters);
  const [selectedReview, setSelectedReview] = useState<"needs_review" | "unavailable" | "">("");
  const reviewFilter = error ? "" : selectedReview;
  const branches = [...new Map(classes.filter((row) => row.branchId !== null).map((row) => [row.branchId!, row.branchTitle ?? "Unnamed branch"])).entries()]
    .sort((a, b) => a[1].localeCompare(b[1])).map(([value, label]) => ({ value, label }));
  const programs = [...new Map(classes.filter((row) => row.programId !== null).map((row) => [row.programId!, row.programLabel ?? "Unnamed program"])).entries()]
    .sort((a, b) => a[1].localeCompare(b[1])).map(([value, label]) => ({ value, label }));
  const { schoolYears, yearLevels } = classFilterOptions(classes);
  const controls: ClassFilterControl[] = [
    { name: "branch", label: "Branch", all: "All branches", options: [...branches, ...(classes.some((row) => row.branchId === null) ? [{ value: "unassigned", label: "Branch not assigned" }] : [])] },
    { name: "schoolYear", label: "School year", all: "All school years", options: schoolYears.map((value) => ({ value, label: value })) },
    { name: "yearLevel", label: "Year level", all: "All year levels", options: yearLevels },
    { name: "program", label: "Program", all: "All programs", options: [...programs, ...(classes.some((row) => row.programId === null) ? [{ value: "unassigned", label: "Program not assigned" }] : [])] },
    { name: "term", label: "Term", all: "All terms", options: [...termOptions(classes), ...(classes.some((row) => row.term == null) ? [{ value: "unassigned", label: "Term not assigned" }] : [])] },
    { name: "status", label: "Status", all: "All statuses", options: classStatusOptions },
  ];
  const matches = (filter: string, value: string | null | undefined) => !filter || (filter === "unassigned" ? value == null : value === filter);
  const rows = records.filter((row) => matches(filters.branch, row.branchId) && matches(filters.program, row.programId)
    && matches(filters.schoolYear, row.schoolYear) && matches(filters.yearLevel, row.yearLevel) && matches(filters.term, row.term) && matches(filters.status, row.status)
    && (!reviewFilter || reviews.get(row.id)?.state === reviewFilter));
  const activeFilters = Object.values(filters).some(Boolean) || Boolean(reviewFilter);

  const reviewOptions = ([
    { state: "needs_review", label: "Needs review", icon: TriangleAlert },
    { state: "unavailable", label: "Unavailable", icon: CircleAlert },
  ] as const).map((option) => ({
    ...option,
    count: report?.classes.filter((row) => row.state === option.state).length ?? 0,
  })).filter((option) => option.count || reviewFilter === option.state);

  return (
    <div className="@container [&_[role=searchbox]]:rounded-lg [&_[role=searchbox]]:border-slate-200">
      {error && <p role="alert" className="border-b border-amber-100 bg-amber-50 px-4 py-2 text-xs text-amber-900">{error}</p>}
      {archiveDialog}
      <InteractivePortalTable
        resetKey={JSON.stringify([filters, reviewFilter])}
        resetBehavior="page"
        toolbarLayout="single-row"
        grouping={grouping}
        rows={rows}
        columns={classColumns(reviews, loading, error, renderStatus)}
        rowKey={(record) => record.id}
        searchValue={searchValue}
        searchLabel="Search classes"
        searchPlaceholder="Search"
        searchContainerClassName="@4xl:w-1/3 @5xl:w-2/5 @4xl:max-w-xl"
        sortSelectClassName="col-start-2 row-start-1 w-24 @sm:w-28 @4xl:hidden"
        initialSort={{ column: "Class", direction: "asc" }}
        rowLabel="classes"
        emptyTitle={activeFilters ? "No classes match these filters" : "No class assignments yet"}
        className={cn(
          "table-auto @4xl:table-fixed [&_thead]:hidden [&_thead]:bg-slate-50 [&_thead]:text-slate-600 @4xl:[&_thead]:table-header-group",
          "[&_thead_th]:px-3 [&_thead_th]:py-2.5 [&_thead_button]:gap-1.5 [&_thead_button]:normal-case [&_thead_svg]:text-slate-400",
          "[&_th[scope=rowgroup]]:bg-violet-50/70 [&_th[scope=rowgroup]]:px-3 [&_th[scope=rowgroup]]:py-2",
          "[&_th[scope=rowgroup]>div]:text-xs [&_tbody_tr:hover_td]:bg-violet-50/40",
        )}
        cellClassName="px-3 py-3 align-middle"
        toolbarControls={
          <div role="group" aria-label="Class filters" className="col-span-2 flex min-w-0 flex-1 flex-wrap items-center gap-1 @sm:gap-2 @4xl:flex-nowrap">
            <ClassFilterMenu controls={controls} filters={filters} onChange={setFilters} />
            <div className="ml-auto flex flex-wrap items-center gap-1 @sm:gap-1.5 @4xl:shrink-0" aria-live="polite">
              {loading && !report && <span role="status" className="text-xs text-slate-500">Checking<span className="sr-only @xs:not-sr-only"> rosters</span>…</span>}
              {!error && reviewOptions.map(({ state, label, count, icon: Icon }) => (
                <Button
                  key={state}
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-pressed={reviewFilter === state}
                  title={`${label} across all classes (${count})`}
                  className="gap-1 rounded-lg border border-transparent bg-amber-50 text-xs text-amber-900 hover:bg-amber-100 aria-pressed:border-amber-500 aria-pressed:bg-amber-100 has-[>svg]:px-1.5 @sm:gap-1.5 @sm:has-[>svg]:px-2"
                  onClick={() => setSelectedReview(reviewFilter === state ? "" : state)}
                >
                  <Icon aria-hidden="true" className="size-3.5" />
                  <span className={reviewOptions.length > 1 ? "sr-only @lg:not-sr-only" : "sr-only @xs:not-sr-only"}>{label}</span>
                  <span className="font-semibold tabular-nums">{count}</span>
                </Button>
              ))}
              {!loading && !error && !reviewOptions.length && report?.classes.some((row) => row.state === "matched") &&
                <span className="inline-flex items-center gap-1 text-xs text-emerald-800"><Check aria-hidden="true" className="size-4" /><span><span className="sr-only @xs:not-sr-only">Rosters </span>matched</span></span>}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Refresh roster reviews"
              title="Refresh roster reviews"
              aria-disabled={loading}
              disabled={!classes.length}
              className="size-8 rounded-lg text-slate-500 hover:bg-violet-50 hover:text-violet-700 aria-disabled:cursor-wait @sm:size-9"
              onClick={() => { if (!loading) void refresh(); }}
            >
              <RefreshCw aria-hidden="true" className={loading ? "animate-spin motion-reduce:animate-none" : undefined} />
            </Button>
            {activeFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label="Clear filters"
                title="Clear filters"
                className="gap-1 text-xs text-violet-700 hover:bg-violet-50 hover:text-violet-900 has-[>svg]:px-2"
                onClick={() => { setFilters(emptyFilters); setSelectedReview(""); }}
              >
                <X aria-hidden="true" className="size-3.5" /><span className="sr-only @sm:not-sr-only">Clear</span>
              </Button>
            )}
          </div>
        }
      />
    </div>
  );
}
