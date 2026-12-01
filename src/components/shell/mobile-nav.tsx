"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Command, CreditCard, Gauge, Hand, Menu } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { AxiomWordmark } from "@/components/brand";
import { cn } from "@/lib/utils";
import { NAV } from "./nav";

/** Full navigation in a bottom sheet (phones). `trigger` lets the tab bar's "More" open it. */
export function MobileNav({ trigger }: { trigger?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      {trigger ?? (
        <SheetTrigger className="grid size-10 place-items-center rounded-full border md:hidden" aria-label="Open navigation">
          <Menu className="size-4" />
        </SheetTrigger>
      )}
      <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto rounded-t-[28px] p-0 pb-[env(safe-area-inset-bottom)]">
        <SheetHeader className="flex-row items-center gap-3 border-b px-5 py-4">
          <SheetTitle>
            <AxiomWordmark />
          </SheetTitle>
        </SheetHeader>
        <nav className="grid gap-5 p-3" aria-label="All pages">
          {NAV.map((g) => (
            <div key={g.section}>
              <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{g.section}</p>
              <div className="grid grid-cols-2 gap-1">
                {g.items.map((item) => {
                  const active = pathname === item.href || pathname.startsWith(item.href + "/");
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setOpen(false)}
                      className={cn("flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-[13px] hover:bg-muted", active && "bg-muted font-medium")}
                    >
                      <item.icon className={cn("size-4 shrink-0", active ? "text-foreground" : "text-muted-foreground")} />
                      {item.label}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </SheetContent>
    </Sheet>
  );
}

const TABS = [
  { href: "/automation", label: "Home", icon: Gauge },
  { href: "/workspace", label: "Plan", icon: Command },
  { href: "/approvals", label: "Approvals", icon: Hand, badge: true },
  { href: "/payments", label: "Payments", icon: CreditCard },
];

/** Phone tab bar: the four most-used destinations plus "More" for everything else. */
export function MobileTabBar({ pending }: { pending: number }) {
  const pathname = usePathname();
  const item = "relative flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl text-[10.5px] font-medium";
  return (
    <nav aria-label="Primary" className="fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-40 flex gap-1 rounded-[22px] bg-hero p-1.5 text-hero-muted shadow-[0_12px_32px_-8px_rgba(0,0,0,0.45)] md:hidden">
      {TABS.map((t) => {
        const active = pathname === t.href || pathname.startsWith(t.href + "/");
        return (
          <Link key={t.href} href={t.href} aria-current={active ? "page" : undefined} className={cn(item, active ? "bg-hero-panel text-hero-foreground" : "hover:text-hero-foreground")}>
            <t.icon className="size-[18px]" />
            {t.label}
            {t.badge && pending > 0 && (
              <span className="absolute right-[22%] top-1 min-w-4 rounded-full bg-destructive px-1 text-center text-[9px] font-semibold leading-4 text-white" aria-label={`${pending} pending`}>
                {pending}
              </span>
            )}
          </Link>
        );
      })}
      <MobileNav
        trigger={
          <SheetTrigger className={cn(item, "hover:text-hero-foreground")} aria-label="All pages">
            <Menu className="size-[18px]" />
            More
          </SheetTrigger>
        }
      />
    </nav>
  );
}
