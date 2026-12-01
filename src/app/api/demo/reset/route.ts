import { NextResponse } from "next/server";
import { db } from "@/server/db";
import { getCurrentUser } from "@/server/auth/current-user";
import { resetAndSeed } from "@/server/seed/load";
import { hit } from "@/server/security/rate-limit";

/** POST /api/demo/reset — restores demo data with timestamps anchored to now. Requires a session. */
export async function POST() {
  if (!(await getCurrentUser())) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const a = await hit("reset");
  if (!a.ok) return NextResponse.json({ error: "Too many resets" }, { status: 429, headers: { "Retry-After": String(a.retryAfterS) } });
  if (!(await hit("resetGlobal")).ok) return NextResponse.json({ error: "Reset too recently" }, { status: 429 });
  const r = await resetAndSeed(db);
  return NextResponse.json({ ok: true, ...r });
}
