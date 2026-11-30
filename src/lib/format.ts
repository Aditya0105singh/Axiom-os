const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const inr2 = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num = new Intl.NumberFormat("en-IN");
const compact = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });

export const formatINR = (n: number, exact = false) => (exact ? inr2 : inr).format(n);
export const formatNumber = (n: number) => num.format(n);
export const formatCompactINR = (n: number) => `₹${compact.format(n)}`;
export const formatPercent = (n: number, digits = 1) => `${(n * 100).toFixed(digits)}%`;

const dtf = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
const df = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
export const formatDateTime = (d: Date | string) => dtf.format(new Date(d));
export const formatDate = (d: Date | string) => df.format(new Date(d));

export function formatRelative(d: Date | string, now = Date.now()) {
  const s = Math.round((now - new Date(d).getTime()) / 1000);
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const days = Math.round(h / 24);
  return days < 30 ? `${days}d ago` : formatDate(d);
}

export const FAILURE_LABEL: Record<string, string> = {
  gateway_timeout: "Gateway timeout",
  bank_unavailable: "Bank unavailable",
  insufficient_funds: "Insufficient funds",
  card_declined: "Card declined",
  expired_card: "Expired card",
  fraud_suspected: "Fraud suspected",
};

export const ORDER_STATUS_LABEL: Record<string, string> = {
  pending: "Pending",
  payment_failed: "Payment failed",
  paid: "Paid",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
  refunded: "Refunded",
};

export const PAYMENT_STATUS_LABEL: Record<string, string> = {
  succeeded: "Succeeded",
  failed: "Failed",
  retry_pending: "Retry pending",
  refunded: "Refunded",
};

export const METHOD_LABEL: Record<string, string> = { upi: "UPI", card: "Card", netbanking: "Net banking", wallet: "Wallet" };
