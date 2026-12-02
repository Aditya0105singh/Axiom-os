import { cn } from "@/lib/utils";

/** AXIOM mark: an apex (intent) over a baseline (state). `inverted` is for use on the black hero surfaces. */
export function AxiomMark({ className, inverted = false }: { className?: string; inverted?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={cn("size-6", className)}>
      <rect width="24" height="24" rx="7" className={inverted ? "fill-white" : "fill-hero"} />
      <path d="M6.5 17 12 6.5 17.5 17" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={inverted ? "text-hero" : "text-hero-foreground"} />
      <path d="M9 13.5h6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className={inverted ? "text-brand-ink" : "text-hero-accent"} />
    </svg>
  );
}

export function AxiomWordmark({ className, inverted = false }: { className?: string; inverted?: boolean }) {
  return (
    <span className={cn("flex items-center gap-2 font-semibold tracking-tight", className)}>
      <AxiomMark inverted={inverted} />
      <span>
        AXIOM <span className={cn("font-normal", inverted ? "text-hero-muted" : "text-muted-foreground")}>OS</span>
      </span>
    </span>
  );
}
