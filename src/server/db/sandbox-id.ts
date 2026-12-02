import { AsyncLocalStorage } from "node:async_hooks";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Which visitor sandbox the current code runs against.
 *
 * Every visitor gets their own copy of the scenario data (payments, runs, approvals, audit…), so one visitor's
 * reset or retry never changes another's. The sandbox id travels in a signed `axiom_sbx` cookie. It is read
 * synchronously (the `db` proxy needs it without awaiting), from:
 *   1. an explicit scope (`runInSandbox`), used for background work, cron and tests; else
 *   2. the current Next.js request's cookies.
 * No id → the shared database (tests, scripts, signed-out pages).
 */
export const SANDBOX_COOKIE = "axiom_sbx";
const ID = /^sbx_[a-f0-9]{16}$/;
const scope = new AsyncLocalStorage<{ id: string | null }>();

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s && process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET is not set");
  return s ?? "axiom-local-dev-secret-change-me-0123456789";
}
const mac = (id: string) => createHmac("sha256", secret()).update(`sandbox:${id}`).digest("base64url").slice(0, 32);

export const newSandboxId = () => `sbx_${randomBytes(8).toString("hex")}`;
export const signSandboxId = (id: string) => `${id}.${mac(id)}`;

export function verifySandboxCookie(v: string | undefined | null): string | null {
  if (!v) return null;
  const [id, sig] = v.split(".");
  if (!id || !sig || !ID.test(id)) return null;
  const want = Buffer.from(mac(id));
  const got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got) ? id : null;
}

type CookieReader = { get(name: string): { value: string } | undefined };
type WorkUnitStore = { cookies?: CookieReader; userspaceMutableCookies?: CookieReader; mutableCookies?: CookieReader };

function requestCookies(): CookieReader | undefined {
  try {
    // Next keeps the request's cookies in an AsyncLocalStorage that is shared by every bundle (".external").
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { workUnitAsyncStorage } = require("next/dist/server/app-render/work-unit-async-storage.external") as {
      workUnitAsyncStorage: { getStore(): WorkUnitStore | undefined };
    };
    const s = workUnitAsyncStorage.getStore();
    if (!s) return undefined;
    // Prefer the mutable jar: in a server action that just set the cookie, it holds the new value.
    return { get: (name) => s.userspaceMutableCookies?.get(name) ?? s.mutableCookies?.get(name) ?? s.cookies?.get(name) };
  } catch {
    return undefined;
  }
}

/** The sandbox id for this code path, or null for the shared database. Synchronous. */
export function currentSandboxId(): string | null {
  const explicit = scope.getStore();
  if (explicit) return explicit.id;
  return verifySandboxCookie(requestCookies()?.get(SANDBOX_COOKIE)?.value);
}

/** Runs `fn` against a given sandbox (or the shared database with null), regardless of the request. */
export function runInSandbox<T>(id: string | null, fn: () => T): T {
  return scope.run({ id }, fn);
}

/** Wraps a callback so that, whenever it runs later, it uses the sandbox that is current now. */
export function bindSandbox<A extends unknown[], R>(fn: (...a: A) => R): (...a: A) => R {
  const id = currentSandboxId();
  return (...a: A) => runInSandbox(id, () => fn(...a));
}
