"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Popover, Tabs } from "radix-ui";
import {
  ArrowUpRight, Check, CircleCheck, CircleHelp, Database, FileSpreadsheet, Flag,
  ListFilter, LoaderCircle, LockKeyhole, TriangleAlert, UserMinus, UserPlus, X,
} from "lucide-react";
import { getCrossMatchAdmissionOptions, updateCrossMatchEnrollmentAction } from "@/app/portal/classes/actions";
import { AddAdmittedStudentModal, type AdmittedStudentDefaults } from "@/app/portal/admission/admitted-student-form";
import { Button } from "@/components/ui/button";
import { InteractivePortalTable, type InteractiveTableColumn } from "@/components/portal/interactive-table";
import { StudentIdentity } from "@/components/portal/student-identity";
import { usePortalToast } from "@/components/portal/toasts";
import { cn, sanitizeInputText } from "@/lib/utils";
import { canAdmitRosterRow, canEnrollRosterRow, type ClassRosterComparison, type CrossMatchIssue, type DatabaseRosterStudent } from "@/lib/classes/roster-cross-match";

const issueLabels: Record<CrossMatchIssue, string> = {
  missing_number: "Missing student number", missing_name: "Missing name",
  duplicate_number: "Duplicate student number", duplicate_name: "Duplicate name in sheet",
  ambiguous_database: "Multiple database matches", not_found: "Not found in database",
  name_mismatch: "Name differs", not_enrolled: "Not enrolled in this class",
};

type ComparisonRow = ClassRosterComparison["rows"][number];
type Profile = { id: string; imageUrl: string | null; recordHref?: string | null };
export type CrossMatchManagement = {
  classId: string;
  classCode: string;
  spreadsheetUrl: string;
  locked: boolean;
  branchId: string;
  programId: string;
  academicLevel: AdmittedStudentDefaults["academicLevel"];
};
type Operation = "enroll" | "unenroll";

