import { getStudentEditor } from "@/lib/admission/managed-students";
import { notFound } from "next/navigation";

import { EditAdmittedStudentForm } from "@/app/portal/admission/admitted-student-form";
import { editManagedStudentAction } from "@/app/portal/admission/actions";
import { PortalFormPage } from "@/components/portal/page-header";

export default async function EditStudentPage({ params }: { params: Promise<{ applicationId: string }> }) {
  const editor = await getStudentEditor((await params).applicationId, "students");
  if (!editor) notFound();

  return (
    <PortalFormPage
      label="Manage Students" title="Edit Student"
      description="Update the student's personal, program, address, guardian, and previous school details."
      backHref="/portal/students" backLabel="Back to students"
    >
      <EditAdmittedStudentForm {...editor} returnTo="/portal/students" action={editManagedStudentAction} />
    </PortalFormPage>
  );
}
