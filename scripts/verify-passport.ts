/**
 * Verifies an Intent Passport offline, with only AXIOM's public key. No AXIOM code runs except the canonicalizer.
 *   npx tsx scripts/verify-passport.ts intent-passport-run_….json [public-key.pem | https://…/.well-known/axiom-passport.pub]
 */
import { readFileSync } from "node:fs";
import { createPublicKey, verify } from "node:crypto";
import { passportDigest } from "../src/lib/passport-canonical";

async function main() {
  const [file, keyArg = "http://localhost:3000/.well-known/axiom-passport.pub"] = process.argv.slice(2);
  const { integrity, ...body } = JSON.parse(readFileSync(file, "utf8"));
  const pem = keyArg.startsWith("http") ? await (await fetch(keyArg)).text() : readFileSync(keyArg, "utf8");
  const digest = passportDigest(body);
  const digestOk = digest === integrity.digest;
  const sigOk = integrity.signature?.algorithm === "ed25519" && verify(null, Buffer.from(digest), createPublicKey(pem), Buffer.from(integrity.signature.value, "base64"));
  console.log(`digest ${digestOk ? "matches" : "DOES NOT match"} · Ed25519 signature ${sigOk ? "valid" : "INVALID"} (key ${integrity.signature?.keyId})`);
  process.exit(digestOk && sigOk ? 0 : 1);
}
void main();
