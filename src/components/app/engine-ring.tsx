import { cn } from "@/lib/utils";

/** Purple progress-ring mark: turns slowly while the engine runs, amber and still while writes are paused. */
export function EngineRing({ paused, className }: { paused: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("size-[22px]", !paused && "animate-[spin_6s_linear_infinite] motion-reduce:animate-none", className)} aria-hidden>
      <circle cx="12" cy="12" r="8.5" fill="none" strokeWidth="2.6" className="stroke-white/15" />
      <circle cx="12" cy="12" r="8.5" fill="none" strokeWidth="2.6" strokeLinecap="round" strokeDasharray="36 54" className={paused ? "stroke-warning" : "stroke-brand-ink"} />
      <circle cx="12" cy="12" r="2.4" className={paused ? "fill-warning" : "fill-white"} />
    </svg>
  );
}
