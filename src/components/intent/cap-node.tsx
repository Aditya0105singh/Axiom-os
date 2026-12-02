"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import { BadgeCheck, Ban, Calculator, Database, FileOutput, Hand, Minus, PencilLine, Plus, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CapNode, EventNode, LaneNode, NodeState } from "./graph-model";

const KIND_ICON = { read: Database, compute: Calculator, validate: ShieldCheck, write: PencilLine, verify: BadgeCheck, approval: Hand, generate: FileOutput } as const;

/** Colour follows real state only. Every state also has a text label (never colour alone). */
const STATE: Record<NodeState, { label: string; dot: string; box: string }> = {
  planned: { label: "planned", dot: "bg-muted-foreground/50", box: "border-border" },
  running: { label: "running", dot: "bg-info animate-pulse", box: "border-info ring-2 ring-info/20" },
  awaiting: { label: "awaiting approval", dot: "bg-warning", box: "border-warning ring-2 ring-warning/15 bg-warning-soft/40" },
  verified: { label: "verified", dot: "bg-success", box: "border-success/60 bg-success-soft/40" },
  unverified: { label: "done · not verified", dot: "bg-muted-foreground", box: "border-border" },
  failed: { label: "failed", dot: "bg-destructive", box: "border-destructive/70 bg-danger-soft/50" },
  blocked: { label: "blocked by policy", dot: "bg-destructive", box: "border-destructive/70 bg-danger-soft/50" },
  skipped: { label: "skipped", dot: "bg-muted-foreground/40", box: "border-border opacity-70" },
};

/** A registered capability: 240 × 76, icon by kind, full title, cost and permission, status dot + label. */
export function CapabilityNode({ data, selected }: NodeProps<CapNode>) {
  const { cap, role, state = "planned", detail, order } = data;
  const Kind = KIND_ICON[cap.kind] ?? Database;
  const rejected = role === "pruned" || role === "alternative";
  const st = STATE[state];
  return (
    <div
      className={cn(
        "flex h-[76px] w-[240px] flex-col justify-between rounded-[10px] border bg-card px-2.5 py-2 text-left",
        rejected ? "border-dashed border-muted-foreground/40 bg-transparent text-muted-foreground" : st.box,
        role === "added" && "border-success/70 bg-success-soft/40",
        role === "removed" && "border-dashed border-destructive/60 opacity-75",
        (selected || data.selected) && "outline outline-2 outline-offset-2 outline-brand-ink",
      )}
    >
      <Handle type="target" position={Position.Left} className="!size-1.5 !border-0 !bg-muted-foreground/50" />
      <div className="flex items-start gap-1.5">
        <span className={cn("mt-px grid size-5 shrink-0 place-items-center rounded", rejected ? "bg-transparent" : "bg-surface-row")}>
          {rejected ? <Ban className="size-3" aria-hidden /> : <Kind className="size-3 text-muted-foreground" aria-hidden />}
        </span>
        <span className={cn("line-clamp-2 min-w-0 flex-1 text-[12px] font-medium leading-tight", rejected && "line-through decoration-muted-foreground/60")}>{cap.title}</span>
        {role === "added" && <Plus className="size-3.5 shrink-0 text-success" aria-label="added in scenario" />}
        {role === "removed" && <Minus className="size-3.5 shrink-0 text-destructive" aria-label="removed in scenario" />}
        {order != null && <span className="font-mono text-[10px] text-muted-foreground">{order}</span>}
      </div>
      {rejected ? (
        <p className="truncate text-[10.5px]" title={detail}>
          {role === "pruned" ? "rejected" : "alternative"}: {detail}
        </p>
      ) : (
        <div className="flex items-center gap-1.5 text-[10.5px] text-muted-foreground">
          <span className="truncate font-mono">
            cost {cap.cost}
            {cap.permission ? ` · ${cap.permission}` : ""}
          </span>
          <span className="ml-auto flex shrink-0 items-center gap-1">
            <span className={cn("size-2 rounded-full", st.dot)} aria-hidden />
            <span className={cn(state === "verified" && "text-success", state === "awaiting" && "text-warning", (state === "failed" || state === "blocked") && "text-destructive", state === "running" && "text-info")}>{st.label}</span>
          </span>
        </div>
      )}
      <Handle type="source" position={Position.Right} className="!size-1.5 !border-0 !bg-muted-foreground/50" />
    </div>
  );
}

/** The approval that links two runs of one objective: who decided and when (real rows only). */
export function ApprovalEventNode({ data, selected }: NodeProps<EventNode>) {
  const tone = data.tone === "done" ? "border-success/60 bg-success-soft/40" : data.tone === "rejected" ? "border-destructive/60 bg-danger-soft/40" : "border-warning bg-warning-soft/50";
  return (
    <div className={cn("flex h-[76px] w-[240px] flex-col justify-center rounded-[10px] border px-2.5 py-2", tone, selected && "outline outline-2 outline-offset-2 outline-brand-ink")}>
      <Handle type="target" position={Position.Left} className="!size-1.5 !border-0 !bg-muted-foreground/50" />
      <p className="flex items-center gap-1.5 text-[12px] font-medium">
        <Hand className="size-3.5" aria-hidden /> {data.title}
      </p>
      {data.lines.map((l) => (
        <p key={l} className="truncate text-[10.5px] text-muted-foreground">
          {l}
        </p>
      ))}
      <Handle type="source" position={Position.Right} className="!size-1.5 !border-0 !bg-muted-foreground/50" />
    </div>
  );
}

export function LaneLabel({ data }: NodeProps<LaneNode>) {
  return <p className="pointer-events-none whitespace-nowrap text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{data.label}</p>;
}

export const nodeTypes = { cap: CapabilityNode, event: ApprovalEventNode, lane: LaneLabel };
