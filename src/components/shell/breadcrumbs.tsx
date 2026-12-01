"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { NAV } from "./nav";

const LABEL = new Map(NAV.flatMap((g) => g.items.map((i) => [i.href, { label: i.label, section: g.section }])));
LABEL.set("/studio", { label: "Intent Studio", section: "AXIOM" });
LABEL.set("/intentlens", { label: "IntentLens", section: "AXIOM" });

/** Section › Page › record, derived from the route. Record ids render in mono. */
export function Breadcrumbs() {
  const pathname = usePathname();
  const parts = pathname.split("/").filter(Boolean);
  const base = `/${parts[0] ?? ""}`;
  const page = LABEL.get(base);
  if (!page) return null;
  const rest = parts.slice(1);
  return (
    <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1 text-[13px] lg:flex">
      <span className="text-muted-foreground">{page.section === "AXIOM" ? "AXIOM" : page.section}</span>
      <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
      {rest.length ? (
        <Link href={base} className="text-muted-foreground hover:text-foreground">
          {page.label}
        </Link>
      ) : (
        <span className="font-medium">{page.label}</span>
      )}
      {rest.map((r, i) => (
        <span key={r} className="flex min-w-0 items-center gap-1">
          <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
          <span className={i === rest.length - 1 ? "truncate font-mono text-xs" : "truncate text-muted-foreground"}>{decodeURIComponent(r)}</span>
        </span>
      ))}
    </nav>
  );
}
