import { cn } from "@/lib/utils";
import { FAILURE_LABEL, ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL } from "@/lib/format";

export type Tone = "neutral" | "success" | "warning" | "danger" | "info" | "accent";

const TONE: Record<Tone, string> = {
  neutral: "bg-muted text-muted-foreground",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-[color-mix(in_oklch,var(--warning),var(--foreground)_35%)]",
  danger: "bg-danger-soft text-destructive",
  info: "bg-info-soft text-info",
  accent: "bg-brand-soft text-brand",
};

export function Pill({ tone = "neutral", children, className, dot = true }: { tone?: Tone; children: React.ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={cn("inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-md px-2 text-[11.5px] font-medium", TONE[tone], className)}>
      {dot && <span className="size-1.5 rounded-full bg-current" aria-hidden />}
      {children}
    </span>
  );
}

const ORDER_TONE: Record<string, Tone> = {
  pending: "neutral",
  payment_failed: "danger",
  paid: "info",
  shipped: "accent",
  delivered: "success",
  cancelled: "neutral",
  refunded: "warning",
};
const PAYMENT_TONE: Record<string, Tone> = { succeeded: "success", failed: "danger", retry_pending: "warning", refunded: "warning" };

export const OrderStatus = ({ status }: { status: string }) => <Pill tone={ORDER_TONE[status] ?? "neutral"}>{ORDER_STATUS_LABEL[status] ?? status}</Pill>;
export const PaymentStatus = ({ status }: { status: string }) => (
  <Pill tone={PAYMENT_TONE[status] ?? "neutral"}>{PAYMENT_STATUS_LABEL[status] ?? status}</Pill>
);
export const FailureReason = ({ code }: { code: string | null }) =>
  code ? <span className="text-sm">{FAILURE_LABEL[code] ?? code}</span> : <span className="text-muted-foreground">—</span>;
