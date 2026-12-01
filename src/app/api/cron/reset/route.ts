import { NextResponse } from "next/server";
import { db, dbReady } from "@/server/db";
import { resetAndSeed } from "@/server/seed/load";

export const maxDuration = 300;

/**
 * GET /api/cron/reset — daily re-seed so "the last 24 hours" always has a live incident.
 * Called by Vercel Cron, which sends `Authorization: Bearer $CRON_SECRET`. Refuses without the secret.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await dbReady();
  const r = await resetAndSeed(db);
  console.log(`[axiom] scheduled reset in ${r.ms}ms`);
  return NextResponse.json({ ok: true, ...r });
}
