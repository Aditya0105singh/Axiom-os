import { MarkerType, type Edge, type Node } from "@xyflow/react";
import { CAPABILITIES } from "@/engine/registry";
import type { CapabilityMeta } from "@/engine/types";

export type GraphRole = "chosen" | "alternative" | "pruned" | "added" | "removed";
/**
 * Node state, from persisted run state only:
 * planned (not run) · running · awaiting (approval) · verified (succeeded AND its postcondition check passed) ·
 * unverified (succeeded, check missing or not passed yet) · failed · blocked · skipped.
 */
export type NodeState = "planned" | "running" | "awaiting" | "verified" | "unverified" | "failed" | "blocked" | "skipped";
export type CapNodeData = {
  cap: CapabilityMeta;
  role: GraphRole;
  state?: NodeState;
  detail?: string;
  order?: number;
  durationMs?: number | null;
  selected?: boolean;
};
export type CapNode = Node<CapNodeData, "cap">;
export type EventNodeData = { title: string; lines: string[]; tone: "waiting" | "done" | "rejected" };
export type EventNode = Node<EventNodeData, "event">;
export type LaneNodeData = { label: string };
export type LaneNode = Node<LaneNodeData, "lane">;
export type AnyNode = CapNode | EventNode | LaneNode;

export type GraphPlan = {
  steps: { capability: string }[];
  alternatives?: { steps: string[]; reason?: string }[];
  pruned?: { capability: string; reason: string; detail?: string }[];
};
export type GraphRunStep = { capability: string; status: string; output?: unknown; durationMs?: number | null; verified?: boolean | null };
export type GraphRun = { steps: GraphRunStep[] } | null;

const BY_ID = new Map(CAPABILITIES.map((c) => [c.id, c]));
export const NODE_W = 240;
export const NODE_H = 76;

function stateOf(s: GraphRunStep | undefined): NodeState {
  if (!s) return "planned";
  if (s.status === "pending") return s.output ? "awaiting" : "planned";
  if (s.status === "succeeded") return s.verified ? "verified" : "unverified";
  if (s.status === "running" || s.status === "failed" || s.status === "blocked" || s.status === "skipped") return s.status;
  return "planned";
}

/**
 * One graph language for the plan panel, Intent Studio and IntentLens. Nodes are registered capabilities only.
 * The executable path is laid out left to right by dependency depth; edges are real fact dependencies
 * (requires → produces). Rejected options and costlier alternatives sit in their own lane below and are
 * never connected into the executable path.
 */
