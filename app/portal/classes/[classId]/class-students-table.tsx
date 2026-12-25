"use client";

import Link from "next/link";
import { ChevronDown, ChevronsRight, CircleAlert, Download, FileSpreadsheet, RefreshCw } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { useRef, useState, type ReactNode } from "react";
import { InteractivePortalTable, type InteractiveTableColumn } from "@/components/portal/interactive-table";
import { StudentIdentity } from "@/components/portal/student-identity";
import { usePortalToast } from "@/components/portal/toasts";
import { Button } from "@/components/ui/button";
import type { EnrolledClassStudent } from "@/lib/classes/enrolled-grades";
import type { ClassGradeExportDetails } from "@/lib/classes/grade-export";
import { classGradeFields, getClassGradeSortValue, getClassGradeValue } from "@/lib/classes/presentation";
import { cn } from "@/lib/utils";

type RosterProps = {
  students: EnrolledClassStudent[];
  exportDetails: ClassGradeExportDetails;
  refreshHref: string;
  gradeError?: string;
};

function gradeText(value?: string | null) {
  return value?.trim() || <span className="font-normal text-slate-400">—</span>;
}

function Equivalent({ grades }: Pick<EnrolledClassStudent, "grades">) {
  if (!grades) return <span className="text-xs font-medium text-amber-800">No match</span>;
  if (!grades.remarks?.trim()) return gradeText(null);
  return (
    <span className="inline-block min-w-14 rounded-md bg-violet-100/70 px-2 py-1 font-semibold text-violet-900">
      {grades.remarks}
    </span>
  );
}

function studentColumns(
  { periods, gradeAvailability }: ClassGradeExportDetails,
  expanded: boolean,
  toggle: ReactNode,
) {
  const columns: InteractiveTableColumn<EnrolledClassStudent>[] = [
    {
      header: "Student number",
      headerContent: <><span className="@lg:hidden">No.</span><span className="hidden @lg:inline">Student number</span></>,
      sortValue: (student) => student.studentNumber,
      headerClassName: cn("px-1.5 @md:pl-5", expanded ? "w-17 min-w-17 @md:w-32 @md:min-w-32" : "w-17 @xs:w-[21%]"),
      className: "px-1.5 text-xs text-slate-600 @md:pl-5 @md:text-sm",
      cell: (student) => student.studentNumber || "Not assigned",
    },
    {
      header: "Student",
      sortValue: (student) => student.name,
      headerClassName: cn(
        "sticky left-0 z-10 bg-slate-50 px-2",
        expanded ? "w-28 min-w-28 @xs:w-36 @xs:min-w-36 @sm:w-44 @sm:min-w-44 @2xl:w-56 @2xl:min-w-56 @5xl:w-[25%]" : "w-[41%] @xs:w-[43%] @sm:w-[46%]",
      ),
      className: "sticky left-0 bg-card",
      cell: (student) => (
        <Link
          href={`/portal/students/record/${student.id}`}
          prefetch={false}
          className="group block w-fit max-w-full rounded-md outline-none focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 @max-sm:[&>div]:gap-1.5 @max-sm:[&_[data-slot=avatar]]:size-7"
        >
          <StudentIdentity
            id={student.id}
            name={student.name}
            imageUrl={student.imageUrl}
            nameClassName="text-xs font-semibold text-slate-900 transition-colors group-hover:text-violet-700 group-hover:underline group-hover:underline-offset-4 @sm:text-sm"
          />
        </Link>
      ),
    },
    {
      header: "Equivalent",
      headerContent: <><span className="@md:hidden">Equiv.</span><span className="hidden @md:inline">Equivalent</span></>,
      headerActions: toggle,
      headerClassName: cn(
        "bg-violet-50 px-1 py-2 text-violet-800 @sm:px-2 @md:pr-4 [&_button]:justify-center",
        expanded && "w-25 min-w-25 @sm:w-36 @sm:min-w-36 @2xl:w-56 @2xl:min-w-56",
      ),
      className: "bg-violet-50/50 text-center",
      sortValue: ({ grades }) => getClassGradeSortValue(grades?.remarks),
      cell: ({ grades }) => gradeAvailability === "Available" ? <Equivalent grades={grades} /> : gradeText(null),
    },
  ];
  if (expanded) {
    for (const [header, field] of classGradeFields(periods)) {
      const average = field === "average";
      columns.push({
        header: average ? "Final average" : header,
        headerClassName: cn(
          "min-w-24 px-2 [&_button]:justify-center [&_button]:text-center",
          average && "bg-violet-50 text-violet-800",
        ),
        className: cn("text-center", average && "bg-violet-50/50 font-semibold text-slate-900"),
        sortValue: ({ grades }) => getClassGradeSortValue(getClassGradeValue(grades, field), true),
        cell: ({ grades }) => gradeText(getClassGradeValue(grades, field)),
      });
    }
  }
  return columns;
}

