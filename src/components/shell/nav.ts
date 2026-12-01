import { LayoutDashboard, ShoppingCart, CreditCard, Package, Sparkles, Hand, ScrollText, FlaskConical, type LucideIcon } from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon; keywords?: string[]; badgeKey?: "approvals" };

export const NAV: { section: string; items: NavItem[] }[] = [
  {
    section: "AXIOM",
    items: [
      { href: "/workspace", label: "Intent workspace", icon: Sparkles, keywords: ["objective", "intent", "ask", "plan"] },
      { href: "/approvals", label: "Approvals", icon: Hand, keywords: ["approve", "pending", "review", "finance"], badgeKey: "approvals" },
      { href: "/audit", label: "Audit trail", icon: ScrollText, keywords: ["audit", "log", "history", "events", "trace"] },
      { href: "/evaluation", label: "Evaluation Lab", icon: FlaskConical, keywords: ["benchmark", "test", "challenge", "evaluate", "judge"] },
    ],
  },
  {
    section: "Operations",
    items: [
      { href: "/overview", label: "Overview", icon: LayoutDashboard, keywords: ["dashboard", "home", "kpi"] },
      { href: "/orders", label: "Orders", icon: ShoppingCart, keywords: ["order", "sales"] },
      { href: "/payments", label: "Payments", icon: CreditCard, keywords: ["transactions", "failed", "retry"] },
      { href: "/products", label: "Products", icon: Package, keywords: ["catalog", "inventory", "stock"] },
    ],
  },
];
