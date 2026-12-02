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

/** Plain-English meaning of each permission, shown next to the id (sign-in, Team & roles). */
export const PERMISSION_LABEL: Record<Permission, string> = {
  "orders.read": "View orders",
  "orders.write": "Change orders",
  "products.read": "View products",
  "payments.read": "View payments",
  "payments.retry": "Retry failed payments",
  "payments.refund": "Refund payments",
  "inventory.read": "View stock",
  "inventory.write": "Draft restocks",
  "reports.read": "View reports",
  "reports.export": "Export reports",
  "tasks.write": "Open review tasks",
  "approvals.decide": "Approve or reject requests",
  "audit.read": "Read the activity log",
};

/** The permissions that tell the roles apart (everything else every role has). */
export const DISTINCT_PERMISSIONS = PERMISSIONS.filter((p) => !ROLES.every((r) => can(r, p)));

/** "Can / cannot" for a role, generated from the matrix the executor enforces. */
export function roleSummary(role: Role): { can: string[]; cannot: string[] } {
  return {
    can: ["Investigate, report and open review tasks", ...DISTINCT_PERMISSIONS.filter((p) => can(role, p)).map((p) => PERMISSION_LABEL[p])],
    cannot: DISTINCT_PERMISSIONS.filter((p) => !can(role, p)).map((p) => PERMISSION_LABEL[p]),
  };
}
