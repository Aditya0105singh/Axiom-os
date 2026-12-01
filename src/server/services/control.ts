import "server-only";
import { eq } from "drizzle-orm";
import { db, dbReady, schema } from "@/server/db";

/**
 * Engine kill switch. While paused, every capability that mutates state is blocked at execution time
 * (reads, plans and previews keep working). Stored in demo_settings so every server instance sees it.
 */
export type EngineControl = { paused: boolean; until: string | null; reason: string | null; by: string | null; byName: string | null; at: string | null };

const KEY = "engine_control";
const OFF: EngineControl = { paused: false, until: null, reason: null, by: null, byName: null, at: null };

export async function getEngineControl(): Promise<EngineControl> {
  await dbReady();
  const [row] = await db.select().from(schema.demoSettings).where(eq(schema.demoSettings.key, KEY));
  const v = { ...OFF, ...((row?.value ?? {}) as Partial<EngineControl>) };
  // A timed pause ends on its own.
  if (v.paused && v.until && new Date(v.until).getTime() <= Date.now()) return OFF;
  return v;
}

export async function setEngineControl(v: EngineControl) {
  await dbReady();
  await db.insert(schema.demoSettings).values({ key: KEY, value: v }).onConflictDoUpdate({ target: schema.demoSettings.key, set: { value: v } });
}
