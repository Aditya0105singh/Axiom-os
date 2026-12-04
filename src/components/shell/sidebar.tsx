"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useEffect, useState } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { AxiomMark } from "@/components/brand";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { NAV, type BadgeKey } from "./nav";
import { EngineRing } from "@/components/app/engine-ring";

export type EngineStatus = { compiler: string; gateway: { mode: string; remaining: number }; database: "embedded" | "postgres"; paused?: boolean };

const KEY = "axiom.sidebar";

/**
 * Starts expanded (labels visible) so first-time visitors can read every destination; collapsing to the icon rail is
 * remembered per browser. `[` toggles it. Storage is a convenience only: without it the sidebar stays expanded.
 */
function useExpanded() {
  const [expanded, setExpanded] = useState(true);
  useEffect(() => {
    try {
      // Read after mount so server and first client render match.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (localStorage.getItem(KEY) === "collapsed") setExpanded(false);
    } catch {}
  }, []);
  const set = (v: boolean) => {
    setExpanded(v);
    try {
      localStorage.setItem(KEY, v ? "expanded" : "collapsed");
    } catch {}
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "[" || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      setExpanded((v) => {
        try {
          localStorage.setItem(KEY, v ? "collapsed" : "expanded");
        } catch {}
        return !v;
      });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return [expanded, set] as const;
}

/** Navigation: labelled list (default) or icon rail with tooltips; counts sit on the icon as red badges. */
export function Sidebar({ badges = {}, engine, footer, context }: { badges?: Partial<Record<BadgeKey, number>>; engine: EngineStatus; footer?: React.ReactNode; context?: string }) {
  const pathname = usePathname();
  const gatewayLabel =
    engine.gateway.mode === "off" ? "Gateway healthy" : engine.gateway.mode === "unavailable" ? `Outage injected ×${engine.gateway.remaining}` : `Lost responses ×${engine.gateway.remaining}`;
  // Settings lives at the bottom of the rail.
  const items = NAV.map((g) => ({ ...g, items: g.items.filter((i) => i.href !== "/settings") }));
  const [preferExpanded, setExpanded] = useExpanded();
  // The Studio canvas needs the width: the rail collapses there without changing the saved preference.
  const onCanvas = pathname.startsWith("/studio");
  const expanded = preferExpanded && !onCanvas;
  const icon = "grid size-10 shrink-0 place-items-center rounded-[13px] text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground";
  const row = (active: boolean) =>
    cn(
      "relative flex items-center rounded-[11px] transition-colors",
      expanded ? "h-8 w-full gap-3 px-2.5 text-[13px] font-medium [@media(max-height:820px)]:h-7" : "size-10 justify-center [@media(max-height:820px)]:size-9",
      "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
      active && "bg-sidebar-accent text-sidebar-accent-foreground before:absolute before:inset-y-1.5 before:-left-0.5 before:w-[3px] before:rounded-full before:bg-brand before:shadow-[0_0_10px_1px_rgba(196,232,107,0.75)]",
    );

  return (
    <aside
      aria-label="Sidebar"
      data-expanded={expanded}
      className={cn(
        "sticky top-3 hidden h-[calc(100vh-24px)] shrink-0 flex-col rounded-l-[28px] bg-sidebar py-4 text-sidebar-foreground md:flex",
        expanded ? "w-[224px] items-stretch px-3" : "w-[60px] items-center",
      )}
    >
      <Link href="/home" aria-label={expanded ? undefined : "AXIOM OS home"} className={cn("mb-4 flex items-center gap-2.5 rounded-xl [@media(max-height:820px)]:mb-2 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50", expanded && "px-1")}>
        <AxiomMark className="size-10 shrink-0" />
        {expanded && (
          <span className="min-w-0">
            <span className="block text-sm font-semibold tracking-tight">AXIOM OS<span className="sr-only"> home</span></span>
            {context && <span className="block text-[11px] leading-snug text-muted-foreground">{context}</span>}
          </span>
        )}
      </Link>
      <nav
        aria-label="Main"
        // Thin, quiet scrollbar. Short screens get tighter rows and a visible bar, since the list may scroll there.
        className={cn("flex w-full flex-1 flex-col gap-1 overflow-y-auto overflow-x-hidden pt-1 [scrollbar-color:transparent_transparent] [scrollbar-width:thin] hover:[scrollbar-color:var(--color-sidebar-border)_transparent] [@media(max-height:820px)]:gap-0.5 [@media(max-height:820px)]:[scrollbar-color:var(--color-sidebar-border)_transparent]", !expanded && "items-center")}
      >
        {items.map((group, gi) => (
          <Fragment key={group.section}>
            {expanded ? (
              <span className={cn("px-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted-foreground", gi > 0 && "pt-2 [@media(max-height:820px)]:pt-1")} aria-hidden>
                {group.section}
              </span>
            ) : (
              gi > 0 && <span className="my-2.5 [@media(max-height:820px)]:my-1.5 h-px w-8 shrink-0 bg-sidebar-border" aria-hidden />
            )}
            <ul className={cn("flex flex-col", expanded ? "gap-0.5" : "items-center gap-1")} aria-label={group.section}>
              {group.items.map((item) => {
                const active = pathname === item.href || pathname.startsWith(item.href + "/");
                const badge = item.badgeKey ? badges[item.badgeKey] : undefined;
                return (
                  <li key={item.href}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Link
                          href={item.href}
                          aria-current={active ? "page" : undefined}
                          aria-label={badge ? `${item.label}, ${badge} pending` : item.label}
                          className={row(active)}
                        >
                          <item.icon className="size-5 shrink-0" strokeWidth={active ? 2.3 : 2} />
                          {expanded && <span className="min-w-0 flex-1 truncate">{item.label}</span>}
                          {!!badge && (
                            <span
                              className={cn(
                                "min-w-[18px] rounded-full bg-destructive px-1 text-center text-[10px] font-semibold leading-[18px] text-white tabular",
                                !expanded && "absolute -right-1 -top-1 ring-2 ring-sidebar",
                              )}
                              aria-hidden
                            >
                              {badge > 99 ? "99+" : badge}
                            </span>
                          )}
                        </Link>
                      </TooltipTrigger>
                      {!expanded && (
                        <TooltipContent side="right">
                          {item.label}
                          {badge ? ` · ${badge}` : ""}
                        </TooltipContent>
                      )}
                    </Tooltip>
                  </li>
                );
              })}
            </ul>
          </Fragment>
        ))}
      </nav>
      {expanded && (
        <Tooltip>
          <TooltipTrigger asChild>
            <p tabIndex={0} className="mt-2 flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[11.5px] text-muted-foreground">
              <span className={cn("size-2 shrink-0 rounded-full", engine.paused ? "bg-warning" : engine.gateway.mode === "off" ? "animate-pulse bg-brand neon-dot" : "bg-destructive")} aria-hidden />
              <span className="min-w-0 truncate">
                {engine.paused ? "Writes paused" : engine.gateway.mode === "off" ? "Engine running" : "Gateway fault injected"}
              </span>
            </p>
          </TooltipTrigger>
          <TooltipContent side="top" className="text-left">
            <p>{engine.compiler}</p>
            <p>{gatewayLabel}</p>
            <p>{engine.database === "embedded" ? "Embedded Postgres" : "Postgres"}</p>
          </TooltipContent>
        </Tooltip>
      )}
      <div className={cn("flex gap-2.5", expanded ? "flex-row items-center justify-between border-t border-sidebar-border pt-3" : "mt-2 flex-col items-center")}>
        <Tooltip>
          <TooltipTrigger asChild>
            <Link href="/settings" aria-label="Settings" aria-current={pathname.startsWith("/settings") ? "page" : undefined} className={cn(icon, pathname.startsWith("/settings") && "bg-sidebar-accent text-sidebar-accent-foreground")}>
              <SettingsGlyph />
            </Link>
          </TooltipTrigger>
          <TooltipContent side={expanded ? "top" : "right"}>Settings</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <button type="button" onClick={() => setExpanded(!expanded)} disabled={onCanvas} aria-expanded={expanded} aria-label={expanded ? "Collapse sidebar" : "Expand sidebar"} aria-keyshortcuts="[" className={icon}>
              {expanded ? <PanelLeftClose className="size-5 shrink-0" aria-hidden /> : <PanelLeftOpen className="size-5 shrink-0" aria-hidden />}
            </button>
          </TooltipTrigger>
          <TooltipContent side={expanded ? "top" : "right"}>{expanded ? "Collapse to icons" : "Show labels"} · [</TooltipContent>
        </Tooltip>
        {!expanded && (
        <Tooltip>
          <TooltipTrigger asChild>
            <span
              tabIndex={0}
              role="img"
              aria-label={`Engine ${engine.paused ? "paused" : "running"} · ${engine.compiler} · ${gatewayLabel} · ${engine.database === "embedded" ? "embedded Postgres" : "Postgres"}`}
              className="grid size-10 place-items-center rounded-full bg-hero shadow-sm"
            >
              <EngineRing paused={!!engine.paused} />
            </span>
          </TooltipTrigger>
          <TooltipContent side={expanded ? "top" : "right"} className="text-left">
            <p className="font-medium">{engine.paused ? "Writes paused" : "Engine running"}</p>
            <p>{engine.compiler}</p>
            <p>{gatewayLabel}</p>
            <p>{engine.database === "embedded" ? "Embedded Postgres" : "Postgres"}</p>
          </TooltipContent>
        </Tooltip>
        )}
        {footer}
      </div>
    </aside>
  );
}

function SettingsGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}
