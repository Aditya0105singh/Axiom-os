import { NextResponse } from "next/server";
import { count, eq } from "drizzle-orm";
import { db, resetSandbox, schema } from "@/server/db";
import { getCurrentUser } from "@/server/auth/current-user";
import { currentSandboxId } from "@/server/db/sandbox-id";
import { hit } from "@/server/security/rate-limit";

/** POST /api/demo/reset — restores this visitor's sandbox (only theirs), timestamps anchored to now. */
export async function POST() {
  if (!(await getCurrentUser())) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const a = await hit("reset");
  if (!a.ok) return NextResponse.json({ error: "Too many resets" }, { status: 429, headers: { "Retry-After": String(a.retryAfterS) } });
  const id = currentSandboxId();
  if (!id) return NextResponse.json({ error: "No sandbox for this browser; sign in again" }, { status: 409 });
  const [{ n }] = await db.select({ n: count() }).from(schema.workflowRuns).where(eq(schema.workflowRuns.status, "running"));
  if (Number(n)) return NextResponse.json({ error: "A workflow is still running in your sandbox; let it finish first" }, { status: 409 });
  const r = await resetSandbox(id);
  return NextResponse.json({ ok: true, sandbox: id, ...r });
}
