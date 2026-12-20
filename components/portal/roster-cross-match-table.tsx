"use client";

// Shared by authorized admin and teacher class views; management is an explicit admin capability.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { Tabs } from "radix-ui";
import { ArrowUpRight, Check, CheckCheck, Database, FileSpreadsheet, ListFilter, LoaderCircle, ShieldCheck, TriangleAlert, UserMinus, UserPlus, Users, X } from "lucide-react";
import { updateCrossMatchEnrollmentAction } from "@/app/portal/classes/actions";
import { Button } from "@/components/ui/button";
import { InteractivePortalTable, type InteractiveTableColumn } from "@/components/portal/interactive-table";
import { StudentIdentity } from "@/components/portal/student-identity";
import { usePortalToast } from "@/components/portal/toasts";
import { cn } from "@/lib/utils";
import { canEnrollRosterRow, type ClassRosterComparison, type CrossMatchIssue, type DatabaseRosterStudent } from "@/lib/classes/roster-cross-match";

const issueLabels: Record<CrossMatchIssue, string> = {
  missing_number: "Missing student number", missing_name: "Missing name",
  duplicate_number: "Duplicate student number", duplicate_name: "Duplicate name in sheet",
  ambiguous_database: "Multiple database matches", not_found: "Not found in database",
  name_mismatch: "Name differs", not_enrolled: "Not enrolled in this class",
};

type ComparisonRow = ClassRosterComparison["rows"][number];
type Profile = { id: string; imageUrl: string | null; recordHref?: string | null };
export type CrossMatchManagement = { classId: string; spreadsheetUrl: string; locked: boolean };
type Operation = "enroll" | "unenroll";

function ResultLabels({ issues }: { issues: readonly CrossMatchIssue[] }) {
  return issues.length ? <ul className="flex flex-wrap gap-1.5 text-[11px] font-medium">
    {issues.map((issue) => <li key={issue} className={cn("inline-flex items-center gap-1.5 rounded-md px-2 py-1", issue === "name_mismatch" ? "bg-amber-50 text-amber-800" : "bg-red-50 text-red-800")}>
      <span className="size-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />{issueLabels[issue]}
    </li>)}
  </ul> : <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-800"><Check className="size-3" aria-hidden="true" />Matched</span>;
}

function DatabaseIdentity({ id, name, profile, management }: { id: string; name: string; profile?: Profile; management?: CrossMatchManagement }) {
  const identity = <StudentIdentity id={id} name={name || "Name not set"} imageUrl={profile?.imageUrl}
    nameClassName={management && profile?.recordHref ? "font-semibold text-violet-700 transition-colors group-hover:text-violet-900" : undefined} />;
  return management && profile?.recordHref ? <Link href={profile.recordHref} className="group flex min-w-0 items-center gap-2 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-500" aria-label={`View student record for ${name}`}>
    <span className="min-w-0 flex-1">{identity}</span><ArrowUpRight aria-hidden="true" className="size-3.5 shrink-0 text-slate-400 group-hover:text-violet-600" />
  </Link> : identity;
}

