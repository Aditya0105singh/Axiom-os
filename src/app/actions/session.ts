"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db, dbReady, schema } from "@/server/db";
import { createSession, destroySession } from "@/server/auth/session";
import { requireUser } from "@/server/auth/current-user";
import { resetAndSeed } from "@/server/seed/load";

export async function signInAs(userId: string) {
  await dbReady();
  const [u] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  if (!u) return { error: "Unknown demo account. Reset the demo data and try again." };
  await createSession(u.id);
  redirect("/overview");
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

let lastReset = 0;

/** Restores the deterministic dataset with timestamps re-anchored to now. */
export async function resetDemoData() {
  await requireUser();
  if (Date.now() - lastReset < 15_000) return { error: "Demo data was reset a moment ago. Try again in a few seconds." };
  lastReset = Date.now();
  const r = await resetAndSeed(db);
  revalidatePath("/", "layout");
  return { ok: true, ms: r.ms };
}
