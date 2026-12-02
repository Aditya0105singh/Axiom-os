import "server-only";
import { eq } from "drizzle-orm";
import { db, dbReady, schema } from "@/server/db";

export type ReportData = {
  title: string;
  period: { label: string; display?: string; timezone?: string; from: string; to: string };
  filters?: { revenueStatuses: string[]; soldStatuses: string[]; category: string | null };
  revenue: number;
  revenuePaise?: number;
  orders: number;
  aov: number;
  refunds: number;
  refundAmount: number;
  cancelled: number;
  failedPayments: number;
  failedAmount: number;
  categories: { category: string; revenue: number; revenuePaise?: number; units: number; returned: number; returnRate: number }[];
};

export async function getReport(id: string) {
  await dbReady();
  const [r] = await db.select().from(schema.reports).where(eq(schema.reports.id, id));
  return r ? { ...r, data: r.data as ReportData } : null;
}

const cell = (v: string | number) => {
  const s = String(v);
  // Neutralise spreadsheet formula injection and quote when needed.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export function reportToCsv(d: ReportData) {
  const rows: (string | number)[][] = [
    ["Report", d.title],
    ["Period", d.period.display ?? d.period.label, d.period.from, d.period.to],
    [],
    ["Metric", "Value"],
    ["Revenue (INR)", d.revenue.toFixed(2)],
    ["Orders", d.orders],
    ["Average order value (INR)", d.aov.toFixed(2)],
    ["Refunded orders", d.refunds],
    ["Refunded amount (INR)", d.refundAmount.toFixed(2)],
    ["Cancelled orders", d.cancelled],
    ["Failed payments", d.failedPayments],
    ["Failed payment amount (INR)", d.failedAmount.toFixed(2)],
    [],
    ["Category", "Revenue (INR)", "Units", "Returned units", "Return rate"],
    ...d.categories.map((c) => [c.category, c.revenue.toFixed(2), c.units, c.returned, (c.returnRate * 100).toFixed(2) + "%"]),
  ];
  return rows.map((r) => r.map(cell).join(",")).join("\r\n");
}
