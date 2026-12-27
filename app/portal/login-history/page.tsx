import { redirect } from "next/navigation";

import { BadgeCheck, Clock, Globe2, Monitor, ShieldCheck } from "lucide-react";

import { isAdminRole, requireSession } from "@/lib/auth";
import { UserRole } from "@/lib/generated/prisma/enums";
import { formatRoleLabel, getDeviceLabel, formatDateTime} from "@/lib/utils";
import { prisma } from "@/lib/prisma";
import { PortalPageHeader } from "@/components/portal/page-header";

const PAGE_SIZE = 100;

export default async function LoginHistoryPage() {
  const session = await requireSession();


  const isAdmin = isAdminRole(session.role);
  const hasNumericSessionId = /^\d+$/.test(session.id);

  if (!hasNumericSessionId) {
    console.warn("Login history requested with non-numeric session id.", {
      sessionId: session.id,
      role: session.role,
    });

    if (!isAdmin) {
      redirect("/login");
    }
  }

  const userId = hasNumericSessionId ? BigInt(session.id) : null;

  const loginHistory = await prisma.loginHistory.findMany({
    where: {
      role: { not: UserRole.superAdmin },
      user: { role: { not: UserRole.superAdmin } },
      ...(!isAdmin ? { userId: userId as bigint } : {}),
    },
    orderBy: {
      createdAt: "desc",
    },
    take: PAGE_SIZE,
  });

  return (
    <main className="flex flex-1 flex-col gap-6 p-4 md:p-6">
      <PortalPageHeader label={<span className="inline-flex items-center gap-2"><ShieldCheck aria-hidden="true" className="size-4" />Access records</span>}
        title="Login History" description="Latest successful portal sign-ins.">
        <div className="flex w-fit items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm text-muted-foreground">
          <Clock aria-hidden="true" className="size-4" />
          Last {PAGE_SIZE} entries
        </div>
      </PortalPageHeader>

      <section className="overflow-hidden rounded-lg border border-border bg-card">
        <div className="grid grid-cols-1 border-b border-border bg-muted/40 px-4 py-3 text-xs font-medium uppercase text-muted-foreground md:grid-cols-[1.25fr_0.75fr_1fr_1fr_1.1fr]">
          <span>User</span>
          <span>Role</span>
          <span>Signed in</span>
          <span>IP address</span>
          <span>Device</span>
        </div>

        {loginHistory.length === 0 ? (
          <div className="flex min-h-48 flex-col items-center justify-center gap-2 px-4 text-center">
            <BadgeCheck className="size-8 text-muted-foreground" />
            <p className="text-sm font-medium text-foreground">
              No login history yet
            </p>
            <p className="text-sm text-muted-foreground">
              Successful sign-ins will appear here after users log in.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {loginHistory.map((entry) => (
              <div
                key={entry.id.toString()}
                className="grid grid-cols-1 gap-2 px-4 py-4 text-sm md:grid-cols-[1.25fr_0.75fr_1fr_1fr_1.1fr] md:items-center md:gap-0"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-foreground">
                    {entry.email}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    User #{entry.userId.toString()}
                  </p>
                </div>
                <p className="text-muted-foreground">
                  {formatRoleLabel(entry.role)}
                </p>
                <p className="text-muted-foreground">
                  {formatDateTime(entry.createdAt)}
                </p>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Globe2 className="size-4 shrink-0" />
                  <span>{entry.ipAddress ?? "Unknown"}</span>
                </div>
                <div className="flex min-w-0 items-center gap-2 text-muted-foreground">
                  <Monitor className="size-4 shrink-0" />
                  <span className="truncate" title={entry.userAgent ?? undefined}>
                    {getDeviceLabel(entry.userAgent)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
