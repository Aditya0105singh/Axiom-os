import type { Metadata } from "next";
import { Telescope as TelescopeIcon } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { requireUser } from "@/server/auth/current-user";
import { db, schema } from "@/server/db";
import { getStudio, latestPlanFor, recentPlansFor } from "@/server/services/studio";
import { simulateScenario } from "@/engine/counterfactual";
import { EmptyState } from "@/components/app/url-controls";
import { readParams, type RawSearchParams } from "@/lib/search-params";
import { IntentLensView } from "./intentlens-view";
import { TryFlagship } from "./try-flagship";

export const metadata: Metadata = { title: "IntentLens" };

export default async function IntentLensPage({ searchParams }: { searchParams: RawSearchParams }) {
  const user = await requireUser();
  const p = await readParams(searchParams);
  const planId = p.plan && /^pln_[a-f0-9]{16}$/.test(p.plan) ? p.plan : null;
  if (!planId) {
    const latest = await latestPlanFor(user.id);
    if (latest) redirect(`/intentlens?plan=${latest}`);
  }
  if (!planId) {
    return (
      <div className="mx-auto max-w-xl pt-10">
        <EmptyState
          icon={TelescopeIcon}
          title="Try IntentLens on the flagship objective"
          description="IntentLens re-plans one of your objectives under hypothetical conditions (gateway down, no approver, an amount cap, another role) and shows exactly what would change and why. It never writes data."
          action={<TryFlagship />}
        />
      </div>
    );
  }
  const data = await getStudio({ planId });
  if (!data) redirect("/intentlens");
  const [owner] = await db.select({ id: schema.intentRequests.userId }).from(schema.intentRequests).where(eq(schema.intentRequests.id, data.intentId));
  if (owner?.id !== user.id) {
    // Plans are re-simulated with the requester's permissions, so IntentLens only opens your own plans.
    const mine = await latestPlanFor(user.id);
    return (
      <div className="mx-auto max-w-xl pt-10">
        <EmptyState
          icon={TelescopeIcon}
          title="This plan belongs to another user"
          description={`IntentLens re-plans with the owner's permissions, so it only opens your own plans. Plan "${data.objective}" yourself to analyse it as ${user.title}.`}
          action={
            <div className="mt-2 flex gap-2">
              <Link href={`/workspace?q=${encodeURIComponent(data.objective)}`} className="inline-flex h-8 items-center rounded-lg bg-primary px-3 text-sm text-primary-foreground">
                Plan it myself
              </Link>
              {mine && (
                <Link href={`/intentlens?plan=${mine}`} className="inline-flex h-8 items-center rounded-lg border px-3 text-sm">
                  My latest plan
                </Link>
              )}
            </div>
          }
        />
      </div>
    );
  }
  const [baseline, recent] = await Promise.all([simulateScenario(user, planId, {}), recentPlansFor(user.id)]);
  return <IntentLensView key={planId} data={data} baseline={baseline} role={user.role} recent={recent.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }))} />;
}
