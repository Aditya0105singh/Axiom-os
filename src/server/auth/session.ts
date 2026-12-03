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

/** The visitor's own sandbox, kept aside while a guided demo runs in a fresh one. */
export const HOME_SANDBOX_COOKIE = "axiom_sbx_home";
/** Marks the sandbox the guided demo created, so Exit knows what to discard and Restart what to replace. */
export const DEMO_SANDBOX_COOKIE = "axiom_demo";
/**
 * Who the visitor was signed in as before the demo, restored on Exit. Not signed: it only ever names one of the
 * seeded demo accounts (checked against the users table on restore), which any visitor can switch to anyway.
 */
const HOME_USER_COOKIE = "axiom_home_user";

const sandboxCookieOpts = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 60 * 24 * 7,
});

export async function readSandboxCookies() {
  const jar = await cookies();
  return {
    current: verifySandboxCookie(jar.get(SANDBOX_COOKIE)?.value),
    home: verifySandboxCookie(jar.get(HOME_SANDBOX_COOKIE)?.value),
    demo: verifySandboxCookie(jar.get(DEMO_SANDBOX_COOKIE)?.value),
  };
}

/** Switches this browser to a brand-new demo sandbox, keeping its own sandbox aside. Returns both ids. */
export async function enterDemoSandbox(): Promise<{ demo: string; previousDemo: string | null; home: string | null }> {
  const jar = await cookies();
  const { current, home, demo } = await readSandboxCookies();
  const inDemo = !!demo && current === demo;
  // Only the visitor's own sandbox is set aside; a demo being restarted is replaced, not kept.
  const keep = inDemo ? home : current;
  const id = newSandboxId();
  if (keep) jar.set(HOME_SANDBOX_COOKIE, signSandboxId(keep), sandboxCookieOpts());
  if (!inDemo) {
    const who = await readSessionUserId();
    if (who) jar.set(HOME_USER_COOKIE, who, sandboxCookieOpts());
    else jar.delete(HOME_USER_COOKIE);
  }
  jar.set(SANDBOX_COOKIE, signSandboxId(id), sandboxCookieOpts());
  jar.set(DEMO_SANDBOX_COOKIE, signSandboxId(id), sandboxCookieOpts());
  return { demo: id, previousDemo: inDemo ? demo : null, home: keep };
}

/** Returns this browser to its own sandbox (a new one if it never had one). Returns the demo sandbox to discard. */
export async function leaveDemoSandbox(): Promise<{ discard: string | null; restored: string; homeUser: string | null }> {
  const jar = await cookies();
  const homeUser = jar.get(HOME_USER_COOKIE)?.value ?? null;
  const { current, home, demo } = await readSandboxCookies();
  const inDemo = !!demo && current === demo;
  const restored = home ?? (inDemo || !current ? newSandboxId() : current);
  jar.set(SANDBOX_COOKIE, signSandboxId(restored), sandboxCookieOpts());
  jar.delete(HOME_SANDBOX_COOKIE);
  jar.delete(DEMO_SANDBOX_COOKIE);
  jar.delete(HOME_USER_COOKIE);
  return { discard: inDemo ? demo : null, restored, homeUser: homeUser && /^usr_[a-z_]{1,32}$/.test(homeUser) ? homeUser : null };
}
