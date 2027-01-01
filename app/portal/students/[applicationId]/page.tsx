import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil } from "lucide-react";
import { PortalFormPage } from "@/components/portal/page-header";
import { StudentDetails, StudentProfile } from "@/components/portal/student-details";
import { StudentRecordSections, type StudentRecordQuery } from "@/components/portal/student-record";
import { Button } from "@/components/ui/button";
import { getManagedStudentApplication, getStudentProfileImage } from "@/lib/admission/managed-students";
import { getApplicationStatusLabel } from "@/lib/admission/status";

export default async function StudentDetailsPage({ params, searchParams }: {
  params: Promise<{ applicationId: string }>;
  searchParams?: Promise<StudentRecordQuery>;
}) {
  const application = await getManagedStudentApplication((await params).applicationId, { approvedOnly: false });
  if (!application) notFound();

  const approved = application.applicationStatus === "approved";
  const [userImage, query] = await Promise.all([getStudentProfileImage(application.student), searchParams]);

  return (
    <PortalFormPage
      className="p-3 pt-0 md:p-4 md:pt-0"
      label={approved ? "Manage Students" : "Admissions"}
      title={query?.tab === "grades" ? "Student grades" : "Student details"}
      description={`Application #${application.id} · ${getApplicationStatusLabel(application.applicationStatus)}`}
      backHref={approved ? "/portal/students" : "/portal/admission"}
      backLabel={approved ? "Back to students" : "Back to admissions"}
      inlineActions
      headerActions={
        <Button asChild className="max-sm:size-9 max-sm:p-0">
          <Link title="Edit student" href={approved ? `/portal/students/${application.id}/edit` : `/portal/admission/${application.id}/edit`}>
            <Pencil aria-hidden="true" /><span className="max-sm:sr-only">Edit student</span>
          </Link>
        </Button>
      }
    >
      <div className="@container mx-auto w-full min-w-0 max-w-7xl">
        <StudentRecordSections
          studentId={application.student.id}
          href={`/portal/students/${application.id}`}
          query={query}
          details={<StudentDetails application={application} />}
        >
          <StudentProfile application={application} userImage={userImage} />
        </StudentRecordSections>
      </div>
    </PortalFormPage>
  );
}
