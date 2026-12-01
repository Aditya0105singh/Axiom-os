import { Skeleton } from "@/components/ui/skeleton";

/** Shown while a page's server data loads (e.g. first request after a cold database). Mirrors the hub layout. */
export default function Loading() {
  return (
    <div className="w-full space-y-3" role="status" aria-label="Loading">
      <div className="flex min-h-10 items-center md:pr-[360px]">
        <Skeleton className="h-8 w-56 rounded-xl" />
        <div className="ml-auto hidden gap-2 sm:flex">
          <Skeleton className="h-9 w-28 rounded-full" />
          <Skeleton className="h-9 w-32 rounded-full" />
        </div>
      </div>
      <div className="mt-2 h-44 animate-pulse rounded-[22px] bg-hero/90" />
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="space-y-3 rounded-[20px] bg-card p-4">
            <Skeleton className="size-7 rounded-lg" />
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-56 max-w-full" />
            <div className="grid grid-cols-2 gap-3 pt-1">
              <Skeleton className="h-6 w-16" />
              <Skeleton className="h-6 w-16" />
            </div>
            <Skeleton className="h-10 w-full rounded-xl" />
          </div>
        ))}
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}
