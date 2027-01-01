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
      description={`Application #${editor.student.applicationId} · ${editor.admissionStatus}`}
      className="min-w-0 bg-slate-50/70 p-3 md:p-6 md:pb-0"
      backHref="/portal/students" backLabel="Back to students"
    >
      <EditAdmittedStudentForm {...editor} returnTo="/portal/students" action={editManagedStudentAction} />
    </PortalFormPage>
  );
}
