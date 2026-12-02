/**
 * Intent Contract and signed Passport: the contract's conditions are re-checked against the database, wrong state is
 * caught, the signature rejects forged receipts, and permissions are re-checked at execution, not only at planning.
 */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db, dbReady, schema } from "@/server/db";
import { resetAndSeed } from "@/server/seed/load";
import type { CurrentUser } from "@/server/auth/current-user";
import { decideApproval, startRun, submitObjective } from "@/engine/pipeline";
import { createPublicKey, generateKeyPairSync, sign as edSign, verify as edVerify } from "node:crypto";
import { buildPassport, digestOf, getRunDetail, legacySignatureFor, verifyPassport } from "./runs";
import { passportPublicKeyPem } from "./passport-key";
import { passportDigest } from "@/lib/passport-canonical";

const FLAGSHIP = "Find why payments failed in the last 24 hours, retry eligible ones and escalate the rest";
let finance: CurrentUser;
const user = async (id: string) => (await db.select().from(schema.users).where(eq(schema.users.id, id)))[0] as CurrentUser;

beforeAll(async () => {
  await dbReady();
  finance = await user("usr_finance");
});
beforeEach(async () => {
  await resetAndSeed(db);
});

async function flagshipDone() {
  const s = await submitObjective(finance, FLAGSHIP, { route: "/workspace" });
  const gated = await startRun(finance, s.plan!.id);
  const gate = gated.steps.find((x) => x.capability === "approvals.request_retry")!.output as { approvalId: string };
  return (await decideApproval(finance, gate.approvalId, "approved")).run!;
}

describe("Intent Contract", () => {
  it("states the terms up front and passes every check on a real flagship run", async () => {
    const done = await flagshipDone();
    const p = buildPassport((await getRunDetail(done.id))!);
    expect(p.contract.requiredApprovals).toEqual([expect.objectContaining({ capability: "approvals.request_retry", permission: "payments.retry" })]);
    expect(p.contract.successConditions.length).toBeGreaterThan(0);
    expect(Object.fromEntries(p.checks.map((c) => [c.id, c.result]))).toEqual({
      authorized_writes: "passed",
      independent_verification: "passed",
      approval_before_money: "passed",
      no_duplicate_charges: "passed",
      ledger_matches_state: "passed",
    });
    expect(p.status).toBe("achieved");
  });

  it("catches application state that no longer matches what the gateway recorded", async () => {
    const done = await flagshipDone();
    const charged = (await getRunDetail(done.id))!.evidence.attempts.find((a) => a.outcome === "succeeded")!;
    // Someone flips a charged payment back to "failed" behind AXIOM's back.
    await db.update(schema.payments).set({ status: "failed" }).where(eq(schema.payments.id, charged.paymentId));
    const p = buildPassport((await getRunDetail(done.id))!);
    expect(p.checks.find((c) => c.id === "ledger_matches_state")!.result).toBe("failed");
    expect(p.status).not.toBe("achieved");
    expect(p.unresolved.some((u) => /Contract check failed/.test(u))).toBe(true);
  });
});

describe("Passport signature", () => {
  it("rejects an edited receipt even when its digest is recomputed to match", async () => {
    const done = await flagshipDone();
    const p = buildPassport((await getRunDetail(done.id))!);
    expect(verifyPassport(JSON.parse(JSON.stringify(p)))).toMatchObject({ valid: true, digestMatches: true, signatureValid: true });
    const { integrity, ...body } = JSON.parse(JSON.stringify(p));
    body.checks[3].result = "passed";
    body.actor.name = "Someone else";
    const forged = { ...body, integrity: { ...integrity, digest: digestOf(body) } };
    expect(verifyPassport(forged)).toMatchObject({ valid: false, digestMatches: true, signatureValid: false });
  });
});

describe("Ed25519 passport", () => {
  it("is signed with Ed25519 and verifies offline with only the public key", async () => {
    const done = await flagshipDone();
    const p = JSON.parse(JSON.stringify(buildPassport((await getRunDetail(done.id))!)));
    expect(p.integrity.signature).toMatchObject({ algorithm: "ed25519", publicKey: "/.well-known/axiom-passport.pub" });
    // What scripts/verify-passport.ts does: recompute the digest, check the signature with the PEM alone.
    const { integrity, ...body } = p;
    const digest = passportDigest(body);
    expect(digest).toBe(integrity.digest);
    expect(edVerify(null, Buffer.from(digest), createPublicKey(passportPublicKeyPem()), Buffer.from(integrity.signature.value, "base64"))).toBe(true);
    expect(verifyPassport(p)).toMatchObject({ valid: true, algorithm: "ed25519", legacy: false });
  });

  it("a tampered amount fails, and so does a signature from another key", async () => {
    const done = await flagshipDone();
    const p = JSON.parse(JSON.stringify(buildPassport((await getRunDetail(done.id))!)));
    const tampered = JSON.parse(JSON.stringify(p));
    tampered.objectiveLifecycle.numbers.charged += 1;
    expect(verifyPassport(tampered)).toMatchObject({ valid: false, digestMatches: false, signatureValid: false });
    // Re-digest and re-sign with an attacker's own Ed25519 key: the digest matches, the signature does not.
    const { integrity, ...body } = tampered;
    const digest = digestOf(body);
    const other = generateKeyPairSync("ed25519").privateKey;
    const forged = { ...body, integrity: { ...integrity, digest, signature: { ...integrity.signature, value: edSign(null, Buffer.from(digest), other).toString("base64") } } };
    expect(verifyPassport(forged)).toMatchObject({ valid: false, digestMatches: true, signatureValid: false });
  });

  it("legacy HMAC receipts still verify", async () => {
    const done = await flagshipDone();
    const { integrity, ...body } = JSON.parse(JSON.stringify(buildPassport((await getRunDetail(done.id))!)));
    const old = { ...body, integrity: { ...integrity, signature: legacySignatureFor(integrity.digest) } };
    expect(verifyPassport(old)).toMatchObject({ valid: true, algorithm: "hmac-sha256", legacy: true });
  });
});

describe("permissions are re-checked at execution", () => {
  it("blocks a plan made as Finance once the user no longer holds the permission", async () => {
    const s = await submitObjective(finance, FLAGSHIP, { route: "/workspace" });
    const revoked: CurrentUser = { ...finance, role: "analyst" };
    const run = await startRun(revoked, s.plan!.id);
    const gate = run.steps.find((x) => x.capability === "approvals.request_retry")!;
    expect(gate.status).toBe("blocked");
    expect(Number((await db.select().from(schema.gatewayAttempts)).length)).toBe(0);
  });
});
