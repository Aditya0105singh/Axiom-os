import { createHash } from "node:crypto";

/** Deterministic JSON: object keys sorted, so the digest is reproducible from the exported file. */
export function canonical(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  return `{${Object.keys(v as object)
    .filter((k) => (v as Record<string, unknown>)[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`)
    .join(",")}}`;
}

/** SHA-256 (hex) of the canonical form of every passport field except `integrity`. */
export const passportDigest = (body: unknown) => createHash("sha256").update(canonical(body)).digest("hex");
