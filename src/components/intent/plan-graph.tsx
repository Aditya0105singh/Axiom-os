"use client";

import "@xyflow/react/dist/base.css";
import { useMemo } from "react";
import { Background, Handle, MarkerType, Position, ReactFlow, type Edge, type Node, type NodeProps } from "@xyflow/react";
import { BadgeCheck, CircleDashed, Hand, Loader2, Lock, Pause, X } from "lucide-react";
import { CAPABILITIES } from "@/engine/registry";
import type { CapabilityMeta } from "@/engine/types";
import type { RunView, SubmitResult } from "@/engine/pipeline";
import { cn } from "@/lib/utils";

type Plan = NonNullable<SubmitResult["plan"]>;
type Role = "chosen" | "alternative" | "pruned";
type CapNode = Node<{ cap: CapabilityMeta; role: Role; status?: string; detail?: string; order?: number }, "cap">;

const BY_ID = new Map(CAPABILITIES.map((c) => [c.id, c]));
const COL = 230;
const ROW = 84;

function CapabilityNode({ data }: NodeProps<CapNode>) {
  const { cap, role, status, detail, order } = data;
  const icon =
    status === "succeeded" ? <BadgeCheck className="size-3.5 text-success" /> :
    status === "running" ? <Loader2 className="size-3.5 animate-spin text-primary" /> :
    status === "failed" || status === "blocked" ? <X className="size-3.5 text-destructive" /> :
    status === "awaiting" ? <Pause className="size-3.5 text-info" /> :
    role === "pruned" ? <Lock className="size-3.5 text-destructive" /> :
    cap.approval ? <Hand className="size-3.5 text-info" /> :
    <CircleDashed className="size-3.5 text-muted-foreground" />;
  return (
    <div
      className={cn(
        "w-[200px] rounded-lg border bg-card px-2.5 py-2 text-left shadow-sm",
        role === "chosen" && "border-primary/40",
        role === "alternative" && "border-dashed opacity-75",
        role === "pruned" && "border-dashed border-destructive/40 bg-danger-soft/40 opacity-80",
        status === "succeeded" && "border-success/50",
        status === "awaiting" && "border-info/60 ring-2 ring-info/20",
      )}
      title={detail ?? cap.description}
    >
      <Handle type="target" position={Position.Left} className="!size-1.5 !border-0 !bg-border" />
      <div className="flex items-center gap-1.5">
        {icon}
        <span className="truncate text-xs font-medium">{cap.title}</span>
        {order != null && <span className="ml-auto font-mono text-[10px] text-muted-foreground">{order}</span>}
      </div>
      <p className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground">{cap.id}</p>
      {role !== "chosen" && <p className="mt-0.5 truncate text-[10px] text-muted-foreground">{role === "pruned" ? detail : "alternative path"}</p>}
      <Handle type="source" position={Position.Right} className="!size-1.5 !border-0 !bg-border" />
    </div>
  );
}

const nodeTypes = { cap: CapabilityNode };

/** Dependency graph of the chosen plan, the alternatives considered and what policy ruled out. */
export function PlanGraph({ plan, run }: { plan: Plan; run: RunView | null }) {
  const { nodes, edges, height } = useMemo(() => {
    const chosen = plan.steps.map((s) => s.capability);
    const alt = [...new Set(plan.alternatives.flatMap((a) => a.steps))].filter((id) => !chosen.includes(id));
    const pruned = plan.pruned.filter((p) => p.reason === "Not permitted").map((p) => p.capability).filter((id) => !chosen.includes(id) && !alt.includes(id));
    const all = [...chosen, ...alt, ...pruned].filter((id) => BY_ID.has(id));
    const runStatus = new Map(run?.steps.map((s) => [s.capability, s.status === "pending" && s.output ? "awaiting" : s.status]));

    // Column = longest chain of producers among the nodes shown.
    const producers = (f: string) => all.filter((id) => BY_ID.get(id)!.produces.includes(f as never));
    const depth = new Map<string, number>();
    const d = (id: string, seen = new Set<string>()): number => {
      if (depth.has(id)) return depth.get(id)!;
      if (seen.has(id)) return 0;
      seen.add(id);
      const reqs = BY_ID.get(id)!.requires;
      const v = reqs.length ? 1 + Math.max(0, ...reqs.flatMap((f) => producers(f).filter((p) => p !== id).map((p) => d(p, seen)))) : 0;
      depth.set(id, v);
      return v;
    };
    all.forEach((id) => d(id));

    const rows = new Map<number, number>();
    const nodes: CapNode[] = all.map((id) => {
      const role: Role = chosen.includes(id) ? "chosen" : alt.includes(id) ? "alternative" : "pruned";
      const col = depth.get(id)!;
      const row = rows.get(col) ?? 0;
      rows.set(col, row + 1);
      return {
        id,
        type: "cap",
        position: { x: col * COL, y: row * ROW },
        draggable: false,
        data: { cap: BY_ID.get(id)!, role, status: runStatus.get(id), detail: plan.pruned.find((p) => p.capability === id)?.detail, order: role === "chosen" ? chosen.indexOf(id) + 1 : undefined },
      };
    });

    const edges: Edge[] = [];
    for (const id of all) {
      for (const f of BY_ID.get(id)!.requires) {
        for (const p of producers(f)) {
          if (p === id) continue;
          const onPath = chosen.includes(p) && chosen.includes(id);
          edges.push({
            id: `${p}->${id}:${f}`,
            source: p,
            target: id,
            animated: onPath && runStatus.get(id) === "running",
            style: { stroke: onPath ? "var(--primary)" : "var(--border)", strokeWidth: onPath ? 1.6 : 1, strokeDasharray: onPath ? undefined : "4 4" },
            markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14, color: onPath ? "var(--primary)" : "var(--border)" },
          });
        }
      }
    }
    const maxRows = Math.max(1, ...rows.values());
    return { nodes, edges, height: Math.min(460, 60 + maxRows * ROW) };
  }, [plan, run]);

  return (
    <div style={{ height }} className="w-full">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.12 }}
        nodesConnectable={false}
        elementsSelectable={false}
        panOnScroll
        zoomOnScroll={false}
        minZoom={0.4}
        maxZoom={1.2}
      >
        <Background gap={18} size={1} color="var(--border)" />
      </ReactFlow>
    </div>
  );
}
