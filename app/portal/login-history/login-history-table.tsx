"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Clock3, Globe2, LogIn, Monitor, RefreshCw, Smartphone, Tablet, UsersRound, X } from "lucide-react";
import { Popover } from "radix-ui";

import { InteractivePortalTable, type InteractiveTableColumn } from "@/components/portal/interactive-table";
import { StudentIdentity } from "@/components/portal/student-identity";
import { TableFilterMenu, type TableFilterControl } from "@/components/portal/table-filter-menu";
import { Button } from "@/components/ui/button";
import type { UserRole } from "@/lib/generated/prisma/enums";
import { cn, compareNaturalText, formatRoleLabel } from "@/lib/utils";

export type LoginEntry = {
  id: string;
  userId: string;
  email: string;
  name: string | null;
  imageUrl: string | null;
  role: UserRole;
  timestamp: string;
  date: string;
  displayTime: string;
  device: string;
  browser: string;
  platform: string | null;
  ipAddress: string | null;
  userAgent: string | null;
};

export function RefreshHistory() {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  return (
    <Button type="button" variant="outline" className="rounded-lg max-sm:size-9 max-sm:p-0"
      disabled={refreshing} aria-busy={refreshing} title="Refresh history"
      onClick={() => startRefresh(() => router.refresh())}>
      <RefreshCw aria-hidden="true" className={cn("size-4", refreshing && "animate-spin")} />
      <span className="max-sm:sr-only">Refresh</span>
    </Button>
  );
}