export function buildGraph(
  plan: GraphPlan,
  run: GraphRun,
  opts: { col?: number; row?: number; extra?: { capability: string; role: GraphRole }[]; selected?: string | null; idPrefix?: string; x0?: number; lane?: boolean } = {},
) {
  const COL = opts.col ?? NODE_W + 56;
  const ROW = opts.row ?? NODE_H + 28;
  const px = opts.idPrefix ?? "";
  const x0 = opts.x0 ?? 0;
  const chosen = plan.steps.map((s) => s.capability).filter((id) => BY_ID.has(id));
  const extra = (opts.extra ?? []).filter((e) => !chosen.includes(e.capability) && BY_ID.has(e.capability));
  const pathIds = [...chosen, ...extra.map((e) => e.capability)];
  const altReason = new Map<string, string>();
  for (const a of plan.alternatives ?? []) for (const id of a.steps) if (!pathIds.includes(id) && !altReason.has(id)) altReason.set(id, a.reason ?? "costlier alternative");
  const pruned = (plan.pruned ?? []).filter((p) => (p.reason === "Not permitted" || p.reason === "Unavailable in scenario") && !pathIds.includes(p.capability) && BY_ID.has(p.capability));
  const laneIds = opts.lane === false ? [] : [...new Set([...pruned.map((p) => p.capability), ...altReason.keys()])].filter((id) => BY_ID.has(id));

  const runStep = new Map(run?.steps.map((s) => [s.capability, s]));
  const producersIn = (pool: string[], f: string) => pool.filter((id) => BY_ID.get(id)!.produces.includes(f as never));

  // Depth over the executable path only.
  const depth = new Map<string, number>();
  const d = (id: string, seen = new Set<string>()): number => {
    if (depth.has(id)) return depth.get(id)!;
    if (seen.has(id)) return 0;
    seen.add(id);
    const reqs = BY_ID.get(id)!.requires;
    const v = reqs.length ? 1 + Math.max(-1, ...reqs.flatMap((f) => producersIn(pathIds, f).filter((p) => p !== id).map((p) => d(p, seen)))) : 0;
    depth.set(id, Math.max(0, v));
    return Math.max(0, v);
  };
  pathIds.forEach((id) => d(id));

  const rows = new Map<number, number>();
  const roleOf = (id: string): GraphRole => extra.find((e) => e.capability === id)?.role ?? (chosen.includes(id) ? "chosen" : altReason.has(id) ? "alternative" : "pruned");
  const nodes: AnyNode[] = pathIds.map((id) => {
    const col = depth.get(id)!;
    const row = rows.get(col) ?? 0;
    rows.set(col, row + 1);
    const s = runStep.get(id);
    return {
      id: px + id,
      type: "cap",
      position: { x: x0 + col * COL, y: row * ROW },
      draggable: false,
      data: {
        cap: BY_ID.get(id)!,
        role: roleOf(id),
        state: run ? stateOf(s) : "planned",
        order: chosen.includes(id) ? chosen.indexOf(id) + 1 : undefined,
        durationMs: s?.durationMs ?? null,
        selected: opts.selected === px + id,
      },
    } satisfies CapNode;
  });
  const mainRows = Math.max(1, ...rows.values());
  const cols = Math.max(1, ...[...depth.values()].map((v) => v + 1));

  if (laneIds.length) {
    const laneY = mainRows * ROW + 36;
    nodes.push({ id: `${px}lane`, type: "lane", position: { x: x0, y: laneY - 30 }, draggable: false, selectable: false, data: { label: "Considered and rejected (not part of the executable path)" } } satisfies LaneNode);
    laneIds.forEach((id, i) => {
      const p = pruned.find((x) => x.capability === id);
      nodes.push({
        id: px + id,
        type: "cap",
        position: { x: x0 + i * COL, y: laneY },
        draggable: false,
        data: { cap: BY_ID.get(id)!, role: p ? "pruned" : "alternative", detail: p ? (p.detail ?? p.reason) : altReason.get(id), selected: opts.selected === px + id },
      } satisfies CapNode);
    });
  }

  const edges: Edge[] = [];
  for (const id of pathIds) {
    for (const f of BY_ID.get(id)!.requires) {
      for (const p of producersIn(pathIds, f)) {
        if (p === id) continue;
        const r = roleOf(id);
        const stroke = r === "added" ? "var(--success)" : r === "removed" ? "var(--destructive)" : "var(--edge-strong, var(--muted-foreground))";
        edges.push({
          id: `${px}${p}->${id}:${f}`,
          source: px + p,
          target: px + id,
          animated: stateOf(runStep.get(id)) === "running",
          style: { stroke, strokeWidth: 1.5 },
          markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14, color: stroke },
        });
      }
    }
  }
  return { nodes, edges, rows: mainRows + (laneIds.length ? 1 : 0), cols, width: cols * COL };
}

/** Graph data of one run in the lifecycle view. */
export type LifecyclePart = { key: string; label: string; plan: GraphPlan; run: GraphRun };

/**
 * The whole objective: each run's executable path in order, joined by the approval that links them.
 * Only real links are drawn: run → approval → the run the approval started.
 */
export function buildLifecycleGraph(parts: LifecyclePart[], approval: { title: string; lines: string[]; tone: EventNodeData["tone"] } | null, selected: string | null) {
  const nodes: AnyNode[] = [];
  const edges: Edge[] = [];
  let x = 0;
  let rows = 1;
  let prevLast: string | null = null;
  parts.forEach((part, i) => {
    const g = buildGraph(part.plan, part.run, { idPrefix: `${part.key}|`, x0: x, lane: false, selected });
    const lane: LaneNode = { id: `${part.key}|title`, type: "lane", position: { x, y: -36 }, draggable: false, selectable: false, data: { label: part.label } };
    nodes.push(lane, ...g.nodes);
    edges.push(...g.edges);
    rows = Math.max(rows, g.rows);
    const capNodes = g.nodes.filter((n): n is CapNode => n.type === "cap");
    const first = capNodes.reduce<CapNode | null>((a, n) => (!a || n.position.x < a.position.x ? n : a), null);
    const last = capNodes.reduce<CapNode | null>((a, n) => (!a || n.position.x > a.position.x ? n : a), null);
    if (prevLast && first) edges.push(link(prevLast, first.id));
    x += g.width;
    if (i < parts.length - 1 && approval && last) {
      const id = "approval";
      nodes.push({ id, type: "event", position: { x, y: 0 }, draggable: false, data: approval } satisfies EventNode);
      edges.push(link(last.id, id));
      prevLast = id;
      x += NODE_W + 56;
    } else prevLast = last?.id ?? prevLast;
  });
  return { nodes, edges, rows };
}

function link(source: string, target: string): Edge {
  const stroke = "var(--warning)";
  return { id: `${source}=>${target}`, source, target, style: { stroke, strokeWidth: 1.5, strokeDasharray: "6 4" }, markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14, color: stroke } };
}
