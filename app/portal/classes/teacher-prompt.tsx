import Link from "next/link";
import { UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";

export function AddTeacherPrompt() {
  return (
    <section className="max-w-3xl rounded-lg border border-border bg-card p-5 shadow-sm" aria-label="Add a teacher first">
      <h2 className="text-base font-semibold">Add a Teacher employee to assign classes</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Save a non-resigned employee with the Teacher role. You can assign classes before the teacher creates or verifies their account.
      </p>
      <Button asChild className="mt-4"><Link href="/portal/employees/new"><UserPlus aria-hidden="true" />Add employee</Link></Button>
    </section>
  );
}
