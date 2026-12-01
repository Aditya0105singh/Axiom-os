import Link from "next/link";
import { count, eq } from "drizzle-orm";
import { Bell, CircleHelp } from "lucide-react";
import { requireUser } from "@/server/auth/current-user";
import { db, schema } from "@/server/db";
import { usingPglite } from "@/server/db/client";
import { getFault } from "@/server/sandbox/gateway";
import { openTaskCount } from "@/server/services/tasks";
import { getEngineControl } from "@/server/services/control";
import { Sidebar } from "@/components/shell/sidebar";
import { Breadcrumbs } from "@/components/shell/breadcrumbs";
import { CommandPalette } from "@/components/shell/command-palette";
import { UserMenu } from "@/components/shell/user-menu";
import { MobileNav } from "@/components/shell/mobile-nav";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const [[{ n }], tasks, fault, control] = await Promise.all([
    db.select({ n: count() }).from(schema.approvals).where(eq(schema.approvals.decision, "pending")),
    openTaskCount(user.role),
    getFault(db),
    getEngineControl(),
  ]);
  const pending = Number(n);
  const engine = {
    compiler: process.env.GEMINI_API_KEY ? "rules-v2 + Gemini" : "rules-v2",
    gateway: fault,
    database: usingPglite() ? ("embedded" as const) : ("postgres" as const),
    paused: control.paused,
  };
  return (
    <div className="min-h-screen bg-backdrop md:p-3">
      <div className="flex min-h-screen bg-background md:min-h-[calc(100vh-24px)] md:rounded-[28px] md:shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_40px_-12px_rgba(0,0,0,0.12)] md:ring-1 md:ring-black/[0.04]">
        <Sidebar badges={{ approvals: pending, tasks }} engine={engine} footer={<UserMenu user={user} compact />} />
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 flex h-14 items-center gap-2.5 bg-background/90 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/75 md:top-3 md:rounded-tr-[28px] md:px-7">
            <MobileNav />
            <Breadcrumbs />
            <div className="ml-auto flex min-w-0 items-center gap-2">
              {control.paused && (
                <Link href="/automation" title={control.reason ?? undefined} className="hidden h-8 items-center gap-1.5 rounded-full bg-warning-soft px-3 text-xs font-medium text-warning sm:inline-flex">
                  <span className="size-1.5 rounded-full bg-warning" aria-hidden /> Writes paused
                </Link>
              )}
              <CommandPalette />
              <Link href="/approvals" aria-label={pending ? `Approvals, ${pending} pending` : "Approvals"} className="relative grid size-9 place-items-center rounded-full bg-muted text-foreground hover:bg-accent">
                <Bell className="size-4" />
                {pending > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 min-w-[18px] rounded-full bg-destructive px-1 text-center text-[10px] font-semibold leading-[18px] text-white ring-2 ring-background tabular" aria-hidden>
                    {pending}
                  </span>
                )}
              </Link>
              <Link href="/" aria-label="How AXIOM works" className="grid size-9 place-items-center rounded-full bg-primary text-primary-foreground hover:bg-primary/85">
                <CircleHelp className="size-4" />
              </Link>
              <span className="md:hidden">
                <UserMenu user={user} compact />
              </span>
            </div>
          </header>
          <main className="flex-1 px-4 pb-8 pt-2 md:px-7">{children}</main>
        </div>
      </div>
    </div>
  );
}
