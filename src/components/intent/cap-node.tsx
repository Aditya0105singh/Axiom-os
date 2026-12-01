"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import { BadgeCheck, Calculator, CircleDashed, Database, FileOutput, Hand, Loader2, Lock, Minus, Pause, PencilLine, Plus, ShieldCheck, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CapNode } from "./graph-model";

const KIND_ICON = { read: Database, compute: Calculator, validate: ShieldCheck, write: PencilLine, verify: BadgeCheck, approval: Hand, generate: FileOutput } as const;

const STATUS: Record<string, { icon: React.ReactNode; label: string; cls: string }> = {
  succeeded: { icon: <BadgeCheck className="size-3.5 text-success" />, label: "completed", cls: "border-success/50" },
  running: { icon: <Loader2 className="size-3.5 animate-spin text-primary" />, label: "running", cls: "border-primary ring-2 ring-primary/20" },
  awaiting: { icon: <Pause className="size-3.5 text-warning" />, label: "awaiting approval", cls: "border-warning/60 ring-2 ring-warning/15" },
  failed: { icon: <X className="size-3.5 text-destructive" />, label: "failed", cls: "border-destructive/60" },
  blocked: { icon: <Lock className="size-3.5 text-destructive" />, label: "blocked", cls: "border-destructive/60" },
  skipped: { icon: <CircleDashed className="size-3.5 text-muted-foreground" />, label: "skipped", cls: "opacity-70" },
  pending: { icon: <CircleDashed className="size-3.5 text-muted-foreground" />, label: "pending", cls: "" },
};

/** Compact capability node. Status is shown by icon *and* text, never colour alone. */
export function CapabilityNode({ data, selected }: NodeProps<CapNode>) {
  const { cap, role, status, detail, order, durationMs } = data;
  const Kind = KIND_ICON[cap.kind] ?? Database;
  const st = status ? STATUS[status] : null;
  const roleLabel = role === "pruned" ? (detail ?? "ruled out") : role === "alternative" ? "alternative path" : role === "added" ? "added in scenario" : role === "removed" ? "removed in scenario" : null;
  return (
    <div
      className={cn(
        "w-[208px] rounded-lg border bg-card px-2.5 py-2 text-left shadow-sm transition-shadow",
        role === "chosen" && !st && "border-border",
        role === "alternative" && "border-dashed opacity-75",
        role === "pruned" && "border-dashed border-destructive/40 bg-danger-soft/40 opacity-85",
        role === "added" && "border-success/60 bg-success-soft/40",
        role === "removed" && "border-dashed border-destructive/50 opacity-70",
        st?.cls,
        (selected || data.selected) && "outline outline-2 outline-offset-2 outline-primary",
      )}
    >
      <Handle type="target" position={Position.Left} className="!size-1.5 !border-0 !bg-muted-foreground/50" />
      <div className="flex items-center gap-1.5">
        <span className="grid size-5 shrink-0 place-items-center rounded bg-muted">
          <Kind className="size-3 text-muted-foreground" />
        </span>
        <span className="min-w-0 flex-1 truncate text-xs font-medium">{cap.title}</span>
        {role === "added" && <Plus className="size-3 text-success" />}
        {role === "removed" && <Minus className="size-3 text-destructive" />}
        {order != null && <span className="font-mono text-[10px] text-muted-foreground">{order}</span>}
      </div>
      <div className="mt-1 flex items-center gap-1.5 text-[10px] text-muted-foreground">
        <span className="font-mono">{cap.kind}</span>
        {cap.approval && <span className="rounded bg-warning-soft px-1 text-[color-mix(in_oklch,var(--warning),var(--foreground)_30%)]">gate</span>}
        {cap.mutates && <span className="rounded bg-muted px-1">writes</span>}
        <span className="ml-auto flex items-center gap-1">
          {st?.icon}
          {st ? st.label : role === "chosen" ? "planned" : ""}
          {durationMs != null && status === "succeeded" && <span className="font-mono">· {durationMs}ms</span>}
        </span>
      </div>
      {roleLabel && <p className="mt-0.5 truncate text-[10px] text-muted-foreground">{roleLabel}</p>}
      <Handle type="source" position={Position.Right} className="!size-1.5 !border-0 !bg-muted-foreground/50" />
    </div>
  );
}

export const nodeTypes = { cap: CapabilityNode };
