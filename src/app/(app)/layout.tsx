import { Suspense } from "react";
import Link from "next/link";
import { count, eq } from "drizzle-orm";
import { Bell } from "lucide-react";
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
import { MobileTabBar } from "@/components/shell/mobile-nav";
import { AxiomMark } from "@/components/brand";
import { GuidedTour } from "@/components/tour/guided-tour";
import { HelpPanel } from "@/components/shell/help-panel";

/*
 * Desktop header geometry (matches the reference): breadcrumb on its own small line at the top-left; the
 * search/bell/help cluster at the top-right, vertically centred on each page's title row. Main content starts
 * at the title row (pt-[46px]); PageHeader reserves 360 px on the right for the cluster.
 */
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
  const paused = control.paused && (
    <Link href="/settings?tab=sandbox" title={control.reason ?? undefined} className="inline-flex h-6 items-center gap-1.5 rounded-full bg-warning-soft px-2.5 text-[11px] font-medium text-warning">
      <span className="size-1.5 rounded-full bg-warning" aria-hidden /> Writes paused{control.byName ? ` by ${control.byName}` : ""}
    </Link>
  );
  return (
    <div className="min-h-screen bg-backdrop md:p-3">
      <div className="flex min-h-screen bg-background md:min-h-[calc(100vh-24px)] md:rounded-[28px] md:shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_40px_-12px_rgba(0,0,0,0.12)] md:ring-1 md:ring-black/[0.04]">
        <Sidebar badges={{ approvals: pending, tasks }} engine={engine} context={`${user.title.replace(/^Operations /, "Ops ")} · Sandbox`} footer={<UserMenu user={user} compact />} />
        <div className="relative flex min-w-0 flex-1 flex-col">
          <header className="z-20 flex h-14 items-center gap-2 px-4 md:pointer-events-none md:absolute md:inset-x-0 md:top-0 md:h-auto md:px-7 md:pt-[18px]">
            <Link href="/home" aria-label="AXIOM OS home" className="md:hidden">
              <AxiomMark className="size-9" />
            </Link>
            <div className="hidden min-h-6 items-center gap-3 md:pointer-events-auto md:flex">
              <Breadcrumbs />
              {paused}
            </div>
            <div className="ml-auto flex items-center gap-2 md:pointer-events-auto md:absolute md:right-7 md:top-[46px]">
              <CommandPalette />
              <Link href="/approvals" aria-label={pending ? `Approvals, ${pending} pending` : "Approvals"} className="relative grid size-9 place-items-center rounded-full bg-muted text-foreground hover:bg-accent">
                <Bell className="size-4" />
                {pending > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 min-w-[18px] rounded-full bg-destructive px-1 text-center text-[10px] font-semibold leading-[18px] text-white ring-2 ring-background tabular" aria-hidden>
                    {pending}
                  </span>
                )}
              </Link>
              <HelpPanel />
              <span className="md:hidden">
                <UserMenu user={user} compact />
              </span>
            </div>
          </header>
          {paused && <div className="px-4 pb-2 md:hidden">{paused}</div>}
          <main className="flex-1 px-4 pb-28 pt-2 md:px-7 md:pb-8 md:pt-[46px]">{children}</main>
          <MobileTabBar pending={pending} />
          <Suspense fallback={null}>
            <GuidedTour />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
