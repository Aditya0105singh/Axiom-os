import { generateDataset } from "./generate";
import { SCENARIO } from "./scenario";
import { RETRYABLE_CODES } from "@/server/rules/payments";
import { decideOutcome } from "@/server/sandbox/gateway";

const DAY = 86_400_000;

/**
 * What the Golden Demo Scenario should produce, worked out from the generated rows and the written rules
 * (eligibility codes, the sandbox gateway's per-payment outcome) without touching the database or the engine.
 * The data page shows it next to the live figures; the scenario test holds the app to it.
 */
export function expectedOutcomes(now = new Date()) {
  const d = generateDataset(now);
  const incident = d.payments.filter((p) => p.status === "failed" && now.getTime() - p.createdAt.getTime() < DAY);
  const eligible = incident.filter((p) => RETRYABLE_CODES.has(p.failureCode ?? ""));
  const recovered = eligible.filter((p) => decideOutcome(p.id, p.failureCode ?? null, 1) === "succeeded");
  const sum = (xs: { amount: number }[]) => Math.round(xs.reduce((a, p) => a + p.amount, 0) * 100) / 100;
  const review = incident.length - eligible.length;
  return {
    version: SCENARIO.version,
    failed: incident.length,
    failedAmount: sum(incident),
    eligible: eligible.length,
    eligibleAmount: sum(eligible),
    review,
    reviewAmount: sum(incident) - sum(eligible),
    recovered: recovered.length,
    recoveredAmount: sum(recovered),
    declinedOnRetry: eligible.length - recovered.length,
    reviewTasks: review + (eligible.length - recovered.length),
    byCode: SCENARIO.incident.failures.map((f) => ({
      code: f.code,
      count: incident.filter((p) => p.failureCode === f.code).length,
      retryable: RETRYABLE_CODES.has(f.code),
    })),
    shortages: d.inventory.filter((i) => i.onHand < i.reserved).length,
    deliveredPune: (() => {
      const city = new Map(d.customers.map((c) => [c.id, c.city]));
      return d.orders.filter((o) => o.status === "delivered" && city.get(o.customerId) === "Pune").length;
    })(),
    totals: { customers: d.customers.length, products: d.products.length, orders: d.orders.length, payments: d.payments.length },
  };
}
