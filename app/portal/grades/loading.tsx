import { Skeleton } from "@/components/ui/skeleton";
import { GradesTableSkeleton } from "@/components/portal/grades-table-skeleton";

export default function Loading() {
  return (
    <main className="mx-auto w-full min-w-0 max-w-7xl px-4 py-5 sm:p-6 lg:p-8" aria-label="Loading your grades">
      <Skeleton className="mb-3 h-4 w-20 bg-muted" />
      <Skeleton className="mb-5 h-9 w-40 bg-muted" />
      <div className="mb-5 flex items-center justify-between gap-2 rounded-2xl border bg-card p-3 sm:px-5">
        <Skeleton className="h-10 w-52 max-w-[55%] bg-muted" />
        <Skeleton className="h-9 w-24 bg-muted" />
      </div>
      <GradesTableSkeleton />
    </main>
  );
}
