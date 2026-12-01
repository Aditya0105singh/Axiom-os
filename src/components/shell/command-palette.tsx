"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTheme } from "next-themes";
import { Search, Sparkles, SunMoon } from "lucide-react";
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
        <CommandInput placeholder="Describe what you want to accomplish, or type a page…" value={query} onValueChange={setQuery} />
        <CommandList>
          <CommandEmpty>No matching page or command.</CommandEmpty>
          {query.trim().length > 2 && (
            <CommandGroup heading="Objective">
              <CommandItem value={`__objective__ ${query}`} onSelect={planObjective}>
                <Sparkles className="text-primary" />
                <span className="truncate">
                  Plan: <span className="font-medium">{query.trim()}</span>
                </span>
                <CommandShortcut>Enter</CommandShortcut>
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
      </CommandDialog>
    </>
  );
}
