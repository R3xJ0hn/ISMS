import Link from "next/link";
import {
  ChevronDown,
  ChevronRight,
  EyeOff,
  MessageSquareText,
} from "lucide-react";
import { getVisiblePeriodGrades } from "@/lib/classes/period-visibility";
import type { StudentClassGrade } from "@/lib/classes/student-grades";

function averageValue(grade: StudentClassGrade) {
  return grade.calendar.periods.length > 0 &&
    Object.values(grade.periodVisibility).every(Boolean)
    ? (grade.average ?? "-")
    : "Hidden";
}

function GradeSubject({
  grade,
  mobile = false,
}: {
  grade: StudentClassGrade;
  mobile?: boolean;
}) {
  return (
    <div className="min-w-0">
      <Link
        href={`/portal/classroom/${grade.classId}?tab=grades`}
        className="group -mx-2 -my-1.5 flex min-w-0 items-center gap-3 rounded-xl border border-transparent px-2 py-1.5 text-foreground transition-colors hover:border-border/70 hover:bg-muted/60 focus-visible:border-border focus-visible:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none"
        aria-label={`View grades for ${grade.subject}, ${grade.classCode}`}
      >
        <div className="min-w-0 flex-1">
          <h3
            className={`wrap-anywhere font-semibold text-violet-800 dark:text-violet-300 ${mobile ? "text-base leading-6" : "text-[15px] leading-6"}`}
          >
            {grade.subject}
          </h3>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            {!mobile && (
              <>
                <span className="font-medium text-foreground">
                  {grade.code ?? "No subject code"}
                </span>
                <span>
                  {grade.units == null
                    ? "Units not set"
                    : `${grade.units} ${grade.units === "1" ? "unit" : "units"}`}
                </span>
              </>
            )}
            <span className="rounded-md border border-border/60 bg-muted/40 px-1.5 py-0.5 font-medium tabular-nums">
              {grade.classCode}
            </span>
            <span className="min-w-0 wrap-anywhere">{grade.sectionName}</span>
            {grade.archiveLabel && <span>{grade.archiveLabel}</span>}
          </div>
        </div>
        <span
          aria-hidden="true"
          className={
            mobile
              ? "flex size-7 shrink-0 items-center justify-center rounded-lg bg-muted/60 text-muted-foreground transition-colors group-hover:bg-background group-hover:text-foreground group-focus-visible:bg-background group-focus-visible:text-foreground motion-reduce:transition-none"
              : "shrink-0 text-violet-400 transition-colors group-hover:text-violet-700"
          }
        >
          <ChevronRight className="size-4 transition-transform group-hover:translate-x-0.5 group-focus-visible:translate-x-0.5 motion-reduce:transform-none motion-reduce:transition-none" />
        </span>
      </Link>
      {!mobile && (
        <p className="mt-2 wrap-anywhere text-xs leading-5 text-muted-foreground">
          <span className="text-muted-foreground/80">Instructor </span>
          {grade.instructorName || "Not assigned"}
        </p>
      )}
      {grade.message && (
        <p
          className={`mt-3 wrap-anywhere text-xs leading-5 ${grade.availability === "hidden" ? "text-muted-foreground" : "text-red-700"}`}
        >
          {grade.message}
        </p>
      )}
      {!mobile && grade.note && (
        <details className="group/note mt-2.5 min-w-0">
          <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 rounded-sm text-xs font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
            <MessageSquareText className="size-3.5" aria-hidden="true" />
            View note
            <ChevronDown
              className="size-3 transition-transform group-open/note:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <p className="mt-2 whitespace-pre-wrap wrap-anywhere border-l-2 border-violet-100 pl-3 text-xs font-normal leading-5 text-muted-foreground dark:border-violet-900/50">
            {grade.note}
          </p>
        </details>
      )}
    </div>
  );
}

function FinalGradeValue({
  grade,
  equivalent = false,
}: {
  grade: StudentClassGrade;
  equivalent?: boolean;
}) {
  const hidden = averageValue(grade) === "Hidden";
  const value = hidden
    ? "Hidden"
    : equivalent
      ? (grade.remarks ?? "-")
      : averageValue(grade);
  if (hidden)
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <EyeOff className="size-3.5" aria-hidden="true" />
        Hidden
      </span>
    );
  if (value === "-")
    return (
      <span className="text-base text-muted-foreground" aria-label="Not posted">
        —
      </span>
    );
  return (
    <span
      className={
        equivalent
          ? "wrap-anywhere text-2xl font-semibold tracking-tight text-[#785b35] dark:text-[#dbc29c]"
          : "wrap-anywhere text-lg font-semibold text-foreground"
      }
    >
      {value}
    </span>
  );
}

