import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, dbReady, schema } from "@/server/db";
import { readSessionUserId } from "./session";
import { can, type Permission, type Role } from "./permissions";

export type CurrentUser = { id: string; name: string; email: string; role: Role; title: string };

/** Data access layer entry point: the only way server code learns who the user is. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const id = await readSessionUserId();
  if (!id) return null;
  await dbReady();
  const [u] = await db.select().from(schema.users).where(eq(schema.users.id, id)).limit(1);
  return u ?? null;
});

export async function requireUser(): Promise<CurrentUser> {
  const u = await getCurrentUser();
  if (!u) redirect("/login");
  return u;
}

export class AuthorizationError extends Error {
  constructor(public permission: Permission) {
    super(`Missing permission: ${permission}`);
  }
}

export async function requirePermission(permission: Permission): Promise<CurrentUser> {
  const u = await requireUser();
  if (!can(u.role, permission)) throw new AuthorizationError(permission);
  return u;
}
