"use client";

import { useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ChevronDown, Download, GraduationCap, LoaderCircle, RefreshCw, SlidersHorizontal, X } from "lucide-react";

import type { GradeFilters, StudentGradesReport } from "@/lib/classes/student-grades";
import { usePortalToast } from "@/components/portal/toasts";
import { GradesTableSkeleton } from "@/components/portal/grades-table-skeleton";

type FilterOptions = Pick<StudentGradesReport, "schoolYears" | "terms" | "subjects">;
type GradesViewProps = GradeFilters & FilterOptions & {
  canDownload: boolean;
  displayName: string;
  studentNumber: string | null;
  children: ReactNode;
};

const buttonClass = "inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg border bg-card px-3 text-sm font-medium shadow-xs transition hover:border-violet-300 hover:text-violet-800 dark:hover:text-violet-200 focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-60";

function gradeSearch({ schoolYear, term, classId }: GradeFilters) {
  const query = new URLSearchParams();
  if (schoolYear) query.set("schoolYear", schoolYear);
  if (term) query.set("term", term);
  if (classId) query.set("classId", classId);
  return query.size ? `?${query}` : "";
}

function Filter({
  label, name, value, disabled, onChange, children,
}: {
  label: string;
  name: string;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-xs font-medium text-muted-foreground">{label}</span>
      <span className="relative block">
        <select
          name={name}
          value={value}
          disabled={disabled}
          onChange={event => onChange(event.target.value)}
          className="h-10 w-full min-w-0 cursor-pointer appearance-none truncate rounded-lg border border-input bg-card pr-7 pl-3 text-sm font-medium transition hover:border-violet-300 focus-visible:outline-2 focus-visible:outline-violet-500 disabled:cursor-default disabled:opacity-60 max-[360px]:pr-6 max-[360px]:pl-2 max-[360px]:text-xs"
        >
          {children}
        </select>
        <ChevronDown aria-hidden="true" className="pointer-events-none absolute top-1/2 right-2 size-4 -translate-y-1/2 text-muted-foreground" />
      </span>
    </label>
  );
}

function GradeFilterForm({
  initial, schoolYears, terms, subjects, apply, close,
}: FilterOptions & {
  initial: GradeFilters;
  apply: (next: GradeFilters) => void;
  close: () => void;
}) {
  const [draft, setDraft] = useState(() => {
    // An old link can refer to a class the student no longer takes.
    const schoolYear = schoolYears.includes(initial.schoolYear) ? initial.schoolYear : "";
    const available = subjects.filter(subject => !schoolYear || subject.schoolYear === schoolYear);
    const term = available.some(subject => subject.term === initial.term) ? initial.term : "";
    const classId = available.some(subject => subject.value === initial.classId && (!term || subject.term === term))
      ? initial.classId : "";
    return { schoolYear, term, classId };
  });
  const yearSubjects = subjects.filter(subject => !draft.schoolYear || subject.schoolYear === draft.schoolYear);
  const termIds = new Set(yearSubjects.map(subject => subject.term));
  const options = terms.filter(term => termIds.has(term.value));
  const choices = yearSubjects.filter(subject => !draft.term || subject.term === draft.term);

  return (
    <form
      onSubmit={event => {
        event.preventDefault();
        apply(draft);
      }}
      className="mt-3 border-t border-border/70 pt-3"
    >
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_minmax(0,2fr)]">
        <Filter label="School year" name="schoolYear" value={draft.schoolYear}
          disabled={!schoolYears.length} onChange={schoolYear => setDraft({ schoolYear, term: "", classId: "" })}>
          <option value="">All school years</option>
          {schoolYears.map(year => <option key={year} value={year}>{year}</option>)}
        </Filter>
        <Filter label="Term" name="term" value={draft.term}
          disabled={!options.length} onChange={term => setDraft({ ...draft, term, classId: "" })}>
          <option value="">All terms</option>
          {options.map(({ value, label, scheme }) => (
            <option key={value} value={value}>
              {options.some(other => other.label === label && other.value !== value) ? `${label} · ${scheme}` : label}
            </option>
          ))}
        </Filter>
        <Filter label="Subject" name="classId" value={draft.classId}
          disabled={!choices.length} onChange={classId => setDraft({ ...draft, classId })}>
          <option value="">All subjects</option>
          {choices.map(({ value, label, schoolYear, term }) => (
            <option key={value} value={value}>
              {[label, !draft.schoolYear && schoolYear, !draft.term && terms.find(t => t.value === term)?.label].filter(Boolean).join(" · ")}
            </option>
          ))}
        </Filter>
      </div>
      <div className="mt-3 flex items-center justify-end gap-2">
        <button type="button" onClick={close} className="h-9 rounded-lg px-3 text-sm font-medium text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring">
          Cancel
        </button>
        <button type="submit" className="h-9 rounded-lg bg-violet-700 px-4 text-sm font-medium text-white hover:bg-violet-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600">
          Apply filters
        </button>
      </div>
    </form>
  );
}

