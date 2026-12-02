import { Pill, type Tone } from "./status-badge";

const RUN: Record<string, [string, Tone]> = {
  planned: ["Planned", "neutral"],
  running: ["Running", "info"],
  awaiting_approval: ["Awaiting approval", "warning"],
  succeeded: ["Run verified", "success"],
  partially_succeeded: ["Partially succeeded", "warning"],
  failed: ["Failed", "danger"],
  rejected: ["Rejected", "warning"],
  stale: ["Stale · data changed", "warning"],
};

const PASSPORT: Record<string, [string, Tone]> = {
  achieved: ["Objective achieved", "success"],
  partially_achieved: ["Objective partially achieved", "warning"],
  awaiting_approval: ["Objective awaiting approval", "warning"],
  in_progress: ["Objective in progress", "info"],
  blocked: ["Blocked by policy", "danger"],
  failed: ["Not achieved", "danger"],
  stopped: ["Stopped", "warning"],
};

export const RunStatus = ({ status }: { status: string }) => {
  const [label, tone] = RUN[status] ?? [status, "neutral"];
  return <Pill tone={tone}>{label}</Pill>;
};

export const PassportStatusPill = ({ status }: { status: string }) => {
  const [label, tone] = PASSPORT[status] ?? [status, "neutral"];
  return <Pill tone={tone}>{label}</Pill>;
};
