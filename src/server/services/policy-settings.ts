import "server-only";
import { eq } from "drizzle-orm";
import { db, dbReady, schema } from "@/server/db";
import { normalizePolicy, type AutonomyPolicy } from "@/engine/autonomy-policy";

/** Workspace policies stored in demo_settings (shared by every server instance, cleared by a demo reset). */
export type Policies = { requireRejectReason: boolean };
const DEFAULT_POLICIES: Policies = { requireRejectReason: true };

async function read<T>(key: string): Promise<T | undefined> {
  await dbReady();
  const [row] = await db.select().from(schema.demoSettings).where(eq(schema.demoSettings.key, key));
  return row?.value as T | undefined;
}

async function write(key: string, value: unknown) {
  await dbReady();
  await db.insert(schema.demoSettings).values({ key, value }).onConflictDoUpdate({ target: schema.demoSettings.key, set: { value } });
}

export async function getAutonomyPolicy(): Promise<AutonomyPolicy> {
  return normalizePolicy((await read<AutonomyPolicy>("autonomy_policy")) ?? {});
}

export async function setAutonomyPolicy(p: AutonomyPolicy) {
  await write("autonomy_policy", normalizePolicy(p));
}

export async function getPolicies(): Promise<Policies> {
  return { ...DEFAULT_POLICIES, ...((await read<Partial<Policies>>("policies")) ?? {}) };
}

export async function setPolicies(p: Policies) {
  await write("policies", p);
}
