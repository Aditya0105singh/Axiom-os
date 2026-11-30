import { NextResponse } from "next/server";
import { db } from "@/server/db";
import { getCurrentUser } from "@/server/auth/current-user";
import { resetAndSeed } from "@/server/seed/load";

let last = 0;

/** POST /api/demo/reset — restores demo data with timestamps anchored to now. Requires a session. */
export async function POST() {
  if (!(await getCurrentUser())) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  if (Date.now() - last < 15_000) return NextResponse.json({ error: "Reset too recently" }, { status: 429 });
  last = Date.now();
  const r = await resetAndSeed(db);
  return NextResponse.json({ ok: true, ...r });
}
