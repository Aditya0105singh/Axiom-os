import {
  LayoutDashboard,
  ShoppingCart,
  CreditCard,
  Package,
  Command,
  Workflow,
  Telescope,
  Hand,
  ScrollText,
  FlaskConical,
  History,
  ListTodo,
  FileText,
  Settings,
  Gauge,
  type LucideIcon,
} from "lucide-react";

export type BadgeKey = "approvals" | "tasks";
export type NavItem = { href: string; label: string; icon: LucideIcon; keywords?: string[]; badgeKey?: BadgeKey };

export const NAV: { section: string; items: NavItem[] }[] = [
  {
    section: "AXIOM",
    items: [
      { href: "/automation", label: "Automation", icon: Gauge, keywords: ["home", "automation", "autonomy", "pause", "domains", "agents"] },
      { href: "/workspace", label: "Intent workspace", icon: Command, keywords: ["objective", "intent", "ask", "plan"] },
      { href: "/studio", label: "Intent Studio", icon: Workflow, keywords: ["canvas", "graph", "workflow", "nodes"] },
      { href: "/intentlens", label: "IntentLens", icon: Telescope, keywords: ["what if", "scenario", "counterfactual", "compare plans"] },
      { href: "/executions", label: "Executions", icon: History, keywords: ["runs", "history", "passport", "trace"] },
      { href: "/approvals", label: "Approvals", icon: Hand, keywords: ["approve", "pending", "review", "finance"], badgeKey: "approvals" },
      { href: "/tasks", label: "Tasks", icon: ListTodo, keywords: ["todo", "review", "follow up", "inbox"], badgeKey: "tasks" },
    ],
  },
  {
    section: "Operations",
    items: [
      { href: "/overview", label: "Overview", icon: LayoutDashboard, keywords: ["dashboard", "home", "kpi"] },
      { href: "/orders", label: "Orders", icon: ShoppingCart, keywords: ["order", "sales"] },
      { href: "/payments", label: "Payments", icon: CreditCard, keywords: ["transactions", "failed", "retry"] },
      { href: "/products", label: "Products", icon: Package, keywords: ["catalog", "inventory", "stock"] },
      { href: "/reports", label: "Reports", icon: FileText, keywords: ["report", "export", "csv", "pdf"] },
    ],
  },
  {
    section: "System",
    items: [
      { href: "/audit", label: "Activity log", icon: ScrollText, keywords: ["audit", "trail", "log", "history", "events", "trace"] },
      { href: "/evaluation", label: "Evaluation Lab", icon: FlaskConical, keywords: ["benchmark", "test", "challenge", "evaluate", "judge"] },
      { href: "/settings", label: "Settings", icon: Settings, keywords: ["preferences", "theme", "roles", "permissions", "reset"] },
    ],
  },
];
