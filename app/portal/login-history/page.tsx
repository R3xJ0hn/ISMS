import { redirect } from "next/navigation";
import { userAgentFromString } from "next/server";

import { PortalPageHeader } from "@/components/portal/page-header";
import { isAdminRole, requireSession } from "@/lib/auth";
import { UserRole } from "@/lib/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { getProfilesForUsers } from "@/lib/users/profiles";
import { formatDateTime, getDeviceLabel, parseRecordId } from "@/lib/utils";
import { LoginHistoryTable, RefreshHistory, type LoginEntry } from "./login-history-table";

const historyLimit = 100;
const signInDate = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "Asia/Manila" });

function deviceDetails(agent: string | null) {
  const { device, browser, os } = userAgentFromString(agent ?? undefined);
  return {
    device: device.type === "tablet" ? "Tablet" : device.type === "mobile" ? "Mobile" : getDeviceLabel(agent),
    browser: browser.name ?? "Unknown browser",
    platform: os.name ?? device.model ?? null,
  };
}

export default async function LoginHistoryPage() {
  const session = await requireSession();
  const userId = parseRecordId(session.id);
  if (!userId) redirect("/login");

  const history = await prisma.loginHistory.findMany({
    where: {
      role: { not: UserRole.superAdmin },
      user: { role: { not: UserRole.superAdmin } },
      ...(!isAdminRole(session.role) && { userId }),
    },
    select: {
      id: true, email: true, role: true, createdAt: true, ipAddress: true, userAgent: true,
      user: { select: { id: true, email: true, role: true, userImage: true } },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: historyLimit,
  });

  const users = new Map(history.map(({ user }) => [user.id, user]));
  const profiles = await getProfilesForUsers(prisma, [...users.values()]);
  const entries: LoginEntry[] = history.map(({ id, user, createdAt, userAgent, ...record }) => {
    const profile = profiles.get(user.id);
    return {
      ...record, id: String(id), userId: String(user.id),
      name: profile?.name ?? null, imageUrl: profile?.userImage ?? user.userImage,
      timestamp: createdAt.toISOString(), displayTime: formatDateTime(createdAt), date: signInDate.format(createdAt),
      userAgent, ...deviceDetails(userAgent),
    };
  });

  return (
    <main className="flex min-w-0 flex-1 flex-col gap-4 bg-muted/30 p-3 md:p-6">
      <PortalPageHeader label="People & Access" title="Login History" inlineActions
        description={`Latest ${historyLimit} successful sign-ins · Philippine time`}>
        <RefreshHistory />
      </PortalPageHeader>
      <LoginHistoryTable entries={entries} />
    </main>
  );
}
