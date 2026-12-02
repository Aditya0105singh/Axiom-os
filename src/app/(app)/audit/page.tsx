import Link from "next/link";
import { ScrollText as ScrollTextIcon } from "lucide-react";
import type { Metadata } from "next";
import { Download } from "lucide-react";
import { requirePermission } from "@/server/auth/current-user";
import { getAuditEvent, listAudit } from "@/server/services/audit";
import { EventInspector } from "./event-inspector";
import { DOMAINS, SHORT_LABEL, domainOf, getDomain } from "@/engine/domains";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState, Pagination } from "@/components/app/url-controls";
import { FilterMenu, Totals } from "@/components/app/filter-menu";
import { pillOutline } from "@/components/app/pills";
import { formatDateTime } from "@/lib/format";
import { oneOf, pageParam, readParams, type RawSearchParams } from "@/lib/search-params";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Activity log" };

const RESULTS = ["passed", "failed", "denied"] as const;
const SYSTEM_LABEL: Record<string, string> = {
  "workflow.start": "Started workflow",
  "approval.decide": "Decided approval",
  "approval.expired": "Approval expired",
  "engine.pause": "Paused writes",
  "engine.resume": "Resumed writes",
  "task.resolve": "Resolved task",
  "task.resolved": "Resolved task",
  "workflow.resumed": "Resumed workflow",
  "workflow.succeeded": "Workflow succeeded",
  "workflow.failed": "Workflow failed",
  "workflow.awaiting_approval": "Waiting for approval",
  "workflow.rejected": "Workflow rejected",
  "workflow.stale": "Workflow went stale",
};
const actionLabel = (a: string) => SHORT_LABEL[a] ?? SYSTEM_LABEL[a] ?? a;
const initials = (n: string) =>
  n
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2);

