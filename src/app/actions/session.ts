"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db, dbReady, schema } from "@/server/db";
import { createSession, destroySession } from "@/server/auth/session";
import { requireUser } from "@/server/auth/current-user";
import { resetAndSeed } from "@/server/seed/load";
import { hit, limited } from "@/server/security/rate-limit";

export async function signInAs(userId: string) {
  await dbReady();
  const rl = await limited("signin");
  if (rl) return { error: rl };
  const [u] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  if (!u) return { error: "Unknown demo account. Reset the demo data and try again." };
  await createSession(u.id);
  redirect("/automation");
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

/** Restores the deterministic dataset with timestamps re-anchored to now. */
export async function resetDemoData() {
  await requireUser();
  const rl = await limited("reset");
  if (rl) return { error: rl };
  if (!(await hit("resetGlobal")).ok) return { error: "Someone reset the demo data a moment ago. Try again in a few seconds." };
  const r = await resetAndSeed(db);
  revalidatePath("/", "layout");
  return { ok: true, ms: r.ms };
}
