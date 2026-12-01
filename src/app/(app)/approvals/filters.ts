export const APPROVAL_FILTERS = ["pending", "approved", "rejected", "expired", "all"] as const;
export type ApprovalFilter = (typeof APPROVAL_FILTERS)[number];
