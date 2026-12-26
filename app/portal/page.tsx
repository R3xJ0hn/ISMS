import { requireSession } from "@/lib/auth"
import { studentNeedsAdmissionReview } from "@/lib/admission/student-review"
import { UserRole } from "@/lib/generated/prisma/enums"
import { portalTheme } from "@/lib/portal/theme"
import { redirect } from "next/navigation"
import { PortalPageHeader } from "@/components/portal/page-header"

export default async function Page() {
  const session = await requireSession()

  if (session.role === UserRole.student) {
    if (await studentNeedsAdmissionReview(session.email)) {
      redirect("/portal/admission-review")
    }
    redirect("/portal/classroom")
  }

  if (session.role === UserRole.registrar) redirect("/portal/classes")

  if (session.role === UserRole.teacher) {
    redirect("/portal/my-classes")
  }

  if (session.role === UserRole.admin || session.role === UserRole.superAdmin) {
    redirect("/portal/dashboard")
  }

  return (
    <main style={portalTheme} className="flex flex-1 flex-col gap-3 p-4 md:p-6">
      <PortalPageHeader label="Account" title="Portal" description="You are signed in. Contact your administrator if you need access to school management tools." />
    </main>
  );
}
