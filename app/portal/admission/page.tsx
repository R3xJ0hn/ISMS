import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { firstQueryValue, parseRecordId, formatDateTime, sanitizeInputText } from "@/lib/utils";
import { AddAdmittedStudentModal, BulkAdmitStudentsModal } from "@/app/portal/admission/admitted-student-form";
import { AdmissionsTable } from "./admissions-table";
import { PortalCount, PortalPageHeader } from "@/components/portal/page-header";
import { requireAdmin } from "@/lib/auth";
import { getAdmissionLastSchools } from "@/lib/admission/catalog";

import { ApplicationStatus } from "@/lib/generated/prisma/enums";
import { getPortalAdmissionOptions } from "@/lib/portal/admission-options";
import { prisma } from "@/lib/prisma";
import { visibleClassTeacherWhere } from "@/lib/teachers/records";
import { Button } from "@/components/ui/button";

type AdmissionPageProps = {
  searchParams?: Promise<{
    branchId?: string | string[];
    classId?: string | string[];
    sheetStudentNumber?: string | string[];
    sheetStudentName?: string | string[];
    openAddStudent?: string | string[];
  }>;
};

export default async function AdmissionPage({ searchParams }: AdmissionPageProps) {
  const session = await requireAdmin();

  const query = await searchParams;
  const selectedBranchId = parseRecordId(firstQueryValue(query?.branchId));
  const classId = session.role === "superAdmin" && firstQueryValue(query?.openAddStudent) === "1"
    ? parseRecordId(firstQueryValue(query?.classId), { canonical: true, maxDigits: 19 }) : null;
  const sourceClass = classId === null ? null : await prisma.class.findFirst({
    where: { id: classId, teacher: visibleClassTeacherWhere },
    select: { id: true, classCode: true, branchId: true, programId: true, yearLevel: true },
  });
  const sheetStudentNumber = sourceClass ? sanitizeInputText(firstQueryValue(query?.sheetStudentNumber)).slice(0, 100) : "";
  const sheetStudentName = sourceClass ? sanitizeInputText(firstQueryValue(query?.sheetStudentName)).slice(0, 240) : "";
  const spreadsheetContext = sourceClass ? { classId: sourceClass.id.toString(), classCode: sourceClass.classCode, studentName: sheetStudentName } : undefined;
  const defaults = sourceClass ? {
    studentNumber: sheetStudentNumber, applicantType: "existing" as const,
    branchId: sourceClass.branchId?.toString() ?? "", programId: sourceClass.programId?.toString() ?? "", academicLevel: sourceClass.yearLevel,
  } : undefined;
  const [admittedStudents, options, lastSchools] = await Promise.all([
    prisma.admissionApplication.findMany({
      where: {
        applicationStatus: { not: ApplicationStatus.approved },
        student: { studentStatus: "Active" },
        ...(selectedBranchId ? { branchId: selectedBranchId } : {}),
      },
      orderBy: [{ submittedAt: "desc" }, { createdAt: "desc" }],
      select: {
        id: true,
        applicantType: true,
        applicationStatus: true,
        submittedAt: true,
        academicLevel: true,
        program: { select: { label: true } },
        student: {
          select: {
            email: true, firstName: true, lastName: true, middleName: true,
            phone: true, studentNumber: true, suffix: true,
          },
        },
      },
    }),
    getPortalAdmissionOptions(),
    getAdmissionLastSchools(),
  ]);

  return (
    <main className="flex flex-1 flex-col gap-6 p-4 md:p-6">
      {spreadsheetContext && <Button asChild variant="outline" className="w-fit"><Link href={`/portal/classes/${spreadsheetContext.classId}?tab=cross-match`}><ArrowLeft aria-hidden="true" />Back to {spreadsheetContext.classCode} cross-match</Link></Button>}
      <PortalPageHeader
        label="Admission"
        title="Admitted Students"
        description="Admission applications ready for review and enrollment processing."
      >
        <div className="flex flex-wrap items-center gap-2">
          <PortalCount count={admittedStudents.length} label="applications" />
          <BulkAdmitStudentsModal options={options} />
          <AddAdmittedStudentModal key={spreadsheetContext ? `${spreadsheetContext.classId}:${sheetStudentNumber}` : "add-student"}
            options={options} lastSchools={lastSchools.schools} lastSchoolsError={lastSchools.error}
            defaults={defaults} openInitially={Boolean(spreadsheetContext)} spreadsheetContext={spreadsheetContext} />
        </div>
      </PortalPageHeader>

      <section className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
        <AdmissionsTable
          applications={admittedStudents.map((application) => ({
            ...application,
            id: application.id.toString(),
            submittedAt: application.submittedAt?.toISOString() ?? null,
            submittedDate: formatDateTime(application.submittedAt),
          }))}
          branches={options.branches}
          selectedBranchId={selectedBranchId?.toString() ?? ""}
        />
      </section>
    </main>
  );
}
