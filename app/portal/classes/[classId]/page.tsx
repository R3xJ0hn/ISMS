import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ChevronDown, FileSpreadsheet, Pencil, TriangleAlert, Users } from "lucide-react";
import { PortalFormPage } from "@/components/portal/page-header";
import { RosterCrossMatchView } from "@/components/portal/roster-cross-match-view";
import { Button } from "@/components/ui/button";
import { formatAcademicLevel, formatTerm } from "@/lib/academic-levels";
import { getManagedClassView, type ManagedClassCrossMatch } from "@/lib/classes/class-view";
import { rosterReviewSummary } from "@/lib/classes/roster-cross-match";
import { gradeRosterStudent, mergeEnrolledStudentGrades } from "@/lib/classes/enrolled-grades";
import { getClassStatusOption } from "@/lib/classes/presentation";
import { normalizeSpreadsheetUrl } from "@/lib/classes/validation";
import { getEmployeeFullName } from "@/lib/employees/names";
import { cn } from "@/lib/utils";
import { archivedRecord } from "@/lib/classes/archived-grades";
import { archiveHistory } from "@/lib/classes/grade-archive";
import { formatRosterSurname } from "@/lib/classes/roster-cross-match";
import { ArchiveControls } from "../grade-archive-dialog";
import { ClassStatusEditor } from "../class-status-select";
import { ClassStudentsTable } from "./class-students-table";

async function RosterReviewBadge({ comparison, href }: {
  comparison: Promise<ManagedClassCrossMatch>;
  href?: string;
}) {
  const result = await comparison;
  const review = result.success ? rosterReviewSummary(result.comparison) : null;
  if (review?.issueCount === 0) return null;
  const label = review ? `Needs review (${review.issueCount})` : "Roster check unavailable";
  const detail = result.success
    ? `${review?.issueRows} flagged on the sheet · ${review?.missingStudents} missing from the sheet`
    : result.message;
  const className = cn(
    "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium",
    review?.severity === "attention" ? "border-red-200 bg-red-50 text-red-800" : "border-amber-200 bg-amber-50 text-amber-900",
  );
  const content = <><TriangleAlert aria-hidden="true" className="size-3.5" />{label}</>;
  return href ? (
    <Link href={href} prefetch={false} title={detail} aria-label={`${label}. Open Google Sheets cross-match`}
      className={cn(className, "hover:underline focus-visible:outline-2 focus-visible:outline-violet-500")}>
      {content}
    </Link>
  ) : <span title={detail} className={className}>{content}</span>;
}

