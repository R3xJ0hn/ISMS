import { getStudentEditor } from "@/lib/admission/managed-students";
import { notFound } from "next/navigation";

import { EditAdmittedStudentForm } from "@/app/portal/admission/admitted-student-form";

import { PortalFormPage } from "@/components/portal/page-header";

type EditAdmittedStudentPageProps = {
  params: Promise<{ applicationId: string }>;
};

export default async function EditAdmittedStudentPage({ params }: EditAdmittedStudentPageProps) {
  const editor = await getStudentEditor((await params).applicationId, "admission");
  if (!editor) notFound();

  return (
    <PortalFormPage label="Admissions" title="Edit admission" description={`Application #${editor.student.applicationId} · ${editor.admissionStatus}`}
      className="min-w-0 bg-slate-50/70 p-3 md:p-6 md:pb-0"
      backHref="/portal/admission" backLabel="Back to admissions">
      <EditAdmittedStudentForm {...editor} allowIncomplete />
    </PortalFormPage>
  );
}
