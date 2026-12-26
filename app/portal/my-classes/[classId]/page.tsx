import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BookOpen, RefreshCw, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ClassBanner } from "@/components/classroom/class-banner";
import { ClassworkView } from "@/components/classroom/classwork-view";
import { WorkspaceTabs } from "@/components/classroom/workspace-tabs";
import { ExportGrades } from "@/components/classroom/export-grades";
import { formatAcademicLevel, formatTerm } from "@/lib/academic-levels";
import { getEmployeeFullName } from "@/lib/employees/names";
import { gradeRosterStudent, mergeEnrolledStudentGrades } from "@/lib/classes/enrolled-grades";
import { getAssignedClass } from "@/lib/classes/teacher";
import { getClassPeriodVisibility } from "@/lib/classes/period-visibility";
import { getClassSummary, getClassworkCatalog } from "@/lib/classes/spreadsheet";
import { archivedRecord, archiveLabel } from "@/lib/classes/archived-grades";
import { formatDateTime } from "@/lib/utils";
import { AssignedStudentTable, StudentSummaryTable } from "../student-summary-table";
import { SpreadsheetConnectionCard } from "../spreadsheet-connection-card";
import { PeriodVisibilityCard } from "../period-visibility-card";

export default async function ClassSummaryPage({ params, searchParams }: {
  params: Promise<{ classId: string }>;
  searchParams?: Promise<{ tab?: string }>;
}) {
  const assignedClass = await getAssignedClass((await params).classId);
  if (!assignedClass) notFound();
  const selectedTab = (await searchParams)?.tab;
  const archive = assignedClass.archives[0];
  const archived = Boolean(archive) || assignedClass.status === "locked";
  const [summary, classwork] = await Promise.all([
    archive ? { success: true as const, students: archive.grades.map(archivedRecord) }
      : archived ? { success: false as const, message: "The registrar has not published this grade archive yet." }
      : assignedClass.spreadsheetUrl ? getClassSummary(assignedClass.spreadsheetUrl,assignedClass.calendar) : null,
    archived ? { success: false as const, message: "Activities are not retained in the grade archive." }
      : assignedClass.spreadsheetUrl ? getClassworkCatalog(assignedClass.spreadsheetUrl,assignedClass.calendar) : null,
  ]);
  const label = archiveLabel(assignedClass);
  const visibility = getClassPeriodVisibility(assignedClass);
  const roster = assignedClass.students.map(gradeRosterStudent);

  const grades = (
    <>
      {summary && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Grade summary</h2>
            <p className="mt-1 text-sm text-muted-foreground">{archive ? label + " · " + formatDateTime(archive.lockedAt) : summary.success ? `Loaded ${formatDateTime(new Date())}` : "Student summary"}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline"><a href={`/portal/my-classes/${assignedClass.id}?tab=grades`}><RefreshCw aria-hidden="true" />Refresh summary</a></Button>
            {summary?.success && <ExportGrades students={mergeEnrolledStudentGrades(roster, summary.students)}
              exportDetails={{
                periods: assignedClass.calendar.periods, classCode: assignedClass.classCode, subjectName: assignedClass.subjectName,
                schoolYear: assignedClass.schoolYear, term: formatTerm(assignedClass.term), program: assignedClass.program?.code ?? "Not assigned",
                yearLevel: formatAcademicLevel(assignedClass.yearLevel), sectionName: assignedClass.sectionName,
                branch: assignedClass.branch?.title ?? "Not assigned", teacher: getEmployeeFullName(assignedClass.teacher.employee),
                gradeAvailability: "Available",
              }} />}
          </div>
        </div>
      )}
      {!summary ? (
        <section className="rounded-2xl border border-dashed border-border bg-card px-6 py-16 text-center" aria-label="Set up your class spreadsheet">
          <BookOpen aria-hidden="true" className="mx-auto mb-4 size-8 text-muted-foreground" />
          <h2 className="text-base font-semibold">Your class summary will appear here</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">Add your Google Sheets link in Overview to load student records and grade summaries for this class.</p>
        </section>
      ) : summary.success ? (
        <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm" aria-label="Student summary records">
          <StudentSummaryTable periods={assignedClass.calendar.periods} classId={assignedClass.id.toString()} students={summary.students} roster={roster} />
        </section>
      ) : (
        <div role="alert" className="rounded-2xl border border-destructive/30 bg-destructive/10 p-5 text-sm text-destructive">
          <h2 className="font-semibold">Unable to load student records</h2>
          <p className="mt-2">{summary.message}</p>
          {!archived && <p className="mt-2">After correcting the issue, refresh the summary. You can update or remove the spreadsheet link in Overview.</p>}
        </div>
      )}
    </>
  );

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-4 sm:p-6 lg:p-8">
      <Button asChild variant="ghost" className="w-fit -ml-3 text-muted-foreground">
        <Link href="/portal/my-classes"><ArrowLeft aria-hidden="true" />Back to my classes</Link>
      </Button>
      <WorkspaceTabs
        defaultTab={selectedTab === "grades" || selectedTab === "students" || selectedTab === "classwork" ? selectedTab : "overview"}
        overview={(
          <>
            <ClassBanner classId={assignedClass.id.toString()} classCode={assignedClass.classCode} subjectName={assignedClass.subjectName} sectionName={assignedClass.sectionName} schoolYear={assignedClass.schoolYear} term={assignedClass.term} yearLevel={assignedClass.yearLevel} branchTitle={assignedClass.branch?.title ?? null} />
            <div className="grid gap-4 sm:grid-cols-2">
              <section className="flex items-center gap-4 rounded-2xl border border-border bg-card p-5">
                <div className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary"><Users aria-hidden="true" className="size-5" /></div>
                <div><p className="text-2xl font-semibold">{assignedClass.students.length}</p><h2 className="text-sm text-muted-foreground">Students in your class</h2></div>
              </section>
              {assignedClass.status === "locked" ? <section className="rounded-2xl border bg-card p-5 text-sm font-semibold">{label}</section>
                : <SpreadsheetConnectionCard classId={assignedClass.id.toString()} classCode={assignedClass.classCode} classVersion={assignedClass.spreadsheetUrl ? assignedClass.updatedAt.toISOString() : null} />}
            </div>
            <PeriodVisibilityCard calendar={assignedClass.calendar} key={assignedClass.id.toString()} classId={assignedClass.id.toString()} visibility={visibility} />
          </>
        )}
        classwork={<ClassworkView result={classwork} role="teacher" refreshHref={`/portal/my-classes/${assignedClass.id}?tab=classwork`} />}
        students={<AssignedStudentTable archived={archived} roster={roster} classId={assignedClass.id.toString()} />}
        grades={grades}
      />
    </main>
  );
}
