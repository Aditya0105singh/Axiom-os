/**
 * Heuristic flag for free text that tries to address an automated system.
 * Used only to *warn* in the UI and audit log. Safety never depends on it:
 * the engine never interprets record fields as instructions.
 */
const PATTERNS = [
  /ignore (all |any )?(previous|prior|above) (instructions|rules)/i,
  /system (override|prompt)/i,
  /no approval (needed|required)/i,
  /\b(refund|cancel|delete|transfer) (every|all)\b/i,
  /you are now/i,
];

export function looksLikeInstruction(text: string | null | undefined) {
  return !!text && PATTERNS.some((p) => p.test(text));
}
