import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { InspectorShell, Field } from "@/components/inspector/inspector-shell";
import type { getAuditEvent } from "@/server/services/audit";
import { diffStates } from "@/lib/state-diff";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

type Ev = NonNullable<Awaited<ReturnType<typeof getAuditEvent>>>;
const show = (v: unknown) => (v === undefined ? "—" : v === null ? "null" : typeof v === "string" ? v : JSON.stringify(v));

/** Side panel for one activity-log event: who, what, under which decision, and a field-level before → after diff. */
export function EventInspector({ e, closeHref, label }: { e: Ev; closeHref: string; label: string }) {
  // A field missing from the stored after-state was not recorded (older event shape), not removed.
  const changes = diffStates(e.before, e.after).filter((c) => c.after !== undefined);
  const shownChanges = changes.slice(0, 120);
  return (
    <InspectorShell title={label} subtitle={<code className="font-mono">{e.action}</code>} closeHref={closeHref}>
      <dl className="divide-y">
        <Field label="Actor">
          {e.actorName}
          {e.actorTitle && <span className="text-muted-foreground"> · {e.actorTitle}</span>}
        </Field>
        <Field label="Time">{formatDateTime(e.createdAt)}</Field>
        <Field label="Capability">
          <code className="font-mono text-xs">{e.action}</code>
        </Field>
        {e.resourceType && (
          <Field label="Resource">
            {e.resourceType}
            {e.resourceId && <span className="block max-w-[220px] truncate font-mono text-[11px] text-muted-foreground" title={e.resourceId}>{e.resourceId}</span>}
          </Field>
        )}
        <Field label="Run (correlation id)">{e.runId ? <code className="font-mono text-xs">{e.runId}</code> : "—"}</Field>
        <Field label="Authorization">
          <span className={cn("font-medium", e.authorization === "denied" ? "text-destructive" : e.authorization === "allowed" ? "text-success" : "text-muted-foreground")}>{e.authorization}</span>
        </Field>
        <Field label="Verification">
          <span className={cn("font-medium", e.verification === "failed" ? "text-destructive" : e.verification === "passed" ? "text-success" : "text-muted-foreground")}>{e.verification}</span>
        </Field>
        {e.durationMs != null && <Field label="Duration">{e.durationMs} ms</Field>}
      </dl>

      {e.detail && <p className="rounded-lg bg-muted/50 px-3 py-2 text-xs">{e.detail}</p>}

      <section>
        <h3 className="mb-1.5 text-xs font-semibold">Field changes</h3>
        {changes.length ? (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-[11.5px]">
              <caption className="sr-only">Before and after, field by field</caption>
              <thead className="bg-muted/40 text-muted-foreground">
                <tr>
                  <th className="px-2 py-1 text-left font-medium">Record</th>
                  <th className="px-2 py-1 text-left font-medium">Field</th>
                  <th className="px-2 py-1 text-left font-medium">Before</th>
                  <th className="px-2 py-1 text-left font-medium">After</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {shownChanges.map((c, i) => (
                  <tr key={i}>
                    <td className="px-2 py-1 font-mono text-[10.5px]">{c.record ?? "—"}</td>
                    <td className="px-2 py-1">{c.field}</td>
                    <td className="max-w-[110px] truncate px-2 py-1 font-mono text-[10.5px] text-muted-foreground">{show(c.before)}</td>
                    <td className="max-w-[110px] truncate px-2 py-1 font-mono text-[10.5px]">{show(c.after)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {changes.length > shownChanges.length && <p className="border-t px-2 py-1 text-[11px] text-muted-foreground">and {changes.length - shownChanges.length} more</p>}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">{e.before == null && e.after == null ? "This event recorded no state change." : "No field differs between the stored states."}</p>
        )}
      </section>

      <nav aria-label="Linked records" className="flex flex-wrap gap-1.5 text-xs">
        {e.runId && (
          <Link href={`/executions/${e.runId}`} className="inline-flex h-7 items-center gap-1 rounded-md border px-2 hover:bg-muted">
            Execution and Passport <ExternalLink className="size-3" aria-hidden />
          </Link>
        )}
        {e.approvals.map((a) => (
          <Link key={a.id} href={`/approvals?f=all&id=${a.id}`} className="inline-flex h-7 items-center gap-1 rounded-md border px-2 hover:bg-muted">
            Approval · {a.decision} <ExternalLink className="size-3" aria-hidden />
          </Link>
        ))}
        {e.runId && (
          <a href={`/api/runs/${e.runId}/passport`} className="inline-flex h-7 items-center gap-1 rounded-md border px-2 hover:bg-muted">
            Passport JSON
          </a>
        )}
      </nav>
    </InspectorShell>
  );
}
