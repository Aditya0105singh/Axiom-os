import Link from "next/link";
import { FileText as FileTextIcon } from "lucide-react";
import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import { FileText, Sparkles } from "lucide-react";
import { requirePermission } from "@/server/auth/current-user";
import { db, dbReady, schema } from "@/server/db";
import type { ReportData } from "@/server/services/reports";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/url-controls";
import { formatDateTime, formatINR } from "@/lib/format";

export const metadata: Metadata = { title: "Reports" };

const QUICK = [
  "Prepare last month's sales report with category performance and refunds, and export it",
  "Sales report for the last 7 days",
  "Prepare this month's revenue report and export it as a PDF",
];

export default async function ReportsPage() {
  await requirePermission("reports.read");
  await dbReady();
  const rows = await db
    .select({ r: schema.reports, by: schema.users.name })
    .from(schema.reports)
    .leftJoin(schema.users, eq(schema.users.id, schema.reports.userId))
    .orderBy(desc(schema.reports.createdAt))
    .limit(50);

  return (
    <div className="w-full">
      <PageHeader title="Reports" description="Reports produced by verified workflow runs. Each one links back to the execution that computed it." />
      <section className="mb-4 rounded-[20px] bg-card p-4">
        <p className="mb-2 flex items-center gap-1.5 text-sm font-medium">
          <Sparkles className="size-4 text-primary" /> Generate a report
        </p>
        <div className="flex flex-wrap gap-2">
          {QUICK.map((q) => (
            <Link key={q} href={`/workspace?q=${encodeURIComponent(q)}`} className="rounded-full border px-3 py-1.5 text-xs hover:border-primary/40 hover:bg-accent">
              {q}
            </Link>
          ))}
        </div>
      </section>
      {rows.length === 0 ? (
        <EmptyState icon={FileTextIcon} title="No reports yet" description="Pick one of the objectives above; AXIOM aggregates, verifies and saves the report here." />
      ) : (
        <ul className="divide-y rounded-[20px] bg-card">
          {rows.map(({ r, by }) => {
            const d = r.data as ReportData;
            return (
              <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                <FileText className="size-4 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <Link href={`/reports/${r.id}`} className="font-medium hover:underline">
                    {r.title}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    {formatINR(d.revenue)} · {d.orders.toLocaleString("en-IN")} orders · by {by ?? r.userId} · {formatDateTime(r.createdAt)}
                  </p>
                </div>
                <a href={`/api/reports/${r.id}/csv`} className="inline-flex h-7 items-center rounded-md border px-2 text-xs hover:bg-muted">
                  CSV
                </a>
                {r.workflowRunId && (
                  <Link href={`/executions/${r.workflowRunId}`} className="inline-flex h-7 items-center rounded-md border px-2 text-xs hover:bg-muted">
                    Evidence
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
