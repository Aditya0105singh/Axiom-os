import type { DB } from "@/server/db";
import type { AppContext, CompiledIntent } from "../intent";
import type { Actor } from "../types";

export type RunCtx = {
  db: DB;
  actor: Actor;
  intent: CompiledIntent;
  appContext: AppContext;
  runId: string;
  now: Date;
  /** Outputs of earlier steps, keyed by capability id. */
  outputs: Record<string, unknown>;
};

export type StepResult<T = unknown> = {
  output: T;
  /** One line for the execution log and audit trail. */
  summary: string;
  resourceType?: string;
  resourceIds?: string[];
  before?: unknown;
  after?: unknown;
  /** Ends the run successfully after this step; remaining steps are skipped with this reason (e.g. nothing to retry). */
  halt?: string;
};

export type Verification = { passed: boolean; detail: string };

export type Implementation<T = unknown> = {
  run: (ctx: RunCtx) => Promise<StepResult<T>>;
  /** Postcondition check against real database state, run after `run`. */
  verify?: (ctx: RunCtx, result: StepResult<T>) => Promise<Verification>;
};
