"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTheme } from "next-themes";
import { CircleHelp, Crosshair, History, Lightbulb, Sparkles, SunMoon, TriangleAlert, Ban } from "lucide-react";
import { paletteHomeAction, previewObjectiveAction } from "@/app/actions/intent";
import { selectionParam, useSelection } from "@/components/selection/store";
import { cn } from "@/lib/utils";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "@/components/ui/command";
import { NAV } from "./nav";
import { OPEN_PALETTE_EVENT, SearchTrigger } from "./search-trigger";

const NO_SELECTION: never[] = [];

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { resolvedTheme, setTheme } = useTheme();
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof previewObjectiveAction>>>(null);
  const [home, setHome] = useState<Awaited<ReturnType<typeof paletteHomeAction>> | null>(null);
  // Only a selection made on the page you're on counts (a stale one from another table never leaks in).
  const selected = useSelection((s) => (s.scope && pathname.startsWith(`/${s.scope}`) ? s.items : NO_SELECTION));
  // What "this" means right now: rows selected on the page, else the record page you're on.
  const orderPage = pathname.match(/^\/orders\/(\d{5})$/)?.[1];
  const contextLabel = selected.length
    ? `${selected.length === 1 ? selected[0].label : `${selected.length} ${selected[0].type}s`}`
    : orderPage
      ? `Order #${orderPage}`
      : null;
  const fromHere = `${pathname}${searchParams.size ? `?${searchParams}` : ""}`;

  useEffect(() => {
    if (!open || home) return;
    paletteHomeAction()
      .then(setHome)
      .catch(() => {});
  }, [open, home]);

  // Live reading of the objective from the deterministic compiler (debounced, read-only).
  useEffect(() => {
    const t = query.trim();
    if (t.length < 3) return;
    let cancelled = false;
    const id = setTimeout(() => {
      previewObjectiveAction(t, fromHere, selected.length ? selectionParam(selected) : undefined)
        .then((r) => !cancelled && setPreview(r))
        .catch(() => {});
    }, 260);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [query, fromHere, selected]);
  const shownPreview = query.trim().length >= 3 ? preview : null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_PALETTE_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_PALETTE_EVENT, onOpen);
    };
  }, []);

  const run = (fn: () => void) => {
    setOpen(false);
    setQuery("");
    fn();
  };

  const planObjective = (text = query.trim()) => {
    const from = pathname === "/workspace" ? undefined : fromHere;
    const qs = new URLSearchParams({ q: text.slice(0, 400), go: "1", ...(from && { from }), ...(selected.length && { sel: selectionParam(selected) }) });
    run(() => router.push(`/workspace?${qs}`));
  };

  return (
    <>
      {/* Phones: the shell shows search. Desktop: each title row (PageHeader, canvas toolbars) shows its own. */}
      <SearchTrigger className="md:hidden" />
      <CommandDialog open={open} onOpenChange={setOpen} title="Command palette" description="Navigate or run a command">
        <CommandInput placeholder="What would you like to accomplish? Or jump to a page…" value={query} onValueChange={setQuery} />
        {contextLabel && (
          <p className="flex items-center gap-1.5 border-b px-4 py-2 text-[11.5px] text-muted-foreground">
            <Crosshair className="size-3.5 text-primary" aria-hidden /> Selected: <span className="font-medium text-foreground">{contextLabel}</span> · “this” and “these” refer to it
          </p>
        )}
        <CommandList>
          <CommandEmpty>No matching page or command.</CommandEmpty>
          {query.trim().length > 2 && (
            <CommandGroup heading="Run objective">
              <CommandItem value={`__objective__ ${query}`} onSelect={() => planObjective()} className="items-start">
                <span className={cn("mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg", shownPreview?.status === "compiled" ? "bg-hero text-hero-foreground" : "bg-muted text-muted-foreground")}>
                  {shownPreview?.status === "clarification" ? <CircleHelp className="size-3.5" /> : shownPreview?.status === "unsupported" || shownPreview?.status === "rejected" ? <Ban className="size-3.5" /> : <Sparkles className="size-3.5" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate">
                    Plan <span className="font-medium">“{query.trim()}”</span>
                  </span>
                  <span className="mt-0.5 block text-[11.5px] text-muted-foreground">
                    {shownPreview == null ? (
                      "Reading…"
                    ) : shownPreview.status === "compiled" ? (
                      <>
                        <span className="text-success">Understood</span> · {shownPreview.summary}
                        <span className="mt-1 flex flex-wrap gap-1.5">
                          {shownPreview.period && <span className="rounded bg-muted px-1.5 py-0.5 text-[10.5px]">{shownPreview.period}</span>}
                          <span className={cn("rounded px-1.5 py-0.5 text-[10.5px]", shownPreview.writes ? "bg-warning-soft text-warning" : "bg-success-soft text-success")}>
                            {shownPreview.writes ? "Writes data · preview and approval first" : "Read-only"}
                          </span>
                        </span>
                      </>
                    ) : shownPreview.status === "clarification" ? (
                      <>
                        <span className="text-warning">Needs a detail</span> · {shownPreview.summary}
                      </>
                    ) : (
                      <span className="inline-flex items-center gap-1">
                        <TriangleAlert className="size-3 text-destructive" /> {shownPreview.summary}
                      </span>
                    )}
                  </span>
                </span>
                <CommandShortcut>↵</CommandShortcut>
              </CommandItem>
            </CommandGroup>
          )}
          {query.trim().length <= 2 && home && home.recent.length > 0 && (
            <CommandGroup heading="Recent objectives">
              {home.recent.map((t) => (
                <CommandItem key={t} value={`__recent__ ${t}`} onSelect={() => planObjective(t)}>
                  <History />
                  <span className="truncate">{t}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {query.trim().length <= 2 && home && home.suggestions.length > 0 && (
            <CommandGroup heading="Suggested for your role">
              {home.suggestions.map((t) => (
                <CommandItem key={t} value={`__suggest__ ${t}`} onSelect={() => planObjective(t)}>
                  <Lightbulb />
                  <span className="truncate">{t}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          <CommandGroup heading="Go to">
            {NAV.flatMap((g) => g.items).map((item) => (
              <CommandItem key={item.href} value={[item.label, ...(item.keywords ?? [])].join(" ")} onSelect={() => run(() => router.push(item.href))}>
                <item.icon />
                {item.label}
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandGroup heading="Preferences">
            <CommandItem value="toggle theme dark light" onSelect={() => run(() => setTheme(resolvedTheme === "dark" ? "light" : "dark"))}>
              <SunMoon />
              Toggle light / dark theme
              <CommandShortcut>{resolvedTheme === "dark" ? "Light" : "Dark"}</CommandShortcut>
            </CommandItem>
          </CommandGroup>
        </CommandList>
        <div className="flex items-center gap-3 border-t px-4 py-2.5 text-[11px] text-muted-foreground">
          <span>
            <kbd className="rounded-md bg-muted px-1.5 py-0.5 font-mono">↑↓</kbd> navigate
          </span>
          <span>
            <kbd className="rounded-md bg-muted px-1.5 py-0.5 font-mono">↵</kbd> open or plan
          </span>
          <span>
            <kbd className="rounded-md bg-muted px-1.5 py-0.5 font-mono">esc</kbd> close
          </span>
          <span className="ml-auto hidden sm:inline">Read by the rules compiler · nothing runs until you confirm</span>
        </div>
      </CommandDialog>
    </>
  );
}
