import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, ArrowUpRight, BookOpen, Building2, ChartNoAxesCombined, CheckCheck, ClipboardList, GraduationCap, Layers3, ListChecks, Plus, Users } from "lucide-react";
import { PortalEmptyState, PortalPageHeader } from "@/components/portal/page-header";
import { Button } from "@/components/ui/button";
import { ApplicationStatus } from "@/lib/generated/prisma/enums";
import { getApplicationStatusLabel } from "@/lib/admission/status";
import { getAdminDashboard } from "@/lib/portal/dashboard";
import { formatDateTime, getInitials } from "@/lib/utils";
import { ClassReviewReport } from "./class-review-report";
import { AdmissionUpdateNotifications } from "./admission-update-notifications";

export const metadata = { title: "Dashboard | ISMS" };

const statusAppearance = {
  [ApplicationStatus.draft]: { badge: "bg-slate-100 text-slate-600", chart: "#b9c1d0" },
  [ApplicationStatus.submitted]: { badge: "bg-blue-50 text-blue-700", chart: "#7da4d5" },
  [ApplicationStatus.reviewing]: { badge: "bg-amber-50 text-amber-800", chart: "#d5a94f" },
  [ApplicationStatus.updated]: { badge: "bg-violet-50 text-violet-700", chart: "#8b7bd1" },
  [ApplicationStatus.approved]: { badge: "bg-emerald-50 text-emerald-700", chart: "#72b39c" },
  [ApplicationStatus.rejected]: { badge: "bg-rose-50 text-rose-700", chart: "#db92a5" },
};

const numberFormatter = new Intl.NumberFormat("en-PH");

