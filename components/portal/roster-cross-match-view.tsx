import { CircleAlert, ExternalLink, FileSpreadsheet, GitCompareArrows, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ClassRosterCrossMatchResult } from "@/lib/classes/roster-comparison";
import { MatchingGuide, RosterCrossMatchTable, type CrossMatchManagement } from "./roster-cross-match-table";

export function RosterCrossMatchView({ result, connected, spreadsheetUrl, refreshHref, management }: {
  result: ClassRosterCrossMatchResult | null;
  connected: boolean;
  spreadsheetUrl: string | null;
  refreshHref: string;
  management?: CrossMatchManagement;
}) {
  const comparison = result?.success ? result.comparison : null;
  const total = comparison?.rows.length ?? 0;
  const matched = comparison?.matchedCount ?? 0;

  return (
    <section className="min-w-0 space-y-3" aria-label="Roster cross-match">
      <div className="flex flex-wrap items-center justify-between gap-3 py-1">
        <div className="flex min-w-0 items-center gap-3">
          <span className="hidden size-10 shrink-0 items-center justify-center rounded-xl bg-violet-100/70 text-violet-700 @md:flex">
            <GitCompareArrows className="size-5" aria-hidden="true" />
          </span>
          <div>
            <div className="flex items-center gap-1">
              <h2 className="text-base font-semibold tracking-tight text-slate-900 @md:text-lg">Roster cross-match</h2>
              <MatchingGuide />
            </div>
            {comparison && (
              <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600">
                {total > 0 && (
                  <span aria-hidden="true" className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-amber-300 @sm:flex @md:w-28">
                    <span className="bg-emerald-500" style={{ width: `${matched / total * 100}%` }} />
                  </span>
                )}
                <span>{total ? `${matched} of ${total} sheet rows matched` : "No sheet rows"}</span>
                {comparison.issueCount > 0 && (
                  <span className="border-l border-slate-300 pl-2.5 font-medium text-amber-800">
                    {comparison.issueCount} to review
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 @max-sm:w-full">
          <Button asChild size="sm" variant="outline" className="h-9 rounded-lg text-xs text-slate-700 hover:bg-slate-50 hover:text-slate-950 @max-sm:flex-1">
            <a href={refreshHref} aria-label="Refresh comparison" title="Refresh comparison">
              <RefreshCw aria-hidden="true" />Refresh
            </a>
          </Button>
          {spreadsheetUrl && (
            <Button asChild size="sm" variant="outline" className="h-9 rounded-lg border-emerald-200 bg-emerald-50/60 text-xs text-emerald-800 hover:bg-emerald-100 hover:text-emerald-950 @max-sm:flex-1">
              <a href={spreadsheetUrl} target="_blank" rel="noopener noreferrer" aria-label="Open spreadsheet">
                <FileSpreadsheet aria-hidden="true" />Open sheet<ExternalLink className="size-3" aria-hidden="true" />
              </a>
            </Button>
          )}
        </div>
      </div>
      {result?.success ? (
        <RosterCrossMatchTable comparison={result.comparison} profiles={result.profiles} management={management} />
      ) : (
        <div role="alert" className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden="true" />
          <div className="min-w-0 wrap-anywhere">
            <h3 className="font-semibold">{connected ? "Unable to compare student lists" : "No Google Sheet connected"}</h3>
            <p className="mt-1 text-sm leading-5">{result?.message ?? "Please refresh to compare the student lists."}</p>
          </div>
        </div>
      )}
    </section>
  );
}
