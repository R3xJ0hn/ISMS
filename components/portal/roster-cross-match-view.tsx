import { ExternalLink, GitCompareArrows, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ClassRosterCrossMatchResult } from "@/lib/classes/roster-comparison";
import { RosterCrossMatchTable, type CrossMatchManagement } from "./roster-cross-match-table";

export function RosterCrossMatchView({ result, enrolledCount, connected, spreadsheetUrl, refreshHref, management }: {
  result: ClassRosterCrossMatchResult | null;
  enrolledCount: number;
  connected: boolean;
  spreadsheetUrl: string | null;
  refreshHref: string;
  management?: CrossMatchManagement;
}) {
  return <div className="flex min-w-0 flex-col gap-5">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="flex min-w-0 items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600"><GitCompareArrows className="size-5" aria-hidden="true" /></span>
        <div className="min-w-0"><h2 className="text-lg font-semibold tracking-tight">Roster cross-match</h2><p className="mt-1 max-w-2xl text-xs leading-5 text-muted-foreground">Compare the spreadsheet’s INPUT roster with saved students and this class’s enrollment.{management ? " Open a student record or resolve enrollment directly from each result." : " Select a summary to focus on the students that need review."}</p></div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline" size="sm"><a href={refreshHref}><RefreshCw aria-hidden="true" />Refresh comparison</a></Button>
        {spreadsheetUrl && <Button asChild variant="outline" size="sm"><a href={spreadsheetUrl} target="_blank" rel="noopener noreferrer"><ExternalLink aria-hidden="true" />Open spreadsheet</a></Button>}
      </div>
    </div>
    {result?.success ? <RosterCrossMatchTable comparison={result.comparison} profiles={result.profiles} enrolledCount={enrolledCount} management={management} /> : <section role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
      <h3 className="font-semibold">{connected ? "Unable to compare student lists" : "No Google Sheet connected"}</h3>
      <p className="mt-2 leading-6">{result?.message ?? "Please refresh to compare the student lists."}</p>
    </section>}
  </div>;
}
