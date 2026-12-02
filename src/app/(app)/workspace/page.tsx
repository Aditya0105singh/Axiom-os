import type { Metadata } from "next";
import { requireUser } from "@/server/auth/current-user";
import { can, ROLE_LABEL } from "@/server/auth/permissions";
import { IntentWorkspace } from "@/components/intent/workspace";
import { contextFromRoute } from "@/components/intent/context-from-route";
import { readParams, type RawSearchParams } from "@/lib/search-params";
import { listRuns } from "@/server/services/runs";
import { previousFromRoute } from "@/server/services/nav-receipt";

export const metadata: Metadata = { title: "Intent workspace" };

export default async function WorkspacePage({ searchParams }: { searchParams: RawSearchParams }) {
  const user = await requireUser();
  const p = await readParams(searchParams);
  const recent = p.q ? [] : (await listRuns({ userId: user.id }, { pageSize: 6 })).rows.map((r) => ({ id: r.id, text: r.text, status: r.status, createdAt: r.createdAt.toISOString() }));
  const previous = await previousFromRoute(user.id, p.from);
  return (
    <IntentWorkspace
      key={`${user.id}:${p.q ?? ""}:${p.sel ?? ""}`}
      initialText={p.q?.slice(0, 400) ?? ""}
      context={{ ...contextFromRoute(p.from, p.sel), ...(previous && { previous }) }}
      role={ROLE_LABEL[user.role]}
      canApprove={can(user.role, "payments.retry")}
      autoGo={p.go === "1"}
      recent={recent}
    />
  );
}
