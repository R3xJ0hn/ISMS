import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { BookOpenCheck, UserRound } from "lucide-react";
import { getManagedStudentGrades, type GradeQuery } from "@/lib/classes/student-grades";
import { GradesTableSkeleton } from "./grades-table-skeleton";
import { StudentGrades } from "./student-grades";

export type StudentRecordQuery = GradeQuery & { tab?: string | string[] };

/** The page owns the student identity. URL filters can only narrow their enrolled classes. */
export async function ManagedStudentGrades({ studentId, href, query }: {
  studentId: bigint;
  href: string;
  query?: GradeQuery;
}) {
  const report = await getManagedStudentGrades(studentId, query);
  return <StudentGrades report={report} href={href} />;
}

export function StudentRecordSections({ studentId, href, query, children: profile, details }: {
  studentId: bigint;
  href: string;
  query?: StudentRecordQuery;
  children: ReactNode;
  details: ReactNode;
}) {
  const grades = query?.tab === "grades";
  const gradesHref = `${href}?tab=grades`;
  return (
    <>
      <div data-student-record-header className="sticky top-[var(--portal-header-height,5rem)] z-20 -mx-1 mb-3 bg-background px-1 pt-2">
        <section aria-label="Student profile" className="@container rounded-xl border bg-card bg-linear-to-r from-violet-500/6 to-transparent px-3 py-2 shadow-xs sm:px-4 sm:py-2.5">
          {profile}
        </section>
        <nav aria-label="Student record" className="mt-1 flex gap-5 border-b sm:gap-7">
          {[
            { label: "Details", icon: UserRound, url: href, active: !grades },
            { label: "Grades", icon: BookOpenCheck, url: gradesHref, active: grades },
          ].map(({ label, icon: Icon, url, active }) => (
            <Link key={label} href={url} prefetch={false} scroll={false} aria-current={active ? "page" : undefined}
              className="-mb-px inline-flex items-center gap-2 border-b-2 border-transparent px-1 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-violet-500 aria-[current=page]:border-violet-600 aria-[current=page]:text-violet-700 dark:aria-[current=page]:text-violet-300">
              <Icon aria-hidden="true" className="size-4" />
              {label}
            </Link>
          ))}
        </nav>
      </div>
      {grades ? (
        <Suspense key={String(studentId)} fallback={<GradesTableSkeleton />}>
          <ManagedStudentGrades studentId={studentId} href={gradesHref} query={query} />
        </Suspense>
      ) : details}
    </>
  );
}
