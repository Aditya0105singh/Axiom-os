import { NextResponse } from "next/server";
import { hit } from "@/server/security/rate-limit";
import { getCurrentUser } from "@/server/auth/current-user";
import { can } from "@/server/auth/permissions";
import { getReport, reportToCsv } from "@/server/services/reports";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const rl = await hit("api");
  if (!rl.ok) return NextResponse.json({ error: "Too many requests" }, { status: 429, headers: { "Retry-After": String(rl.retryAfterS) } });
  if (!can(user.role, "reports.export")) return NextResponse.json({ error: "Missing reports.export" }, { status: 403 });
  const { id } = await params;
  if (!/^rpt_run_[a-f0-9]{16}$/.test(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  const r = await getReport(id);
  if (!r) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return new NextResponse(reportToCsv(r.data), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${r.title.replace(/[^\w\- ]+/g, "").replace(/\s+/g, "-").toLowerCase()}.csv"`,
    },
  });
}