function HistorySummary({ entries }: { entries: LoginEntry[] }) {
  const counts = new Map<string, number>();
  for (const { device } of entries) counts.set(device, (counts.get(device) ?? 0) + 1);
  const devices = [
    { label: "Desktop", color: "bg-violet-500" },
    { label: "Mobile", color: "bg-teal-500" },
    { label: "Tablet", color: "bg-amber-400" },
    { label: "Other", color: "bg-slate-400" },
    { label: "Unknown device", color: "bg-slate-300" },
  ].map((item) => ({ ...item, count: counts.get(item.label) ?? 0 })).filter(({ count }) => count > 0);
  return (
    <section aria-label="Recent sign-in overview"
      className="grid grid-cols-2 items-center gap-y-4 rounded-2xl border bg-card py-4 shadow-xs @3xl:grid-cols-[1fr_1fr_2fr] @3xl:py-5">
      {[
        { label: "Sign-ins", count: entries.length, icon: LogIn, color: "bg-violet-50 text-violet-700" },
        { label: "Unique users", count: new Set(entries.map((item) => item.userId)).size, icon: UsersRound, color: "bg-teal-50 text-teal-700" },
      ].map(({ label, count, icon: Icon, color }) => (
        <div key={label} className="flex items-center gap-2.5 px-3 even:border-l @md:gap-3 @md:px-5">
          <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl @md:size-11", color)}>
            <Icon aria-hidden="true" className="size-[18px] @md:size-5" />
          </span>
          <div>
            <p className="text-xl leading-tight font-semibold tracking-tight tabular-nums @md:text-2xl">{count}</p>
            <h2 className="text-xs text-muted-foreground @md:text-sm">{label}</h2>
          </div>
        </div>
      ))}
      <div className="col-span-2 min-w-0 space-y-2 px-4 @md:px-5 @3xl:col-span-1 @3xl:border-l">
        <h2 className="sr-only">Sign-ins by device</h2>
        <div aria-hidden="true" className="flex h-2 gap-0.5 overflow-hidden rounded-full">
          {devices.map(({ label, color, count }) => (
            <span key={label} className={color} style={{ flex: count }} />
          ))}
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {devices.map(({ label, color, count }) => (
            <li key={label} className="flex items-center gap-1.5">
              <span aria-hidden="true" className={cn("size-2 rounded-full", color)} />
              {label} <strong className="font-semibold text-foreground tabular-nums">{count}</strong>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function DeviceDetails({ entry }: { entry: LoginEntry }) {
  const { device, platform, browser, userAgent } = entry;
  const Icon = device === "Desktop" ? Monitor : device === "Mobile" ? Smartphone : device === "Tablet" ? Tablet : Globe2;
  const label = (
    <>
      <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      <span>
        <span className="flex items-center gap-1 text-sm font-medium">
          {browser}
          {userAgent && <ChevronDown aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />}
        </span>
        <span className="block text-xs text-muted-foreground">{[device, platform].filter(Boolean).join(" · ")}</span>
      </span>
    </>
  );
  if (!userAgent) return <span className="flex items-center gap-2.5">{label}</span>;
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button type="button" className="flex items-center gap-2.5 rounded-md text-left hover:text-violet-700 focus-visible:outline-2 focus-visible:outline-violet-500"
          title="View device details">
          {label}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content aria-label="Device details" sideOffset={6} collisionPadding={12}
          className="z-50 max-h-[var(--radix-popover-content-available-height)] w-[min(22rem,calc(100vw-2rem))] overflow-y-auto rounded-xl border bg-popover p-4 text-popover-foreground shadow-lg">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Browser user agent</h3>
            <Popover.Close asChild><Button type="button" size="icon-xs" variant="ghost" aria-label="Close device details"><X /></Button></Popover.Close>
          </div>
          <p className="mt-2 font-mono text-xs leading-5 wrap-anywhere">{userAgent}</p>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

const roleColors: Partial<Record<UserRole, string>> = {
  student: "bg-sky-50 text-sky-800",
  teacher: "bg-violet-50 text-violet-800",
  admin: "bg-amber-50 text-amber-900",
  registrar: "bg-teal-50 text-teal-800",
};

const columns: InteractiveTableColumn<LoginEntry>[] = [
  {
    header: "Account", headerClassName: "w-[32%]", sortValue: (row) => row.name || row.email,
    cell: ({ name, email, imageUrl, userId }) => (
      <StudentIdentity id={userId} name={name || email} imageUrl={imageUrl} nameClassName="font-semibold"
        secondary={<span className="mt-0.5 block text-xs text-muted-foreground">
          {name && <>{email} <span aria-hidden="true">· </span></>}<span className="whitespace-nowrap">User #{userId}</span>
        </span>} />
    ),
  },
  {
    header: "Role", headerClassName: "w-[13%]", sortValue: (row) => row.role,
    className: "@max-[54rem]:justify-self-end",
    cell: ({ role }) => <span className={cn("inline-flex rounded-md px-2 py-1 text-xs font-medium", roleColors[role])}>{formatRoleLabel(role)}</span>,
  },
  {
    header: "Signed in", headerClassName: "w-[20%]", sortValue: (row) => Date.parse(row.timestamp),
    className: "@max-[54rem]:col-span-2",
    cell: ({ timestamp, displayTime }) => (
      <time dateTime={timestamp} className="flex items-center gap-2 leading-5 text-balance tabular-nums @[54rem]:block @max-[54rem]:text-xs @max-[54rem]:text-muted-foreground">
        <Clock3 className="size-3.5 @[54rem]:hidden" aria-hidden="true" />{displayTime}
      </time>
    ),
  },
  {
    header: "Device", headerClassName: "w-[19%]", sortValue: (row) => row.device + " " + row.browser,
    className: "wrap-anywhere @max-[54rem]:col-span-2 @sm:@max-[54rem]:col-span-1",
    cell: (entry) => <DeviceDetails entry={entry} />,
  },
  {
    header: "IP address", sortValue: (row) => row.ipAddress,
    className: "wrap-anywhere @max-[54rem]:col-span-2 @sm:@max-[54rem]:col-span-1 @sm:@max-[54rem]:justify-self-end",
    cell: ({ ipAddress }) => <span className="flex items-center gap-2 text-xs text-muted-foreground">
      <span className="shrink-0 @[54rem]:sr-only">IP</span>
      <span className="font-mono">{ipAddress || "Unknown"}</span>
    </span>,
  },
];

const emptyFilters = { role: "", device: "", browser: "", date: "" };

function searchValue(entry: LoginEntry) {
  const { name, email, userId, role, displayTime, device, browser, platform, ipAddress } = entry;
  return [name, email, "User #" + userId, role, displayTime, device, browser, platform, ipAddress].join(" ");
}

export function LoginHistoryTable({ entries }: { entries: LoginEntry[] }) {
  const [filters, setFilters] = useState(emptyFilters);
  const controls: TableFilterControl<typeof emptyFilters>[] = ([
    { name: "role", label: "Role", all: "All roles" },
    { name: "device", label: "Device", all: "All devices" },
    { name: "browser", label: "Browser", all: "All browsers" },
    { name: "date", label: "Sign-in date", all: "All dates" },
  ] as const).map(({ name, label, all }) => {
    const options = new Set(entries.map((entry) => entry[name]));
    if (filters[name]) options.add(filters[name]);
    const values = [...options];
    if (name !== "date") values.sort(compareNaturalText);
    return { name, label, all, options: values.map((value) => ({
      value, label: name === "role" ? formatRoleLabel(value) : value,
    })) };
  });
  const selected = controls.filter(({ name }) => filters[name]);
  const rows = entries.filter((row) => selected.every(({ name }) => row[name] === filters[name]));

  return (
    <div className="@container min-w-0 space-y-4">
      {entries.length > 0 && <HistorySummary entries={entries} />}
      <section aria-label="Sign-in activity" className="min-w-0 overflow-hidden rounded-2xl border bg-card shadow-xs">
        <InteractivePortalTable rows={rows} columns={columns} rowKey={(row) => row.id}
          initialSort={{ column: "Signed in", direction: "desc" }}
          searchValue={searchValue} searchLabel="Search login history" searchPlaceholder="Name, email, IP or device"
          rowLabel="sign-ins" resetKey={JSON.stringify(filters)} resetBehavior="page"
          emptyTitle={entries.length ? "No sign-ins match these filters" : "No login history yet"}
          emptyDescription={entries.length ? "Try a different filter or clear the filters." : "Successful sign-ins will appear here."}
          searchContainerClassName="sm:min-w-0 sm:max-w-none @max-[38rem]:min-w-full!"
          sortSelectClassName="w-28 @md:w-32 @[54rem]:hidden"
          toolbarControls={
            <div className="flex min-w-0 items-center gap-2 @4xl:max-w-[45%]">
              <TableFilterMenu title="Filter sign-ins" controls={controls} filters={filters} emptyFilters={emptyFilters} onChange={setFilters} />
              {selected.length > 0 && (
                <Button type="button" size="icon-sm" variant="ghost" title="Clear filters" aria-label="Clear filters" onClick={() => setFilters(emptyFilters)}>
                  <X aria-hidden="true" />
                </Button>
              )}
            </div>
          }
          className="@[54rem]:table-fixed [&_thead]:bg-muted [&_thead]:text-muted-foreground [&_thead_button]:normal-case
            @max-[54rem]:block @max-[54rem]:[&_thead]:hidden @max-[54rem]:[&_tbody]:block @max-[54rem]:[&_tr]:grid
            @max-[54rem]:[&_tr]:grid-cols-[minmax(0,1fr)_auto] @sm:@max-[54rem]:[&_tr]:grid-cols-2
            @max-[54rem]:[&_tr]:items-center @max-[54rem]:[&_tr]:gap-x-3 @max-[54rem]:[&_tr]:gap-y-2.5 @max-[54rem]:[&_tr]:p-4
            @max-[54rem]:[&_td[colspan]]:col-span-2"
          cellClassName="min-w-0 align-middle @[54rem]:px-4 @[54rem]:py-3"
        />
      </section>
    </div>
  );
}