export default async function ManagedClassPage({ params, searchParams }: {
  params: Promise<{ classId: string }>;
  searchParams?: Promise<{ tab?: string }>;
}) {
  const crossMatchSelected = (await searchParams)?.tab === "cross-match";
  const view = await getManagedClassView((await params).classId, crossMatchSelected);
  if (!view) notFound();
  const { record, crossMatch, comparison, summary } = view;
  const href = `/portal/classes/${record.id}`;
  const crossMatchHref = `${href}?tab=cross-match`;
  const { canManage, connected, label } = view;
  const showSheetHelp = !connected && !label;
  const archive = record.archives[0];
  const history = archive ? await archiveHistory(record.id) : [];
  const target = { id: String(record.id), classCode: record.classCode, status: record.status, canManage,
    archiveVersion: archive?.version ?? 0, spreadsheetLinked: connected };
  const saved = new Map(archive?.grades.map(grade => [grade.studentId, archivedRecord(grade)]));
  const template = {
    periods: record.calendar.periods.map(p => p.name),
    students: record.students.map(({ student }) => {
      const grade = saved.get(student.id);
      return {
        studentNumber: student.studentNumber, lastName: formatRosterSurname(student),
        firstName: student.firstName, middleName: student.middleName,
        values: grade ? [
          ...record.calendar.periods.map(p => grade.periodGrades[p.key] ?? ""),
          grade.average ?? "", grade.remarks ?? "", grade.note ?? "",
        ] : [],
      };
    }),
  };
  const spreadsheetUrl = record.spreadsheetUrl ? normalizeSpreadsheetUrl(record.spreadsheetUrl) : null;
  const status = getClassStatusOption(record.status) ?? getClassStatusOption("ongoing")!;
  const gradeAvailability = summary?.success ? "Available" : label ?? (connected ? "Unavailable" : "No Google Sheet connected");
  const term = formatTerm(record.term);
  const yearLevel = formatAcademicLevel(record.yearLevel);
  const teacher = getEmployeeFullName(record.teacher.employee);
  const branch = record.branch?.title ?? "Not assigned";
  const programCode = record.program?.code;
  const section = programCode && !record.sectionName.toLowerCase().startsWith(programCode.toLowerCase())
    ? `${programCode} · ${record.sectionName}`
    : record.sectionName;
  const details = [
    { label: "Subject", value: record.subjectName },
    { label: "Program", value: record.program ? `${record.program.code} — ${record.program.label}` : "Not assigned" },
    { label: "Year level", value: yearLevel },
  ];
  const students = crossMatchSelected ? [] : mergeEnrolledStudentGrades(
    record.students.map(gradeRosterStudent),
    summary?.success ? summary.students : [],
  );
  const exportDetails = {
    periods: record.calendar.periods, classCode: record.classCode, subjectName: record.subjectName,
    schoolYear: record.schoolYear, term, program: record.program?.code ?? "Not assigned",
    yearLevel, sectionName: record.sectionName, branch, teacher, gradeAvailability,
  };

  return (
    <PortalFormPage
      backHref={crossMatchSelected ? href : "/portal/classes"}
      backLabel={crossMatchSelected ? "Back to class roster" : "Back to Manage Classes"}
      label="Class view"
      title={record.subjectName}
      description={`${record.schoolYear} · ${term} · ${record.classCode}`}
      className="@container min-w-0 gap-4"
    >
      <details className="group rounded-xl border border-slate-200 bg-slate-50/70">
        <summary
          aria-describedby={showSheetHelp ? "class-sheet-help" : undefined}
          className="group/summary relative grid cursor-pointer list-none grid-cols-[1fr_auto_auto] items-center gap-x-2.5 gap-y-1.5 rounded-xl p-3 outline-none focus-visible:ring-2 focus-visible:ring-violet-400 @3xl:grid-cols-[auto_1fr_auto_auto] @3xl:px-4 [&::-webkit-details-marker]:hidden"
        >
          <span className="wrap-anywhere text-sm font-semibold text-slate-900">{section}</span>
          <span className="col-span-3 row-start-2 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 @3xl:col-span-1 @3xl:row-start-auto @3xl:border-l @3xl:border-slate-300 @3xl:pl-3 @3xl:text-sm">
            <span className="wrap-anywhere">{teacher}</span>
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-600">
              <Users aria-hidden="true" className="size-3.5 text-violet-600" />
              {record.students.length} {record.students.length === 1 ? "student" : "students"} enrolled
            </span>
            {connected && comparison && (
              <Suspense fallback={<span className="text-xs text-slate-500">Checking roster…</span>}>
                <RosterReviewBadge comparison={comparison} href={crossMatchSelected ? undefined : crossMatchHref} />
              </Suspense>
            )}
            {label && <span className={cn("rounded-full px-2 py-1 text-xs font-medium", archive ? "bg-violet-100 text-violet-900" : "bg-amber-100 text-amber-900")}>{label}</span>}
            {showSheetHelp && (
              <span className="group/sheet inline-flex cursor-help items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-900 @3xl:relative">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-amber-500" />
                No Google Sheet connected
                <span
                  id="class-sheet-help"
                  role="tooltip"
                  className="invisible absolute top-full left-3 z-40 w-[min(21rem,calc(100%-1.5rem))] pt-1.5 group-hover/sheet:visible group-focus-visible/summary:visible @3xl:left-0 @3xl:w-80"
                >
                  <span className="block rounded-lg bg-foreground px-3 py-2 text-left font-normal leading-5 text-background shadow-md">
                    Ask the teacher to connect a Google Sheet from the class Overview to view grades. Excel exports will mark grades as unavailable.
                  </span>
                </span>
              </span>
            )}
          </span>
          <span className={cn("shrink-0 rounded-full border px-2 py-0.5 text-xs font-medium", status.badgeClassName)}>{status.label}</span>
          <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-slate-600">
            <span className="sr-only @lg:not-sr-only">Class details</span>
            <ChevronDown aria-hidden="true" className="size-4 transition-transform group-open:rotate-180" />
          </span>
        </summary>
        <dl className="grid gap-4 border-t border-slate-200 p-4 @md:grid-cols-2 @4xl:grid-cols-4">
          {details.map(({ label, value }) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs text-slate-500">{label}</dt>
              <dd className="mt-1 wrap-anywhere text-sm font-medium">{value}</dd>
            </div>
          ))}
          <div className="min-w-0">
            <dt className="text-xs text-slate-500">Branch</dt>
            <dd className="mt-1 flex flex-wrap items-center justify-between gap-2 text-sm font-medium">
              <span className="wrap-anywhere">{branch}</span>
              {canManage && !label && (
                <Button asChild size="sm" className="bg-black text-white hover:bg-neutral-800">
                  <Link href={`${href}/edit`}><Pencil aria-hidden="true" />Edit class</Link>
                </Button>
              )}
            </dd>
          </div>
        </dl>
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 px-3 py-3 @sm:px-4">
          <ArchiveControls record={target} template={template} />
          {canManage && <ClassStatusEditor record={target} />}
          {(connected || crossMatchSelected) && (
            <Button asChild variant="outline" size="sm">
              <Link href={crossMatchSelected ? href : crossMatchHref} prefetch={false}>
                {crossMatchSelected
                  ? <><Users aria-hidden="true" />Back to roster</>
                  : <><FileSpreadsheet aria-hidden="true" />Google Sheets cross-match</>}
              </Link>
            </Button>
          )}
        </div>
        {history.length > 0 && <details className="border-t p-4 text-sm">
          <summary className="cursor-pointer font-medium text-violet-800">Archive history · {history.length} {history.length === 1 ? "version" : "versions"}</summary>
          <ol className="mt-2 divide-y">{history.map(entry => <li key={entry.version} className="space-y-1 py-3">
            <p className="font-medium">Version {entry.version} · {entry.isCurrent ? "Official" : "Previous"} · {entry.source === "excel" ? "Excel" : "Google Sheets"} · {entry.studentCount} students · {entry._count.grades} saved{entry.studentCount > entry._count.grades && ` · ${entry.studentCount - entry._count.grades} carried forward`}</p>
            <p className="text-xs text-slate-600">Saved {entry.lockedAt} by user #{entry.lockedBy}</p>
            {entry.reopenedAt && <p className="wrap-anywhere text-xs text-slate-700">Reopened {entry.reopenedAt} by user #{entry.reopenedBy} · {entry.revisionReason}</p>}
            <Link href={`${href}/history/${entry.version}`} className="text-xs font-medium text-violet-700 hover:underline">View saved results</Link>
          </li>)}</ol>
        </details>}
      </details>

      {crossMatchSelected ? (
        <RosterCrossMatchView
          result={crossMatch}
          connected={connected}
          management={connected && canManage ? {
            classId: String(record.id), classCode: record.classCode, classVersion: record.updatedAt.toISOString(), locked: Boolean(label),
            branchId: record.branchId?.toString() ?? "", programId: record.programId?.toString() ?? "", academicLevel: record.yearLevel,
          } : undefined}
          spreadsheetUrl={spreadsheetUrl}
          refreshHref={crossMatchHref}
        />
      ) : (
        <ClassStudentsTable
          canManage={canManage}
          students={students}
          refreshHref={href}
          exportDetails={exportDetails}
          gradeError={summary && !summary.success ? summary.message : undefined}
        />
      )}
    </PortalFormPage>
  );
}
