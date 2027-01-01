import { Suspense } from "react";
import Link from "next/link";
import { ArrowUpRight, BookOpen, CalendarDays, ChevronDown, CircleAlert, EyeOff, LoaderCircle, MessageSquareText, UserRound } from "lucide-react";
import { StudentGradeBadge } from "@/components/classroom/student-grade-summary";
import type { StudentClassGrade, StudentGradeRow, StudentGradesReport } from "@/lib/classes/student-grades";
import { GradeNote, GradesView } from "./grades-view";

type RowProps = { row: StudentGradeRow; href: string };

function Subject({ row, href, grade }: RowProps & { grade?: StudentClassGrade | null }) {
  const units = row.units && `${row.units} ${Number(row.units) === 1 ? "unit" : "units"}`;
  const details = [row.code, row.sectionName, units].filter(Boolean).join(" · ");
  return (
    <th scope="row" className="block text-left font-normal @2xl:sticky @2xl:left-0 @2xl:table-cell @2xl:bg-card @2xl:px-4 @2xl:py-2.5 @2xl:group-hover/row:bg-muted">
      <div className="flex items-start gap-1.5">
        <Link href={href} prefetch={false} aria-label={`View grades for ${row.subject}, ${row.classCode}`}
          className="flex min-w-0 items-start gap-1.5 rounded text-sm leading-5 font-semibold text-violet-800 hover:underline focus-visible:outline-2 focus-visible:outline-violet-500 dark:text-violet-300">
          <span className="wrap-anywhere">{row.subject}</span>
          <ArrowUpRight aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-violet-400 @2xl:hidden" />
        </Link>
        {grade?.note && <GradeNote subject={row.subject} note={grade.note} />}
      </div>
      <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground">
        <span className="wrap-anywhere">
          <span className="mr-1.5 rounded bg-muted px-1.5 font-medium text-foreground @2xl:mr-0 @2xl:bg-transparent @2xl:px-0 @2xl:font-normal @2xl:text-inherit">{row.classCode}</span>
          {details && <span aria-hidden="true" className="hidden @2xl:inline"> · </span>}
          {details}
        </span>
        <span className="flex basis-full items-start gap-1 wrap-anywhere @[54rem]:hidden">
          <UserRound aria-hidden="true" className="mt-0.5 size-3 shrink-0 @2xl:hidden" />
          <span><span className="sr-only">Instructor </span>{row.instructorName || "Not assigned"}</span>
        </span>
        <StudentGradeBadge status={grade === undefined ? row.gradeStatus : grade?.gradeStatus ?? null} />
      </div>
    </th>
  );
}

function Score({ value, hidden }: { value: string | null; hidden: boolean }) {
  if (hidden) return <span className="text-xs font-normal text-muted-foreground">Hidden</span>;
  return value ?? <span className="font-normal text-muted-foreground">—</span>;
}

