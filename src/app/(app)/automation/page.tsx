import Link from "next/link";
import type { Metadata } from "next";
import { Check, CreditCard, FileText, Flag, Lock, MousePointerClick, Package, ScrollText, ShieldCheck, Boxes } from "lucide-react";
import { requireUser } from "@/server/auth/current-user";
import { getAutomationOverview } from "@/server/services/automation";
import { AUTONOMY_SUMMARY, type Autonomy } from "@/engine/domains";
import { AutonomyBar, StatusDot, TonePill, pillOutline } from "@/components/automation/autonomy-bar";
import { PauseControl } from "@/components/automation/pause-control";
import { formatNumber, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Automation" };

const ICON: Record<string, React.ReactNode> = {
  payments: <CreditCard className="size-4" />,
  escalations: <Flag className="size-4" />,
  catalog: <Package className="size-4" />,
  stock: <Boxes className="size-4" />,
  reports: <FileText className="size-4" />,
  navigation: <MousePointerClick className="size-4" />,
};

const TONE_LABEL = { waiting: "Waiting", auto: "Auto", failed: "Failed", blocked: "Blocked" } as const;

const time = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" });

export default async function AutomationPage() {
  const user = await requireUser();
  const o = await getAutomationOverview(user);
  const h = o.hero;
  const pct = (v: number | null) => (v == null ? "—" : formatPercent(v, 1));

  return (
    <div className="mx-auto max-w-[1180px]">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-[30px] font-semibold leading-tight tracking-[-0.02em]">Automation</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/audit" className={pillOutline}>
            <ScrollText className="size-3.5" /> Activity log
          </Link>
          <Link href="/settings#permissions" className={pillOutline}>
            <ShieldCheck className="size-3.5" /> Permissions
          </Link>
          <PauseControl
            paused={o.control.paused}
            impact={{ domains: o.cards.filter((c) => c.autonomyLevel >= 3).length, queued: h.awaiting, writers: o.cards.filter((c) => c.autonomyLevel >= 3).map((c) => c.title) }}
          />
        </div>
      </div>

      <section className="grid min-w-0 gap-4 rounded-[22px] bg-hero p-5 text-hero-foreground sm:p-6 lg:grid-cols-[minmax(0,1fr)_auto]">
        <div className="flex flex-col justify-between gap-6">
          <div>
            <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-hero-muted">
              <span className={cn("grid size-5 place-items-center rounded-full", o.control.paused ? "bg-warning/20" : "bg-brand/25")}>
                <span className={cn("size-2.5 rounded-full border-2", o.control.paused ? "border-warning" : "border-brand border-r-transparent")} />
              </span>
              {o.control.paused ? `Writes paused${o.control.byName ? ` by ${o.control.byName}` : ""}` : `${h.domainsActive} of ${o.cards.length} domains active · live`}
            </p>
            <p className="mt-4 max-w-xl text-[19px] leading-snug tracking-[-0.01em]">
              {h.runsToday ? (
                <>
                  {formatNumber(h.actionsToday)} actions today. {h.unattendedPct != null ? `${Math.round(h.unattendedPct * 100)}% of runs needed no human` : "No run needed a human"}, and {h.awaiting}{" "}
                  {h.awaiting === 1 ? "decision is" : "decisions are"} waiting for you.
                </>
              ) : (
                <>No objectives have run today yet. {h.awaiting ? `${h.awaiting} ${h.awaiting === 1 ? "decision is" : "decisions are"} waiting for you.` : "Plan one from the command bar."}</>
              )}
            </p>
            {o.control.paused && o.control.reason && <p className="mt-2 text-[13px] text-hero-muted">“{o.control.reason}”</p>}
          </div>
          <dl className="flex flex-wrap gap-x-10 gap-y-3">
            {[
              { l: "Runs today", v: formatNumber(h.runsToday) },
              { l: "Verified", v: pct(h.verifiedPct) },
              { l: "Override rate", v: pct(h.overridePct) },
              { l: "Awaiting you", v: String(h.awaiting), accent: true },
            ].map((m) => (
              <div key={m.l}>
                <dt className="text-[10px] font-semibold uppercase tracking-[0.1em] text-hero-muted">{m.l}</dt>
                <dd className={cn("mt-1 text-[22px] font-medium leading-none tabular", m.accent && "text-hero-accent")}>{m.v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="min-w-0 rounded-2xl bg-hero-panel p-4 lg:min-w-[200px]">
            <p className="mb-2.5 flex items-center gap-2 text-[13px] font-medium">
              <span className="grid size-4 place-items-center rounded-full bg-hero-accent text-hero">
                <Check className="size-3" strokeWidth={3} />
              </span>
              Runs on its own
            </p>
            <ul className="space-y-1.5 text-[12px] text-hero-muted">
              {o.own.map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <Check className="size-3 text-hero-accent" /> {t}
                </li>
              ))}
            </ul>
          </div>
          <div className="min-w-0 rounded-2xl bg-hero-panel p-4 lg:min-w-[200px]">
            <p className="mb-2.5 flex items-center gap-2 text-[13px] font-medium">
              <Lock className="size-3.5 text-brand" /> Asks you first
            </p>
            <ul className="space-y-1.5 text-[12px] text-hero-muted">
              {o.asks.map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <Lock className="size-3 text-brand" /> {t}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <ul className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {o.cards.map((c) => (
          <li key={c.id} className="min-w-0">
            <Link href={`/automation/${c.id}`} className="group flex h-full flex-col rounded-[20px] bg-card p-5 transition-shadow hover:shadow-[0_6px_24px_-10px_rgba(0,0,0,0.18)]">
              <div className="flex items-start justify-between">
                <span className="grid size-8 place-items-center rounded-lg bg-hero text-hero-foreground">{ICON[c.id]}</span>
                <StatusDot kind={c.status.kind} count={c.status.count} />
              </div>
              <h2 className="mt-3 text-[15px] font-semibold">{c.title}</h2>
              <p className="mt-0.5 text-[12px] text-muted-foreground">{c.description}</p>
              <dl className="mt-4 grid grid-cols-2 gap-3">
                {c.stats.map((s) => (
                  <div key={s.label}>
                    <dd className="text-[22px] font-medium leading-none tracking-tight tabular">{formatNumber(s.value)}</dd>
                    <dt className="mt-1 text-[11px] text-muted-foreground">{s.label}</dt>
                  </div>
                ))}
              </dl>
              <div className="mt-4 flex min-h-11 items-center gap-2.5 rounded-xl bg-surface-row px-3 py-2.5">
                {c.latest ? (
                  <>
                    <span className="font-mono text-[11px] text-muted-foreground">{time(c.latest.at)}</span>
                    <span className="min-w-0 flex-1 truncate text-[12px] font-medium">{c.latest.text}</span>
                    <TonePill tone={c.latest.tone}>{TONE_LABEL[c.latest.tone]}</TonePill>
                  </>
                ) : (
                  <span className="text-[12px] text-muted-foreground">No activity in the last 30 days</span>
                )}
              </div>
              <div className="mt-auto pt-4">
                <div className="mb-1.5 flex items-center justify-between text-[11px]">
                  <span className="text-muted-foreground">Autonomy</span>
                  <span className="font-medium">{AUTONOMY_SUMMARY[c.autonomy as Autonomy]}</span>
                </div>
                <AutonomyBar level={c.autonomyLevel} />
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
