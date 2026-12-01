import { MarkerType, type Edge, type Node } from "@xyflow/react";
import { CAPABILITIES } from "@/engine/registry";
import type { CapabilityMeta } from "@/engine/types";

export type GraphRole = "chosen" | "alternative" | "pruned" | "added" | "removed";
export type CapNodeData = {
  cap: CapabilityMeta;
  role: GraphRole;
  status?: string;
  detail?: string;
  order?: number;
  durationMs?: number | null;
  selected?: boolean;
};
export type CapNode = Node<CapNodeData, "cap">;

export type GraphPlan = {
  steps: { capability: string }[];
  alternatives?: { steps: string[] }[];
  pruned?: { capability: string; reason: string; detail?: string }[];
};
export type GraphRun = { steps: { capability: string; status: string; output?: unknown; durationMs?: number | null }[] } | null;

const BY_ID = new Map(CAPABILITIES.map((c) => [c.id, c]));

/**
 * One graph language for the plan panel, Intent Studio and IntentLens. Nodes are registered capabilities only;
 * columns follow the longest dependency chain; edges are real fact dependencies (requires → produces).
 * `extra` adds nodes with an explicit role (IntentLens diff: added / removed).
 */
export function buildGraph(plan: GraphPlan, run: GraphRun, opts: { col?: number; row?: number; extra?: { capability: string; role: GraphRole }[]; selected?: string | null } = {}) {
  const COL = opts.col ?? 240;
  const ROW = opts.row ?? 92;
  const chosen = plan.steps.map((s) => s.capability);
  const extra = (opts.extra ?? []).filter((e) => !chosen.includes(e.capability));
  const alt = [...new Set((plan.alternatives ?? []).flatMap((a) => a.steps))].filter((id) => !chosen.includes(id) && !extra.some((e) => e.capability === id));
  const pruned = (plan.pruned ?? [])
    .filter((p) => p.reason === "Not permitted" || p.reason === "Unavailable in scenario")
    .map((p) => p.capability)
    .filter((id) => !chosen.includes(id) && !alt.includes(id) && !extra.some((e) => e.capability === id));
  const all = [...chosen, ...extra.map((e) => e.capability), ...alt, ...pruned].filter((id, i, a) => BY_ID.has(id) && a.indexOf(id) === i);
  const runStep = new Map(run?.steps.map((s) => [s.capability, s]));
  const status = (id: string) => {
    const s = runStep.get(id);
    if (!s) return undefined;
    return s.status === "pending" && s.output ? "awaiting" : s.status;
  };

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
  const roleOf = (id: string): GraphRole => extra.find((e) => e.capability === id)?.role ?? (chosen.includes(id) ? "chosen" : alt.includes(id) ? "alternative" : "pruned");
  const nodes: CapNode[] = all.map((id) => {
    const col = depth.get(id)!;
    const row = rows.get(col) ?? 0;
    rows.set(col, row + 1);
    const s = runStep.get(id);
    return {
      id,
      type: "cap",
      position: { x: col * COL, y: row * ROW },
      draggable: false,
      data: {
        cap: BY_ID.get(id)!,
        role: roleOf(id),
        status: status(id),
        detail: plan.pruned?.find((p) => p.capability === id)?.detail,
        order: chosen.includes(id) ? chosen.indexOf(id) + 1 : undefined,
        durationMs: s?.durationMs ?? null,
        selected: opts.selected === id,
      },
    };
  });

  const edges: Edge[] = [];
  for (const id of all) {
    for (const f of BY_ID.get(id)!.requires) {
      for (const p of producers(f)) {
        if (p === id) continue;
        const onPath = (roleOf(p) === "chosen" || roleOf(p) === "added") && (roleOf(id) === "chosen" || roleOf(id) === "added");
        const stroke = roleOf(id) === "added" ? "var(--success)" : roleOf(id) === "removed" ? "var(--destructive)" : onPath ? "var(--primary)" : "var(--border)";
        edges.push({
          id: `${p}->${id}:${f}`,
          source: p,
          target: id,
          label: undefined,
          animated: onPath && status(id) === "running",
          style: { stroke, strokeWidth: onPath ? 1.6 : 1, strokeDasharray: onPath ? undefined : "4 4" },
          markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14, color: stroke },
        });
      }
    }
  }
  return { nodes, edges, rows: Math.max(1, ...rows.values()), cols: Math.max(1, ...[...depth.values()].map((v) => v + 1)) };
}
