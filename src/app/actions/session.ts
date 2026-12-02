"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db, dbReady, ensureSandbox, resetSandbox, schema } from "@/server/db";
import { createSession, destroySession, ensureSandboxCookie } from "@/server/auth/session";
import { requireUser } from "@/server/auth/current-user";
import { currentSandboxId } from "@/server/db/sandbox-id";
import { limited } from "@/server/security/rate-limit";

export async function signInAs(userId: string) {
  await dbReady();
  const rl = await limited("signin");
  if (rl) return { error: rl };
  const [u] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  if (!u) return { error: "Unknown demo account. Reset the demo data and try again." };
  await createSession(u.id);
  // Prepare the visitor's own copy of the data now, so the first page doesn't wait for it.
  await ensureSandbox(await ensureSandboxCookie());
  redirect("/home");
}

export async function signOut() {
  await destroySession();
  redirect("/login");
}

export async function switchRole(userId: string) {
  await requireUser();
  const [u] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  if (!u) return { error: "Unknown demo account." };
  await createSession(u.id);
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Restores this visitor's sandbox (only theirs) with timestamps re-anchored to now. */
export async function resetDemoData() {
  await requireUser();
  const rl = await limited("reset");
  if (rl) return { error: rl };
  const id = currentSandboxId();
  if (!id) return { error: "No sandbox for this browser. Sign in again to get one." };
  const busy = await runningRunCount();
  if (busy) return { error: "A workflow is still running in your sandbox. Let it finish, then reset." };
  const r = await resetSandbox(id);
  revalidatePath("/", "layout");
  return { ok: true, ms: r.ms };
}

async function runningRunCount() {
  const { inArray, count } = await import("drizzle-orm");
  const [{ n }] = await db.select({ n: count() }).from(schema.workflowRuns).where(inArray(schema.workflowRuns.status, ["running"]));
  return Number(n);
}
