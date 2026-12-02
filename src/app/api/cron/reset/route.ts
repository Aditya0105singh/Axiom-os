import { NextResponse } from "next/server";
import { db, dbReady, dropIdleSandboxes } from "@/server/db";
import { resetAndSeed } from "@/server/seed/load";

export const maxDuration = 300;

/**
 * GET /api/cron/reset — daily re-seed of the shared database so "the last 24 hours" always has a live incident,
 * and removal of visitor sandboxes idle for more than 24 hours.
 * Called by Vercel Cron, which sends `Authorization: Bearer $CRON_SECRET`. Refuses without the secret.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await dbReady();
  const r = await resetAndSeed(db);
  const dropped = await dropIdleSandboxes();
  console.log(`[axiom] scheduled reset in ${r.ms}ms; ${dropped.length} idle sandbox(es) removed`);
  return NextResponse.json({ ok: true, ...r, sandboxesRemoved: dropped.length });
}
