import type { Metadata } from "next";
import { Hand as HandIcon } from "lucide-react";
import { inArray } from "drizzle-orm";
import { requireUser } from "@/server/auth/current-user";
import { db, schema } from "@/server/db";
import { listApprovals } from "@/engine/pipeline";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/url-controls";
import { oneOf, readParams, type RawSearchParams } from "@/lib/search-params";
import { ApprovalsInbox } from "./approvals-list";
import { APPROVAL_FILTERS } from "./filters";

export const metadata: Metadata = { title: "Approvals" };

export default async function ApprovalsPage({ searchParams }: { searchParams: RawSearchParams }) {
  const user = await requireUser();
  const p = await readParams(searchParams);
  const approvals = await listApprovals(user);
  const hasPending = approvals.some((a) => a.decision === "pending");
  const filter = oneOf(p.f, APPROVAL_FILTERS) ?? (hasPending ? "pending" : "all");
  const selectedId = p.id && /^apr_[a-z0-9_]{6,64}$/i.test(p.id) ? p.id : null;
  const childIds = approvals.map((a) => a.childRunId ?? a.runId);
  const runs = childIds.length
    ? await db.select({ id: schema.workflowRuns.id, status: schema.workflowRuns.status, summary: schema.workflowRuns.summary }).from(schema.workflowRuns).where(inArray(schema.workflowRuns.id, childIds))
    : [];
  const outcome = Object.fromEntries(runs.map((r) => [r.id, { status: r.status, lines: ((r.summary as { lines?: string[] } | null)?.lines ?? []).slice(-3) }]));

  return (
    <div className="w-full">
      <PageHeader
        title="Approvals"
        description="Every sensitive action waits here with an exact, side-effect-free preview. Decisions are permission-checked on the server and recorded in the audit trail."
      />
      {approvals.length === 0 ? (
        <EmptyState
          icon={HandIcon}
          title="No approval requests yet"
          description="Run an objective that retries payments, for example from the Intent workspace, and its approval gate will appear here."
        />
      ) : (
        <ApprovalsInbox approvals={approvals} outcomes={outcome} filter={filter} selectedId={selectedId} />
      )}
    </div>
  );
}
