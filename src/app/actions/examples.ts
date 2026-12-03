"use server";

import { redirect } from "next/navigation";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { db, dbReady, ensureSandbox, schema } from "@/server/db";
import { createSession, ensureSandboxCookie, readSessionUserId } from "@/server/auth/session";
import { limited } from "@/server/security/rate-limit";
import { EXAMPLES, type ExampleId } from "@/lib/tour/examples";

/**
 * The problem statement's own examples, ready to try. Each one sets up the context its wording depends on
 * ("these three products", "this payment", "this report") from the visitor's own data, then opens the workspace
 * exactly as if the visitor had selected those records and pressed Ctrl K. Nothing is pre-planned or pre-run.
 */
async function ensureVisitor() {
  await dbReady();
  if (!(await readSessionUserId())) {
    if (await limited("signin")) redirect("/login");
    await createSession("usr_analyst");
  }
  await ensureSandbox(await ensureSandboxCookie());
}

export async function tryExample(id: ExampleId) {
  if (!(id in EXAMPLES)) return;
  await ensureVisitor();
  const q = EXAMPLES[id];
  let from = "/home";
  let sel = "";
  if (id === "compare") {
    // The three best-selling headphones, as a shopper would tick them on the Products page.
    const top = await db
      .select({ id: schema.products.id })
      .from(schema.orderItems)
      .innerJoin(schema.products, eq(schema.products.id, schema.orderItems.productId))
      .where(eq(schema.products.category, "Headphones"))
      .groupBy(schema.products.id)
      .orderBy(desc(sql`sum(${schema.orderItems.qty})`))
      .limit(3);
    from = "/products?category=Headphones";
    sel = top.map((p) => `product:${p.id}`).join(",");
  } else if (id === "payment") {
    // The most recent failed payment, as selected on the Payments page.
    const [p] = await db
      .select({ id: schema.payments.id })
      .from(schema.payments)
      .where(and(eq(schema.payments.status, "failed"), gte(schema.payments.createdAt, new Date(Date.now() - 86_400_000))))
      .orderBy(desc(schema.payments.createdAt))
      .limit(1);
    from = "/payments?status=failed";
    sel = p ? `payment:${p.id}` : "";
  } else if (id === "report") {
    from = "/reports";
  }
  redirect(`/workspace?${new URLSearchParams({ q, from, ...(sel && { sel }) })}`);
}

/** Enters the app at a given place, signing in as the Operations Analyst when the visitor has no session yet. */
export async function openApp(dest: "/home" | "/evaluation") {
  await ensureVisitor();
  redirect(dest === "/evaluation" ? "/evaluation#coverage" : "/home");
}
