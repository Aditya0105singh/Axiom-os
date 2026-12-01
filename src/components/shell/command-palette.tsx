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
        className="flex h-8 w-full max-w-md items-center gap-2 rounded-lg border bg-background px-2.5 text-sm text-muted-foreground transition-colors hover:border-ring/40 hover:text-foreground"
      >
        <Search className="size-4 shrink-0" />
        <span className="min-w-0 flex-1 truncate text-left">Describe an objective or jump to a page…</span>
        <kbd className="hidden rounded border bg-muted px-1.5 font-mono text-[10px] sm:inline">Ctrl K</kbd>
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
