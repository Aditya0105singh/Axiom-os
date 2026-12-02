import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth/current-user";
import { can } from "@/server/auth/permissions";
import { listAudit } from "@/server/services/audit";
import { getDomain } from "@/engine/domains";
import { hit } from "@/server/security/rate-limit";
import { redact } from "@/lib/redact";

const cell = (v: unknown) => {
  const s = v == null ? "" : typeof v === "string" ? v : JSON.stringify(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** GET /api/audit/csv — the activity log as CSV, with the same filters as the page (max 5,000 rows). */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  if (!can(user.role, "audit.read")) return NextResponse.json({ error: "Missing audit.read" }, { status: 403 });
  const rl = await hit("api");
  if (!rl.ok) return NextResponse.json({ error: "Too many requests" }, { status: 429, headers: { "Retry-After": String(rl.retryAfterS) } });
  const q = new URL(req.url).searchParams;
  const run = q.get("run");
  const result = q.get("result");
  const domain = q.get("domain") ? getDomain(q.get("domain")!) : null;
  const { rows } = await listAudit(
    {
      runId: run && /^run_[a-f0-9]{16}$/.test(run) ? run : undefined,
      authorization: result === "denied" ? "denied" : undefined,
      verification: result === "failed" || result === "passed" ? result : undefined,
      actions: domain?.capabilities,
    },
    { pageSize: 5000 },
  );
  const head = ["id", "created_at", "actor", "action", "run_id", "authorization", "verification", "resource_type", "resource_id", "duration_ms", "detail"];
  const lines = rows.map((e) =>
    [e.id, e.createdAt.toISOString(), e.actorName, e.action, e.runId, e.authorization, e.verification, e.resourceType, e.resourceId, e.durationMs, redact(e.detail)].map(cell).join(","),
  );
  return new NextResponse([head.join(","), ...lines].join("\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="axiom-activity-log.csv"` },
  });
}
