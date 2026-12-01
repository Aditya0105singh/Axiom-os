"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AxiomWordmark } from "@/components/brand";
import { cn } from "@/lib/utils";
import { NAV, type BadgeKey } from "./nav";

export function Sidebar({ badges = {} }: { badges?: Partial<Record<BadgeKey, number>> }) {
  const pathname = usePathname();
  return (
    <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r bg-sidebar text-sidebar-foreground md:flex">
      <div className="flex h-14 items-center px-4">
        <Link href="/overview" className="rounded-md focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          <AxiomWordmark />
        </Link>
      </div>
      <nav className="flex-1 space-y-6 overflow-y-auto px-2 py-3" aria-label="Main">
        {NAV.map((group) => (
          <div key={group.section}>
            <p className="px-2 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{group.section}</p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const active = pathname === item.href || pathname.startsWith(item.href + "/");
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm transition-colors",
                        "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                        active && "bg-sidebar-accent font-medium text-sidebar-accent-foreground",
                      )}
                    >
                      <item.icon className={cn("size-4", active ? "text-primary" : "text-muted-foreground")} />
                      {item.label}
                      {item.badgeKey && !!badges[item.badgeKey] && (
                        <span className="ml-auto rounded-full bg-primary px-1.5 text-[10px] font-semibold leading-4 text-primary-foreground tabular">{badges[item.badgeKey]}</span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <div className="border-t p-3 text-[11px] leading-relaxed text-muted-foreground">
        Sandbox · synthetic data · simulated payment gateway
      </div>
    </aside>
  );
}