export function RosterCrossMatchTable({ comparison, profiles = [], enrolledCount, management }: {
  comparison: ClassRosterComparison;
  profiles?: readonly Profile[];
  enrolledCount?: number;
  management?: CrossMatchManagement;
}) {
  const filterId = useId();
  const router = useRouter();
  const notify = usePortalToast();
  const [filter, setFilter] = useState("");
  const [tab, setTab] = useState("sheet");
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const pendingRef = useRef(new Set<string>());
  const [confirmRemoval, setConfirmRemoval] = useState<string | null>(null);
  const profileMap = new Map<string, Profile>();
  const duplicateIds = new Set<string>();
  for (const profile of profiles) {
    if (duplicateIds.has(profile.id)) continue;
    if (profileMap.has(profile.id)) { profileMap.delete(profile.id); duplicateIds.add(profile.id); }
    else profileMap.set(profile.id, profile);
  }
  const flaggedCount = comparison.rows.filter((row) => row.issues.length > 0).length;
  const rows = comparison.rows.filter((row) => !filter || (filter === "matched" ? !row.issues.length
    : filter === "review" ? row.issues.length > 0 : row.issues.includes(filter as CrossMatchIssue)));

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
    const unsafe = row.issues.some((issue) => ["missing_number", "duplicate_number", "duplicate_name", "ambiguous_database"].includes(issue));
    if (!management || unsafe) return <span className="text-xs text-muted-foreground">{unsafe ? "Resolve identity issues first" : "—"}</span>;
    if (row.databaseId && row.issues.includes("not_enrolled")) {
      if (!canEnrollRosterRow(row)) return <span className="text-xs text-muted-foreground">Resolve identity issues first</span>;
      const saving = pending.has(row.databaseId);
      return <Button type="button" variant="outline" size="sm" disabled={management.locked || saving}
        title={management.locked ? "Reopen the class before changing enrollment." : undefined}
        aria-label={`Enroll ${row.databaseName ?? row.sheetName} in this class`}
        className="border-violet-200 text-xs text-violet-700 hover:bg-violet-50 hover:text-violet-900"
        onClick={() => { void updateEnrollment(row.databaseId!, "enroll"); }}>
        {saving ? <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <UserPlus aria-hidden="true" />}{saving ? "Enrolling…" : "Enroll"}
      </Button>;
    }
    if (row.issues.includes("not_found") && row.studentNumber) {
      const query = new URLSearchParams({ classId: management.classId, sheetStudentNumber: row.studentNumber, sheetStudentName: row.sheetName, openAddStudent: "1" });
      return management.locked ? <Button size="sm" variant="outline" disabled title="Reopen the class before changing enrollment.">Admit</Button>
        : <Button asChild variant="outline" size="sm" className="border-violet-200 text-xs text-violet-700 hover:bg-violet-50 hover:text-violet-900"><Link href={`/portal/admission?${query}`}><UserPlus aria-hidden="true" />Admit</Link></Button>;
    }
    return <span className="text-xs text-muted-foreground">{row.enrolled ? "Already enrolled" : "—"}</span>;
  }

  const comparisonColumns: InteractiveTableColumn<ComparisonRow>[] = [
    { header: "Sheet row", sortValue: (row) => row.rowNumber, className: "w-20", cell: (row) => <span className="inline-flex rounded-md bg-slate-100 px-2 py-1 font-mono text-[11px] text-slate-600">{row.rowNumber}</span> },
    { header: "Google Sheet student", sortValue: (row) => row.studentNumber, className: "min-w-52 max-w-72 whitespace-normal", cell: (row) => <div><p className={cn("font-mono text-xs font-medium", !row.studentNumber && "text-red-700")}>{row.studentNumber || "Missing student number"}</p><p className="mt-1.5 text-sm leading-5">{row.sheetName || <span className="text-red-700">Missing name</span>}</p></div> },
    { header: "Database record", sortValue: (row) => row.databaseName ?? "", className: "min-w-64 max-w-80 whitespace-normal", cell: (row) => row.databaseId && row.databaseName !== null ? <div>
      <DatabaseIdentity id={row.databaseId} name={row.databaseName} profile={profileMap.get(row.databaseId)} management={management} />
      <p className={cn("mt-1.5 pl-12 text-[11px]", row.enrolled ? "text-emerald-700" : "text-red-700")}>{row.enrolled ? "Enrolled in this class" : "Not enrolled in this class"}</p>
    </div> : <span className="text-xs text-muted-foreground">No unique database match</span> },
    { header: "Result", sortValue: (row) => row.issues.length ? row.issues.map((issue) => issueLabels[issue]).join(" ") : "Matched", className: "min-w-52 max-w-72 whitespace-normal", cell: (row) => <ResultLabels issues={row.issues} /> },
    ...(management ? [{ header: "Actions", className: "min-w-36 whitespace-normal", cell: rowActions }] : []),
  ];
  const missingColumns: InteractiveTableColumn<DatabaseRosterStudent>[] = [
    { header: "Student number", sortValue: (student) => student.studentNumber ?? "", cell: (student) => <span className={cn("font-mono text-xs", !student.studentNumber && "text-red-700")}>{student.studentNumber || "Not assigned"}</span> },
    { header: "Database record", sortValue: (student) => student.name, className: "min-w-64 whitespace-normal", cell: (student) => <DatabaseIdentity id={student.id} name={student.name} profile={profileMap.get(student.id)} management={management} /> },
    { header: "Result", cell: () => <span className="inline-flex items-center gap-1.5 rounded-md bg-red-50 px-2 py-1 text-[11px] font-medium text-red-800"><TriangleAlert className="size-3" aria-hidden="true" />Missing from sheet</span> },
    ...(management ? [{ header: "Actions", className: "min-w-44 whitespace-normal", cell: (student: DatabaseRosterStudent) => {
      const saving = pending.has(student.id);
      return confirmRemoval === student.id ? <div className="space-y-2"><p className="text-xs leading-5 text-slate-600">Remove from this class?</p><div className="flex items-center gap-1.5">
        <Button type="button" size="sm" variant="outline" disabled={saving} className="border-red-200 text-xs text-red-700 hover:bg-red-50 hover:text-red-900" onClick={() => { void updateEnrollment(student.id, "unenroll"); }}>{saving ? <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Check aria-hidden="true" />}Confirm</Button>
        <Button type="button" size="sm" variant="ghost" disabled={saving} onClick={() => setConfirmRemoval(null)}>Cancel</Button>
      </div></div> : <Button type="button" size="sm" variant="outline" disabled={management.locked || saving} title={management.locked ? "Reopen the class before changing enrollment." : undefined} aria-label={`Unenroll ${student.name} from this class`} className="border-red-200 text-xs text-red-700 hover:bg-red-50 hover:text-red-900" onClick={() => setConfirmRemoval(student.id)}><UserMinus aria-hidden="true" />Unenroll</Button>;
    } }] : []),
  ];
  const triggerClassName = "inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-500 transition-colors hover:text-violet-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 data-[state=active]:bg-white data-[state=active]:text-violet-800 data-[state=active]:shadow-xs sm:px-4 sm:text-sm";
  const panelClassName = "min-w-0 outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=inactive]:hidden";

  return <div className="min-w-0 space-y-5">
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4" aria-label="Cross-match summary">
      {[
        { label: "Sheet rows", value: comparison.rows.length, icon: FileSpreadsheet, color: "bg-violet-50 text-violet-600", active: tab === "sheet" && filter === "", onClick: () => { setTab("sheet"); setFilter(""); } },
        { label: "Matched", value: comparison.matchedCount, icon: CheckCheck, color: "bg-emerald-50 text-emerald-600", active: tab === "sheet" && filter === "matched", onClick: () => { setTab("sheet"); setFilter("matched"); } },
        { label: "Flagged sheet rows", value: flaggedCount, icon: TriangleAlert, color: "bg-amber-50 text-amber-700", active: tab === "sheet" && filter === "review", onClick: () => { setTab("sheet"); setFilter("review"); } },
        { label: "Missing from sheet", value: comparison.missingStudents.length, icon: UserMinus, color: "bg-red-50 text-red-600", active: tab === "missing", onClick: () => setTab("missing") },
      ].map(({ label, value, icon: Icon, color, active, onClick }) => <button key={label} type="button" aria-pressed={active} onClick={onClick} className={cn("min-w-0 rounded-xl border bg-card p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500", active ? "border-violet-200 bg-violet-50/30" : "border-slate-200/80 hover:border-violet-200")}>
        <span className="flex items-center justify-between gap-2"><span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", color)}><Icon className="size-4" aria-hidden="true" /></span><span className="text-2xl font-semibold tabular-nums tracking-tight">{value}</span></span><span className="mt-3 block text-xs font-medium text-slate-600">{label}</span>
      </button>)}
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs leading-5 text-muted-foreground">
      <p className="inline-flex items-center gap-1.5"><Users className="size-3.5" aria-hidden="true" />{enrolledCount ?? "—"} enrolled students<span aria-hidden="true" className="px-1">·</span>{comparison.issueCount} records need review</p>
      <p className="inline-flex items-center gap-1.5"><ShieldCheck className="size-3.5" aria-hidden="true" />Matched by student number</p>
    </div>
    {management?.locked && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-900">Reopen this class before enrolling or unenrolling students.</p>}
    <Tabs.Root value={tab} onValueChange={(value) => { setTab(value); setConfirmRemoval(null); }} className="min-w-0 space-y-4">
      <Tabs.List aria-label="Cross-match student lists" className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl bg-slate-100/80 p-1">
        <Tabs.Trigger value="sheet" className={triggerClassName}><FileSpreadsheet className="size-4" aria-hidden="true" />Sheet roster<span className="rounded-md bg-slate-200/70 px-1.5 py-0.5 text-[10px] tabular-nums">{comparison.rows.length}</span></Tabs.Trigger>
        <Tabs.Trigger value="missing" className={triggerClassName}><Database className="size-4" aria-hidden="true" />Missing from sheet<span className={cn("rounded-md px-1.5 py-0.5 text-[10px] tabular-nums", comparison.missingStudents.length ? "bg-red-100 text-red-700" : "bg-slate-200/70")}>{comparison.missingStudents.length}</span></Tabs.Trigger>
      </Tabs.List>
      <Tabs.Content value="sheet" forceMount className={panelClassName}>
        <section className="@container min-w-0 overflow-hidden rounded-2xl border border-slate-200/80 bg-card shadow-xs" aria-labelledby={`${filterId}-sheet-heading`}>
          <div className="border-b border-slate-100 px-4 py-4 sm:px-5"><h3 id={`${filterId}-sheet-heading`} className="text-sm font-semibold">Spreadsheet roster</h3><p className="mt-1 text-xs leading-5 text-muted-foreground">Names follow Last name, First name Middle name. Middle names and optional suffixes are ignored when checking the name.</p></div>
          <InteractivePortalTable rows={rows} columns={comparisonColumns} rowKey={(row) => String(row.rowNumber)}
            searchValue={(row) => `${row.rowNumber} ${row.studentNumber} ${row.sheetName} ${row.databaseName ?? ""} ${row.issues.map((issue) => issueLabels[issue]).join(" ")}`}
            searchLabel="Search spreadsheet comparison" searchPlaceholder="Search student number or name..." rowLabel="sheet rows"
            emptyTitle={comparison.rows.length ? "No sheet rows match these filters" : "No students found in the Google Sheet"}
            resetKey={filter} initialSort={{ column: "Sheet row", direction: "asc" }} className={management ? "min-w-240" : "min-w-200"}
            toolbarLayout="single-row" toolbarControls={<div className="flex min-w-0 items-center gap-2 @4xl:ml-auto">
              <label htmlFor={filterId} className="sr-only">Filter comparison results</label>
              <div className="relative min-w-0 flex-1 @4xl:w-60"><ListFilter className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <select id={filterId} value={filter} onChange={(event) => setFilter(event.target.value)} className="h-9 w-full rounded-md border border-input bg-background pl-9 pr-7 text-xs outline-none focus-visible:ring-2 focus-visible:ring-violet-400"><option value="">All results</option><option value="review">Needs review</option><option value="matched">Matched</option>{Object.entries(issueLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
              </div>
              {filter && <Button type="button" variant="ghost" size="sm" className="shrink-0 text-xs text-slate-500" onClick={() => setFilter("")}><X className="size-3.5" aria-hidden="true" />Clear</Button>}
            </div>} />
        </section>
      </Tabs.Content>
      <Tabs.Content value="missing" forceMount className={panelClassName}>
        <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200/80 bg-card shadow-xs" aria-labelledby={`${filterId}-missing-heading`}>
          <div className="border-b border-slate-100 px-4 py-4 sm:px-5"><h3 id={`${filterId}-missing-heading`} className="text-sm font-semibold">Enrolled students missing from the spreadsheet</h3><p className="mt-1 text-xs leading-5 text-muted-foreground">These class members have no matching student number in the sheet roster.{management ? " Review their records before removing them from this class." : " Ask an administrator to review their enrollment."}</p></div>
          <InteractivePortalTable rows={comparison.missingStudents} columns={missingColumns} rowKey={(student) => student.id}
            searchValue={(student) => `${student.name} ${student.studentNumber ?? ""}`} searchLabel="Search students missing from sheet"
            searchPlaceholder="Search name or student number..." rowLabel="students" initialSort={{ column: "Database record", direction: "asc" }}
            className={management ? "min-w-200" : "min-w-160"} emptyTitle="No enrolled students are missing from the sheet" />
        </section>
      </Tabs.Content>
    </Tabs.Root>
  </div>;
}
