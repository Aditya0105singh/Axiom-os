import { cn } from "@/lib/utils";

/** AXIOM mark: an apex (intent) over a baseline (state). */
export function AxiomMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={cn("size-6", className)}>
      <rect width="24" height="24" rx="6" className="fill-primary" />
      <path d="M6.5 17 12 6.5 17.5 17" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="text-primary-foreground" />
      <path d="M9 13.5h6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="text-primary-foreground" />
    </svg>
  );
}

export function AxiomWordmark({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2 font-semibold tracking-tight", className)}>
      <AxiomMark />
      <span>
        AXIOM <span className="font-normal text-muted-foreground">OS</span>
      </span>
    </span>
  );
}
