import { StudentGrades } from "@/components/portal/student-grades";
import { getStudentClassGrades, type GradeQuery } from "@/lib/classes/student-grades";

export default async function StudentGradesPage({ searchParams }: { searchParams?: Promise<GradeQuery> }) {
  const report = await getStudentClassGrades(await searchParams);
  return (
    <main className="mx-auto w-full min-w-0 max-w-7xl px-4 py-5 sm:p-6 lg:p-8">
      <StudentGrades report={report} href="/portal/grades" />
    </main>
  );
}
