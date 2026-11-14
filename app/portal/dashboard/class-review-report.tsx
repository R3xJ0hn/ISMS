"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, ArrowUpRight, ClipboardCheck, Link2Off, LoaderCircle, RefreshCw, ShieldCheck, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InteractivePortalTable, type InteractiveTableColumn } from "@/components/portal/interactive-table";
import { formatTerm } from "@/lib/academic-levels";
import { formatDateTime } from "@/lib/utils";
import type { ClassRosterReview } from "@/lib/classes/roster-review";
import { useClassRosterReviews } from "../classes/use-class-roster-reviews";

const columns: InteractiveTableColumn<ClassRosterReview>[] = [
  { header: "Class", sortValue: (row) => `${row.classCode} ${row.subjectName}`, className: "min-w-48 max-w-72 whitespace-normal", cell: (row) => (
    <Link href={`/portal/classes/${row.id}?tab=cross-match`} prefetch={false} className="group block rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-500">
      <span className="inline-flex rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600">{row.classCode}</span><span className="mt-1.5 block font-semibold text-violet-700 transition-colors group-hover:text-violet-900">{row.subjectName}</span><span className="mt-1 block text-xs text-muted-foreground">{row.sectionName}</span>
    </Link>
  ) },
  { header: "School year / Term", sortValue: (row) => `${row.schoolYear} ${row.term ?? ""}`, cell: (row) => <div><p>{row.schoolYear}</p><p className="mt-1 text-xs text-muted-foreground">{formatTerm(row.term)}</p></div> },
  { header: "Teacher", sortValue: (row) => row.teacherName, className: "max-w-56 whitespace-normal", cell: (row) => row.teacherName },
  { header: "Review", sortValue: (row) => row.issueCount ?? -1, className: "min-w-64 whitespace-normal", cell: (row) => (
    <div>
      <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium ${row.state === "needs_review" && row.severity === "attention" ? "bg-rose-50 text-rose-800" : row.state === "not_connected" ? "bg-slate-100 text-slate-600" : "bg-amber-50 text-amber-800"}`}>
        <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
        {row.state === "needs_review" ? `Needs review (${row.issueCount})` : row.state === "unavailable" ? "Unable to check" : "Not connected"}
      </span>
      <p className="mt-2 text-xs leading-5 text-muted-foreground">{row.state === "needs_review"
        ? `${row.issueRows} sheet rows flagged · ${row.missingStudents} enrolled students missing from the sheet${row.nameDifferences ? ` · ${row.nameDifferences} name differences` : ""}`
        : row.message ?? "Connect a Google Sheet to check this class."}</p>
    </div>
  ) },
];

export function ClassReviewReport() {
  const { report, loading, error, refresh } = useClassRosterReviews();
  const [category, setCategory] = useState("needs_review");
  const classes = report?.classes ?? [];
  const flagged = classes.filter((row) => row.state === "needs_review");
  const unavailable = classes.filter((row) => row.state === "unavailable");
  const disconnected = classes.filter((row) => row.state === "not_connected");
  const matchedCount = classes.filter((row) => row.state === "matched").length;
  const rows = classes.filter((row) => row.state === category).sort((left, right) =>
    Number(right.severity === "attention") - Number(left.severity === "attention") ||
    (right.issueCount ?? 0) - (left.issueCount ?? 0) || left.subjectName.localeCompare(right.subjectName));

  return (
    <section aria-labelledby="class-review-report-heading" className="min-w-0 overflow-hidden rounded-2xl border border-slate-200/80 bg-card shadow-sm shadow-slate-200/40">
      <div className="flex flex-wrap items-start justify-between gap-4 px-4 py-5 sm:px-6">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600"><ClipboardCheck aria-hidden="true" className="size-5" /></span>
          <div className="min-w-0">
            <h2 id="class-review-report-heading" className="font-semibold tracking-tight">Classes needing review</h2>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">Compare spreadsheet rosters with saved class enrollment.</p>
            {report && <p className="mt-1 text-[11px] leading-5 text-muted-foreground">Last report <time dateTime={report.checkedAt}>{formatDateTime(report.checkedAt)}</time></p>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" aria-disabled={loading} className="rounded-lg border-slate-200 bg-white aria-disabled:cursor-wait aria-disabled:opacity-50" onClick={() => { if (!loading) void refresh(); }}><RefreshCw aria-hidden="true" className={loading ? "animate-spin motion-reduce:animate-none" : undefined} />{loading ? "Checking rosters…" : "Refresh review"}</Button>
          <Button asChild variant="ghost" size="sm" className="rounded-lg text-slate-600"><Link href="/portal/classes">Manage Classes<ArrowUpRight aria-hidden="true" /></Link></Button>
        </div>
      </div>
      {error && <p role="alert" className="m-5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{error}{report ? " Showing the previous report below." : ""}</p>}
      {loading && !report && <p role="status" className="mx-4 mb-5 flex items-center gap-2 rounded-xl bg-slate-50 p-4 text-sm text-muted-foreground sm:mx-6"><LoaderCircle aria-hidden="true" className="size-4 shrink-0 animate-spin motion-reduce:animate-none" />Checking connected class spreadsheets…</p>}
      {report && <>
        <div role="group" className="grid gap-2 px-4 pb-4 sm:grid-cols-3 sm:gap-3 sm:px-6" aria-label="Class review category">
          {[
            { value: "needs_review", label: "Needs review", count: flagged.length, icon: ClipboardCheck, color: flagged.some((row) => row.severity === "attention") ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-700" },
            { value: "unavailable", label: "Unable to check", count: unavailable.length, icon: TriangleAlert, color: "bg-amber-50 text-amber-700" },
            { value: "not_connected", label: "Not connected", count: disconnected.length, icon: Link2Off, color: "bg-slate-100 text-slate-600" },
          ].map(({ value, label, count, icon: Icon, color }) => (
            <button key={value} type="button" aria-pressed={category === value} onClick={() => setCategory(value)} className={`group flex min-w-0 items-center gap-3 rounded-xl border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 ${category === value ? "border-violet-200 bg-violet-50/60" : "border-slate-200/80 bg-white hover:bg-slate-50"}`}>
              <span className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${color}`}><Icon className="size-4" aria-hidden="true" /></span>
              <span className="min-w-0 flex-1"><span className="block text-xs font-medium text-slate-600">{label}</span><span className="mt-0.5 block text-xl font-semibold tabular-nums tracking-tight text-slate-900">{count}</span></span>
              <ArrowRight aria-hidden="true" className={`size-4 shrink-0 transition-colors ${category === value ? "text-violet-600" : "text-slate-300 group-hover:text-slate-500"}`} />
            </button>
          ))}
        </div>
        <p className="flex items-start gap-2 px-4 pb-5 text-xs leading-5 text-muted-foreground sm:px-6"><ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-emerald-600" /><span><span className="font-medium text-slate-700">{matchedCount} {matchedCount === 1 ? "class has" : "classes have"} no roster issues.</span> Refresh to check the latest spreadsheet records.</span></p>
        <InteractivePortalTable rows={rows} columns={columns} rowKey={(row) => row.id} searchValue={(row) => `${row.classCode} ${row.subjectName} ${row.sectionName} ${row.teacherName} ${row.schoolYear} ${formatTerm(row.term)}`}
          searchLabel="Search class review report" searchPlaceholder="Search class code, subject, or teacher..." rowLabel="classes" resetKey={category}
          emptyTitle={classes.length ? "No classes in this review category" : "No classes have been created yet"} className="min-w-200"
        />
      </>}
    </section>
  );
}
