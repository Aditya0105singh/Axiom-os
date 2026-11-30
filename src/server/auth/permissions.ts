export const ROLES = ["analyst", "ops_manager", "finance_manager"] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  "orders.read",
  "orders.write",
  "products.read",
  "payments.read",
  "payments.retry",
  "payments.refund",
  "inventory.read",
  "inventory.write",
  "reports.read",
  "reports.export",
  "tasks.write",
  "approvals.decide",
  "audit.read",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const READ: Permission[] = [
  "orders.read",
  "products.read",
  "payments.read",
  "inventory.read",
  "reports.read",
  "reports.export",
  "tasks.write",
  "audit.read",
];

/** Single source of truth for authorization. Used by pages, services and the policy engine. */
export const ROLE_PERMISSIONS: Record<Role, ReadonlySet<Permission>> = {
  analyst: new Set(READ),
  ops_manager: new Set([...READ, "orders.write", "inventory.write", "approvals.decide"]),
  finance_manager: new Set([...READ, "payments.retry", "payments.refund", "approvals.decide"]),
};

export const ROLE_LABEL: Record<Role, string> = {
  analyst: "Operations Analyst",
  ops_manager: "Operations Manager",
  finance_manager: "Finance Manager",
};

export function can(role: Role, permission: Permission) {
  return ROLE_PERMISSIONS[role].has(permission);
}
