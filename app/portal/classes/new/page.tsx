import { PortalFormPage } from "@/components/portal/page-header";
import { getClassFormOptions } from "@/lib/classes/options";
import { AddTeacherPrompt } from "../teacher-prompt";
import { ClassForm } from "../class-form";

export default async function NewClassPage() {
  const options = await getClassFormOptions();

  return (
    <PortalFormPage backHref="/portal/classes" backLabel="Back to classes"
      label="Classes" title="Add class" description="Assign a teacher and choose a branch, program and subject. The teacher adds their own Google Sheets link.">
      {options.teachers.length > 0 ? (
        <ClassForm mode="create" {...options} />
      ) : (
        <AddTeacherPrompt />
      )}
    </PortalFormPage>
  );
}
