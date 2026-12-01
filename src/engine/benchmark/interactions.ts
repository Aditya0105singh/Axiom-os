/**
 * Interaction study: how many deliberate user actions (clicks, key submissions) a task takes in a
 * conventional page-by-page UI versus through AXIOM. Counted from explicit paths, not timed with users.
 * Typing an objective counts as one action (its submission). Backend action counts are reported separately.
 */
export type InteractionTask = {
  id: string;
  task: string;
  manualPath: string[];
  manual: number;
  intentPath: string[];
  intent: number;
  backendSteps: number;
  note: string;
};

export function interactionStudy(d: { eligible: number; ineligible: number; shortages: number }): InteractionTask[] {
  const t = (id: string, task: string, manualPath: string[], intentPath: string[], backendSteps: number, note: string): InteractionTask => ({
    id,
    task,
    manualPath,
    manual: manualPath.length,
    intentPath,
    intent: intentPath.length,
    backendSteps,
    note,
  });
  const perPayment = (n: number, steps: string[]) => Array.from({ length: n }, (_, i) => steps.map((s) => `${s} (payment ${i + 1})`)).flat();
  return [
    t(
      "lookup",
      "See why payments failed in the last 24 hours",
      ["Open Payments", "Choose Failed", "Choose 24h"],
      ["Open command bar", "Submit objective", "Run plan"],
      2,
      "Simple lookups are not faster with intent; AXIOM adds an explanation of each cause.",
    ),
    t(
      "compare",
      "Compare the top 3 best-selling headphones",
      ["Open Products", "Choose Headphones", "Sort by units"],
      ["Open command bar", "Submit objective", "Run plan"],
      2,
      "Equal clicks; AXIOM also computes leaders per metric and the overall winner.",
    ),
    t(
      "navigate",
      "Delivered orders from Pune",
      ["Open Orders", "Choose Delivered", "Open filters", "Choose city", "Pick Pune"],
      ["Open command bar", "Submit objective"],
      1,
      "A conventional city filter needs a dropdown; AXIOM opens the filtered page directly.",
    ),
    t(
      "resolve",
      `Retry the ${d.eligible} eligible failed payments and escalate the other ${d.ineligible}`,
      [
        "Open Payments",
        "Choose Failed",
        "Choose 24h",
        ...perPayment(d.eligible, ["Open payment", "Retry", "Confirm"]),
        ...perPayment(d.ineligible, ["Open payment", "Create review task"]),
      ],
      ["Open command bar", "Submit objective", "Run plan", "Approve"],
      7,
      "Conventional equivalent of a per-record admin; AXIOM has no manual bulk retry, so this path is modelled, not clicked.",
    ),
    t(
      "restock",
      `Draft restock orders for the ${d.shortages} short products`,
      ["Open Products", "Choose Shortage", ...Array.from({ length: d.shortages }, (_, i) => [`Open product ${i + 1}`, "New draft", "Enter quantity", "Save"]).flat()],
      ["Open command bar", "Submit objective", "Run plan"],
      3,
      "Quantities are computed (shortage + reorder buffer) instead of typed by hand.",
    ),
  ];
}
