import Link from "next/link";
import { ArrowUpRight, Bell } from "lucide-react";
import { getDashboardNotifications } from "@/lib/notifications";
import { ApplicationStatus } from "@/lib/generated/prisma/enums";
import { formatDateTime, getInitials } from "@/lib/utils";

/** Persisted student updates are shared by authorized administrative accounts. */
export async function AdmissionUpdateNotifications() {
  const { notifications, unavailable } = await getDashboardNotifications();
  return (
    <section aria-labelledby="admission-updates-heading" className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-card shadow-sm">
      <div className="flex items-start gap-3 border-b border-slate-100 px-5 py-5">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600"><Bell className="size-5" aria-hidden="true" /></span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="admission-updates-heading" className="font-semibold tracking-tight">Student updates</h2>
            {!unavailable && <span aria-label={`${notifications.length} recent updates`} className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-slate-600">{notifications.length}</span>}
          </div>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">The latest 10 admission information updates submitted by students</p>
        </div>
      </div>
      {unavailable ? (
        <p role="status" className="m-5 rounded-xl border border-amber-100 bg-amber-50/70 p-4 text-sm leading-6 text-amber-900">Student updates are unavailable right now. Refresh the dashboard to try again.</p>
      ) : notifications.length ? (
        <ul aria-label="Recent student updates" tabIndex={0} className="max-h-136 overflow-y-auto overscroll-contain py-1 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-400">
          {notifications.map((notification) => (
            <li key={notification.id} className="group/update relative">
              <span aria-hidden="true" className="absolute bottom-0 left-9 top-12 w-px bg-violet-100 group-last/update:hidden" />
              <Link href={notification.applicationStatus === ApplicationStatus.approved ? `/portal/students/${notification.applicationId}` : `/portal/admission/${notification.applicationId}/edit`} className="relative flex min-w-0 items-start gap-3 px-5 py-4 transition-colors hover:bg-violet-50/40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-violet-400">
                <span aria-hidden="true" className="relative flex size-8 shrink-0 items-center justify-center rounded-full border border-white bg-violet-100 text-[11px] font-semibold text-violet-700 ring-4 ring-white">{getInitials(notification.studentName)}</span>
                <div className="min-w-0 flex-1">
                  <h3 className="wrap-anywhere text-sm font-semibold leading-5 text-slate-800">{notification.studentName}</h3>
                  <p className="mt-1 text-xs font-medium text-violet-700">Admission information updated</p>
                  <p className="mt-1 wrap-anywhere text-xs leading-5 text-muted-foreground">{notification.program} · {notification.branch}</p>
                  <time dateTime={notification.createdAt} className="mt-2 block text-[11px] leading-5 text-slate-500">{formatDateTime(notification.createdAt)}</time>
                </div>
                <ArrowUpRight aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-slate-400 transition-colors group-hover/update:text-violet-600" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center px-5 py-10 text-center">
          <span className="mb-3 flex size-11 items-center justify-center rounded-full bg-slate-50 text-slate-400"><Bell aria-hidden="true" className="size-5" /></span>
          <h3 className="text-sm font-semibold text-slate-700">No student updates yet</h3>
          <p className="mt-2 max-w-64 text-xs leading-5 text-muted-foreground">Updates appear here after a student saves their admission review information.</p>
        </div>
      )}
      <div className="mt-auto border-t border-slate-100 px-5 py-3.5">
        <Link href="/portal/admission" className="inline-flex items-center gap-1.5 rounded-sm text-xs font-semibold text-violet-700 transition-colors hover:text-violet-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-400">Review admissions<ArrowUpRight className="size-3.5" aria-hidden="true" /></Link>
      </div>
    </section>
  );
}
