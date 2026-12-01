import { count, eq } from "drizzle-orm";
import { requireUser } from "@/server/auth/current-user";
import { db, schema } from "@/server/db";
import { usingPglite } from "@/server/db/client";
import { getFault } from "@/server/sandbox/gateway";
import { openTaskCount } from "@/server/services/tasks";
import { Sidebar } from "@/components/shell/sidebar";
import { Breadcrumbs } from "@/components/shell/breadcrumbs";
import { CommandPalette } from "@/components/shell/command-palette";
import { UserMenu } from "@/components/shell/user-menu";
import { MobileNav } from "@/components/shell/mobile-nav";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const [[{ n }], tasks, fault] = await Promise.all([
    db.select({ n: count() }).from(schema.approvals).where(eq(schema.approvals.decision, "pending")),
    openTaskCount(user.role),
    getFault(db),
  ]);
  const engine = {
    compiler: process.env.GEMINI_API_KEY ? "rules-v2 + Gemini" : "rules-v2",
    gateway: fault,
    database: usingPglite() ? ("embedded" as const) : ("postgres" as const),
  };
  return (
    <div className="flex min-h-screen">
      <Sidebar badges={{ approvals: Number(n), tasks }} engine={engine} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-[52px] items-center gap-3 border-b bg-background/85 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/70 md:px-6">
          <MobileNav />
          <Breadcrumbs />
          <div className="flex min-w-0 flex-1 items-center justify-center">
            <CommandPalette />
          </div>
          <span
            className="hidden items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] text-muted-foreground sm:inline-flex"
            title="All data is synthetic; payments use a simulated gateway"
          >
            <span className="size-1.5 rounded-full bg-warning" aria-hidden /> Sandbox
          </span>
          <UserMenu user={user} />
        </header>
        <main className="flex-1 px-4 py-6 md:px-8">{children}</main>
      </div>
    </div>
  );
}
