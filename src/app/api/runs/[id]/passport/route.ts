import { NextResponse } from "next/server";
import { hit } from "@/server/security/rate-limit";
import { getCurrentUser } from "@/server/auth/current-user";
import { can } from "@/server/auth/permissions";
import { buildPassport, getRunDetail } from "@/server/services/runs";

/** GET /api/runs/:id/passport — the run's Intent Passport as a downloadable, digest-protected JSON receipt. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const rl = await hit("api");
  if (!rl.ok) return NextResponse.json({ error: "Too many requests" }, { status: 429, headers: { "Retry-After": String(rl.retryAfterS) } });
  if (!can(user.role, "audit.read")) return NextResponse.json({ error: "Missing audit.read" }, { status: 403 });
  const { id } = await params;
  if (!/^run_[a-f0-9]{16}$/.test(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  const d = await getRunDetail(id);
  if (!d) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return new NextResponse(JSON.stringify(buildPassport(d), null, 2), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="intent-passport-${id}.json"` },
  });
}
