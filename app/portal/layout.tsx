import type { ReactNode } from "react";
import { cookies } from "next/headers";

import { AppSidebar } from "@/components/app-sidebar";
import { ClassroomPortal } from "@/components/classroom/classroom-portal";
import { ClassroomThemeProvider } from "@/components/classroom/classroom-theme";
import { PortalToastProvider } from "@/components/portal/toasts";
import { PortalHeader, PortalHeaderProvider } from "@/components/portal/portal-header";
import {
  SidebarInset,
  SidebarProvider,
} from "@/components/ui/sidebar";
import { requireSession } from "@/lib/auth";
import { getSchoolBrand } from "@/lib/site-settings/service";
import { classroomThemeCookie, portalTheme } from "@/lib/portal/theme";

export const metadata = {
  robots: { index: false, follow: false },
};

export default async function PortalLayout({
  children,
}: {
  children: ReactNode;
}) {
  const [session, brand] = await Promise.all([requireSession(), getSchoolBrand()]);
  if (session.role === "teacher" || session.role === "student") {
    const dark = (await cookies()).get(classroomThemeCookie)?.value === "dark";
    return (
      <ClassroomThemeProvider initialDark={dark}>
        <PortalToastProvider>
          <ClassroomPortal brand={brand} session={{ id: session.id, email: session.email, role: session.role }}>{children}</ClassroomPortal>
        </PortalToastProvider>
      </ClassroomThemeProvider>
    );
  }
  return (
    <SidebarProvider style={portalTheme}>
      <PortalToastProvider>
        <PortalHeaderProvider>
          <AppSidebar session={session} />
          <SidebarInset className="min-w-0 bg-background">
            <PortalHeader />
            {children}
          </SidebarInset>
        </PortalHeaderProvider>
      </PortalToastProvider>
    </SidebarProvider>
  );
}
