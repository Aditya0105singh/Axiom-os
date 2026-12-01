import "server-only";
import { paymentsImpl } from "./payments";
import { retryImpl } from "./retry";
import { catalogImpl } from "./catalog";
import { navigateImpl } from "./navigate";
import type { Implementation } from "./types";

/** Capability id → implementation. A planned step without an entry here can never execute. */
export const IMPLEMENTATIONS: Record<string, Implementation> = { ...paymentsImpl, ...retryImpl, ...catalogImpl, ...(navigateImpl as Record<string, Implementation>) };
