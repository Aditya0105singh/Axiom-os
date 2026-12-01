import Link from "next/link";
import { ListTodo as ListTodoIcon } from "lucide-react";
import type { Metadata } from "next";
import { requireUser } from "@/server/auth/current-user";
import { ROLE_LABEL, type Role } from "@/server/auth/permissions";
import { listTasks } from "@/server/services/tasks";
import { PageHeader } from "@/components/app/page-header";
import { Pill } from "@/components/app/status-badge";
import { EmptyState, FilterTabs, Pagination } from "@/components/app/url-controls";
import { formatRelative } from "@/lib/format";
import { pageParam, readParams, type RawSearchParams } from "@/lib/search-params";
import { ResolveTask } from "./resolve-task";

export const metadata: Metadata = { title: "Tasks" };

export default async function TasksPage({ searchParams }: { searchParams: RawSearchParams }) {
  const user = await requireUser();
  const p = await readParams(searchParams);
  const status = p.status === "resolved" ? "resolved" : p.status === "all" ? undefined : "open";
  const mine = p.mine !== "0";
  const { rows, total, page, pageSize, counts } = await listTasks(user, { status, mine }, { page: pageParam(p.page) });
  const clean = { status: p.status === "resolved" || p.status === "all" ? p.status : undefined, mine: mine ? undefined : "0" };

  return (
    <div className="w-full">
      <PageHeader
        title="Tasks"
        description={`Follow-ups created by AXIOM workflows: payments that can't be retried, declines after retry, Finance handoffs. Showing ${mine ? `tasks for ${ROLE_LABEL[user.role]}` : "every role"}.`}
      />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <FilterTabs
          label="Status"
          base="/tasks"
          params={clean}
          name="status"
          options={[
            { label: "Open", count: counts.open ?? 0 },
            { value: "resolved", label: "Resolved", count: counts.resolved ?? 0 },
            { value: "all", label: "All" },
          ]}
        />
        <FilterTabs label="Assigned" base="/tasks" params={clean} name="mine" options={[{ label: "My role" }, { value: "0", label: "Every role" }]} />
      </div>
      {rows.length === 0 ? (
        <EmptyState
          icon={ListTodoIcon}
          title={status === "open" ? "No open tasks" : "No tasks"}
          description="Run “Find why payments failed in the last 24 hours, retry eligible ones and escalate the rest” and AXIOM will create review tasks here."
        />
      ) : (
        <div className="overflow-hidden rounded-[20px] border bg-background">
          <ul className="divide-y">
            {rows.map((t) => (
              <li key={t.id} className="flex flex-wrap items-start gap-3 px-4 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{t.title}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {t.kind.replace("_", " ")} · for {ROLE_LABEL[t.assigneeRole as Role] ?? t.assigneeRole} · by {t.creator} · {formatRelative(t.createdAt)}
                    {t.orderNumber && (
                      <>
                        {" · "}
                        <Link href={`/orders/${t.orderNumber}`} className="text-primary hover:underline">
                          order #{t.orderNumber}
                        </Link>
                      </>
                    )}
                    {t.workflowRunId && (
                      <>
                        {" · "}
                        <Link href={`/executions/${t.workflowRunId}`} className="text-primary hover:underline">
                          execution
                        </Link>
                      </>
                    )}
                  </p>
                  {t.status === "resolved" && (
                    <p className="mt-1 text-xs">
                      Resolved {t.resolvedAt ? formatRelative(t.resolvedAt) : ""}
                      {t.resolutionNote ? ` · “${t.resolutionNote}”` : ""}
                    </p>
                  )}
                </div>
                {t.status === "open" ? <ResolveTask taskId={t.id} canResolve={t.canResolve} reason={t.cannotReason} /> : <Pill tone="success">Resolved</Pill>}
              </li>
            ))}
          </ul>
          <div className="border-t px-3 pb-3">
            <Pagination base="/tasks" params={clean} page={page} pageSize={pageSize} total={total} />
          </div>
        </div>
      )}
    </div>
  );
}
