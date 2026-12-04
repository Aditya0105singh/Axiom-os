"use client";

import "@xyflow/react/dist/base.css";
import { useMemo } from "react";
import { Background, ReactFlow } from "@xyflow/react";
import type { RunView, SubmitResult } from "@/engine/pipeline";
import { buildGraph } from "./graph-model";
import { nodeTypes } from "./cap-node";

type Plan = NonNullable<SubmitResult["plan"]>;

/** Compact, read-only dependency graph for the plan panel and execution detail. Intent Studio is the full canvas. */
export function PlanGraph({ plan, run }: { plan: Plan; run: RunView | null }) {
  const g = useMemo(() => buildGraph(plan, run ? { steps: run.steps.map((s) => ({ capability: s.capability, status: s.status, output: s.output, durationMs: s.durationMs, verified: s.verification?.passed ?? null })) } : null), [plan, run]);
  return (
    <div style={{ height: Math.min(520, 80 + g.rows * 104) }} className="w-full">
      <ReactFlow
        nodes={g.nodes}
        edges={g.edges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.25 }}
        // Fit again once the nodes are measured: the first fit can run before their real width is known, leaving them flush with the card edges.
        onInit={(flow) => setTimeout(() => flow.fitView({ padding: 0.25 }), 60)}
        nodesConnectable={false}
        elementsSelectable={false}
        panOnScroll
        zoomOnScroll={false}
        minZoom={0.4}
        maxZoom={1.2}
      >
        <Background gap={18} size={1} color="var(--canvas-dot)" />
      </ReactFlow>
    </div>
  );
}
