import { Skeleton } from "@/components/ui/skeleton";

const desktopColumns =
  "grid grid-cols-[minmax(15rem,30%)_repeat(4,minmax(0,1fr))_6.25rem_7.75rem]";

export function GradesTableSkeleton({ term }: { term?: string }) {
  return (
    <section
      className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card"
      aria-label="Loading grade records"
    >
      <div className="border-b border-border px-5 py-4 sm:px-6">
        {term ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-foreground">
              Grades loading
            </h2>
            <span className="text-xs font-medium text-muted-foreground">
              Loading grades...
            </span>
          </div>
        ) : (
          <Skeleton className="h-5 w-28" />
        )}
      </div>
      <div className="space-y-5 bg-muted/30 px-3 py-4 sm:space-y-6 sm:p-5 lg:hidden">
        {Array.from({ length: 3 }, (_, index) => (
          <div
            key={index}
            className="overflow-hidden rounded-xl border border-border bg-card shadow-sm"
          >
            <div className="space-y-2 border-b bg-violet-50/50 p-4 dark:bg-violet-950/20">
              <Skeleton className="h-6 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
            </div>
            <div className="space-y-4 p-4">
              <div className="space-y-2">
                <Skeleton className="h-3 w-1/2" />
                <Skeleton className="h-4 w-2/3" />
              </div>
              <div className="flex items-center justify-between rounded-md bg-amber-50/60 p-3 dark:bg-amber-950/20">
                <div className="space-y-2">
                  <Skeleton className="h-3 w-16" />
                  <Skeleton className="h-8 w-16" />
                </div>
                <Skeleton className="h-5 w-12" />
              </div>
              <div className="flex items-center justify-between py-2">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-4 w-4" />
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="hidden overflow-x-auto lg:block">
        <div className="min-w-[50rem]">
          {term ? (
            <div
              className={`${desktopColumns} border-b border-border bg-muted/30`}
            >
              <div className="row-span-2 flex items-center px-5 py-4">
                <Skeleton className="h-4 w-20" />
              </div>
              <div className="col-span-4 flex justify-center border-b border-border/60 px-3 py-3">
                <Skeleton className="h-3 w-28" />
              </div>
              <div className="col-span-2 flex justify-center border-b border-l border-amber-200/50 bg-amber-50/60 px-3 py-3 dark:border-amber-900/50 dark:bg-amber-950/20">
                <Skeleton className="h-3 w-24" />
              </div>
              {Array.from({ length: 4 }, (_, index) => (
                <div key={index} className="flex justify-center px-3 py-3">
                  <Skeleton className="h-3 w-12" />
                </div>
              ))}
              <div className="flex justify-center border-l border-amber-200/50 bg-amber-50/40 px-3 py-3 dark:border-amber-900/50 dark:bg-amber-950/10">
                <Skeleton className="h-3 w-16" />
              </div>
              <div className="flex justify-center bg-amber-50/60 px-3 py-3 dark:bg-amber-950/20">
                <Skeleton className="h-3 w-16" />
              </div>
            </div>
          ) : null}
          {Array.from({ length: term ? 7 : 8 }, (_, rowIndex) => (
            <div
              key={rowIndex}
              className={`${desktopColumns} border-b border-border last:border-b-0`}
            >
              <div className="min-w-0 space-y-2.5 px-5 py-5">
                <Skeleton className="h-4 w-4/5 bg-violet-100/70 dark:bg-violet-900/30" />
                <Skeleton className="h-3 w-1/2" />
                <Skeleton className="h-3 w-2/3" />
              </div>
              {Array.from({ length: 4 }, (_, columnIndex) => (
                <div
                  key={columnIndex}
                  className="flex items-center justify-center px-3 py-5"
                >
                  <Skeleton className="h-4 w-9" />
                </div>
              ))}
              <div className="flex items-center justify-center border-l border-amber-200/40 bg-amber-50/30 px-3 py-5 dark:border-amber-900/40 dark:bg-amber-950/10">
                <Skeleton className="h-5 w-10" />
              </div>
              <div className="flex items-center justify-center bg-amber-50/50 px-3 py-5 dark:bg-amber-950/20">
                <Skeleton className="h-7 w-12" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
