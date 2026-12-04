"use client";

import "@xyflow/react/dist/base.css";
import { SearchTrigger } from "@/components/shell/search-trigger";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Background, Controls, MiniMap, ReactFlow, ReactFlowProvider, useNodesInitialized, useReactFlow, type NodeMouseHandler } from "@xyflow/react";
import { ArrowUpRight, Expand, Minimize, X } from "lucide-react";
import { getStudioAction } from "@/app/actions/studio";
import type { StudioData } from "@/server/services/studio";
import { PassportStatusPill, RunStatus } from "@/components/app/run-status";
import { formatDateTime } from "@/lib/format";
import { buildGraph, buildLifecycleGraph, type AnyNode, type LifecyclePart } from "@/components/intent/graph-model";
import { nodeTypes } from "@/components/intent/cap-node";
import { NodeInspector } from "./node-inspector";
import { cn } from "@/lib/utils";

export function StudioCanvas(props: { initial: StudioData; recent: { id: string; text: string; status: string }[] }) {
  return (
    <ReactFlowProvider>
      <Studio {...props} />
    </ReactFlowProvider>
  );
}

function Studio({ initial, recent }: { initial: StudioData; recent: { id: string; text: string; status: string }[] }) {
  const [data, setData] = useState(initial);
  const [selected, setSelected] = useState<string | null>(null);
  // A continuation run (Finance completing an Analyst handoff) opens on the whole objective by default.
  const [view, setView] = useState<"run" | "objective">(initial.continuation ? "objective" : "run");
  const objectiveView = view === "objective" && !!data.lifecycle;
  const [full, setFull] = useState(false);
  const shell = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const flow = useReactFlow();
  const measured = useNodesInitialized();

  // Live: refresh from persisted state while the run executes. Nothing here is simulated.
  useEffect(() => {
    if (!data.runId || data.runStatus !== "running") return;
    const t = setInterval(async () => {
      const r = await getStudioAction(data.runId!);
      if ("ok" in r && r.ok) setData(r.ok);
    }, 900);
    return () => clearInterval(t);
  }, [data.runId, data.runStatus]);

  useEffect(() => {
    const onChange = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const runOf = (d: StudioData) => (d.mode === "run" ? { steps: d.steps.map((s) => ({ capability: s.capability, status: s.status, output: s.output, durationMs: s.durationMs, verified: s.verification?.passed ?? null })) } : null);
  const parts = useMemo(() => {
    if (!data.lifecycle) return [];
    const all = [data, ...data.linked];
    return data.lifecycle.runs
      .map((r) => all.find((d) => d.runId === r.id))
      .filter((d): d is StudioData => !!d)
      .map((d) => {
        const r = data.lifecycle!.runs.find((x) => x.id === d.runId)!;
        const label = `${r.part === "finance" ? "Finance run" : r.part === "investigation" ? "Investigation" : "Run"} · ${r.actor}${d.runId === data.runId ? " · this run" : ""}`;
        return { data: d, part: { key: d.runId!, label, plan: d.plan, run: runOf(d) } satisfies LifecyclePart };
      });
  }, [data]);
  const graph = useMemo(() => {
    if (objectiveView) {
      const a = data.lifecycle!.approval;
      const ev = a
        ? {
            title: a.kind === "retry_handoff" ? "Handoff approval" : "Approval",
            lines: [a.decision === "pending" ? "waiting for a decision" : `${a.decision}${a.by ? ` by ${a.by}` : ""}`, a.at ? formatDateTime(a.at) : ""].filter(Boolean),
            tone: (a.decision === "approved" ? "done" : a.decision === "pending" ? "waiting" : "rejected") as "done" | "waiting" | "rejected",
          }
        : null;
      return buildLifecycleGraph(parts.map((p) => p.part), ev, selected);
    }
    return buildGraph(data.plan, runOf(data), { selected });
  }, [data, selected, objectiveView, parts]);
  // In the objective view a node id is "<runId>|<capability>"; the inspector reads that run's data.
  const sel = selected?.includes("|") ? { data: parts.find((p) => p.part.key === selected.split("|")[0])?.data ?? data, cap: selected.split("|")[1] } : selected ? { data, cap: selected } : null;

  useEffect(() => {
    // Fit only once React Flow has measured every node; otherwise it fits a partial graph.
    if (!measured) return;
    const t = setTimeout(() => flow.fitView({ padding: "48px", duration: 200 }), 30);
    return () => clearTimeout(t);
  }, [selected, flow, view, measured, graph.nodes.length]);

  const onNode: NodeMouseHandler<AnyNode> = useCallback((_, n) => {
    if (n.type !== "cap") return;
    setSelected((s) => (s === n.id ? null : n.id));
  }, []);
  const toggleFull = async () => {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await shell.current?.requestFullscreen().catch(() => {});
  };

  const done = data.steps.filter((s) => s.status === "succeeded").length;
  const verified = data.steps.filter((s) => s.status === "succeeded" && s.verification?.passed).length;

  return (
    <div ref={shell} className={cn("-mx-4 -mb-8 -mt-2 flex flex-col bg-background md:-mx-7 md:mt-0", full ? "h-screen" : "h-[calc(100vh-56px)] md:h-[calc(100vh-24px-46px)]")}>
      <header className="flex min-h-[52px] flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 pb-2.5 md:pl-7 md:pr-[110px] md:pt-0">
        <div className="min-w-0 flex-1 basis-[min(100%,16rem)]">
          <h1 className="truncate text-[15px] font-semibold" title={data.objective}>
            {data.objective}
          </h1>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
            <span className="font-mono">{data.runId ?? data.planId}</span>
            {data.runStatus ? <RunStatus status={data.runStatus} /> : <span className="rounded-full bg-muted px-2 py-0.5">Plan · not executed</span>}
            <span>{data.plan.steps.length} actions</span>
            <span>cost {data.plan.cost}</span>
            {data.continuation ? <span>continues an approved plan (no new search)</span> : <span>{data.plan.expanded} states explored</span>}
            {data.lifecycle && <PassportStatusPill status={data.lifecycle.status} />}
            {data.mode === "run" && (
              <span>
                {done}/{data.steps.length} completed · {verified} verified
              </span>
            )}
            <span>by {data.owner.name}</span>
          </p>
        </div>
        {data.lifecycle && (
          <div role="tablist" aria-label="Graph scope" className="flex gap-1 rounded-lg border bg-card p-0.5 text-xs">
            {(["run", "objective"] as const).map((v) => (
              <button
                key={v}
                role="tab"
                type="button"
                aria-selected={view === v}
                onClick={() => {
                  setSelected(null);
                  setView(v);
                }}
                className={cn("rounded-md px-2.5 py-1", view === v ? "bg-brand-soft font-medium" : "text-muted-foreground hover:bg-muted")}
              >
                {v === "run" ? "This run" : "Whole objective"}
              </button>
            ))}
          </div>
        )}
        <label className="sr-only" htmlFor="studio-run">
          Open another execution
        </label>
        <select
          id="studio-run"
          value={data.runId ?? ""}
          onChange={(e) => e.target.value && router.push(`/studio?run=${e.target.value}`)}
          className="h-8 max-w-44 rounded-md border bg-background px-2 text-xs"
        >
          {!data.runId && <option value="">Current plan</option>}
          {recent.map((r) => (
            <option key={r.id} value={r.id}>
              {r.text.slice(0, 60)}
            </option>
          ))}
        </select>
        <nav className="flex flex-wrap items-center gap-1.5 text-xs">
          <Link href={`/intentlens?plan=${data.planId}`} className="inline-flex h-8 items-center gap-1 rounded-md border px-2.5 hover:bg-muted">
            IntentLens <ArrowUpRight className="size-3" />
          </Link>
          {data.runId && (
            <Link href={`/executions/${data.runId}`} className="inline-flex h-8 items-center gap-1 rounded-md border px-2.5 hover:bg-muted">
              Execution & passport <ArrowUpRight className="size-3" />
            </Link>
          )}
          <Link href={`/workspace?q=${encodeURIComponent(data.objective)}`} className="inline-flex h-8 items-center gap-1 rounded-md bg-primary px-2.5 font-medium text-primary-foreground hover:bg-primary/85">
            {data.mode === "plan" ? "Review & run" : "Plan again"}
          </Link>
        </nav>
        <SearchTrigger className="ml-auto hidden md:flex" />
      </header>

      <div className="flex min-h-0 flex-1">
        <div className="relative min-w-0 flex-1">
          <ReactFlow
            nodes={graph.nodes}
            edges={graph.edges}
            nodeTypes={nodeTypes}
            onNodeClick={onNode}
            onPaneClick={() => setSelected(null)}
            fitView
            fitViewOptions={{ padding: "48px" }}
            nodesConnectable={false}
            nodesDraggable={false}
            minZoom={0.3}
            maxZoom={1.6}
          >
            <Background gap={20} size={1.2} color="var(--canvas-dot)" />
            <MiniMap pannable zoomable className="!rounded-lg !border !border-border !bg-card" maskColor="color-mix(in oklch, var(--background) 70%, transparent)" nodeColor="var(--muted-foreground)" />
            <Controls showInteractive={false} className="!rounded-lg !border !border-border !bg-card !shadow-none [&>button]:!border-border [&>button]:!bg-card [&>button]:!fill-foreground" />
          </ReactFlow>
          <button
            type="button"
            onClick={toggleFull}
            aria-label={full ? "Exit full screen" : "Full screen canvas"}
            className="absolute right-3 top-3 grid size-8 place-items-center rounded-md border bg-card hover:bg-muted"
          >
            {full ? <Minimize className="size-4" /> : <Expand className="size-4" />}
          </button>
          {data.continuation && view === "run" && (
            <div className="absolute left-1/2 top-3 z-10 max-w-lg -translate-x-1/2 rounded-lg border border-info/40 bg-info-soft px-3 py-2 text-xs">
              Continuation of an approved plan: no new search was needed. This run executes the retries Finance approved and reconciles them.{" "}
              <button type="button" onClick={() => setView("objective")} className="font-medium text-brand-ink hover:underline">
                See the whole objective
              </button>
            </div>
          )}
          <div className="pointer-events-none absolute bottom-3 right-[220px] z-10 max-w-sm rounded-lg border bg-card/95 px-3 py-2 text-[11px] text-muted-foreground backdrop-blur">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span><span className="mr-1 inline-block size-2 rounded-full bg-muted-foreground/50 align-middle" />planned</span>
              <span><span className="mr-1 inline-block size-2 rounded-full bg-info align-middle" />running</span>
              <span><span className="mr-1 inline-block size-2 rounded-full bg-warning align-middle" />awaiting</span>
              <span><span className="mr-1 inline-block size-2 rounded-full bg-success align-middle" />verified</span>
              <span><span className="mr-1 inline-block size-2 rounded-full bg-destructive align-middle" />failed</span>
            </p>
            <p className="mt-0.5">Click a node to inspect it.</p>
          </div>
          {data.plan.unmet.length > 0 && (
            <div className="absolute bottom-3 left-1/2 max-w-lg -translate-x-1/2 rounded-lg border border-warning/50 bg-warning-soft px-3 py-2 text-xs">
              {data.plan.unmet.map((u) => (
                <p key={u.label}>
                  <span className="font-medium">{u.label}</span> isn&apos;t possible: {u.reason}
                </p>
              ))}
            </div>
          )}
        </div>
        {selected && (
          <aside className="w-[340px] shrink-0 overflow-y-auto border-l bg-card" aria-label="Node inspector">
            <div className="flex items-center justify-between border-b px-4 py-2.5">
              <span className="text-xs font-medium text-muted-foreground">Inspector</span>
              <button type="button" onClick={() => setSelected(null)} aria-label="Close inspector" className="grid size-6 place-items-center rounded-md hover:bg-muted">
                <X className="size-3.5" />
              </button>
            </div>
            {sel && <NodeInspector key={selected} capability={sel.cap} data={sel.data} />}
          </aside>
        )}
      </div>
    </div>
  );
}
