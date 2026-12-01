import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth/current-user";
import { verifyPassport, type Passport } from "@/server/services/runs";

/** POST /api/passport/verify — recompute a passport's SHA-256 digest; any edited field makes it invalid. */
export async function POST(req: Request) {
  if (!(await getCurrentUser())) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const text = await req.text();
  if (text.length > 2_000_000) return NextResponse.json({ error: "Too large" }, { status: 413 });
  try {
    const p = JSON.parse(text) as Passport;
    if (p?.format !== "axiom.intent-passport/v1") return NextResponse.json({ valid: false, error: "Not an Intent Passport" }, { status: 400 });
    return NextResponse.json(verifyPassport(p));
  } catch {
    return NextResponse.json({ valid: false, error: "Invalid JSON" }, { status: 400 });
  }
}
