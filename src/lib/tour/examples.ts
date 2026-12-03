/** The problem statement's three examples (verbatim) and the flagship objective. Context is set up by `tryExample`. */
export const EXAMPLES = {
  compare: "I need to compare these three products.",
  payment: "Find why this payment failed.",
  report: "Prepare this report using last month's data.",
  flagship: "Find why payments failed in the last 24 hours, retry eligible ones and escalate the rest",
} as const;
export type ExampleId = keyof typeof EXAMPLES;

/** Where each example starts, in words, for the landing page and the help panel. */
export const EXAMPLE_CONTEXT: Record<ExampleId, string> = {
  compare: "Three best-selling headphones selected on Products",
  payment: "The latest failed payment selected on Payments",
  report: "Opened from Reports",
  flagship: "From Home, no selection",
};
