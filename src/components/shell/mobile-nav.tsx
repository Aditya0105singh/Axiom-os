"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { AxiomWordmark } from "@/components/brand";
import { cn } from "@/lib/utils";
import { NAV } from "./nav";

export function MobileNav() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger className="grid size-8 place-items-center rounded-lg border md:hidden" aria-label="Open navigation">
        <Menu className="size-4" />
      </SheetTrigger>
      <SheetContent side="left" className="w-64 p-0">
        <SheetHeader className="h-14 justify-center border-b px-4">
          <SheetTitle>
            <AxiomWordmark />
          </SheetTitle>
        </SheetHeader>
        <nav className="space-y-5 p-2" aria-label="Main">
          {NAV.map((g) => (
            <div key={g.section}>
              <p className="px-2 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{g.section}</p>
              {g.items.map((item) => {
                const active = pathname === item.href || pathname.startsWith(item.href + "/");
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className={cn("flex items-center gap-2.5 rounded-md px-2 py-2 text-sm hover:bg-muted", active && "bg-muted font-medium")}
                  >
                    <item.icon className={cn("size-4", active ? "text-primary" : "text-muted-foreground")} />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
      </SheetContent>
    </Sheet>
  );
}
