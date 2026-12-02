"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { Download, FileUp, FlaskConical, ShieldCheck, Loader2 } from "lucide-react";
import type { RunView, SubmitResult } from "@/engine/pipeline";

const PlanGraph = dynamic(() => import("@/components/intent/plan-graph").then((m) => m.PlanGraph), {
  ssr: false,
  loading: () => <div className="h-64 animate-pulse bg-muted/40" />,
});

export function RunGraph({ plan, run }: { plan: Pick<NonNullable<SubmitResult["plan"]>, "steps" | "alternatives" | "pruned">; run: Pick<RunView, "steps"> | { steps: { capability: string; status: string; output: unknown }[] } }) {
  return <PlanGraph plan={plan as NonNullable<SubmitResult["plan"]>} run={run as RunView} />;
}

type Verdict = { valid: boolean; digestMatches?: boolean; signatureValid?: boolean; algorithm?: string | null; legacy?: boolean; error?: string };

/** Changes one amount in a copy of the receipt (client-side only), to show what verification does with an edit. */
function tamper(p: unknown): { copy: unknown; changed: string | null } {
  const copy = JSON.parse(JSON.stringify(p));
  let changed: string | null = null;
  const walk = (o: unknown, path: string): void => {
    if (changed || !o || typeof o !== "object") return;
    for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
      if (changed) return;
      if (k === "integrity") continue;
      if (typeof v === "number" && /amount|charged|eligible|declined/i.test(k)) {
        (o as Record<string, unknown>)[k] = v + 1;
        changed = `${path}${k}: ${v} → ${v + 1}`;
        return;
      }
      walk(v, `${path}${k}.`);
    }
  };
  walk(copy, "");
  if (!changed) {
    // No amount in this receipt (a read-only run): change its first number instead, e.g. a duration.
    const any = (o: unknown, path: string): void => {
      if (changed || !o || typeof o !== "object") return;
      for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
        if (changed || k === "integrity") continue;
        if (typeof v === "number") {
          (o as Record<string, unknown>)[k] = v + 1;
          changed = `${path}${k}: ${v} → ${v + 1}`;
          return;
        }
        any(v, `${path}${k}.`);
      }
    };
    any(copy, "");
  }
  return { copy, changed };
}

const verify = async (body: string): Promise<Verdict> => (await fetch("/api/passport/verify", { method: "POST", body })).json();

function describe(v: Verdict) {
  if (v.error) return v.error;
  if (v.valid) return `Digest and ${v.legacy ? "legacy HMAC" : "Ed25519"} signature valid`;
  if (!v.digestMatches) return "Contents changed: digest and signature do not match";
  return "Signature does not match";
}

/** Download the passport, verify it, verify any receipt file, or watch a tampered copy fail. */
export function PassportActions({ runId }: { runId: string }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const run = async (f: () => Promise<{ ok: boolean; text: string }>) => {
    setBusy(true);
    try {
      setResult(await f());
    } catch {
      setResult({ ok: false, text: "Could not verify" });
    } finally {
      setBusy(false);
    }
  };
  const btn = "inline-flex h-7 items-center gap-1 rounded-md border px-2 hover:bg-muted disabled:opacity-50";
  return (
    <span className="flex flex-wrap items-center gap-2">
      <a href={`/api/runs/${runId}/passport`} className={btn}>
        <Download className="size-3.5" aria-hidden /> JSON
      </a>
      <button
        type="button"
        disabled={busy}
        className={btn}
        onClick={() =>
          run(async () => {
            const v = await verify(await (await fetch(`/api/runs/${runId}/passport`)).text());
            return { ok: v.valid, text: describe(v) };
          })
        }
      >
        {busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <ShieldCheck className="size-3.5" aria-hidden />} Verify receipt
      </button>
      <label className={`${btn} cursor-pointer`}>
        <FileUp className="size-3.5" aria-hidden /> Verify a receipt file
        <input
          type="file"
          accept="application/json,.json"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) run(async () => {
              const v = await verify(await f.text());
              return { ok: v.valid, text: `${f.name}: ${describe(v)}` };
            });
          }}
        />
      </label>
      <button
        type="button"
        disabled={busy}
        className={btn}
        onClick={() =>
          run(async () => {
            const original = await (await fetch(`/api/runs/${runId}/passport`)).json();
            const { copy, changed } = tamper(original);
            if (!changed) return { ok: false, text: "No amount to change in this receipt" };
            const v = await verify(JSON.stringify(copy));
            return { ok: v.valid, text: `Tampered copy (${changed}): ${describe(v)}` };
          })
        }
      >
        <FlaskConical className="size-3.5" aria-hidden /> Try a tampered copy
      </button>
      {result && (
        <span role="status" className={result.ok ? "font-medium text-success" : "font-medium text-destructive"}>
          {result.ok ? "✓" : "✗"} {result.text}
        </span>
      )}
    </span>
  );
}
