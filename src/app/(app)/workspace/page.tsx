import type { Metadata } from "next";
import { requireUser } from "@/server/auth/current-user";
import { can, ROLE_LABEL } from "@/server/auth/permissions";
import { IntentWorkspace } from "@/components/intent/workspace";
import { contextFromRoute } from "@/components/intent/context-from-route";
import { readParams, type RawSearchParams } from "@/lib/search-params";

export const metadata: Metadata = { title: "Intent workspace" };

export default async function WorkspacePage({ searchParams }: { searchParams: RawSearchParams }) {
  const user = await requireUser();
  const p = await readParams(searchParams);
  return (
    <IntentWorkspace
      key={`${user.id}:${p.q ?? ""}:${p.sel ?? ""}`}
      initialText={p.q?.slice(0, 400) ?? ""}
      context={contextFromRoute(p.from, p.sel)}
      role={ROLE_LABEL[user.role]}
      canApprove={can(user.role, "payments.retry")}
      autoGo={p.go === "1"}
    />
  );
}
