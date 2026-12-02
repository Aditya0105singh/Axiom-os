"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { Download, ShieldCheck, Loader2 } from "lucide-react";
import type { RunView, SubmitResult } from "@/engine/pipeline";

const PlanGraph = dynamic(() => import("@/components/intent/plan-graph").then((m) => m.PlanGraph), {
  ssr: false,
  loading: () => <div className="h-64 animate-pulse bg-muted/40" />,
});

export function RunGraph({ plan, run }: { plan: Pick<NonNullable<SubmitResult["plan"]>, "steps" | "alternatives" | "pruned">; run: Pick<RunView, "steps"> | { steps: { capability: string; status: string; output: unknown }[] } }) {
  return <PlanGraph plan={plan as NonNullable<SubmitResult["plan"]>} run={run as RunView} />;
}

/** Download the passport and re-verify its digest on the server (also works on an edited file). */
export function PassportActions({ runId }: { runId: string }) {
  const [state, setState] = useState<"idle" | "checking" | "valid" | "invalid">("idle");
  return (
    <span className="flex items-center gap-2">
      <a href={`/api/runs/${runId}/passport`} className="inline-flex h-7 items-center gap-1 rounded-md border px-2 hover:bg-muted">
        <Download className="size-3.5" /> JSON
      </a>
      <button
        type="button"
        onClick={async () => {
          setState("checking");
          const p = await (await fetch(`/api/runs/${runId}/passport`)).text();
          const r = (await (await fetch("/api/passport/verify", { method: "POST", body: p })).json()) as { valid: boolean; digestMatches?: boolean; signatureValid?: boolean };
          setState(r.valid ? "valid" : "invalid");
        }}
        className="inline-flex h-7 items-center gap-1 rounded-md border px-2 hover:bg-muted"
      >
        {state === "checking" ? <Loader2 className="size-3.5 animate-spin" /> : <ShieldCheck className="size-3.5" />}
        {state === "valid" ? "Digest and signature valid" : state === "invalid" ? "Verification failed" : "Verify receipt"}
      </button>
    </span>
  );
}
