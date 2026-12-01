"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV } from "./nav";

const LABEL = new Map(NAV.flatMap((g) => g.items.map((i) => [i.href, { label: i.label, section: g.section }])));
LABEL.set("/studio", { label: "Intent Studio", section: "AXIOM" });
LABEL.set("/intentlens", { label: "IntentLens", section: "AXIOM" });
LABEL.set("/settings", { label: "Settings", section: "System" });

const SUB: Record<string, string> = {
  payments: "Payment recovery",
  escalations: "Escalations",
  catalog: "Catalog insights",
  stock: "Stock & replenishment",
  reports: "Reports",
  navigation: "Navigation",
};

/** Section › Page › record, derived from the route. Record ids render in mono. */
export function Breadcrumbs() {
  const pathname = usePathname();
  const parts = pathname.split("/").filter(Boolean);
  const base = `/${parts[0] ?? ""}`;
  const page = LABEL.get(base);
  if (!page) return null;
  const rest = parts.slice(1);
  return (
    <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-muted-foreground md:flex">
      <span className="text-muted-foreground">{page.section === "AXIOM" ? "AXIOM" : page.section}</span>
      <span aria-hidden>/</span>
      {rest.length ? (
        <Link href={base} className="text-muted-foreground hover:text-foreground">
          {page.label}
        </Link>
      ) : (
        <span className="text-foreground/70">{page.label}</span>
      )}
      {rest.map((r, i) => (
        <span key={r} className="flex min-w-0 items-center gap-1">
          <span aria-hidden>/</span>
          <span className={i === rest.length - 1 ? "truncate normal-case text-foreground/70" : "truncate"}>{(base === "/automation" && SUB[r]) || decodeURIComponent(r)}</span>
        </span>
      ))}
    </nav>
  );
}
