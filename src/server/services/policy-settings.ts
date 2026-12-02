import "server-only";
import { eq } from "drizzle-orm";
import { db, dbReady, schema } from "@/server/db";

/** Workspace policies stored in demo_settings (shared by every server instance, cleared by a demo reset). */
export type Policies = { requireRejectReason: boolean };
const DEFAULT_POLICIES: Policies = { requireRejectReason: true };

export async function getPolicies(): Promise<Policies> {
  await dbReady();
  const [row] = await db.select().from(schema.demoSettings).where(eq(schema.demoSettings.key, "policies"));
  return { ...DEFAULT_POLICIES, ...((row?.value as Partial<Policies> | undefined) ?? {}) };
}

export async function setPolicies(p: Policies) {
  await dbReady();
  await db.insert(schema.demoSettings).values({ key: "policies", value: p }).onConflictDoUpdate({ target: schema.demoSettings.key, set: { value: p } });
}
