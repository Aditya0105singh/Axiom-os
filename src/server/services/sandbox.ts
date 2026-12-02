import "server-only";
import { eq } from "drizzle-orm";
import { db, dbReady, schema, sharedDb } from "@/server/db";
import { currentSandboxId } from "@/server/db/sandbox-id";

export type SandboxInfo = { id: string | null; createdAt: Date | null; lastResetAt: Date | null; seededAt: string | null };

/** The visitor's own sandbox: id, when it was created and last reset, and when its data was generated. */
export async function getSandboxInfo(): Promise<SandboxInfo> {
  await dbReady();
  const id = currentSandboxId();
  const [seed] = await db.select({ v: schema.demoSettings.value }).from(schema.demoSettings).where(eq(schema.demoSettings.key, "seeded_at"));
  const seededAt = typeof seed?.v === "string" ? seed.v : null;
  if (!id) return { id: null, createdAt: null, lastResetAt: null, seededAt };
  const [row] = await sharedDb.select().from(schema.sandboxes).where(eq(schema.sandboxes.id, id));
  return { id, createdAt: row?.createdAt ?? null, lastResetAt: row?.lastResetAt ?? null, seededAt };
}