export function MatchingGuide() {
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button type="button" variant="ghost" size="icon-xs" aria-label="How matching works" title="How matching works" className="rounded-full text-slate-500 hover:bg-violet-50 hover:text-violet-700">
          <CircleHelp className="size-4" aria-hidden="true" />
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={6} collisionPadding={12} aria-label="How matching works"
          className="z-50 w-80 max-w-[calc(100vw-1.5rem)] space-y-2 rounded-xl border bg-card p-4 text-sm leading-5 text-slate-600 shadow-lg">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">How matching works</h3>
            <Popover.Close asChild>
              <Button type="button" variant="ghost" size="icon-xs" aria-label="Close guide"><X aria-hidden="true" /></Button>
            </Popover.Close>
          </div>
          <p>Each row in the INPUT sheet is matched by exact student number, including leading zeros.</p>
          <p>Names are checked in last name, first name order. Middle names and optional suffixes are ignored.</p>
          <p>Flagged rows count once even with several issues. The review total also includes enrolled students missing from the sheet.</p>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function ResultLabels({ issues }: { issues: readonly CrossMatchIssue[] }) {
  if (!issues.length) return (
    <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-800">
      <CircleCheck className="size-3.5" aria-hidden="true" />Matched
    </span>
  );
  return (
    <ul className="flex flex-wrap gap-1.5 text-xs font-medium">
      {issues.map((issue) => (
        <li key={issue} className={cn("inline-flex items-center gap-1.5 rounded-md px-2 py-1",
          issue === "name_mismatch" ? "bg-amber-50 text-amber-800" : "bg-red-50 text-red-800")}>
          <span className="size-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />{issueLabels[issue]}
        </li>
      ))}
    </ul>
  );
}

function DatabaseIdentity({ id, name, profile, enrolled, management }: {
  id: string; name: string; profile?: Profile; enrolled?: boolean; management?: CrossMatchManagement;
}) {
  const href = management && profile?.recordHref;
  const identity = (
    <StudentIdentity id={id} name={name || "Name not set"} imageUrl={profile?.imageUrl}
      nameClassName={cn("font-semibold text-slate-900", href && "transition-colors group-hover:text-violet-700 group-hover:underline group-hover:underline-offset-4")}
      secondary={enrolled !== undefined && (
        <span className={cn("mt-0.5 block text-xs", enrolled ? "text-slate-500" : "text-red-700")}>
          {enrolled ? "Enrolled" : "Not enrolled"}
        </span>
      )}
    />
  );
  return href ? (
    <Link href={href} prefetch={false} aria-label={`View student record for ${name}`}
      className="group inline-flex max-w-full items-center gap-2 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-500">
      {identity}<ArrowUpRight aria-hidden="true" className="size-3.5 shrink-0 text-slate-400 group-hover:text-violet-600" />
    </Link>
  ) : identity;
}

const tableStyles = {
  toolbarLayout: "single-row",
  sortSelectClassName: "col-start-2 row-start-1 w-24 @sm:w-32 @4xl:hidden",
  searchContainerClassName: "@4xl:w-1/2 @4xl:max-w-lg [&_input]:rounded-lg [&_input:placeholder-shown]:pr-2",
  cellClassName: "min-w-0 wrap-anywhere px-4 py-3 align-middle @max-4xl:p-0",
  className: cn(
    "table-fixed text-slate-700 [&_thead]:bg-slate-50 [&_thead]:text-slate-600 [&_thead]:normal-case",
    "[&_th_button]:gap-1.5 [&_th_button]:normal-case [&_th_svg]:text-slate-400 [&_tbody_tr:hover]:bg-violet-50/40",
    "@max-4xl:block @max-4xl:[&_thead]:hidden @max-4xl:[&_tbody]:block",
    "@max-4xl:[&_tbody_tr]:grid @max-4xl:[&_tbody_tr]:grid-cols-[minmax(0,1fr)_auto] @max-4xl:[&_tbody_tr]:items-center",
    "@xl:@max-4xl:[&_tbody_tr]:grid-cols-2 @xl:@max-4xl:[&_tbody_tr]:gap-x-4",
    "@max-4xl:[&_tbody_tr]:gap-x-2 @max-4xl:[&_tbody_tr]:gap-y-2.5 @max-4xl:[&_tbody_tr]:p-4 @max-4xl:[&_td[colspan]]:col-span-2",
  ),
} as const;

const actionStyle = "rounded-lg border-violet-200 text-xs text-violet-700 hover:bg-violet-50 hover:text-violet-900";
const removeStyle = "rounded-lg border-red-200 text-xs text-red-700 hover:bg-red-50 hover:text-red-900";
const lockedHint = "Reopen the class before changing enrollment.";

function sheetEmptyState(total: number, tab: string, filter: string) {
  if (!total) return { emptyTitle: "No students found in the Google Sheet", emptyDescription: "Check the INPUT sheet, then refresh the comparison." };
  if (filter) return { emptyTitle: "No rows with this issue", emptyDescription: "Clear the result filter to see the other rows." };
  if (tab === "review") return { emptyTitle: "No flagged sheet rows", emptyDescription: "Every sheet row matched an enrolled student." };
  return { emptyTitle: "No matched rows yet", emptyDescription: "Open Flagged to review the student numbers and names." };
}

export function RosterCrossMatchTable({ comparison, profiles = [], management }: {
  comparison: ClassRosterComparison;
  profiles?: readonly Profile[];
  management?: CrossMatchManagement;
}) {
  const router = useRouter();
  const notify = usePortalToast();
  const [filter, setFilter] = useState("");
  const [tab, setTab] = useState("sheet");
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const pendingRef = useRef(new Set<string>());
  const [confirmRemoval, setConfirmRemoval] = useState<string | null>(null);
  const [admission, setAdmission] = useState<Awaited<ReturnType<typeof getCrossMatchAdmissionOptions>> | null>(null);
  const [optionsError, setOptionsError] = useState(false);
  const loadingOptions = useRef(false);

  async function loadAdmissionOptions() {
    if (admission || loadingOptions.current) return;
    loadingOptions.current = true;
    setOptionsError(false);
    try {
      setAdmission(await getCrossMatchAdmissionOptions());
    } catch {
      setOptionsError(true);
    } finally {
      loadingOptions.current = false;
    }
  }

  const profileMap = new Map<string, Profile>();
  const duplicateIds = new Set<string>();
  for (const profile of profiles) {
    if (duplicateIds.has(profile.id)) continue;
    if (profileMap.has(profile.id)) { profileMap.delete(profile.id); duplicateIds.add(profile.id); }
    else profileMap.set(profile.id, profile);
  }
  const flaggedCount = comparison.rows.length - comparison.matchedCount;
  const views = [
    { key: "sheet", label: "Sheet roster", icon: FileSpreadsheet, count: comparison.rows.length, color: "bg-violet-100/80 text-violet-800" },
    { key: "review", label: "Flagged", icon: Flag, count: flaggedCount, color: "bg-amber-100/80 text-amber-900" },
    { key: "matched", label: "Matched", icon: CircleCheck, count: comparison.matchedCount, color: "bg-emerald-100/80 text-emerald-800" },
    { key: "missing", label: "Missing from sheet", icon: Database, count: comparison.missingStudents.length, color: "bg-red-100/80 text-red-800" },
  ];
  const issueCounts = new Map<CrossMatchIssue, number>();
  for (const row of comparison.rows) {
    for (const issue of row.issues) issueCounts.set(issue, (issueCounts.get(issue) ?? 0) + 1);
  }
  const rows = comparison.rows.filter(({ issues }) => {
    if (tab === "matched") return issues.length === 0;
    if (filter) return issues.includes(filter as CrossMatchIssue);
    return tab === "sheet" || issues.length > 0;
  });

  async function updateEnrollment(studentId: string, operation: Operation) {
    if (!management || management.locked || pendingRef.current.has(studentId)) return;
    pendingRef.current.add(studentId);
    setPending(new Set(pendingRef.current));
    try {
      const data = new FormData();
      data.set("classId", management.classId);
      data.set("studentId", studentId);
      data.set("operation", operation);
      data.set("expectedSpreadsheetUrl", management.spreadsheetUrl);
      const result = await updateCrossMatchEnrollmentAction(data);
      notify(result.message, result.success ? "success" : "error");
      if (result.success) { setConfirmRemoval(null); router.refresh(); }
    } catch {
      notify("Unable to update this class's enrollment. Refresh the comparison and try again.", "error");
    } finally {
      pendingRef.current.delete(studentId);
      setPending(new Set(pendingRef.current));
    }
  }

  function rowActions(row: ComparisonRow) {
    if (!management) return null;
    const { databaseId, issues } = row;
    const unsafe = issues.some((issue) => ["missing_number", "duplicate_number", "duplicate_name", "ambiguous_database"].includes(issue));
    if (unsafe || (issues.includes("not_enrolled") && !canEnrollRosterRow(row))) {
      return <span className="inline-block max-w-28 text-xs leading-4 text-slate-500">Check identity first</span>;
    }
    if (databaseId && issues.includes("not_enrolled")) {
      const saving = pending.has(databaseId);
      return (
        <Button type="button" variant="outline" size="sm" disabled={management.locked || saving}
          title={management.locked ? lockedHint : undefined} className={actionStyle}
          aria-label={`Enroll ${row.databaseName ?? row.sheetName} in this class`}
          onClick={() => { void updateEnrollment(databaseId, "enroll"); }}>
          {saving ? <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <UserPlus aria-hidden="true" />}
          {saving ? "Enrolling…" : "Enroll"}
        </Button>
      );
    }
    if (canAdmitRosterRow(row)) {
      const { classId, classCode, branchId, programId, academicLevel } = management;
      return management.locked ? (
        <Button size="sm" variant="outline" disabled title={lockedHint} className={actionStyle}>Admit</Button>
      ) : (
        <AddAdmittedStudentModal
          key={`${classId}:${row.studentNumber}`}
          options={admission?.options ?? null}
          lastSchools={admission?.lastSchools}
          lastSchoolsError={admission?.lastSchoolsError}
          onOpen={loadAdmissionOptions}
          optionsError={optionsError}
          defaults={{ studentNumber: sanitizeInputText(row.studentNumber).slice(0, 100), applicantType: "existing", branchId, programId, academicLevel }}
          spreadsheetContext={{ classId, classCode, studentName: sanitizeInputText(row.sheetName).slice(0, 240), sheetRow: row.rowNumber, spreadsheetUrl: management.spreadsheetUrl }}
          trigger={
            <Button type="button" variant="outline" size="sm" className={actionStyle}>
              <UserPlus aria-hidden="true" />Admit
            </Button>
          }
        />
      );
    }
    return <span aria-hidden="true" className="hidden text-slate-400 @4xl:inline">—</span>;
  }

  function removalAction(student: DatabaseRosterStudent) {
    const saving = pending.has(student.id);
    if (confirmRemoval === student.id && !management?.locked) return (
      <div className="space-y-1.5">
        <p className="text-xs text-slate-600">Remove from this class?</p>
        <div className="flex flex-wrap items-center justify-end gap-1">
          <Button type="button" size="sm" variant="outline" disabled={saving} className={removeStyle}
            onClick={() => { void updateEnrollment(student.id, "unenroll"); }}>
            {saving ? <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Check aria-hidden="true" />}
            Confirm
          </Button>
          <Button type="button" size="sm" variant="ghost" className="text-xs" disabled={saving} onClick={() => setConfirmRemoval(null)}>Cancel</Button>
        </div>
      </div>
    );
    return (
      <Button type="button" size="sm" variant="outline" disabled={management?.locked || saving}
        title={management?.locked ? lockedHint : undefined} aria-label={`Unenroll ${student.name} from this class`}
        className={removeStyle} onClick={() => setConfirmRemoval(student.id)}>
        <UserMinus aria-hidden="true" />Unenroll
      </Button>
    );
  }

  const comparisonColumns: InteractiveTableColumn<ComparisonRow>[] = [
    {
      header: "Sheet row", headerContent: "Row", sortLabel: "Row", sortValue: (row) => row.rowNumber,
      headerClassName: "w-20", className: "text-xs tabular-nums text-slate-500 @max-xl:col-start-2 @max-xl:row-start-1 @max-xl:self-start @max-xl:text-right @xl:@max-4xl:hidden",
      cell: (row) => <><span className="@4xl:hidden">Row </span>{row.rowNumber}</>,
    },
    {
      header: "Google Sheet", sortLabel: "ID", sortValue: (row) => row.studentNumber,
      headerClassName: "w-[24%]", className: "@max-4xl:col-start-1 @max-4xl:row-start-1",
      cell: (row) => (
        <div>
          <p className="font-medium text-slate-800">{row.sheetName || <span className="text-red-700">Missing name</span>}</p>
          <p className={cn("mt-0.5 flex items-center gap-1.5 text-xs tabular-nums text-slate-500", !row.studentNumber && "text-red-700")}>
            <FileSpreadsheet aria-hidden="true" className="size-3.5 shrink-0 text-emerald-700 @4xl:hidden" />
            {row.studentNumber || "Missing student number"}
            <span className="hidden @xl:@max-4xl:inline">· Row {row.rowNumber}</span>
          </p>
        </div>
      ),
    },
    {
      header: "Database record", sortLabel: "Name", sortValue: (row) => row.databaseName ?? "",
      className: "@max-xl:col-span-2",
      cell: (row) => row.databaseId && row.databaseName !== null ? (
        <DatabaseIdentity id={row.databaseId} name={row.databaseName} profile={profileMap.get(row.databaseId)}
          enrolled={row.enrolled} management={management} />
      ) : (
        <span className="inline-flex items-center gap-2 text-xs text-slate-500"><Database aria-hidden="true" className="size-3.5" />No unique database match</span>
      ),
    },
    {
      header: "Result", headerClassName: "w-1/4",
      sortValue: (row) => row.issues.length ? row.issues.map((issue) => issueLabels[issue]).join(" ") : "Matched",
      cell: (row) => <ResultLabels issues={row.issues} />,
    },
  ];
  const missingColumns: InteractiveTableColumn<DatabaseRosterStudent>[] = [
    {
      header: "Student number", sortLabel: "ID", sortValue: (student) => student.studentNumber ?? "", headerClassName: "w-[22%]",
      className: "@max-xl:col-span-2",
      cell: (student) => <span className={cn("tabular-nums text-slate-600", !student.studentNumber && "text-red-700")}>{student.studentNumber || "Not assigned"}</span>,
    },
    {
      header: "Database record", sortLabel: "Name", sortValue: (student) => student.name, className: "@max-xl:col-span-2",
      cell: (student) => <DatabaseIdentity id={student.id} name={student.name} profile={profileMap.get(student.id)} management={management} />,
    },
    {
      header: "Result", headerClassName: "w-[23%]",
      cell: () => <span className="inline-flex items-center gap-1.5 rounded-md bg-red-50 px-2 py-1 text-xs font-medium text-red-800">
        <TriangleAlert className="size-3.5 shrink-0" aria-hidden="true" />Missing from sheet
      </span>,
    },
  ];
  if (management) {
    if (tab !== "matched") {
      comparisonColumns.push({ header: "Actions", headerClassName: "w-36 text-right", className: "text-right", cell: rowActions });
    }
    missingColumns.push({ header: "Actions", headerClassName: "w-56 text-right", className: "text-right @max-4xl:has-[p]:col-span-2", cell: removalAction });
  }

  const missing = tab === "missing";
  const showIssueFilter = (tab === "sheet" || tab === "review") && (issueCounts.size > 0 || !!filter);
  const issueFilter = showIssueFilter && (
    <div className="col-span-2 flex min-w-0 items-center gap-2 @4xl:ml-auto">
      <div className="relative min-w-0 flex-1 @4xl:w-64">
        <ListFilter aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
        <select aria-label="Filter comparison results" value={filter} onChange={(event) => setFilter(event.target.value)}
          className="h-9 w-full rounded-lg border border-input bg-card pl-9 pr-3 text-xs font-medium text-slate-700 outline-none focus-visible:ring-2 focus-visible:ring-violet-400">
          <option value="">{tab === "review" ? "All flagged rows" : "All results"}</option>
          {Object.entries(issueLabels).map(([value, label]) => {
            const count = issueCounts.get(value as CrossMatchIssue) ?? 0;
            return count || filter === value ? <option key={value} value={value}>{label} ({count})</option> : null;
          })}
        </select>
      </div>
      {filter && (
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Clear result filter" title="Clear result filter" onClick={() => setFilter("")}>
          <X aria-hidden="true" />
        </Button>
      )}
    </div>
  );

  return (
    <Tabs.Root className="@container min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-card shadow-xs"
      value={tab} onValueChange={(value) => { setTab(value); setFilter(""); setConfirmRemoval(null); }}>
      <Tabs.List aria-label="Cross-match student lists"
        className="grid grid-cols-2 gap-1 border-b border-slate-200 bg-slate-50/80 p-1.5 @2xl:flex @2xl:gap-2 @2xl:px-3 @2xl:py-2">
        {views.map(({ key, label, icon: Icon, count, color }) => (
          <Tabs.Trigger key={key} value={key} className={cn(
            "flex min-w-0 items-center justify-between gap-1.5 rounded-lg border border-transparent px-2 py-2 text-left text-xs font-medium text-slate-600 transition-colors",
            "hover:bg-white/80 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-violet-500",
            "data-[state=active]:border-violet-200 data-[state=active]:bg-white data-[state=active]:text-violet-800 data-[state=active]:shadow-xs",
            "@sm:justify-start @sm:gap-2 @sm:px-3 @4xl:text-sm",
          )}>
            <Icon className="hidden size-4 shrink-0 @sm:block" aria-hidden="true" />
            {key === "missing" ? <span>Missing<span className="sr-only @xs:not-sr-only"> from sheet</span></span> : <span>{label}</span>}
            <span className={cn("min-w-5 rounded-md px-1.5 py-0.5 text-center text-xs font-semibold tabular-nums", count ? color : "bg-slate-200/70 text-slate-600")}>
              {count}
            </span>
          </Tabs.Trigger>
        ))}
      </Tabs.List>

      {management?.locked && (
        <p role="status" className="flex items-center gap-2 border-b border-amber-100 bg-amber-50 px-4 py-2 text-xs leading-5 text-amber-900">
          <LockKeyhole className="size-3.5 shrink-0" aria-hidden="true" />Reopen this class before changing enrollment.
        </p>
      )}
      <Tabs.Content value={tab} className="min-w-0 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-500">
        {missing ? (
          <InteractivePortalTable {...tableStyles} key="missing" rows={comparison.missingStudents} columns={missingColumns}
            rowKey={(student) => student.id} searchValue={(student) => `${student.name} ${student.studentNumber ?? ""}`}
            searchLabel="Search students missing from sheet" searchPlaceholder="Search roster" rowLabel="students"
            initialSort={{ column: "Database record", direction: "asc" }}
            toolbarControls={<p className="col-span-2 text-xs leading-5 text-slate-600 @4xl:ml-auto @4xl:self-center">Enrolled students with no matching number in the sheet.</p>}
            emptyTitle="No enrolled students are missing from the sheet"
            emptyDescription="No enrollment changes are needed here." />
        ) : (
          <InteractivePortalTable {...tableStyles} key="sheet" rows={rows} columns={comparisonColumns}
            rowKey={(row) => String(row.rowNumber)}
            searchValue={(row) => `${row.rowNumber} ${row.studentNumber} ${row.sheetName} ${row.databaseName ?? ""} ${row.issues.map((issue) => issueLabels[issue]).join(" ")}`}
            searchLabel="Search spreadsheet comparison" searchPlaceholder="Search roster" rowLabel="sheet rows"
            {...sheetEmptyState(comparison.rows.length, tab, filter)}
            resetKey={`${tab}-${filter}`} resetBehavior="page" initialSort={{ column: "Sheet row", direction: "asc" }}
            toolbarControls={issueFilter} />
        )}
      </Tabs.Content>
    </Tabs.Root>
  );
}
