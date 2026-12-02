"use client";

import "@xyflow/react/dist/base.css";
import { SearchTrigger } from "@/components/shell/search-trigger";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Background, Controls, MiniMap, ReactFlow, ReactFlowProvider, useReactFlow, type NodeMouseHandler } from "@xyflow/react";
import { ArrowUpRight, Expand, Minimize, X } from "lucide-react";
import { getStudioAction } from "@/app/actions/studio";
import type { StudioData } from "@/server/services/studio";
import { RunStatus } from "@/components/app/run-status";
import { buildGraph, type CapNode } from "@/components/intent/graph-model";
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
  const [full, setFull] = useState(false);
  const shell = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const flow = useReactFlow();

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

  const graph = useMemo(
    () => buildGraph(data.plan, data.mode === "run" ? { steps: data.steps.map((s) => ({ capability: s.capability, status: s.status, output: s.output, durationMs: s.durationMs })) } : null, { selected }),
    [data, selected],
  );

  useEffect(() => {
    const t = setTimeout(() => flow.fitView({ padding: 0.18, duration: 250 }), 60);
    return () => clearTimeout(t);
  }, [selected, flow]);

  const onNode: NodeMouseHandler<CapNode> = useCallback((_, n) => setSelected((s) => (s === n.id ? null : n.id)), []);
  const toggleFull = async () => {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await shell.current?.requestFullscreen().catch(() => {});
  };

  const done = data.steps.filter((s) => s.status === "succeeded").length;
  const verified = data.steps.filter((s) => s.verification?.passed).length;

  return (
    <div ref={shell} className={cn("-mx-4 -mb-8 -mt-2 flex flex-col bg-background md:-mx-7 md:mt-0", full ? "h-screen" : "h-[calc(100vh-56px)] md:h-[calc(100vh-24px-46px)]")}>
      <header className="flex min-h-[52px] flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 pb-2.5 md:pl-7 md:pr-[110px] md:pt-0">
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[15px] font-semibold" title={data.objective}>
            {data.objective}
          </h1>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
            <span className="font-mono">{data.runId ?? data.planId}</span>
            {data.runStatus ? <RunStatus status={data.runStatus} /> : <span className="rounded-full bg-muted px-2 py-0.5">Plan · not executed</span>}
            <span>{data.plan.steps.length} actions</span>
            <span>cost {data.plan.cost}</span>
            <span>{data.plan.expanded} states explored</span>
            {data.mode === "run" && (
              <span>
                {done}/{data.steps.length} completed · {verified} verified
              </span>
            )}
            <span>by {data.owner.name}</span>
          </p>
        </div>
        <label className="sr-only" htmlFor="studio-run">
          Open another execution
        </label>
        <select
          id="studio-run"
          value={data.runId ?? ""}
          onChange={(e) => e.target.value && router.push(`/studio?run=${e.target.value}`)}
          className="h-8 max-w-56 rounded-md border bg-background px-2 text-xs"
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
            fitViewOptions={{ padding: 0.18 }}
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
          <div className="pointer-events-none absolute left-3 top-3 max-w-xs rounded-lg border bg-card/90 px-3 py-2 text-[11px] text-muted-foreground backdrop-blur">
            <p className="font-medium text-foreground">{data.summary ?? data.goal}</p>
            <p className="mt-1">
              <span className="mr-2 inline-block h-0.5 w-4 bg-primary align-middle" /> chosen path
              <span className="mx-2 inline-block w-4 border-t border-dashed border-muted-foreground align-middle" /> alternative / dependency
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
            <NodeInspector capability={selected} data={data} />
          </aside>
        )}
      </div>
    </div>
  );
}