export function StudentGradesTable({
  grades,
}: {
  grades: readonly StudentClassGrade[];
}) {
  const rows = grades.map((grade) => ({
    ...grade,
    ...getVisiblePeriodGrades(grade, grade.periodVisibility),
  }));
  const hasAverage = rows.some(g => !g.archiveLabel || g.average !== null);
  const periodsFor = (g: StudentClassGrade) => g.calendar.periods.filter(p => !g.archiveLabel || g.periodGrades[p.key] != null || !g.periodVisibility[p.key]);
  const gradingPeriods = [
    ...new Set(
      rows.flatMap((grade) =>
        periodsFor(grade).map((period) => period.name),
      ),
    ),
  ];
  return (
    <>
      <div
        className="space-y-5 bg-muted/30 px-3 py-4 sm:space-y-6 sm:p-5 lg:hidden"
        role="region"
        aria-label="Subject grade cards"
      >
        {rows.map((grade) => (
          <article
            key={grade.classId}
            className="min-w-0 overflow-hidden rounded-xl border border-border bg-card shadow-sm"
            aria-label={`${grade.subject} grades`}
          >
            <header className="border-b border-violet-100 bg-violet-50/50 px-4 py-4 sm:px-5 dark:border-violet-900/50 dark:bg-violet-950/20">
              <GradeSubject grade={grade} mobile />
            </header>
            <div className="px-4 pb-2 pt-4 sm:px-5">
              <dl className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 text-[13px] leading-5">
                <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-2">
                  <dt className="text-xs text-muted-foreground">
                    Subject code
                  </dt>
                  <dd className="wrap-anywhere font-medium">
                    {grade.code ?? "-"}
                  </dd>
                </div>
                <div className="flex items-baseline gap-2">
                  <dt className="text-xs text-muted-foreground">Units</dt>
                  <dd className="font-medium">{grade.units ?? "-"}</dd>
                </div>
                <div className="col-span-2 grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-2">
                  <dt className="text-xs text-muted-foreground">Instructor</dt>
                  <dd className="wrap-anywhere">
                    {grade.instructorName || "Not assigned"}
                  </dd>
                </div>
              </dl>
              <dl className="mt-4 flex min-w-0 items-center justify-between gap-4 rounded-md border-l-2 border-amber-300/60 bg-amber-50/60 px-3 py-3 dark:border-amber-800/60 dark:bg-amber-950/20">
                <div className="min-w-0 flex-1">
                  <dt className="text-xs font-medium text-[#927044] dark:text-[#c6ac87]">
                    Equivalent
                  </dt>
                  <dd className="mt-1 wrap-anywhere text-3xl font-semibold tracking-tight text-[#785b35] dark:text-[#dbc29c]">
                    {averageValue(grade) === "Hidden"
                      ? "Hidden"
                      : (grade.remarks ?? "-")}
                  </dd>
                </div>
                {(!grade.archiveLabel || grade.average !== null) && <div className="min-w-0 text-right">
                  <dt className="text-xs text-muted-foreground">
                    Final average
                  </dt>
                  <dd className="mt-1 wrap-anywhere text-base font-medium tabular-nums">
                    {averageValue(grade)}
                  </dd>
                </div>}
              </dl>
              {periodsFor(grade).length > 0 && <details className="group/quarters mt-2 min-w-0">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-3 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                  Grading periods
                  <ChevronDown
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted-foreground transition-transform group-open/quarters:rotate-180"
                  />
                </summary>
                <dl className="min-w-0 divide-y divide-border/50">
                  {periodsFor(grade).map(({ name: label, key: field }) => (
                    <div
                      key={field}
                      className="flex min-w-0 items-baseline justify-between gap-4 py-2"
                    >
                      <dt className="text-sm text-muted-foreground">{label}</dt>
                      <dd className="min-w-0 wrap-anywhere text-right text-base font-medium tabular-nums">
                        {grade.periodVisibility[field]
                          ? (grade.periodGrades[field] ?? "-")
                          : "Hidden"}
                      </dd>
                    </div>
                  ))}
                </dl>
              </details>}
              {grade.note && (
                <dl className="mb-3 border-t border-border/60 pt-3 text-sm">
                  <div>
                    <dt className="text-xs text-muted-foreground">Note</dt>
                    <dd className="mt-1 wrap-anywhere text-muted-foreground">
                      {grade.note}
                    </dd>
                  </div>
                </dl>
              )}
            </div>
          </article>
        ))}
      </div>
      <div className="hidden lg:block">
        <div
          role="region"
          aria-label="Term grades"
          tabIndex={0}
          className="overflow-x-auto overscroll-x-contain focus-visible:outline-2 focus-visible:outline-ring"
        >
          <table
            className="w-full table-fixed border-collapse text-left text-sm"
            style={{
              minWidth: `${15 + gradingPeriods.length * 5.25 + 6.25 + 7.75}rem`,
            }}
          >
            <caption className="sr-only">
              Subject grades by grading period, final average, and equivalent.
            </caption>
            <colgroup>
              <col style={{ width: "30%" }} />
              {gradingPeriods.map((period) => (
                <col key={period} />
              ))}
              {hasAverage && <col className="w-25" />}
              <col className="w-31" />
            </colgroup>
            <thead className="border-b border-border text-[11px] font-medium text-muted-foreground">
              <tr>
                <th
                  scope="col"
                  rowSpan={2}
                  className="bg-slate-50/70 px-6 py-4 align-middle text-xs font-semibold text-foreground dark:bg-muted/30"
                >
                  Subject details
                </th>
                {gradingPeriods.length > 0 && (
                  <th
                    scope="colgroup"
                    colSpan={gradingPeriods.length}
                    className="bg-slate-50/70 px-3 py-3 text-center text-[10px] font-semibold uppercase tracking-wider dark:bg-muted/30"
                  >
                    Grading periods
                  </th>
                )}
                <th
                  scope="colgroup"
                  colSpan={hasAverage ? 2 : 1}
                  className="border-l border-amber-200/40 bg-amber-50/70 px-3 py-3 text-center text-[10px] font-semibold uppercase tracking-wider text-[#927044] dark:border-amber-900/40 dark:bg-amber-950/20 dark:text-[#c6ac87]"
                >
                  Final result
                </th>
              </tr>
              <tr>
                {gradingPeriods.map((period) => (
                  <th
                    scope="col"
                    key={period}
                    className="wrap-anywhere bg-slate-50/70 px-3 pb-3 pt-1 text-center text-xs font-medium dark:bg-muted/30"
                  >
                    {period}
                  </th>
                ))}
                {hasAverage && <th
                  scope="col"
                  className="border-l border-amber-200/40 bg-amber-50/40 px-3 pb-3 pt-1 text-center text-xs font-medium dark:border-amber-900/40 dark:bg-amber-950/10"
                >
                  Final average
                </th>}
                <th
                  scope="col"
                  className="bg-amber-50/70 px-3 pb-3 pt-1 text-center text-xs font-semibold text-[#927044] dark:bg-amber-950/20 dark:text-[#c6ac87]"
                >
                  Equivalent
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {rows.map((grade) => (
                <tr
                  key={grade.classId}
                  className="transition-colors hover:bg-violet-50/20 dark:hover:bg-violet-950/10"
                >
                  <th
                    scope="row"
                    className="px-6 py-5 align-middle font-normal"
                  >
                    <GradeSubject grade={grade} />
                  </th>
                  {gradingPeriods.map((label) => {
                    const period = grade.calendar.periods.find(
                      (period) => period.name === label,
                    );
                    const hidden =
                      period && !grade.periodVisibility[period.key];
                    const value = period
                      ? (grade.periodGrades[period.key] ?? "-")
                      : "-";
                    return (
                      <td
                        key={label}
                        className="px-3 py-5 text-center align-middle tabular-nums"
                      >
                        {hidden ? (
                          <span className="text-xs text-muted-foreground">
                            Hidden
                          </span>
                        ) : value === "-" ? (
                          <span
                            className="text-muted-foreground/60"
                            aria-label={
                              period ? "Not posted" : "Not applicable"
                            }
                          >
                            —
                          </span>
                        ) : (
                          <span className="wrap-anywhere text-base font-medium text-foreground/80">
                            {value}
                          </span>
                        )}
                      </td>
                    );
                  })}
                  {hasAverage && <td className="border-l border-amber-200/30 bg-amber-50/20 px-3 py-5 text-center align-middle tabular-nums dark:border-amber-900/30 dark:bg-amber-950/5">
                    <FinalGradeValue grade={grade} />
                  </td>}
                  <td className="bg-amber-50/60 px-3 py-5 text-center align-middle tabular-nums dark:bg-amber-950/15">
                    <FinalGradeValue grade={grade} equivalent />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
