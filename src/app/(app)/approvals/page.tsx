import type { Metadata } from "next";
import { inArray } from "drizzle-orm";
import { requireUser } from "@/server/auth/current-user";
import { db, schema } from "@/server/db";
import { listApprovals } from "@/engine/pipeline";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/url-controls";
import { ApprovalsList } from "./approvals-list";

export const metadata: Metadata = { title: "Approvals" };

export default async function ApprovalsPage() {
  const user = await requireUser();
  const approvals = await listApprovals(user);
  const childIds = approvals.map((a) => a.childRunId ?? a.runId);
  const runs = childIds.length
    ? await db.select({ id: schema.workflowRuns.id, status: schema.workflowRuns.status, summary: schema.workflowRuns.summary }).from(schema.workflowRuns).where(inArray(schema.workflowRuns.id, childIds))
    : [];
  const outcome = Object.fromEntries(runs.map((r) => [r.id, { status: r.status, lines: ((r.summary as { lines?: string[] } | null)?.lines ?? []).slice(-3) }]));

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="Approvals"
        description="Every sensitive action waits here with an exact, side-effect-free preview. Decisions are permission-checked on the server and recorded in the audit trail."
      />
      {approvals.length === 0 ? (
        <EmptyState
          title="No approval requests yet"
          description="Run an objective that retries payments, for example from the Intent workspace, and its approval gate will appear here."
        />
      ) : (
        <ApprovalsList approvals={approvals} outcomes={outcome} />
      )}
    </div>
  );
}
