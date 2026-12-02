import "server-only";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { SANDBOX_COOKIE, newSandboxId, signSandboxId, verifySandboxCookie } from "@/server/db/sandbox-id";

export const SESSION_COOKIE = "axiom_session";
const MAX_AGE_S = 60 * 60 * 12;

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s && process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET is not set");
  return new TextEncoder().encode(s ?? "axiom-local-dev-secret-change-me-0123456789");
}

export async function createSession(userId: string) {
  const token = await new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE_S}s`)
    .sign(secret());
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE_S,
  });
}

export async function readSessionUserId(): Promise<string | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    return typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}

export async function destroySession() {
  (await cookies()).delete(SESSION_COOKIE);
}

/**
 * Gives this browser its own sandbox the first time it signs in, and keeps it across role switches and sign-outs,
 * so a visitor can hand off as the Analyst and approve as Finance in the same data. Returns the sandbox id.
 */
export async function ensureSandboxCookie(): Promise<string> {
  const jar = await cookies();
  const existing = verifySandboxCookie(jar.get(SANDBOX_COOKIE)?.value);
  if (existing) return existing;
  const id = newSandboxId();
  jar.set(SANDBOX_COOKIE, signSandboxId(id), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  return id;
}
