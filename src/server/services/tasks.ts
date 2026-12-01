import "server-only";
import { and, count, desc, eq, sql, type SQL } from "drizzle-orm";
import { db, dbReady, schema } from "@/server/db";
import type { CurrentUser } from "@/server/auth/current-user";
import { ROLE_LABEL, type Role } from "@/server/auth/permissions";

const { tasks, payments, orders, users, auditEvents } = schema;

export async function listTasks(user: CurrentUser, f: { status?: "open" | "resolved"; mine?: boolean }, opts: { page?: number; pageSize?: number } = {}) {
  await dbReady();
  const pageSize = opts.pageSize ?? 30;
  const page = Math.max(1, opts.page ?? 1);
  const c: SQL[] = [];
  if (f.status) c.push(eq(tasks.status, f.status));
  if (f.mine) c.push(eq(tasks.assigneeRole, user.role));
  const w = c.length ? and(...c) : undefined;
  const [rows, [{ total }], counts] = await Promise.all([
    db
      .select({
        task: tasks,
        creator: users.name,
        orderNumber: sql<number | null>`(select ${orders.number} from ${payments} join ${orders} on ${orders.id} = ${payments.orderId} where ${payments.id} = ${tasks.entityId} limit 1)`,
      })
      .from(tasks)
      .leftJoin(users, eq(users.id, tasks.createdBy))
      .where(w)
      .orderBy(sql`case when ${tasks.status} = 'open' then 0 else 1 end`, desc(tasks.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db.select({ total: count() }).from(tasks).where(w),
    db.select({ status: tasks.status, n: count() }).from(tasks).where(f.mine ? eq(tasks.assigneeRole, user.role) : undefined).groupBy(tasks.status),
  ]);
  return {
    rows: rows.map((r) => ({
      ...r.task,
      creator: r.creator ?? r.task.createdBy,
      orderNumber: r.orderNumber,
      canResolve: r.task.status === "open" && r.task.assigneeRole === user.role,
      cannotReason: r.task.status !== "open" ? null : r.task.assigneeRole === user.role ? null : `Assigned to ${ROLE_LABEL[r.task.assigneeRole as Role] ?? r.task.assigneeRole}`,
    })),
    total: Number(total),
    page,
    pageSize,
    counts: Object.fromEntries(counts.map((x) => [x.status, Number(x.n)])) as Record<string, number>,
  };
}

/** Only the assigned role can resolve a task. The decision is atomic and audited. */
export async function resolveTask(user: CurrentUser, taskId: string, note: string) {
  await dbReady();
  const [t] = await db.select().from(tasks).where(eq(tasks.id, taskId));
  if (!t) throw new Error("Task not found");
  if (t.assigneeRole !== user.role) {
    await db.insert(auditEvents).values({ id: `evt_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`, runId: t.workflowRunId, actorId: user.id, action: "task.resolve", resourceType: "task", resourceId: t.id, authorization: "denied", verification: "n/a", detail: `${ROLE_LABEL[user.role]} is not the assignee (${t.assigneeRole})`, createdAt: new Date() });
    throw new Error(`Only a ${ROLE_LABEL[t.assigneeRole as Role] ?? t.assigneeRole} can resolve this task`);
  }
  const updated = await db
    .update(tasks)
    .set({ status: "resolved", resolvedBy: user.id, resolvedAt: new Date(), resolutionNote: note.slice(0, 280) || null })
    .where(and(eq(tasks.id, taskId), eq(tasks.status, "open")))
    .returning({ id: tasks.id });
  if (!updated.length) throw new Error("This task was already resolved");
  await db.insert(auditEvents).values({
    id: `evt_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`,
    runId: t.workflowRunId,
    actorId: user.id,
    action: "task.resolved",
    resourceType: "task",
    resourceId: t.id,
    authorization: "allowed",
    before: { status: "open" },
    after: { status: "resolved", note: note.slice(0, 280) || null },
    verification: "n/a",
    detail: t.title,
    createdAt: new Date(),
  });
}

export async function openTaskCount(role: Role) {
  const [{ n }] = await db.select({ n: count() }).from(tasks).where(and(eq(tasks.status, "open"), eq(tasks.assigneeRole, role)));
  return Number(n);
}