function ExportGrades({ students, exportDetails }: Pick<RosterProps, "students" | "exportDetails">) {
  const notify = usePortalToast();
  const exportingRef = useRef(false);
  const [exporting, setExporting] = useState(false);

  async function exportExcel() {
    if (exportingRef.current || !students.length) return;
    exportingRef.current = true;
    setExporting(true);
    try {
      const [exporter, XLSX] = await Promise.all([
        import("@/lib/classes/grade-export"),
        import("xlsx"),
      ]);
      XLSX.writeFile(
        exporter.createClassGradesWorkbook(exportDetails, students),
        exporter.classGradesExportFilename(exportDetails.classCode),
        { bookType: "xlsx", compression: true },
      );
    } catch {
      notify("Unable to export class grades right now. Please try again.", "error");
    } finally {
      exportingRef.current = false;
      setExporting(false);
    }
  }

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Button size="sm" type="button" disabled={!students.length || exporting} aria-busy={exporting} title="Export"
          className="h-9 bg-violet-700 text-white hover:bg-violet-800">
          <Download aria-hidden="true" />
          <span className="sr-only @md:not-sr-only">{exporting ? "Exporting..." : "Export"}</span>
          <ChevronDown aria-hidden="true" className="hidden @md:block" />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6}
          className="z-[80] max-w-[calc(100vw-2rem)] rounded-lg border border-border bg-card p-1 text-card-foreground shadow-lg">
          <DropdownMenu.Label className="px-3 py-2 text-xs text-muted-foreground">
            All enrolled students ({students.length})
          </DropdownMenu.Label>
          <DropdownMenu.Item onSelect={exportExcel} disabled={exporting}
            className="flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm outline-none focus:bg-muted">
            <FileSpreadsheet aria-hidden="true" className="size-4 text-emerald-700" />
            Excel (.xlsx)
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function ClassStudentsTable({ students, exportDetails, refreshHref, gradeError }: RosterProps) {
  const [showGrades, setShowGrades] = useState(false);
  const [onlyUnmatched, setOnlyUnmatched] = useState(false);
  const { gradeAvailability } = exportDetails;
  const available = gradeAvailability === "Available";
  const expanded = available && showGrades;
  const unmatched = expanded ? students.filter((student) => !student.grades) : [];
  const filtered = onlyUnmatched && unmatched.length > 0;
  const toggle = available && students.length > 0 && (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      aria-expanded={expanded}
      aria-label={expanded ? "Hide grades" : "Show grades"}
      title={expanded ? "Hide grades" : "Show grades"}
      onClick={() => {
        setShowGrades(!expanded);
        setOnlyUnmatched(false);
      }}
      className="h-8 gap-1 bg-violet-100 text-xs text-violet-800 hover:bg-violet-200 hover:text-violet-950 has-[>svg]:px-2"
    >
      <span className="hidden @2xl:inline">{expanded ? "Hide grades" : "Show grades"}</span>
      <ChevronsRight aria-hidden="true" className={cn("size-3.5 transition-transform motion-reduce:transition-none", expanded && "rotate-180")} />
    </Button>
  );

  const unmatchedFilter = unmatched.length > 0 && (
    <Button
      type="button"
      variant="ghost"
      size="xs"
      title={filtered ? "Show all students" : "Show only unmatched students"}
      aria-label={`Unmatched students (${unmatched.length})`}
      aria-pressed={filtered}
      onClick={() => setOnlyUnmatched(!filtered)}
      className="gap-1 border border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100 aria-pressed:border-amber-500 aria-pressed:bg-amber-200"
    >
      <CircleAlert aria-hidden="true" className="size-3.5" />{unmatched.length}
    </Button>
  );

  return (
    <section aria-label="Class roster" className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-card shadow-sm">
      {gradeAvailability === "Unavailable" && (
        <div role="alert" className="mx-4 mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <div className="min-w-0 wrap-anywhere">
            <p className="font-semibold">Unable to load class grades</p>
            <p className="mt-1">{gradeError} Excel exports will mark grades as unavailable.</p>
          </div>
        </div>
      )}
      <InteractivePortalTable
        rows={filtered ? unmatched : students}
        columns={studentColumns(exportDetails, expanded, toggle)}
        rowKey={(student) => student.id}
        searchValue={(student) => `${student.name} ${student.studentNumber ?? ""} ${student.grades?.remarks ?? ""}`}
        searchLabel="Search enrolled students"
        searchPlaceholder="Search"
        searchContainerClassName="w-auto min-w-0 flex-1 sm:min-w-0 sm:max-w-xl [&_input:placeholder-shown]:pr-2"
        toolbarControls={
          <div className="ml-auto flex items-center gap-1.5 @sm:gap-2">
            {unmatchedFilter}
            <Button asChild variant="outline" size="sm" className="h-9">
              <a href={refreshHref} title="Refresh grades">
                <RefreshCw aria-hidden="true" />
                <span className="sr-only @lg:not-sr-only">Refresh grades</span>
              </a>
            </Button>
            <ExportGrades students={students} exportDetails={exportDetails} />
          </div>
        }
        initialSort={{ column: "Student", direction: "asc" }}
        rowLabel="students"
        emptyTitle="No students enrolled in this class"
        className={cn(
          "text-slate-700 tabular-nums [&_thead]:bg-slate-50 [&_thead]:text-slate-600",
          "[&_th_button]:gap-1 [&_th_button]:normal-case [&_th_button]:wrap-anywhere [&_th_button]:whitespace-normal",
          "[&_th[aria-sort]_button:first-child_svg]:text-slate-400 [&_tbody_tr:hover_td]:bg-violet-50",
          !expanded && "table-fixed",
        )}
        cellClassName="wrap-anywhere px-2 py-3 align-middle"
        resetKey={filtered ? "unmatched" : "all"}
        resetBehavior="page"
      />
    </section>
  );
}
