/**
 * The Golden Demo Scenario: the one place that defines the demo data's fixed story. The seed generator plants it,
 * the scenario test checks the seeded records against it, and the data page and docs read it. Business numbers
 * shown in the app are never taken from here: they are always queried from the records.
 */
export const SCENARIO = {
  version: "AXIOM-DEMO-v1.0",
  /** Faker seed for the background data (customers, products, 150 days of orders). */
  seed: 2026,
  size: { customers: 1500, products: 240, orders: 5000, days: 150 },
  /**
   * A payment-gateway incident. Every failure is placed between 20 minutes and 12 hours before the moment the
   * data was generated (the reference clock), so "the last 24 hours" holds exactly these for at least 12 hours.
   */
  incident: {
    windowHours: 12,
    /** Orders in the incident window, of which the first `failures` total failed. The rest were paid normally. */
    ordersInWindow: 50,
    failures: [
      { code: "gateway_timeout", count: 11 },
      { code: "bank_unavailable", count: 6 },
      { code: "insufficient_funds", count: 3 },
      { code: "card_declined", count: 4 },
      { code: "expired_card", count: 1 },
      { code: "fraud_suspected", count: 2 },
    ],
  },
} as const;

export type FailureCode = (typeof SCENARIO.incident.failures)[number]["code"];

/** The failure codes of the incident, in planting order. A fixed interleave, so the list doesn't look sorted. */
export function incidentCodes(): FailureCode[] {
  const pools = SCENARIO.incident.failures.map((f) => ({ code: f.code, left: f.count }));
  const out: FailureCode[] = [];
  while (pools.some((p) => p.left > 0)) {
    for (const p of pools) {
      if (p.left > 0) {
        out.push(p.code);
        p.left--;
      }
    }
  }
  return out;
}

export const INCIDENT_FAILED = SCENARIO.incident.failures.reduce((a, f) => a + f.count, 0);
