import "server-only";
import { and, count, desc, eq, like, type SQL } from "drizzle-orm";
import { db, schema } from "@/server/db";

const { auditEvents, users } = schema;

export type AuditFilter = { runId?: string; authorization?: "denied"; verification?: "failed"; writesOnly?: boolean };

export async function listAudit(f: AuditFilter, opts: { page?: number; pageSize?: number } = {}) {
  const pageSize = opts.pageSize ?? 40;
  const page = Math.max(1, opts.page ?? 1);
  const c: SQL[] = [];
  if (f.runId) c.push(eq(auditEvents.runId, f.runId));
  if (f.authorization) c.push(eq(auditEvents.authorization, f.authorization));
  if (f.verification) c.push(eq(auditEvents.verification, f.verification));
  if (f.writesOnly) c.push(like(auditEvents.action, "%.%"), eq(auditEvents.authorization, "allowed"));
  const w = c.length ? and(...c) : undefined;
  const [rows, [{ total }], [{ denied }], [{ failed }]] = await Promise.all([
    db
      .select({ e: auditEvents, actorName: users.name, actorTitle: users.title })
      .from(auditEvents)
      .leftJoin(users, eq(users.id, auditEvents.actorId))
      .where(w)
      .orderBy(desc(auditEvents.createdAt), desc(auditEvents.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db.select({ total: count() }).from(auditEvents).where(w),
    db.select({ denied: count() }).from(auditEvents).where(eq(auditEvents.authorization, "denied")),
    db.select({ failed: count() }).from(auditEvents).where(eq(auditEvents.verification, "failed")),
  ]);
  return {
    rows: rows.map((r) => ({ ...r.e, actorName: r.actorName ?? r.e.actorId, actorTitle: r.actorTitle ?? "" })),
    total: Number(total),
    page,
    pageSize,
    totals: { denied: Number(denied), failed: Number(failed) },
  };
}
