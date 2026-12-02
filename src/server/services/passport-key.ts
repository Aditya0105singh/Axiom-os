import "server-only";
import { createHash, createPrivateKey, createPublicKey, sign, verify, type KeyObject } from "node:crypto";

/**
 * AXIOM's Ed25519 passport key. Production: PASSPORT_SIGNING_KEY holds the private key (PKCS#8 PEM, or its
 * base64 DER). Without it (local dev), a key is derived from SESSION_SECRET so it stays stable across restarts;
 * such a key is only as private as that secret, and the public key says so via its id prefix "dev-".
 */
const PKCS8_ED25519_PREFIX = Buffer.from("302e020100300506032b657004220420", "hex");

let cached: { priv: KeyObject; pub: KeyObject; pem: string; keyId: string } | null = null;

function load() {
  if (cached) return cached;
  const raw = process.env.PASSPORT_SIGNING_KEY?.trim();
  let priv: KeyObject;
  let dev = false;
  if (raw) {
    priv = raw.includes("BEGIN") ? createPrivateKey(raw) : createPrivateKey({ key: Buffer.from(raw, "base64"), format: "der", type: "pkcs8" });
    if (priv.asymmetricKeyType !== "ed25519") throw new Error("PASSPORT_SIGNING_KEY must be an Ed25519 private key");
  } else {
    const seed = createHash("sha256").update(`axiom.passport.ed25519|${process.env.SESSION_SECRET ?? "axiom-local-dev-secret-change-me-0123456789"}`).digest();
    priv = createPrivateKey({ key: Buffer.concat([PKCS8_ED25519_PREFIX, seed]), format: "der", type: "pkcs8" });
    dev = true;
  }
  const pub = createPublicKey(priv);
  const der = pub.export({ type: "spki", format: "der" });
  const keyId = `${dev ? "dev-" : ""}ed25519-${createHash("sha256").update(der).digest("hex").slice(0, 16)}`;
  cached = { priv, pub, pem: pub.export({ type: "spki", format: "pem" }).toString(), keyId };
  return cached;
}

export const passportPublicKeyPem = () => load().pem;
export const passportKeyId = () => load().keyId;

/** Ed25519 signature (base64) over the UTF-8 hex digest string. */
export const signDigest = (digest: string) => sign(null, Buffer.from(digest, "utf8"), load().priv).toString("base64");

export function verifyDigest(digest: string, signatureB64: string, publicKeyPem = load().pem) {
  try {
    return verify(null, Buffer.from(digest, "utf8"), createPublicKey(publicKeyPem), Buffer.from(signatureB64, "base64"));
  } catch {
    return false;
  }
}