export default async function AdminDashboardPage() {
  const { counts, recentApplications, admissionStatuses, canManageAcademics, academics } = await getAdminDashboard();
  const totalApplications = admissionStatuses.reduce((total, item) => total + item.count, 0);
  let segmentEnd = 0;
  const chartSegments = admissionStatuses.map(({ status, count }) => {
    const start = segmentEnd;
    segmentEnd += totalApplications ? count / totalApplications * 100 : 0;
    return `${statusAppearance[status].chart} ${start}% ${segmentEnd}%`;
  });
  const pendingReviews = counts.pendingAdmissions + counts.pendingSchools;
  const metrics = [
    { title: "Admissions to review", value: counts.pendingAdmissions, description: "Ready for your review", href: "/portal/admission", icon: ClipboardList, color: "bg-violet-100/80 text-violet-700", valueColor: "text-violet-700" },
    { title: "Approved students", value: counts.approvedAdmissions, description: "Active students with approved admissions", href: "/portal/students", icon: GraduationCap, color: "bg-emerald-50 text-emerald-700", valueColor: "text-foreground" },
    { title: "Portal accounts", value: counts.portalAccounts, description: "Student and staff accounts", href: "/portal/users", icon: Users, color: "bg-sky-50 text-sky-700", valueColor: "text-foreground" },
    { title: "School suggestions", value: counts.pendingSchools, description: "Awaiting verification", href: "/portal/last-schools", icon: Building2, color: "bg-amber-50 text-amber-700", valueColor: "text-foreground" },
  ];

  return (
    <main className="flex min-w-0 flex-1 flex-col gap-6 bg-slate-50/70 p-4 md:p-6 xl:p-8">
      <PortalPageHeader label={<span className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-widest text-slate-500"><ChartNoAxesCombined className="size-4 text-violet-500" aria-hidden="true" />Administration overview</span>} title="Dashboard" description="Your school at a glance. See what’s happening and what needs your attention.">
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline"><Link href="/portal/admission"><ClipboardList aria-hidden="true" />Review admissions</Link></Button>
          {canManageAcademics && <Button asChild className="bg-violet-700 text-white hover:bg-violet-800"><Link href="/portal/classes/new"><Plus aria-hidden="true" />Add class</Link></Button>}
        </div>
      </PortalPageHeader>

      <section aria-label="School overview" className="grid grid-cols-2 gap-3 xl:grid-cols-4 xl:gap-4">
        {metrics.map(({ title, value, description, href, icon: Icon, color, valueColor }) => (
          <Link key={href} href={href} className="group min-w-0 rounded-2xl border border-slate-200/80 bg-card p-4 shadow-xs transition-colors hover:border-violet-300 hover:bg-violet-50/30 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-500 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <span className={`inline-flex rounded-xl p-2.5 ${color}`}><Icon className="size-5" aria-hidden="true" /></span>
              <ArrowUpRight className="size-4 text-slate-400 transition-colors group-hover:text-violet-600" aria-hidden="true" />
            </div>
            <p className={`mt-4 text-3xl font-semibold tabular-nums tracking-tight sm:text-4xl ${valueColor}`}>{numberFormatter.format(value)}</p>
            <h2 className="mt-2 text-xs font-medium text-slate-700 sm:text-sm">{title}</h2>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">{description}</p>
          </Link>
        ))}
      </section>

      <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <section aria-labelledby="admission-overview-heading" className="@container min-w-0 rounded-2xl border border-slate-200/80 bg-card p-5 shadow-xs sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="admission-overview-heading" className="font-semibold tracking-tight">Admission overview</h2>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">A breakdown of all recorded applications</p>
            </div>
            <span className="rounded-lg bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600">All applications</span>
          </div>
          <div className="mt-6 flex flex-col items-center gap-7 @min-[34rem]:flex-row">
            <div role="img" aria-label={`Application status distribution: ${admissionStatuses.map(({ status, count }) => `${getApplicationStatusLabel(status)} ${count}`).join(", ")}`} className="relative size-44 shrink-0 rounded-full" style={{ background: totalApplications ? `conic-gradient(${chartSegments.join(", ")})` : "#e2e8f0" }}>
              <div className="absolute inset-4 flex flex-col items-center justify-center rounded-full bg-card px-3 text-center">
                <p className="max-w-full truncate text-3xl font-semibold tabular-nums tracking-tight" title={numberFormatter.format(totalApplications)}>{numberFormatter.format(totalApplications)}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">Total applications</p>
              </div>
            </div>
            <div className="grid w-full min-w-0 flex-1 grid-cols-2 gap-x-5 gap-y-5">
              {admissionStatuses.map(({ status, count }) => {
                const appearance = statusAppearance[status];
                const percentage = totalApplications ? count / totalApplications * 100 : 0;
                return (
                  <div key={status} className="min-w-0">
                    <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                      <span className="flex min-w-0 items-center gap-1.5 text-slate-600"><span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: appearance.chart }} aria-hidden="true" />{getApplicationStatusLabel(status)}</span>
                      <span className="font-semibold tabular-nums text-foreground">{numberFormatter.format(count)}</span>
                    </div>
                    <div role="meter" aria-label={getApplicationStatusLabel(status)} aria-valuenow={count} aria-valuemin={0} aria-valuemax={totalApplications || 1} aria-valuetext={`${count} of ${totalApplications} applications`} className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full" style={{ width: `${percentage}%`, backgroundColor: appearance.chart }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section aria-labelledby="review-queue-heading" className="flex min-w-0 flex-col rounded-2xl border border-violet-100 bg-violet-50/60 p-5 sm:p-6">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white text-violet-600 shadow-xs"><ListChecks className="size-5" aria-hidden="true" /></span>
            <h2 id="review-queue-heading" className="font-semibold tracking-tight">Your review queue</h2>
          </div>
          <p className="mt-3 text-xs leading-5 text-slate-600">{pendingReviews ? "A little attention here keeps everything moving." : "You’re all caught up. There are no pending reviews."}</p>
          <div className="mt-4 divide-y divide-violet-100">
            {[
              { title: "Admissions", description: "Submitted, under review, and updated", count: counts.pendingAdmissions, href: "/portal/admission", icon: ClipboardList },
              { title: "School suggestions", description: "Check and verify suggested schools", count: counts.pendingSchools, href: "/portal/last-schools", icon: Building2 },
            ].map(({ title, description, count, href, icon: Icon }) => (
              <Link key={href} href={href} className="group flex items-center gap-3 rounded-lg py-3 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-500">
                <Icon className="size-4 shrink-0 text-violet-500" aria-hidden="true" />
                <div className="min-w-0 flex-1"><h3 className="text-sm font-medium group-hover:text-violet-700">{title}</h3><p className="mt-0.5 text-xs leading-5 text-muted-foreground">{description}</p></div>
                <span className="text-lg font-semibold tabular-nums text-violet-800">{numberFormatter.format(count)}</span>
                <ArrowRight className="size-4 shrink-0 text-violet-400 transition-colors group-hover:text-violet-700" aria-hidden="true" />
              </Link>
            ))}
          </div>
          <p className="mt-auto flex items-start gap-2 pt-4 text-xs leading-5 text-slate-500"><CheckCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />Draft applications stay outside the review queue.</p>
        </section>
      </div>

      <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <section aria-labelledby="recent-applications-heading" className="min-w-0 overflow-hidden rounded-2xl border border-slate-200/80 bg-card shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
            <div>
              <h2 id="recent-applications-heading" className="font-semibold tracking-tight">Recent applications</h2>
              <p className="mt-1 text-xs text-muted-foreground">The latest five admission records</p>
            </div>
            <Link href="/portal/admission" className="inline-flex items-center gap-1 rounded-md text-xs font-medium text-violet-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-500">View all<ArrowUpRight className="size-3.5" aria-hidden="true" /></Link>
          </div>
          {recentApplications.length ? (
            <ul className="divide-y divide-border">
              {recentApplications.map((application) => {
                const appearance = statusAppearance[application.status];
                return (
                  <li key={application.id}>
                    <Link href={application.status === ApplicationStatus.approved ? `/portal/students/${application.id}` : `/portal/admission/${application.id}/edit`} className="flex items-start gap-3 px-5 py-4 transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
                      <span className={`mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl text-xs font-semibold ${appearance.badge}`} aria-hidden="true">{getInitials(application.name)}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="min-w-0 break-words text-sm font-medium">{application.name}</h3>
                          <span className={`shrink-0 rounded-full px-2 py-1 text-[11px] font-medium ${appearance.badge}`}>{getApplicationStatusLabel(application.status)}</span>
                        </div>
                        <p className="mt-1 break-words text-xs leading-5 text-muted-foreground">{application.program}</p>
                        <div className="mt-1 flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          <span className="break-words">{application.branch}</span>
                          <time dateTime={application.createdAt}>{formatDateTime(application.createdAt)}</time>
                        </div>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : <PortalEmptyState title="No applications yet" description="New admissions will appear here once an applicant submits or an administrator adds a record." />}
        </section>

        <Suspense fallback={<div role="status" className="min-h-48 rounded-2xl border border-slate-200/80 bg-card p-5 text-sm text-muted-foreground">Loading student updates...</div>}>
          <AdmissionUpdateNotifications />
        </Suspense>
      </div>

      {canManageAcademics && academics && (
        <section aria-labelledby="academic-overview-heading" className="grid min-w-0 gap-5 rounded-2xl border border-slate-200/80 bg-card p-5 shadow-xs sm:p-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] xl:items-center">
          <div><h2 id="academic-overview-heading" className="flex items-center gap-2 font-semibold tracking-tight"><Layers3 className="size-4 text-violet-500" aria-hidden="true" />Academic overview</h2>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">Your school’s classes, programs, and subjects.</p></div>
          <div className="grid grid-cols-3 divide-x divide-slate-100">
            {[
              { title: "Classes", count: academics.classes, href: "/portal/classes", icon: ClipboardList },
              { title: "Programs", count: academics.programs, href: "/portal/programs", icon: GraduationCap },
              { title: "Subjects", count: academics.subjects, href: "/portal/subjects", icon: BookOpen },
            ].map(({ title, count, href, icon: Icon }) => (
              <Link key={href} href={href} className="group flex min-w-0 flex-col items-center gap-2 rounded-lg px-3 py-2 text-center transition-colors hover:bg-violet-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500 sm:flex-row sm:gap-3 sm:text-left">
                <Icon className="size-5 shrink-0 text-violet-400" aria-hidden="true" />
                <div className="min-w-0 flex-1"><p className="text-2xl font-semibold tabular-nums tracking-tight">{numberFormatter.format(count)}</p><p className="mt-1 text-xs text-muted-foreground">{title}</p></div>
                <ArrowUpRight className="hidden size-4 shrink-0 text-slate-400 group-hover:text-violet-600 sm:block" aria-hidden="true" />
              </Link>
            ))}
          </div>
        </section>
      )}
      {canManageAcademics && <ClassReviewReport />}
    </main>
  );
}
