import { BookOpen, CalendarDays, CircleAlert } from "lucide-react";
import { getStudentClassGrades, type GradeQuery } from "@/lib/classes/student-grades";
import { GradesView } from "./grades-view";
import { StudentGradesTable } from "./grades-table";

type PageProps = { searchParams?: Promise<GradeQuery> };

export default async function StudentGradesPage({ searchParams }: PageProps) {
  const { student, grades, message, ...filters } = await getStudentClassGrades(await searchParams);
  const EmptyIcon = student ? BookOpen : CircleAlert;
  // A curriculum can reuse the same term ID in several school years.
  const groups = Map.groupBy(grades, row => `${row.schoolYear}-${row.calendar.termId}`);

  return (
    <main className="mx-auto w-full min-w-0 max-w-7xl px-4 py-5 sm:p-6 lg:p-8">
      <GradesView
        {...filters}
        canDownload={grades.length > 0}
        displayName={student?.name ?? "Student record"}
        studentNumber={student?.studentNumber ?? null}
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
                  <StudentGradesTable grades={rows} />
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
    </main>
  );
}
