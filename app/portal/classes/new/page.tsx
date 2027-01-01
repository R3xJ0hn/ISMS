import { getClassFormOptions } from "@/lib/classes/options";
import { ClassFormUnavailable } from "../teacher-prompt";
import { ClassForm } from "../class-form";

export default async function NewClassPage() {
  const options = await getClassFormOptions();

  if (!options.teachers.length) return <ClassFormUnavailable title="Add class" />;
  return <ClassForm mode="create" {...options} />;
}
