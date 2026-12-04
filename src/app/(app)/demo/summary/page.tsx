import type { Metadata } from "next";
import Link from "next/link";
import { and, eq, sql } from "drizzle-orm";
import { ArrowUpRight, BadgeCheck, CircleDashed } from "lucide-react";
import { db, schema } from "@/server/db";
import { requireUser } from "@/server/auth/current-user";
import { tourFacts } from "@/app/actions/demo";
import { getLifecycle } from "@/server/services/lifecycle";
import { EVIDENCE_METRICS, getEvidence } from "@/server/services/evidence";
import { TOUR_NAV_OBJECTIVE } from "@/lib/tour/scenario";
import { PageHeader } from "@/components/app/page-header";
import { SummaryActions } from "@/components/tour/summary-actions";
import { formatCompactINR } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Demo summary" };

type Milestone = { label: string; ok: boolean; detail: string; href?: string };

/** What the guided demo actually established, each line derived from rows in this sandbox. Unmet lines say so. */
export default async function DemoSummaryPage() {
  await requireUser();
  const f = await tourFacts();
  const r = f.run;
  const life = r ? await getLifecycle(r.id) : null;
  const n = life?.numbers ?? null;
  const evidence = r ? await Promise.all(EVIDENCE_METRICS.map((m) => getEvidence(r.id, m))) : [];
  const traced = evidence.length > 0 && evidence.every((e) => e?.reconciles);
  const [zero] = await db
    .select({ id: schema.workflowPlans.id })
    .from(schema.workflowPlans)
    .innerJoin(schema.intentRequests, eq(schema.intentRequests.id, schema.workflowPlans.intentId))
    .where(and(eq(schema.intentRequests.text, TOUR_NAV_OBJECTIVE), sql`jsonb_array_length(${schema.workflowPlans.steps}) = 0`))
    .limit(1);
  const recovered = (r?.recoveredFromLostResponses ?? 0) + (r?.recoveredAfterOutage ?? 0);
  const runHref = r ? `/executions/${r.id}` : undefined;

  const milestones: Milestone[] = [
    { label: "Objective interpreted and planned", ok: !!r, detail: r ? "Compiled to a typed goal; shortest valid workflow chosen" : "The tour objective hasn't been run in this sandbox", href: runHref },
    {
      label: "Analyst kept to investigation and escalation",
      ok: !!r?.approvalId,
      detail: r?.approvalId ? `${n?.investigated ?? 0} failures investigated, ${n?.review ?? 0} escalated, ${n?.eligible ?? 0} retries handed to Finance` : "No handoff recorded",
      href: runHref,
    },
    { label: "Finance approved the previewed records", ok: r?.decision === "approved", detail: r?.decision === "approved" ? `Approved by ${life?.approval?.by ?? "a Finance Manager"} after reviewing ${n?.eligible ?? 0} payments` : r?.decision ? `Request ${r.decision}` : "No decision recorded", href: r?.approvalId ? `/approvals?id=${r.approvalId}&f=all` : undefined },
    {
      label: "Retries executed on the sandbox gateway",
      ok: !!r && r.charged + r.declined > 0,
      detail: r && r.charged + r.declined > 0 ? `${r.charged} charged (${formatCompactINR(n?.recovered ?? 0)}), ${r.declined} declined and escalated` : "Not executed",
      href: r ? `/executions/${r.id}/evidence?m=recovered` : undefined,
    },
    {
      label: "Gateway failure detected and recovered",
      ok: recovered > 0,
      detail: recovered > 0 ? `${recovered} outcome${recovered === 1 ? "" : "s"} recovered without charging twice` : "No fault was injected during this run",
      href: r?.childRunId ? `/executions/${r.childRunId}` : undefined,
    },
    {
      label: "Outcomes reconciled with the gateway ledger",
      ok: !!n?.ledgerChecked && n.ledgerMatched === n.ledgerChecked,
      detail: n?.ledgerChecked ? `${n.ledgerMatched} of ${n.ledgerChecked} match` : "Not reconciled",
      href: r?.childRunId ? `/executions/${r.childRunId}` : undefined,
    },
    { label: "Every headline figure traced to its records", ok: traced, detail: traced ? "Each figure adds up from the records the run stored" : "Not all figures could be traced", href: r ? `/executions/${r.id}/evidence` : undefined },
    { label: "Objective achieved and recorded in the Intent Passport", ok: life?.status === "achieved", detail: life ? `Status: ${life.status.replace("_", " ")}` : "No objective recorded", href: runHref ? `${runHref}#passport` : undefined },
    { label: "Zero-action navigation from a matching view", ok: !!zero, detail: zero ? "Planner returned no steps: the view already satisfied the objective" : "Not shown in this sandbox", href: "/workspace" },
  ];
  const done = milestones.filter((m) => m.ok).length;

  return (
    <div className="w-full">
      {/* The header spans the full width like every other page; only the content is kept narrow. */}
      <PageHeader title="Demo summary" description={`${done} of ${milestones.length} verified in this demo sandbox · read from recorded state`} />
      <div className="max-w-3xl space-y-3">
      <section className="rounded-[20px] bg-card">
        <ul className="divide-y">
          {milestones.map((m) => (
            <li key={m.label} className="flex items-start gap-3 px-4 py-3">
              {m.ok ? <BadgeCheck className="mt-0.5 size-4 shrink-0 text-success" aria-label="Verified" /> : <CircleDashed className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-label="Not verified" />}
              <span className="min-w-0 flex-1">
                <span className={cn("block text-[13.5px] font-medium", !m.ok && "text-muted-foreground")}>{m.label}</span>
                <span className="block text-[12px] text-muted-foreground">{m.detail}</span>
              </span>
              {m.href && (
                <Link href={m.href} className="inline-flex shrink-0 items-center gap-0.5 self-center text-[12px] font-medium text-brand-ink hover:underline">
                  Open <ArrowUpRight className="size-3" aria-hidden />
                </Link>
              )}
            </li>
          ))}
        </ul>
      </section>
      <SummaryActions evidenceHref={r ? `/executions/${r.id}/evidence` : null} />
      <p className="text-[12px] text-muted-foreground">
        The demo ran in its own sandbox. Exiting returns you to your own data; the demo copy is discarded.{" "}
        <Link href="/data" className="text-brand-ink underline underline-offset-2">
          Data & methodology
        </Link>
      </p>
      </div>
    </div>
  );
}
