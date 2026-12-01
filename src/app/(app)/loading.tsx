import { Skeleton } from "@/components/ui/skeleton";

/** Shown while a page's server data loads (e.g. first request after a cold database). */
export default function Loading() {
  return (
    <div className="mx-auto max-w-6xl space-y-4" role="status" aria-label="Loading">
      <Skeleton className="h-6 w-56" />
      <Skeleton className="h-4 w-96 max-w-full" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-72 rounded-xl" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}
