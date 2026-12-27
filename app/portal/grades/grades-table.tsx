import { Suspense } from "react";
import Link from "next/link";
import { ArrowUpRight, ChevronDown, CircleAlert, EyeOff, LoaderCircle, MessageSquareText, UserRound } from "lucide-react";
import { StudentGradeBadge } from "@/components/classroom/student-grade-summary";
import type { StudentClassGrade, StudentGradeRow } from "@/lib/classes/student-grades";

async function LoadedGradeBadge({ result }: Pick<StudentGradeRow, "result">) {
  const grade = await result;
  return grade && <StudentGradeBadge status={grade.gradeStatus} />;
}

function Subject({ row }: { row: StudentGradeRow }) {
  const units = row.units && `${row.units} ${Number(row.units) === 1 ? "unit" : "units"}`;
  return (
    <div className="min-w-0">
      <Link
        href={`/portal/classroom/${row.classId}?tab=grades`}
        prefetch={false}
        aria-label={`View grades for ${row.subject}, ${row.classCode}`}
        className="group flex w-fit max-w-full items-start gap-1.5 rounded text-violet-800 hover:text-violet-600 dark:text-violet-300 dark:hover:text-violet-200 focus-visible:outline-2 focus-visible:outline-violet-500"
      >
        <h3 className="text-sm leading-5 font-semibold wrap-anywhere">{row.subject}</h3>
        <ArrowUpRight aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-violet-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
      </Link>
      <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
        <span className="rounded bg-muted px-1.5 font-medium text-foreground">{row.classCode}</span>
        <span className="wrap-anywhere">{[row.code, row.sectionName, units].filter(Boolean).join(" · ")}</span>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
        <p className="flex min-w-0 items-start gap-1 text-xs leading-4 text-muted-foreground">
          <UserRound aria-hidden="true" className="mt-0.5 size-3 shrink-0" />
          <span className="wrap-anywhere"><span className="sr-only">Instructor </span>{row.instructorName || "Not assigned"}</span>
        </p>
        <Suspense fallback={<StudentGradeBadge status={row.gradeStatus} />}>
          <LoadedGradeBadge result={row.result} />
        </Suspense>
      </div>
    </div>
  );
}

function Periods({ grade }: { grade: StudentClassGrade }) {
  const periods = grade.calendar.periods.filter(period =>
    !grade.archived || !period.visible || grade.periodGrades[period.key] != null,
  );
  if (!periods.length) return null;

  const values = (
    <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(3.5rem,100%),1fr))] gap-y-2 text-center tabular-nums">
      {periods.map(({ key, name, visible }) => (
        <div key={key} className="min-w-0 px-1">
          <dt className="text-xs leading-4 text-muted-foreground wrap-anywhere">{name}</dt>
          <dd className="mt-0.5 text-sm font-semibold wrap-anywhere">
            {visible ? grade.periodGrades[key] ?? "—" : <span className="text-xs font-normal text-muted-foreground">Hidden</span>}
          </dd>
        </div>
      ))}
    </dl>
  );

  return (
    <>
      <div className="hidden min-w-0 @2xl:col-start-1 @2xl:row-start-1 @2xl:block">{values}</div>
      <details className="group/periods mt-1.5 border-t border-border/60 @2xl:hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded pt-2 pb-0.5 text-xs font-medium text-muted-foreground hover:text-violet-800 dark:hover:text-violet-200 focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
          Grading periods
          <ChevronDown aria-hidden="true" className="size-4 transition-transform group-open/periods:rotate-180" />
        </summary>
        <div className="pt-2">{values}</div>
      </details>
    </>
  );
}