export default async function AuditPage({ searchParams }: { searchParams: RawSearchParams }) {
  await requirePermission("audit.read");
  const p = await readParams(searchParams);
  const runId = p.run && /^run_[a-f0-9]{16}$/.test(p.run) ? p.run : undefined;
  const result = oneOf(p.result ?? (p.show === "denied" ? "denied" : p.show === "failed" ? "failed" : undefined), RESULTS);
  const domain = p.domain ? getDomain(p.domain) : null;
  const { rows, total, page, pageSize, totals } = await listAudit(
    {
      runId,
      authorization: result === "denied" ? "denied" : undefined,
      verification: result === "failed" || result === "passed" ? result : undefined,
      actions: domain?.capabilities,
    },
    { page: pageParam(p.page) },
  );
  const clean = { run: runId, result, domain: domain?.id };
  const qs = (extra: Record<string, string | undefined> = {}) => {
    const s = new URLSearchParams(Object.entries({ ...clean, page: page > 1 ? String(page) : undefined, ...extra }).filter(([, v]) => v) as [string, string][]).toString();
    return s ? `/audit?${s}` : "/audit";
  };
  const eventId = p.event && /^[\w-]{1,64}$/.test(p.event) ? p.event : undefined;
  const inspected = eventId ? await getAuditEvent(eventId) : null;
  const csv = `/api/audit/csv?${new URLSearchParams(Object.entries(clean).filter(([, v]) => v) as [string, string][])}`;

  return (
    <div className="w-full">
      <PageHeader
        title="Activity log"
        actions={
          <a href={csv} className={pillOutline}>
            <Download className="size-3.5" /> Export CSV
          </a>
        }
      />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <FilterMenu base="/audit" params={clean} name="domain" label="Domain" options={[{ label: `All ${DOMAINS.length}` }, ...DOMAINS.map((d) => ({ value: d.id, label: d.title }))]} />
        <FilterMenu
          base="/audit"
          params={clean}
          name="result"
          label="Result"
          options={[
            { label: "Any" },
            { value: "passed", label: "Verified", count: totals.passed },
            { value: "failed", label: "Verification failed", count: totals.failed },
            { value: "denied", label: "Denied by policy", count: totals.denied },
          ]}
        />
        <Link
          href={qs({ result: result === "denied" ? undefined : "denied", page: undefined })}
          aria-current={result === "denied" ? "true" : undefined}
          className={cn("inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-[12px] transition-colors", result === "denied" ? "border-destructive/40 bg-danger-soft text-destructive" : "border-input/60 bg-background hover:bg-muted")}
        >
          Denied only{result === "denied" && " ✕"}
        </Link>
        {runId && (
          <Link href={`/audit?${new URLSearchParams(Object.entries({ ...clean, run: undefined }).filter(([, v]) => v) as [string, string][])}`} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-input/60 bg-background px-3 text-[12px] transition-colors hover:bg-muted">
            <span className="text-muted-foreground">Run</span> <span className="font-mono">{runId}</span> ✕
          </Link>
        )}
        <Totals
          items={[
            { value: totals.all, label: "events" },
            { value: totals.passed, label: "verified", tone: "success" },
            { value: totals.approvals, label: "approval decisions", tone: "brand" },
            { value: totals.denied, label: "denied", tone: "danger" },
          ]}
        />
      </div>

      {rows.length === 0 ? (
        <EmptyState icon={ScrollTextIcon} title="No activity" description={runId ? "This run has no recorded events." : "Run an objective from the Intent workspace to create some."} />
      ) : (
        <div data-req="⑨ Audit trail" className="overflow-hidden rounded-[20px] border bg-background">
          <div className="hidden grid-cols-[170px_190px_minmax(0,1fr)_170px_160px] gap-4 border-b bg-card px-4 py-2.5 text-[10.5px] font-semibold uppercase tracking-[0.07em] text-muted-foreground lg:grid">
            <span>Domain</span>
            <span>Action</span>
            <span>Reason</span>
            <span>Who</span>
            <span>Result</span>
          </div>
          <ul className="divide-y divide-border/70">
            {rows.map((e) => {
              const d = domainOf(e.action);
              const hasState = e.before != null || e.after != null;
              return (
                <li key={e.id}>
                  <details className="group">
                    <summary className="grid cursor-pointer list-none grid-cols-1 gap-x-4 gap-y-1 px-4 py-3 text-[13px] hover:bg-muted/35 lg:grid-cols-[170px_190px_minmax(0,1fr)_170px_160px] lg:items-center [&::-webkit-details-marker]:hidden">
                      <span className={cn("inline-flex w-fit items-center gap-1.5 rounded-full px-2 py-0.5 text-[11.5px] font-medium", d ? "bg-brand-soft text-brand-ink" : "bg-muted text-muted-foreground")}>
                        <span className={cn("size-1.5 rounded-full", d ? "bg-brand" : "bg-muted-foreground/50")} aria-hidden />
                        {d ? getDomain(d)!.title : "System"}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{actionLabel(e.action)}</span>
                        <span className="block truncate font-mono text-[10.5px] text-muted-foreground">{e.runId ?? formatDateTime(e.createdAt)}</span>
                      </span>
                      <span className="min-w-0 truncate text-[12px] text-muted-foreground">{e.detail}</span>
                      <span className="flex min-w-0 items-center gap-2 text-[12px]">
                        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#f4c7a1] to-[#c96f4a] text-[9px] font-semibold text-white">{initials(e.actorName)}</span>
                        <span className="truncate">{e.actorName}</span>
                      </span>
                      <Result authorization={e.authorization} verification={e.verification} />
                    </summary>
                    <div className="grid gap-3 border-t bg-muted/25 px-4 py-3 text-xs md:grid-cols-[220px_1fr]">
                      <dl className="space-y-1.5">
                        <Row k="Event">{e.id}</Row>
                        <Row k="When">{formatDateTime(e.createdAt)}</Row>
                        <Row k="Actor">
                          {e.actorName} {e.actorTitle && <span className="text-muted-foreground">· {e.actorTitle}</span>}
                        </Row>
                        <Row k="Action">
                          <code className="font-mono">{e.action}</code>
                        </Row>
                        {e.runId && (
                          <Row k="Run">
                            <Link href={`/executions/${e.runId}`} className="font-mono text-brand-ink hover:underline">
                              {e.runId}
                            </Link>
                          </Row>
                        )}
                        {e.resourceType && (
                          <Row k="Resource">
                            {e.resourceType} <span className="break-all font-mono text-muted-foreground">{e.resourceId}</span>
                          </Row>
                        )}
                        {e.durationMs != null && <Row k="Duration">{e.durationMs} ms</Row>}
                        <Row k="Inspect">
                          <Link href={qs({ event: e.id })} scroll={false} className="text-brand-ink hover:underline">
                            Field changes and links →
                          </Link>
                        </Row>
                      </dl>
                      <div className="min-w-0 space-y-2">
                        <p className="whitespace-pre-wrap">{e.detail}</p>
                        {hasState && (
                          <div className="grid gap-2 lg:grid-cols-2">
                            <StateBox label="Before" value={e.before} />
                            <StateBox label="After" value={e.after} />
                          </div>
                        )}
                      </div>
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
          <div className="border-t px-3 pb-3">
            <Pagination base="/audit" params={clean} page={page} pageSize={pageSize} total={total} />
          </div>
        </div>
      )}
      {inspected && <EventInspector e={inspected} label={actionLabel(inspected.action)} closeHref={qs()} />}
    </div>
  );
}

function Result({ authorization, verification }: { authorization: string; verification: string }) {
  const [cls, label] =
    authorization === "denied"
      ? ["bg-danger-soft text-destructive", "Denied by policy"]
      : verification === "passed"
        ? ["bg-success-soft text-success", "Verified"]
        : verification === "failed"
          ? ["bg-danger-soft text-destructive", "Verification failed"]
          : ["bg-muted text-muted-foreground", "Logged"];
  return (
    <span className={cn("inline-flex h-[22px] w-fit items-center gap-1.5 rounded-md px-2 text-[11.5px] font-medium", cls)}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden /> {label}
    </span>
  );
}

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-2">
      <dt className="w-16 shrink-0 text-muted-foreground">{k}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

function StateBox({ label, value }: { label: string; value: unknown }) {
  return (
    <div className="min-w-0">
      <p className="mb-1 text-muted-foreground">{label}</p>
      <pre className="max-h-48 overflow-auto rounded-lg border bg-background p-2 font-mono text-[11px] leading-relaxed">{value == null ? "—" : JSON.stringify(value, null, 2)}</pre>
    </div>
  );
}
