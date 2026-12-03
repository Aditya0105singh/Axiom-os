"use client";

import { useSyncExternalStore } from "react";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";

export const OPEN_PALETTE_EVENT = "axiom:open-palette";

const noop = () => () => {};
/** "⌘K" on Apple devices, "Ctrl K" elsewhere. The server can't know, so it renders the Ctrl form. */
export function useShortcutLabel() {
  return useSyncExternalStore(
    noop,
    () => (/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? "⌘K" : "Ctrl K"),
    () => "Ctrl K",
  );
}

/**
 * The search pill. It only asks the single CommandPalette (mounted once in the app layout) to open, so it can
 * be placed in any title row, as in the reference design where search sits left of the page actions.
 */
export function SearchTrigger({ className, wideAt = "sm", ...rest }: { className?: string; wideAt?: "sm" | "xl" } & React.HTMLAttributes<HTMLButtonElement>) {
  const shortcut = useShortcutLabel();
  const wide = wideAt === "xl" ? ["xl:w-64 xl:px-3.5", "xl:inline"] : ["sm:w-64 sm:px-3.5", "sm:inline"];
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(OPEN_PALETTE_EVENT))}
      className={cn(
        "flex h-9 w-9 shrink-0 items-center gap-2 rounded-full bg-muted px-2.5 text-[13px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground",
        wide[0],
        className,
      )}
      {...rest}
    >
      <Search className="size-4 shrink-0" aria-hidden />
      {/* Accessible name = the visible text; when only the icon shows, a screen-reader label stands in. */}
      <span className={cn("sr-only", wideAt === "xl" ? "xl:hidden" : "sm:hidden")}>Search pages or plan</span>
      <span className={cn("hidden min-w-0 flex-1 truncate text-left", wide[1])}>Search pages or plan…</span>
      <kbd aria-hidden className={cn("hidden rounded-md bg-background px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground", wide[1])}>{shortcut}</kbd>
    </button>
  );
}
