import type { Metadata } from "next";
import { Workflow as WorkflowIcon } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requirePermission } from "@/server/auth/current-user";
import { getStudio, latestPlanFor } from "@/server/services/studio";
import { listRuns } from "@/server/services/runs";
import { EmptyState } from "@/components/app/url-controls";
import { readParams, type RawSearchParams } from "@/lib/search-params";
import { StudioCanvas } from "./studio-canvas";

export const metadata: Metadata = { title: "Intent Studio" };

export default async function StudioPage({ searchParams }: { searchParams: RawSearchParams }) {
  const user = await requirePermission("audit.read");
  const p = await readParams(searchParams);
  const runId = p.run && /^run_[a-f0-9]{16}$/.test(p.run) ? p.run : undefined;
  const planId = !runId && p.plan && /^pln_[a-f0-9]{16}$/.test(p.plan) ? p.plan : undefined;
  if (!runId && !planId) {
    const [recent] = (await listRuns({ userId: user.id }, { pageSize: 1 })).rows;
    if (recent) redirect(`/studio?run=${recent.id}`);
    const latest = await latestPlanFor(user.id);
    if (latest) redirect(`/studio?plan=${latest}`);
    return (
      <div className="mx-auto max-w-xl pt-10">
        <EmptyState
          icon={WorkflowIcon}
          title="Nothing to visualise yet"
          description="Intent Studio shows the real workflow AXIOM planned for an objective: every node is a registered capability, every edge a dependency."
          action={
            <Link href="/workspace" className="mt-2 inline-flex h-8 items-center rounded-lg bg-primary px-3 text-sm text-primary-foreground">
              Plan an objective
            </Link>
          }
        />
      </div>
    );
  }
  const data = await getStudio({ runId, planId });
  if (!data) redirect("/studio");
  const recent = (await listRuns({}, { pageSize: 12 })).rows.map((r) => ({ id: r.id, text: r.text, status: r.status }));
  return <StudioCanvas key={data.runId ?? data.planId} initial={data} recent={recent} />;
}
