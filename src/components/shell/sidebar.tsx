"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment } from "react";
import { AxiomMark } from "@/components/brand";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { NAV, type BadgeKey } from "./nav";

export type EngineStatus = { compiler: string; gateway: { mode: string; remaining: number }; database: "embedded" | "postgres"; paused?: boolean };

/** Icon rail: every destination is one icon with a tooltip; counts sit on the icon as red badges. */
export function Sidebar({ badges = {}, engine, footer }: { badges?: Partial<Record<BadgeKey, number>>; engine: EngineStatus; footer?: React.ReactNode }) {
  const pathname = usePathname();
  const gatewayLabel =
    engine.gateway.mode === "off" ? "Gateway healthy" : engine.gateway.mode === "unavailable" ? `Outage injected ×${engine.gateway.remaining}` : `Lost responses ×${engine.gateway.remaining}`;
  // Settings lives at the bottom of the rail.
  const items = NAV.map((g) => ({ ...g, items: g.items.filter((i) => i.href !== "/settings") }));

  return (
    <aside
      aria-label="Sidebar"
      className="sticky top-3 hidden h-[calc(100vh-24px)] w-[76px] shrink-0 flex-col items-center rounded-l-[28px] bg-sidebar py-5 text-sidebar-foreground md:flex"
    >
      <Link href="/automation" aria-label="AXIOM OS home" className="mb-6 rounded-xl focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
        <AxiomMark className="size-10" />
      </Link>
      <nav aria-label="Main" className="flex w-full flex-1 flex-col items-center gap-1 overflow-y-auto overflow-x-hidden pt-1">
        {items.map((group, gi) => (
          <Fragment key={group.section}>
            {gi > 0 && <span className="my-3 h-px w-8 shrink-0 bg-sidebar-border" aria-hidden />}
            <ul className="flex flex-col items-center gap-1.5" aria-label={group.section}>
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
                          className={cn(
                            "relative grid size-11 place-items-center rounded-[14px] transition-colors",
                            "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                            active && "bg-sidebar-accent text-sidebar-accent-foreground",
                          )}
                        >
                          <item.icon className="size-5" strokeWidth={active ? 2.1 : 1.8} />
                          {!!badge && (
                            <span className="absolute -right-1 -top-1 min-w-[18px] rounded-full bg-destructive px-1 text-center text-[10px] font-semibold leading-[18px] text-white ring-2 ring-sidebar tabular" aria-hidden>
                              {badge > 99 ? "99+" : badge}
                            </span>
                          )}
                        </Link>
                      </TooltipTrigger>
                      <TooltipContent side="right">
                        {item.label}
                        {badge ? ` · ${badge}` : ""}
                      </TooltipContent>
                    </Tooltip>
                  </li>
                );
              })}
            </ul>
          </Fragment>
        ))}
      </nav>
      <div className="mt-3 flex flex-col items-center gap-3">
        <Tooltip>
          <TooltipTrigger asChild>
            <Link
              href="/settings"
              aria-label="Settings"
              aria-current={pathname.startsWith("/settings") ? "page" : undefined}
              className={cn(
                "grid size-11 place-items-center rounded-[14px] text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                pathname.startsWith("/settings") && "bg-sidebar-accent text-sidebar-accent-foreground",
              )}
            >
              <SettingsGlyph />
            </Link>
          </TooltipTrigger>
          <TooltipContent side="right">Settings</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <span
              tabIndex={0}
              aria-label={`Engine ${engine.paused ? "paused" : "running"} · ${engine.compiler} · ${gatewayLabel} · ${engine.database === "embedded" ? "embedded Postgres" : "Postgres"}`}
              className="grid size-10 place-items-center rounded-full bg-hero shadow-sm"
            >
              <EngineRing paused={!!engine.paused} />
            </span>
          </TooltipTrigger>
          <TooltipContent side="right" className="text-left">
            <p className="font-medium">{engine.paused ? "Writes paused" : "Engine running"}</p>
            <p>{engine.compiler}</p>
            <p>{gatewayLabel}</p>
            <p>{engine.database === "embedded" ? "Embedded Postgres" : "Postgres"}</p>
          </TooltipContent>
        </Tooltip>
        {footer}
      </div>
    </aside>
  );
}

/** Purple progress-ring mark: spinning slowly while the engine runs, amber and still while writes are paused. */
function EngineRing({ paused }: { paused: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("size-[22px]", !paused && "animate-[spin_6s_linear_infinite] motion-reduce:animate-none")} aria-hidden>
      <circle cx="12" cy="12" r="8.5" fill="none" strokeWidth="2.6" className="stroke-white/15" />
      <circle cx="12" cy="12" r="8.5" fill="none" strokeWidth="2.6" strokeLinecap="round" strokeDasharray="36 54" className={paused ? "stroke-warning" : "stroke-brand"} />
      <circle cx="12" cy="12" r="2.4" className={paused ? "fill-warning" : "fill-white"} />
    </svg>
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
