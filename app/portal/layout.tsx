import type { ReactNode } from "react";

import { AppSidebar } from "@/components/app-sidebar";
import { ClassroomPortal } from "@/components/classroom/classroom-portal";
import { PortalToastProvider } from "@/components/portal/toasts";
import { PortalHeader, PortalHeaderProvider } from "@/components/portal/portal-header";
import {
  SidebarInset,
  SidebarProvider,
} from "@/components/ui/sidebar";
import { requireSession } from "@/lib/auth";
import { classroomTheme, portalTheme } from "@/lib/portal/theme";

export default async function PortalLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await requireSession();
  if (session.role === "teacher" || session.role === "student") {
    return (
      <div style={classroomTheme} className="min-h-svh bg-background text-foreground">
        <PortalToastProvider>
          <ClassroomPortal session={{ id: session.id, email: session.email, role: session.role }}>{children}</ClassroomPortal>
        </PortalToastProvider>
      </div>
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
