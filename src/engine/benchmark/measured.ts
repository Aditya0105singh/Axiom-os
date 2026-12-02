import data from "./measured-interactions.json";

export type MeasuredPath = { actions: number; log: string[]; ms: number; outcome: string };
export type MeasuredTask = { id: string; task: string; manual: MeasuredPath | null; axiom: MeasuredPath; note: string };
export type Measured = { measuredAt: string; baseURL: string; browser: string; method: string; tasks: MeasuredTask[] };

/** Real click counts from e2e/interactions.spec.ts (RUN_MEASURE=1). Committed so every deployment shows the same run. */
export const MEASURED = data as Measured;
