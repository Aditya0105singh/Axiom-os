"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTheme } from "next-themes";
import { CircleHelp, Search, Sparkles, SunMoon, TriangleAlert, Ban } from "lucide-react";
import { previewObjectiveAction } from "@/app/actions/intent";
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

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { resolvedTheme, setTheme } = useTheme();
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof previewObjectiveAction>>>(null);

  // Live reading of the objective from the deterministic compiler (debounced, read-only).
  useEffect(() => {
    const t = query.trim();
    if (t.length < 3) return;
    let cancelled = false;
    const id = setTimeout(() => {
      previewObjectiveAction(t)
        .then((r) => !cancelled && setPreview(r))
        .catch(() => {});
    }, 260);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [query]);
  const shownPreview = query.trim().length >= 3 ? preview : null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const run = (fn: () => void) => {
    setOpen(false);
    setQuery("");
    fn();
  };

  const planObjective = () => {
    const from = pathname === "/workspace" ? undefined : `${pathname}${searchParams.size ? `?${searchParams}` : ""}`;
    const qs = new URLSearchParams({ q: query.trim().slice(0, 400), go: "1", ...(from && { from }) });
    run(() => router.push(`/workspace?${qs}`));
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Search or describe an objective"
        className="flex h-9 w-9 items-center gap-2 rounded-full bg-muted px-2.5 text-[13px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground sm:w-64 sm:px-3.5"
      >
        <Search className="size-4 shrink-0" />
        <span className="hidden min-w-0 flex-1 truncate text-left sm:inline">Search pages or plan…</span>
        <kbd className="hidden rounded-md bg-background px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline">⌘K</kbd>
      </button>
      <CommandDialog open={open} onOpenChange={setOpen} title="Command palette" description="Navigate or run a command">
        <CommandInput placeholder="What would you like to accomplish? Or jump to a page…" value={query} onValueChange={setQuery} />
        <CommandList>
          <CommandEmpty>No matching page or command.</CommandEmpty>
          {query.trim().length > 2 && (
            <CommandGroup heading="Objective">
              <CommandItem value={`__objective__ ${query}`} onSelect={planObjective} className="items-start">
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
          {NAV.map((g) => (
            <CommandGroup key={g.section} heading={g.section}>
              {g.items.map((item) => (
                <CommandItem key={item.href} value={[item.label, ...(item.keywords ?? [])].join(" ")} onSelect={() => run(() => router.push(item.href))}>
                  <item.icon />
                  {item.label}
                </CommandItem>
              ))}
            </CommandGroup>
          ))}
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
