import { count, eq } from "drizzle-orm";
import { requireUser } from "@/server/auth/current-user";
import { db, schema } from "@/server/db";
import { openTaskCount } from "@/server/services/tasks";
import { Sidebar } from "@/components/shell/sidebar";
import { CommandPalette } from "@/components/shell/command-palette";
import { UserMenu } from "@/components/shell/user-menu";
import { MobileNav } from "@/components/shell/mobile-nav";
import { Badge } from "@/components/ui/badge";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const [{ n }] = await db.select({ n: count() }).from(schema.approvals).where(eq(schema.approvals.decision, "pending"));
  return (
    <div className="flex min-h-screen">
      <Sidebar badges={{ approvals: Number(n), tasks: await openTaskCount(user.role) }} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-background/85 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/70 md:px-6">
          <MobileNav />
          <div className="flex min-w-0 flex-1 items-center">
            <CommandPalette />
          </div>
          <Badge variant="outline" className="hidden font-normal text-muted-foreground sm:inline-flex">
            Sandbox
          </Badge>
          <UserMenu user={user} />
        </header>
        <main className="flex-1 px-4 py-6 md:px-6">{children}</main>
      </div>
    </div>
  );
}