function FinalGrades({ grade }: { grade: StudentClassGrade }) {
  const hidden = grade.calendar.periods.some(period => !period.visible);
  return (
    <dl className="flex flex-wrap items-center justify-between gap-x-1.5 gap-y-1 text-center tabular-nums @2xl:col-start-2 @2xl:row-start-1 @2xl:flex-nowrap @2xl:justify-end @2xl:border-l @2xl:border-border/70 @2xl:pl-2">
      {(!grade.archived || grade.average !== null) && (
        <div className="flex min-w-0 items-center justify-center gap-x-1.5 @2xl:flex-1 @2xl:flex-col">
          <dt className="text-xs text-muted-foreground">Final average</dt>
          <dd className="text-[15px] leading-5 font-semibold wrap-anywhere">
            {hidden ? <span className="text-xs font-medium text-muted-foreground">Hidden</span> : grade.average ?? "—"}
          </dd>
        </div>
      )}
      <div className="ml-auto flex min-w-0 items-center justify-center gap-x-1.5 rounded-lg bg-amber-50 px-2 py-1 text-amber-950 ring-1 ring-amber-200/60 ring-inset dark:bg-amber-400/10 dark:text-amber-100 dark:ring-amber-400/30 @2xl:w-[48%] @2xl:flex-col @2xl:py-1.5">
        <dt className="text-xs font-medium text-amber-800 dark:text-amber-300">Equivalent</dt>
        <dd className="text-base leading-5 font-semibold wrap-anywhere @2xl:text-lg @2xl:leading-5">
          {hidden ? <span className="text-xs font-medium">Hidden</span> : grade.remarks ?? "—"}
        </dd>
      </div>
    </dl>
  );
}

async function Grades({ result }: Pick<StudentGradeRow, "result">) {
  const grade = await result;
  if (!grade || grade.message) {
    const hidden = grade?.availability === "hidden";
    const Icon = hidden ? EyeOff : CircleAlert;
    return (
      <div role="status" className={`flex items-start gap-2 rounded-lg px-3 py-2 text-xs leading-5 ${hidden ? "bg-muted/70 text-muted-foreground" : "bg-amber-50 text-amber-950 dark:bg-amber-400/10 dark:text-amber-200"}`}>
        <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        {grade?.message ?? "Your enrollment changed. Refresh to see your current classes."}
      </div>
    );
  }

  return (
    <div className="min-w-0">
      <div className="@2xl:grid @2xl:grid-cols-[minmax(0,1fr)_11rem] @4xl:grid-cols-[minmax(0,1fr)_13rem] @2xl:items-center @2xl:gap-2">
        <FinalGrades grade={grade} />
        <Periods grade={grade} />
      </div>
      {grade.calendar.periods.some(period => !period.visible) && (
        <p className="mt-1.5 text-xs leading-4 text-muted-foreground @2xl:text-right">
          Final grades appear when your teacher releases all periods.
        </p>
      )}
      {grade.note && (
        <details className="group/note mt-1.5 border-t border-border/60 pt-2 @2xl:border-0 @2xl:pt-0">
          <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 rounded text-xs font-medium text-violet-800 dark:text-violet-300 focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
            <MessageSquareText className="size-3.5" aria-hidden="true" />
            Teacher’s note
            <ChevronDown className="size-3.5 transition-transform group-open/note:rotate-180" aria-hidden="true" />
          </summary>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-6 wrap-anywhere">{grade.note}</p>
        </details>
      )}
    </div>
  );
}

function LoadingGrade({ subject }: { subject: string }) {
  return (
    <div role="status" className="flex min-h-9 items-center justify-center gap-2 rounded-lg bg-slate-50 dark:bg-muted text-xs @2xl:min-h-12 text-muted-foreground">
      <LoaderCircle aria-hidden="true" className="size-4 text-violet-600 dark:text-violet-300 motion-safe:animate-spin" />
      <span>Loading grades<span className="sr-only"> for {subject}</span>…</span>
    </div>
  );
}

export function StudentGradesTable({ grades }: { grades: readonly StudentGradeRow[] }) {
  return (
    <ul className="@container space-y-2.5">
      {grades.map(row => (
        <li key={row.classId} className="grid min-w-0 grid-cols-1 gap-2 rounded-xl border border-border/80 bg-card px-3 py-2.5 shadow-xs transition-colors hover:border-violet-200 dark:hover:border-violet-400/60 @2xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] @2xl:items-center @2xl:gap-4 @2xl:px-4">
          <Subject row={row} />
          <Suspense fallback={<LoadingGrade subject={row.subject} />}>
            <Grades result={row.result} />
          </Suspense>
        </li>
      ))}
    </ul>
  );
}