export function GradesView({
  term, schoolYear, classId, canDownload, displayName, studentNumber, children, ...options
}: GradesViewProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [revision, setRevision] = useState(0);
  const [isRefreshing, startRefresh] = useTransition();
  const [downloading, setDownloading] = useState(false);
  const notify = usePortalToast();
  const busy = isPending || isRefreshing || downloading;
  const active = [schoolYear, term, classId].filter(Boolean).length;

  function changeFilters(next: GradeFilters) {
    setOpen(false);
    if (next.schoolYear === schoolYear && next.term === term && next.classId === classId) return;
    startTransition(() => router.push(`/portal/grades${gradeSearch(next)}`, { scroll: false }));
  }

  async function downloadGrades() {
    setDownloading(true);
    try {
      const response = await fetch(`/portal/grades/pdf${gradeSearch({ schoolYear, term, classId })}`, { cache: "no-store" });
      if (!response.ok || !response.headers.get("content-type")?.startsWith("application/pdf")) {
        notify(response.redirected ? "Sign in again to download your grades." :
          response.status === 409 ? "Your enrollment changed. Refresh grades and try again." :
          "Unable to download grades. Refresh and try again.", "error");
        return;
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "My-grades.pdf";
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      notify("Unable to download grades. Please try again.", "error");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <>
      <header className="mb-3">
        <Link
          href="/portal/classroom"
          className="inline-flex items-center gap-1.5 rounded text-xs font-medium text-muted-foreground hover:text-violet-700 dark:hover:text-violet-200 focus-visible:outline-2 focus-visible:outline-ring"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          All classes
        </Link>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">My grades</h1>
          <div className="flex items-center gap-2">
            {canDownload && (
              <button type="button" className={buttonClass} disabled={busy} onClick={downloadGrades}
                title={active ? "Download filtered grades as PDF" : "Download all grades as PDF"}
                aria-label={downloading ? "Preparing PDF" : "Download PDF"}>
                {downloading ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Download className="size-4" aria-hidden="true" />}
                <span>{downloading ? "Preparing…" : <><span className="hidden sm:inline">Download </span>PDF</>}</span>
              </button>
            )}
            <button
              type="button" aria-label="Refresh grades"
              onClick={() => startRefresh(() => {
                // Reset the subject boundaries so refreshed grades can stream independently.
                setRevision(value => value + 1);
                router.refresh();
              })}
              disabled={busy}
              className={buttonClass}
            >
              <RefreshCw className={isRefreshing ? "size-4 motion-safe:animate-spin" : "size-4"} aria-hidden="true" />
              <span className="hidden sm:inline">Refresh grades</span>
            </button>
          </div>
        </div>
      </header>

      <section
        aria-label="Student grade record"
        className="sticky top-16 z-30 -mx-3 mb-3 bg-background px-3 py-2"
      >
        <div className="max-h-[calc(100dvh-5rem)] min-w-0 overflow-y-auto rounded-2xl border border-border/80 bg-card px-3 py-3 shadow-xs sm:px-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-3">
              <span className="hidden size-10 shrink-0 place-items-center rounded-xl bg-violet-100/80 text-violet-700 sm:grid dark:bg-violet-400/15 dark:text-violet-300">
                <GraduationCap className="size-6" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold wrap-anywhere sm:text-base">{displayName}</h2>
                <p className="mt-0.5 text-xs text-muted-foreground tabular-nums wrap-anywhere">
                  Student No. {studentNumber ?? "Not assigned"}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {active > 0 && (
                <button type="button" aria-label="Clear filters" title="Clear filters"
                  disabled={busy} onClick={() => changeFilters({ schoolYear: "", term: "", classId: "" })}
                  className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
                  <X className="size-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Clear</span>
                </button>
              )}
              <button type="button" aria-controls="grade-filters" aria-expanded={open}
                disabled={busy || (!active && !options.subjects.length)} onClick={() => setOpen(!open)}
                className={`${buttonClass} aria-expanded:border-violet-300 aria-expanded:bg-violet-50 aria-expanded:text-violet-800 dark:aria-expanded:bg-violet-400/15 dark:aria-expanded:text-violet-200`}>
                <SlidersHorizontal aria-hidden="true" className="size-4" />
                Filters
                {active > 0 && <span className="rounded-full bg-violet-100 px-1.5 text-xs font-semibold text-violet-800 dark:bg-violet-400/15 dark:text-violet-200">{active}</span>}
              </button>
            </div>
          </div>
          <div id="grade-filters" hidden={!open}>
            {open && (
              <GradeFilterForm
                key={JSON.stringify([schoolYear, term, classId])}
                {...options}
                initial={{ schoolYear, term, classId }}
                apply={changeFilters}
                close={() => setOpen(false)}
              />
            )}
          </div>
        </div>
      </section>

      <div key={revision} aria-busy={busy}>
        {isPending ? <div className="min-h-dvh"><GradesTableSkeleton /></div> : children}
      </div>
    </>
  );
}
