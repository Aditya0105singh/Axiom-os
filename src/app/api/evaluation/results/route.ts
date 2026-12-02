import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth/current-user";
import { benchmarkState } from "@/engine/benchmark/runner";
import { benchmarkCsv, categoriesOf } from "@/engine/benchmark/categories";
import { hit } from "@/server/security/rate-limit";

/** GET /api/evaluation/results?format=json|csv — the latest stored benchmark run, exactly as the runner saved it. */
export async function GET(req: Request) {
  if (!(await getCurrentUser())) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const rl = await hit("api");
  if (!rl.ok) return NextResponse.json({ error: "Too many requests" }, { status: 429, headers: { "Retry-After": String(rl.retryAfterS) } });
  const { latest } = await benchmarkState();
  if (!latest) return NextResponse.json({ error: "No benchmark has run on this deployment yet" }, { status: 404 });
  const name = `axiom-benchmark-${latest.runId}`;
  if (new URL(req.url).searchParams.get("format") === "csv") {
    return new NextResponse(benchmarkCsv(latest), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}.csv"` } });
  }
  return new NextResponse(JSON.stringify({ ...latest, categories: categoriesOf(latest) }, null, 2), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="${name}.json"` },
  });
}