function MobileGrades({ grade, hidden }: { grade: StudentClassGrade; hidden: boolean }) {
  const periods = grade.calendar.periods.filter(period =>
    !grade.archived || !period.visible || grade.periodGrades[period.key] != null,
  );
  return (
    <td className="block min-w-0 @2xl:hidden">
      <dl className="flex flex-wrap items-center justify-between gap-x-1.5 gap-y-1 text-center tabular-nums">
        {(!grade.archived || grade.average !== null) && (
          <div className="flex items-center gap-1.5">
            <dt className="text-xs text-muted-foreground">Final average</dt>
            <dd className="text-[15px] leading-5 font-semibold wrap-anywhere"><Score value={grade.average} hidden={hidden} /></dd>
          </div>
        )}
        <div className="ml-auto flex items-center gap-1.5 rounded-lg bg-amber-50 px-2 py-1 text-amber-950 ring-1 ring-amber-200/60 ring-inset dark:bg-amber-400/10 dark:text-amber-100 dark:ring-amber-400/30">
          <dt className="text-xs font-medium text-amber-800 dark:text-amber-300">Equivalent</dt>
          <dd className="text-base leading-5 font-semibold wrap-anywhere"><Score value={grade.remarks} hidden={hidden} /></dd>
        </div>
      </dl>
      {periods.length > 0 && (
        <details className="group/periods mt-1.5 border-t border-border/60">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded pt-2 pb-0.5 text-xs font-medium text-muted-foreground hover:text-violet-800 focus-visible:outline-2 focus-visible:outline-ring dark:hover:text-violet-200 [&::-webkit-details-marker]:hidden">
            Grading periods
            <ChevronDown aria-hidden="true" className="size-4 transition-transform group-open/periods:rotate-180" />
          </summary>
          <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(3.5rem,100%),1fr))] gap-y-2 pt-2 text-center tabular-nums">
            {periods.map(({ key, name, visible }) => (
              <div key={key} className="min-w-0 px-1">
                <dt className="text-xs leading-4 text-muted-foreground wrap-anywhere">{name}</dt>
                <dd className="mt-0.5 text-sm font-semibold wrap-anywhere"><Score value={grade.periodGrades[key]} hidden={!visible} /></dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      {hidden && (
        <p className="mt-1.5 text-xs leading-4 text-muted-foreground">
          Final grades appear when your teacher releases all periods.
        </p>
      )}
      {grade.note && (
        <details className="group/note mt-1.5 border-t border-border/60 pt-2">
          <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 rounded text-xs font-medium text-violet-800 focus-visible:outline-2 focus-visible:outline-ring dark:text-violet-300 [&::-webkit-details-marker]:hidden">
            <MessageSquareText className="size-3.5" aria-hidden="true" />
            Teacher’s note
            <ChevronDown className="size-3.5 transition-transform group-open/note:rotate-180" aria-hidden="true" />
          </summary>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-6 wrap-anywhere">{grade.note}</p>
        </details>
      )}
    </td>
  );
}

function GradeMessage({ row, grade }: { row: StudentGradeRow; grade?: StudentClassGrade | null }) {
  const loading = grade === undefined;
  const hidden = grade?.availability === "hidden";
  const Icon = loading ? LoaderCircle : hidden ? EyeOff : CircleAlert;
  return (
    <td colSpan={row.calendar.periods.length + 2} className="block @2xl:table-cell @2xl:px-3 @2xl:py-2">
      <div role="status" className={`flex items-start gap-2 text-left text-xs leading-5 @max-2xl:rounded-lg @max-2xl:px-3 @max-2xl:py-2
        @2xl:sticky @2xl:left-[38cqw] @2xl:w-fit @2xl:max-w-[58cqw] @[54rem]:left-[32cqw]
        ${loading || hidden ? "text-muted-foreground @max-2xl:bg-muted/70" : "text-amber-900 @max-2xl:bg-amber-50 dark:text-amber-200 dark:@max-2xl:bg-amber-400/10"}`}>
        <Icon aria-hidden="true" className={`mt-0.5 size-4 shrink-0 ${loading ? "motion-safe:animate-spin" : ""}`} />
        {loading ? <span>Loading grades<span className="sr-only"> for {row.subject}</span>…</span>
          : grade?.message ?? "Enrollment changed. Refresh to see the current classes."}
      </div>
    </td>
  );
}

function GradeCells({ row, grade }: { row: StudentGradeRow; grade: StudentClassGrade }) {
  // The class can change while a sheet loads. Match the refreshed scores to the original column keys.
  const released = new Set(grade.calendar.periods.filter(period => period.visible).map(period => period.key));
  const hidden = released.size !== grade.calendar.periods.length;
  return (
    <>
      <MobileGrades grade={grade} hidden={hidden} />
      {row.calendar.periods.map(({ key }) => (
        <td key={key} className="hidden px-2 text-foreground/85 @2xl:table-cell">
          <Score value={grade.periodGrades[key]} hidden={!released.has(key)} />
        </td>
      ))}
      <td className="hidden px-2 font-medium @2xl:table-cell"><Score value={grade.average} hidden={hidden} /></td>
      <td className="hidden bg-amber-50/60 px-2 text-[15px] font-semibold text-amber-900 @2xl:table-cell dark:bg-amber-400/5 dark:text-amber-200">
        <Score value={grade.remarks} hidden={hidden} />
      </td>
    </>
  );
}

function GradeRow({ row, href, grade }: RowProps & { grade?: StudentClassGrade | null }) {
  return (
    <tr className="group/row grid grid-cols-1 gap-2 @max-2xl:rounded-xl @max-2xl:border @max-2xl:bg-card @max-2xl:px-3 @max-2xl:py-2.5 @max-2xl:shadow-xs @2xl:table-row @2xl:hover:bg-muted">
      <Subject row={row} href={href} grade={grade} />
      <td className="hidden px-3 py-2 text-left text-[13px] text-muted-foreground wrap-anywhere @[54rem]:table-cell">
        {row.instructorName || "Not assigned"}
      </td>
      {grade && !grade.message ? <GradeCells row={row} grade={grade} /> : <GradeMessage row={row} grade={grade} />}
    </tr>
  );
}

async function LoadedGradeRow(props: RowProps) {
  return <GradeRow {...props} grade={await props.row.result} />;
}

export function StudentGradesTable({ grades, classHref }: {
  grades: readonly StudentGradeRow[];
  classHref: (classId: string) => string;
}) {
  if (!grades.length) return null;
  const { calendar, schoolYear } = grades[0];
  return (
    <div className="@container min-w-0">
      <div className="@2xl:overflow-x-auto @2xl:rounded-xl @2xl:border @2xl:bg-card">
        <table aria-label={`Grades for ${schoolYear} · ${calendar.name}`} className="block w-full text-sm @2xl:table @2xl:text-center @2xl:tabular-nums">
          <thead className="hidden border-b bg-muted text-xs text-muted-foreground @2xl:table-header-group">
            <tr className="[&>th]:py-2.5 [&>th]:font-semibold">
              <th scope="col" className="sticky left-0 w-[38%] min-w-52 bg-muted px-4 text-left @[54rem]:w-[32%]">Subject</th>
              <th scope="col" className="hidden w-[18%] min-w-36 px-3 text-left @[54rem]:table-cell">Instructor</th>
              {calendar.periods.map(period => (
                <th key={period.key} scope="col" className="min-w-16 px-2">
                  <span className="inline-block max-w-32 text-balance wrap-break-word">{period.name}</span>
                </th>
              ))}
              <th scope="col" className="min-w-20 px-2">Average</th>
              <th scope="col" className="min-w-24 bg-amber-100/60 px-2 text-amber-900 dark:bg-amber-400/10 dark:text-amber-200">Equivalent</th>
            </tr>
          </thead>
          <tbody className="block space-y-2.5 @2xl:table-row-group @2xl:divide-y @2xl:space-y-0">
            {grades.map(row => {
              const props = { row, href: classHref(row.classId) };
              return (
                <Suspense key={row.classId} fallback={<GradeRow {...props} />}>
                  <LoadedGradeRow {...props} />
                </Suspense>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Render an authorized report without exposing database rows or spreadsheet URLs to the client.
 * The base href can include a tab or other page context that should survive filter changes. */
export function StudentGrades({ report, href }: { report: StudentGradesReport; href: string }) {
  const { student, grades, message, viewer, ...filters } = report;
  const EmptyIcon = student ? BookOpen : CircleAlert;
  const classHref = (id: string) => viewer === "admin" ? `/portal/classes/${id}` : `/portal/classroom/${id}?tab=grades`;
  // A curriculum can reuse the same term ID in several school years.
  const groups = Map.groupBy(grades, row => `${row.schoolYear}-${row.calendar.termId}`);

  return (
    <GradesView
      {...filters}
      href={href}
      subjectCount={grades.length}
      profile={viewer === "student" ? {
        displayName: student?.name ?? "Student record", studentNumber: student?.studentNumber ?? null,
      } : undefined}
    >
      {grades.length ? (
        <div key={JSON.stringify([filters.schoolYear, filters.term, filters.classId])} className="space-y-6">
          {Array.from(groups, ([key, rows]) => {
            const { schoolYear, calendar } = rows[0];
            return (
              <section key={key} aria-labelledby={`term-${key}`}>
                <div className="mb-2.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h2 id={`term-${key}`} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold">
                    <CalendarDays aria-hidden="true" className="size-4 text-violet-700 dark:text-violet-300" />
                    <span className="tabular-nums">{schoolYear}</span>
                    <span className="wrap-anywhere">{calendar.name}</span>
                    <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs tabular-nums text-violet-800 dark:bg-violet-400/15 dark:text-violet-200">
                      {rows.length}<span className="sr-only"> {rows.length === 1 ? "subject" : "subjects"}</span>
                    </span>
                  </h2>
                  <span className="hidden h-px flex-1 bg-border/70 sm:block" />
                  <span className="text-xs text-muted-foreground wrap-anywhere">{calendar.scheme}</span>
                </div>
                <StudentGradesTable grades={rows} classHref={classHref} />
              </section>
            );
          })}
        </div>
      ) : (
        <section className="rounded-2xl border bg-card px-5 py-14 text-center" role="status">
          <EmptyIcon className="mx-auto mb-3 size-6 text-violet-600 dark:text-violet-300" aria-hidden="true" />
          <h2 className="font-semibold">{student ? "No classes found" : "Grades unavailable"}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{message}</p>
        </section>
      )}
    </GradesView>
  );
}
