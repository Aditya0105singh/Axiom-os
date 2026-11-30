import Link from "next/link";
import type { Metadata } from "next";
import { BadgeCheck, CircleSlash, ShieldCheck, ShieldX, XCircle } from "lucide-react";
import { requirePermission } from "@/server/auth/current-user";
import { listAudit } from "@/server/services/audit";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState, FilterTabs, Pagination } from "@/components/app/url-controls";
import { formatDateTime } from "@/lib/format";
import { pageParam, readParams, type RawSearchParams } from "@/lib/search-params";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Audit trail" };

export default async function AuditPage({ searchParams }: { searchParams: RawSearchParams }) {
  await requirePermission("audit.read");
  const p = await readParams(searchParams);
  const runId = p.run && /^run_[a-f0-9]{16}$/.test(p.run) ? p.run : undefined;
  const show = p.show === "denied" || p.show === "failed" ? p.show : undefined;
  const { rows, total, page, pageSize, totals } = await listAudit(
    { runId, authorization: show === "denied" ? "denied" : undefined, verification: show === "failed" ? "failed" : undefined },
    { page: pageParam(p.page) },
  );
  const clean = { run: runId, show };

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Audit trail"
        description="Every engine step, approval and policy decision, with the acting identity, authorization outcome, verification result and before/after state."
      />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <FilterTabs
          base="/audit"
          params={clean}
          name="show"
          options={[
            { label: "All events" },
            { value: "denied", label: "Denied by policy", count: totals.denied },
            { value: "failed", label: "Verification failed", count: totals.failed },
          ]}
        />
        {runId && (
          <Link href={show ? `/audit?show=${show}` : "/audit"} className="rounded-full border px-2.5 py-1 text-xs hover:bg-muted">
            Run <span className="font-mono">{runId}</span> ✕
          </Link>
        )}
      </div>

      {rows.length === 0 ? (
        <EmptyState title="No audit events" description={runId ? "This run has no recorded events." : "Run an objective from the Intent workspace to create some."} />
      ) : (
        <div className="rounded-xl border bg-card">
          <ul className="divide-y">
            {rows.map((e) => {
              const hasState = e.before != null || e.after != null;
              return (
                <li key={e.id}>
                  <details className="group">
                    <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm hover:bg-muted/40 [&::-webkit-details-marker]:hidden">
                      <span className="w-32 shrink-0 text-xs text-muted-foreground tabular">{formatDateTime(e.createdAt)}</span>
                      <AuthIcon a={e.authorization} />
                      <code className="w-52 shrink-0 truncate font-mono text-xs">{e.action}</code>
                      <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{e.detail}</span>
                      <VerifyBadge v={e.verification} />
                      <span className="hidden w-32 truncate text-right text-xs sm:block">{e.actorName}</span>
                    </summary>
                    <div className="grid gap-3 border-t bg-muted/20 px-4 py-3 text-xs md:grid-cols-[220px_1fr]">
                      <dl className="space-y-1.5">
                        <Row k="Event">{e.id}</Row>
                        <Row k="Actor">
                          {e.actorName} {e.actorTitle && <span className="text-muted-foreground">· {e.actorTitle}</span>}
                        </Row>
                        {e.runId && (
                          <Row k="Run">
                            <Link href={`/audit?run=${e.runId}`} className="font-mono text-primary hover:underline">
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
    </div>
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

function AuthIcon({ a }: { a: string }) {
  if (a === "denied") return <ShieldX className="size-4 shrink-0 text-destructive" aria-label="Denied" />;
  if (a === "allowed") return <ShieldCheck className="size-4 shrink-0 text-success" aria-label="Allowed" />;
  return <CircleSlash className="size-4 shrink-0 text-muted-foreground" aria-label="Not applicable" />;
}

function VerifyBadge({ v }: { v: string }) {
  if (v === "n/a") return <span className="w-20" />;
  return (
    <span className={cn("inline-flex w-20 items-center gap-1 text-xs", v === "passed" ? "text-success" : "text-destructive")}>
      {v === "passed" ? <BadgeCheck className="size-3.5" /> : <XCircle className="size-3.5" />}
      {v}
    </span>
  );
}
