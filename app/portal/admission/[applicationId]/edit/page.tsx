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
    <PortalFormPage label="Admission" title="Edit Admitted Student" description="Update student, address, guardian, and previous school information."
      backHref="/portal/admission" backLabel="Back to admissions">
      <EditAdmittedStudentForm {...editor} allowIncomplete />
    </PortalFormPage>
  );
}
