import { Skeleton } from "@/components/ui/skeleton";

export function GradesTableSkeleton() {
  return (
    <div className="@container space-y-2.5" role="status">
      <span className="sr-only">Loading subjects…</span>
      <Skeleton className="h-5 w-24 bg-muted" />
      <div className="space-y-2.5 @2xl:space-y-0 @2xl:divide-y @2xl:overflow-hidden @2xl:rounded-xl @2xl:border @2xl:bg-card">
        <Skeleton className="hidden h-9 rounded-none bg-muted/60 @2xl:block" />
        {[0, 1, 2].map(key => (
          <div key={key} className="grid items-center gap-2 px-3 py-2.5 @max-2xl:rounded-xl @max-2xl:border @max-2xl:bg-card @2xl:grid-cols-[1fr_2fr] @2xl:gap-4 @2xl:px-4">
            <div className="space-y-2">
              <Skeleton className="h-4 w-4/5 bg-muted" />
              <Skeleton className="h-3 w-1/2 bg-muted" />
              <Skeleton className="h-3 w-2/3 bg-muted @2xl:hidden" />
            </div>
            <Skeleton className="h-9 bg-muted/60 @2xl:h-4" />
          </div>
        ))}
      </div>
    </div>
  );
}
