import { passportKeyId, passportPublicKeyPem } from "@/server/services/passport-key";

/** GET /.well-known/axiom-passport.pub — the Ed25519 public key that verifies every Intent Passport. Public. */
export function GET() {
  return new Response(passportPublicKeyPem(), {
    headers: { "Content-Type": "application/x-pem-file; charset=utf-8", "X-Axiom-Key-Id": passportKeyId(), "Cache-Control": "public, max-age=300" },
  });
}
