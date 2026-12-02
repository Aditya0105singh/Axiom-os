import Link from "next/link";
import { History as HistoryIcon } from "lucide-react";
import type { Metadata } from "next";
import { requirePermission } from "@/server/auth/current-user";
import { listRuns } from "@/server/services/runs";
import { schema } from "@/server/db";
import { PageHeader } from "@/components/app/page-header";
import { PassportStatusPill, RunStatus } from "@/components/app/run-status";
import { getLifecycle } from "@/server/services/lifecycle";
import { EmptyState, FilterTabs, Pagination, SearchBox } from "@/components/app/url-controls";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateTime } from "@/lib/format";
import { oneOf, pageParam, readParams, type RawSearchParams } from "@/lib/search-params";

export const metadata: Metadata = { title: "Executions" };

const STATUS_TABS = ["succeeded", "awaiting_approval", "running", "failed", "stale", "rejected"] as const;

export default async function ExecutionsPage({ searchParams }: { searchParams: RawSearchParams }) {
  const user = await requirePermission("audit.read");
  const p = await readParams(searchParams);
  const status = oneOf(p.status, schema.RUN_STATUSES);
  const mine = p.mine === "1";
  const q = p.q?.slice(0, 80) || undefined;
  const { rows, total, page, pageSize } = await listRuns({ status, q, userId: mine ? user.id : undefined }, { page: pageParam(p.page) });
  const clean = { status, mine: mine ? "1" : undefined, q };
  // Run status and objective status differ when a run hands work on (Analyst → Finance) or waits for approval.
  const lives = new Map(await Promise.all(rows.map(async (r) => [r.id, await getLifecycle(r.id)] as const)));

  return (
    <div className="w-full">
      <PageHeader title="Executions" description="Every workflow run: who asked, what was planned, what happened and what was verified." actions={<SearchBox base="/executions" params={clean} placeholder="Search objectives…" />} />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <FilterTabs
          label="Status"
          base="/executions"
          params={clean}
          name="status"
          options={[{ label: "All" }, ...STATUS_TABS.map((s) => ({ value: s, label: s === "awaiting_approval" ? "Awaiting approval" : s[0].toUpperCase() + s.slice(1) }))]}
        />
        <FilterTabs label="Requested by" base="/executions" params={clean} name="mine" options={[{ label: "Everyone" }, { value: "1", label: "Me" }]} />
      </div>
      {rows.length === 0 ? (
        <EmptyState icon={HistoryIcon} title="No executions yet" description="Run an objective from the Intent workspace and it will appear here with its full trace." />
      ) : (
        <div className="overflow-hidden rounded-[20px] border bg-background">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Objective</TableHead>
                <TableHead>Run</TableHead>
                <TableHead>Objective status</TableHead>
                <TableHead>Requested by</TableHead>
                <TableHead className="text-right">Steps</TableHead>
                <TableHead className="text-right">Verified</TableHead>
                <TableHead className="text-right">Duration</TableHead>
                <TableHead className="pr-4 text-right">Started</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="max-w-md pl-4">
                    <Link href={`/executions/${r.id}`} className="block truncate font-medium hover:underline">
                      {r.text}
                    </Link>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {r.id}
                      {lives.get(r.id)?.rootRunId && lives.get(r.id)!.rootRunId !== r.id && (
                        <>
                          {" · continues "}
                          <Link href={`/executions/${lives.get(r.id)!.rootRunId}`} className="hover:underline">
                            {lives.get(r.id)!.rootRunId}
                          </Link>
                        </>
                      )}
                    </span>
                  </TableCell>
                  <TableCell>
                    <RunStatus status={r.status} />
                  </TableCell>
                  <TableCell>{lives.get(r.id) ? <PassportStatusPill status={lives.get(r.id)!.status} /> : "—"}</TableCell>
                  <TableCell className="text-sm">
                    {r.userName}
                    <span className="block text-[11px] text-muted-foreground">{r.userTitle}</span>
                  </TableCell>
                  <TableCell className="text-right tabular">{r.steps ?? "—"}</TableCell>
                  <TableCell className="text-right tabular">{r.verified ?? "—"}</TableCell>
                  <TableCell className="text-right text-xs text-muted-foreground tabular">{r.status === "running" ? "running" : `${(r.durationMs / 1000).toFixed(1)} s`}</TableCell>
                  <TableCell className="pr-4 text-right text-xs text-muted-foreground">{formatDateTime(r.createdAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <div className="border-t px-3 pb-3">
            <Pagination base="/executions" params={clean} page={page} pageSize={pageSize} total={total} />
          </div>
        </div>
      )}
    </div>
  );
}
