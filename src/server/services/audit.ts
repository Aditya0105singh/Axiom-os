import "server-only";
import { and, count, desc, eq, inArray, like, sql, type SQL } from "drizzle-orm";
import { db, schema } from "@/server/db";

const { auditEvents, users } = schema;

export type AuditFilter = { runId?: string; authorization?: "denied"; verification?: "failed" | "passed"; writesOnly?: boolean; actions?: string[] };

export async function listAudit(f: AuditFilter, opts: { page?: number; pageSize?: number } = {}) {
  const pageSize = opts.pageSize ?? 40;
  const page = Math.max(1, opts.page ?? 1);
  const c: SQL[] = [];
  if (f.runId) c.push(eq(auditEvents.runId, f.runId));
  if (f.authorization) c.push(eq(auditEvents.authorization, f.authorization));
  if (f.verification) c.push(eq(auditEvents.verification, f.verification));
  if (f.actions) c.push(inArray(auditEvents.action, f.actions.length ? f.actions : ["__none__"]));
  if (f.writesOnly) c.push(like(auditEvents.action, "%.%"), eq(auditEvents.authorization, "allowed"));
  const w = c.length ? and(...c) : undefined;
  const [rows, [{ total }], [t]] = await Promise.all([
    db
      .select({ e: auditEvents, actorName: users.name, actorTitle: users.title })
      .from(auditEvents)
      .leftJoin(users, eq(users.id, auditEvents.actorId))
      .where(w)
      .orderBy(desc(auditEvents.createdAt), desc(auditEvents.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db.select({ total: count() }).from(auditEvents).where(w),
    db
      .select({
        all: sql<number>`count(*)::int`,
        denied: sql<number>`count(*) filter (where ${auditEvents.authorization} = 'denied')::int`,
        failed: sql<number>`count(*) filter (where ${auditEvents.verification} = 'failed')::int`,
        passed: sql<number>`count(*) filter (where ${auditEvents.verification} = 'passed')::int`,
        approvals: sql<number>`count(*) filter (where ${auditEvents.action} = 'approval.decide' and ${auditEvents.authorization} = 'allowed')::int`,
      })
      .from(auditEvents),
  ]);
  return {
    rows: rows.map((r) => ({ ...r.e, actorName: r.actorName ?? r.e.actorId, actorTitle: r.actorTitle ?? "" })),
    total: Number(total),
    page,
    pageSize,
    totals: { all: Number(t.all), denied: Number(t.denied), failed: Number(t.failed), passed: Number(t.passed), approvals: Number(t.approvals) },
  };
}

/** One event with what it links to: actor, the approvals of its run, and the run's Passport. */
export async function getAuditEvent(id: string) {
  const [r] = await db.select({ e: auditEvents, actorName: users.name, actorTitle: users.title }).from(auditEvents).leftJoin(users, eq(users.id, auditEvents.actorId)).where(eq(auditEvents.id, id));
  if (!r) return null;
  const e = r.e;
  const apr = e.runId
    ? await db
        .select({ id: schema.approvals.id, decision: schema.approvals.decision })
        .from(schema.approvals)
        .where(sql`${schema.approvals.runId} = ${e.runId} or ${schema.approvals.childRunId} = ${e.runId}${e.resourceType === "approval" && e.resourceId ? sql` or ${schema.approvals.id} = ${e.resourceId}` : sql``}`)
    : e.resourceType === "approval" && e.resourceId
      ? await db.select({ id: schema.approvals.id, decision: schema.approvals.decision }).from(schema.approvals).where(eq(schema.approvals.id, e.resourceId))
      : [];
  return { ...e, actorName: r.actorName ?? e.actorId, actorTitle: r.actorTitle ?? "", approvals: apr };
}
