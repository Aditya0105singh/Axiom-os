import { cn } from "@/lib/utils";

/**
 * AXIOM mark, "Strata": three foundation layers rising to one lime apex, where the objective lands.
 * Flat-shaded isometric faces so it stays crisp from a 16 px favicon up. The colours are the brand's own and
 * do not follow the theme; `inverted` adds a hairline ring so the dark tile still reads on black hero surfaces.
 */
export function AxiomMark({ className, inverted = false }: { className?: string; inverted?: boolean }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden className={cn("size-6", className)}>
      <rect width="100" height="100" rx="24" fill="#171717" />
      {inverted && <rect x="1" y="1" width="98" height="98" rx="23" fill="none" stroke="#ffffff" strokeOpacity="0.18" strokeWidth="2" />}
      <polygon points="16,62 50,79 50,87 16,70" fill="#a3a39c" />
      <polygon points="50,79 84,62 84,70 50,87" fill="#6b6b66" />
      <polygon points="50,45 84,62 50,79 16,62" fill="#f2f2ee" />
      <polygon points="25,47 50,59.5 50,67.5 25,55" fill="#a3a39c" />
      <polygon points="50,59.5 75,47 75,55 50,67.5" fill="#6b6b66" />
      <polygon points="50,34.5 75,47 50,59.5 25,47" fill="#f2f2ee" />
      <polygon points="34,32 50,40 50,48 34,40" fill="#9fc24a" />
      <polygon points="50,40 66,32 66,40 50,48" fill="#7a9a2e" />
      <polygon points="50,24 66,32 50,40 34,32" fill="#c4e86b" />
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
