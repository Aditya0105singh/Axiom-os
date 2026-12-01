"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronsLeft, ChevronsRight } from "lucide-react";
import { AxiomMark, AxiomWordmark } from "@/components/brand";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { NAV, type BadgeKey } from "./nav";

export type EngineStatus = { compiler: string; gateway: { mode: string; remaining: number }; database: "embedded" | "postgres" };

const KEY = "axiom.sidebar.collapsed";

export function Sidebar({ badges = {}, engine }: { badges?: Partial<Record<BadgeKey, number>>; engine: EngineStatus }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore a per-viewer preference after hydration
      setCollapsed(localStorage.getItem(KEY) === "1");
    } catch {}
  }, []);
  const toggle = () => {
    setCollapsed((c) => {
      try {
        localStorage.setItem(KEY, c ? "0" : "1");
      } catch {}
      return !c;
    });
  };

  const gatewayLabel =
    engine.gateway.mode === "off" ? "Gateway healthy" : engine.gateway.mode === "unavailable" ? `Outage injected ×${engine.gateway.remaining}` : `Lost responses ×${engine.gateway.remaining}`;

  return (
    <aside
      className={cn(
        "sticky top-0 hidden h-screen shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-200 md:flex",
        collapsed ? "w-[60px]" : "w-56",
      )}
      aria-label="Sidebar"
    >
      <div className={cn("flex h-[52px] items-center", collapsed ? "justify-center" : "px-4")}>
        <Link href="/overview" className="rounded-md focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50" aria-label="AXIOM OS home">
          {collapsed ? <AxiomMark /> : <AxiomWordmark />}
        </Link>
      </div>
      {!collapsed && (
        <div className="mx-3 mb-2 rounded-md border border-sidebar-border px-2.5 py-1.5">
          <p className="text-[11px] text-muted-foreground">Workspace</p>
          <p className="truncate text-xs font-medium">Demo Commerce · Sandbox</p>
        </div>
      )}
      <nav className="flex-1 space-y-5 overflow-y-auto px-2 py-2" aria-label="Main">
        {NAV.map((group) => (
          <div key={group.section}>
            {!collapsed && <p className="px-2 pb-1 text-[10px] font-medium uppercase tracking-[0.08em] text-muted-foreground">{group.section}</p>}
            <ul className="space-y-px">
              {group.items.map((item) => {
                const active = pathname === item.href || pathname.startsWith(item.href + "/");
                const badge = item.badgeKey ? badges[item.badgeKey] : undefined;
                const link = (
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    aria-label={collapsed ? item.label : undefined}
                    className={cn(
                      "relative flex h-8 items-center gap-2.5 rounded-md text-[13px] transition-colors",
                      collapsed ? "justify-center" : "px-2",
                      "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                      active && "bg-sidebar-accent font-medium text-sidebar-accent-foreground",
                    )}
                  >
                    {active && <span className="absolute bottom-1.5 left-0 top-1.5 w-0.5 rounded-full bg-primary" aria-hidden />}
                    <item.icon className={cn("size-4 shrink-0", active ? "text-foreground" : "text-muted-foreground")} />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                    {!!badge && (
                      <span
                        className={cn(
                          "rounded-full bg-primary text-[10px] font-semibold leading-4 text-primary-foreground tabular",
                          collapsed ? "absolute right-1 top-0.5 min-w-4 px-1 text-center" : "ml-auto px-1.5",
                        )}
                        aria-label={`${badge} pending`}
                      >
                        {badge}
                      </span>
                    )}
                  </Link>
                );
                return (
                  <li key={item.href}>
                    {collapsed ? (
                      <Tooltip>
                        <TooltipTrigger asChild>{link}</TooltipTrigger>
                        <TooltipContent side="right">{item.label}</TooltipContent>
                      </Tooltip>
                    ) : (
                      link
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <div className={cn("border-t border-sidebar-border p-2", !collapsed && "px-3")}>
        {!collapsed && (
          <dl className="mb-2 space-y-1 text-[11px]">
            <div className="flex items-center gap-1.5">
              <span className="size-1.5 rounded-full bg-success" aria-hidden />
              <dt className="text-muted-foreground">Engine</dt>
              <dd className="ml-auto font-mono">{engine.compiler}</dd>
            </div>
            <div className="flex items-center gap-1.5">
              <span className={cn("size-1.5 rounded-full", engine.gateway.mode === "off" ? "bg-success" : "bg-warning")} aria-hidden />
              <dt className="text-muted-foreground">Sandbox</dt>
              <dd className="ml-auto truncate">{gatewayLabel}</dd>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="size-1.5 rounded-full bg-success" aria-hidden />
              <dt className="text-muted-foreground">Database</dt>
              <dd className="ml-auto">{engine.database === "embedded" ? "Embedded Postgres" : "Postgres"}</dd>
            </div>
          </dl>
        )}
        <button
          type="button"
          onClick={toggle}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className={cn("flex h-7 w-full items-center gap-2 rounded-md text-xs text-muted-foreground hover:bg-sidebar-accent hover:text-foreground", collapsed ? "justify-center" : "px-2")}
        >
          {collapsed ? <ChevronsRight className="size-4" /> : <ChevronsLeft className="size-4" />}
          {!collapsed && "Collapse"}
        </button>
      </div>
    </aside>
  );
}
