import { Skeleton } from "@/components/ui/skeleton";

export function GradesTableSkeleton() {
  return (
    <div className="space-y-2.5" role="status">
      <span className="sr-only">Loading subjects…</span>
      <Skeleton className="h-5 w-24 bg-muted" />
      {[0, 1, 2].map(key => (
        <div key={key} className="grid items-center gap-2 rounded-xl border border-border/80 bg-card px-3 py-2.5 md:grid-cols-[1fr_2fr] md:gap-4 md:px-4">
          <div className="space-y-2">
            <Skeleton className="h-4 w-4/5 bg-muted" />
            <Skeleton className="h-3 w-1/2 bg-muted" />
            <Skeleton className="h-3 w-2/3 bg-muted" />
          </div>
          <Skeleton className="h-9 rounded-lg bg-muted/60 md:h-12" />
        </div>
      ))}
    </div>
  );
}
