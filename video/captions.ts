/** Splits a narration line into captions (used by the overlay and captions.srt). */
export function chunk(text: string): string[] {
  // Captions break at sentence ends, then at clause punctuation, and only then between words. A caption never ends on
  // a number or a currency amount, so "0 duplicate charges" or "₹14,34,546.63" always stays on one caption.
  const MAX = 84;
  const sentences = text.split(/(?<=[.!?]["”]?)\s+/).map((s) => s.trim()).filter(Boolean);
  const out: string[] = [];
  const endsOnNumber = (s: string) => /[\d₹%]$|\d[\d,.]*$/.test(s.replace(/[,:;]$/, ""));
  for (const sentence of sentences) {
    if (sentence.length <= MAX + 12) { out.push(sentence); continue; }
    const clauses = sentence.split(/(?<=[,:;])\s+/);
    let cur = "";
    for (const cl of clauses) {
      const next = cur ? `${cur} ${cl}` : cl;
      if (next.length <= MAX || !cur || endsOnNumber(cur)) cur = next;
      else { out.push(cur); cur = cl; }
    }
    if (cur) out.push(cur);
  }
  // Short neighbouring sentences read better as one caption ("Stop navigating. Start accomplishing.").
  const merged: string[] = [];
  for (const c of out) {
    const prev = merged.at(-1);
    if (prev && /[.!?]["”]?$/.test(prev) && prev.length + c.length + 1 <= 72) merged[merged.length - 1] = `${prev} ${c}`;
    else merged.push(c);
  }
  // Any clause still too long is wrapped between words, never leaving a number at a line end.
  return merged.flatMap((c) => {
    if (c.length <= MAX + 12) return [c];
    const words = c.split(" "); const res: string[] = []; let cur = "";
    for (const w of words) {
      if (cur && (cur + " " + w).length > MAX && !endsOnNumber(cur)) { res.push(cur); cur = w; }
      else cur = cur ? cur + " " + w : w;
    }
    if (cur) res.push(cur);
    return res;
  });
}
