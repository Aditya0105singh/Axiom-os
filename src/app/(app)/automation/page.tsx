import Link from "next/link";
import type { Metadata } from "next";
import { Check, CreditCard, FileText, Flag, Lock, MousePointerClick, Package, ScrollText, ShieldCheck, Boxes } from "lucide-react";
import { requireUser } from "@/server/auth/current-user";
import { getAutomationOverview } from "@/server/services/automation";
import { AUTONOMY_SUMMARY, type Autonomy } from "@/engine/domains";
import { AutonomyBar, StatusDot, TonePill, pillOutline } from "@/components/automation/autonomy-bar";
import { PauseControl } from "@/components/automation/pause-control";
import { PageHeader } from "@/components/app/page-header";
import { EngineRing } from "@/components/automation/engine-ring";
import { CountUp } from "@/components/app/count-up";
import { formatNumber } from "@/lib/format";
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

  return (
    <div className="w-full">
      <PageHeader
        title="Automation"
        actions={
          <>
          <Link href="/audit" className={pillOutline}>
            <ScrollText className="size-3.5" /> Activity log
          </Link>
          <Link href="/settings?tab=ai#capabilities" className={pillOutline}>
            <ShieldCheck className="size-3.5" /> Permissions
          </Link>
          <PauseControl
            paused={o.control.paused}
            impact={{ domains: o.cards.filter((c) => c.autonomyLevel >= 3).length, queued: h.awaiting, writers: o.cards.filter((c) => c.autonomyLevel >= 3).map((c) => c.title) }}
          />
          </>
        }
      />

      <section className="grid min-w-0 animate-in fade-in slide-in-from-bottom-2 fill-mode-both duration-500 ease-out gap-4 rounded-[22px] bg-hero p-5 text-hero-foreground lg:grid-cols-[minmax(0,1fr)_auto]">
        <div className="flex flex-col justify-between gap-5">
          <div>
            <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-hero-muted">
              <EngineRing paused={o.control.paused} className="size-5" />
              {o.control.paused ? `Writes paused${o.control.byName ? ` by ${o.control.byName}` : ""}` : `${h.domainsActive} of ${o.cards.length} domains active · live`}
            </p>
            <p className="mt-3.5 max-w-2xl text-[17px] leading-snug tracking-[-0.01em]">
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
          <dl className="flex flex-wrap gap-x-9 gap-y-3">
            {[
              { l: "Runs today", v: <CountUp value={h.runsToday} /> },
              { l: "Verified", v: h.verifiedPct == null ? "—" : <CountUp value={h.verifiedPct * 100} decimals={1} suffix="%" /> },
              { l: "Override rate", v: h.overridePct == null ? "—" : <CountUp value={h.overridePct * 100} decimals={1} suffix="%" /> },
              { l: "Awaiting you", v: <CountUp value={h.awaiting} />, accent: true },
            ].map((m) => (
              <div key={m.l}>
                <dt className="text-[10px] font-semibold uppercase tracking-[0.1em] text-hero-muted">{m.l}</dt>
                <dd className={cn("mt-1 text-[19px] font-medium leading-none tabular", m.accent && "text-hero-accent")}>{m.v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="min-w-0 rounded-2xl bg-hero-panel px-4 py-3.5 lg:min-w-[210px]">
            <p className="mb-2 flex items-center gap-2 text-[12px] font-medium">
              <span className="grid size-4 place-items-center rounded-full bg-hero-accent text-hero">
                <Check className="size-3" strokeWidth={3} />
              </span>
              Runs on its own
            </p>
            <ul className="space-y-1 text-[11.5px] text-hero-muted">
              {o.own.slice(0, 5).map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <Check className="size-3 text-hero-accent" /> {t}
                </li>
              ))}
            </ul>
          </div>
          <div className="min-w-0 rounded-2xl bg-hero-panel px-4 py-3.5 lg:min-w-[210px]">
            <p className="mb-2 flex items-center gap-2 text-[12px] font-medium">
              <Lock className="size-3.5 text-brand" /> Asks you first
            </p>
            <ul className="space-y-1 text-[11.5px] text-hero-muted">
              {o.asks.slice(0, 5).map((t) => (
                <li key={t.label} className="flex items-center gap-2">
                  <Lock className="size-3 text-brand" /> {t.label}
                  {t.tag && <span className="rounded bg-white/10 px-1 text-[10px] text-hero-foreground/85">{t.tag}</span>}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <ul className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {o.cards.map((c) => (
          <li
            key={c.id}
            className="min-w-0 animate-in fade-in slide-in-from-bottom-3 fill-mode-both duration-500 ease-out"
            style={{ animationDelay: `${120 + o.cards.indexOf(c) * 60}ms` }}
          >
            <Link href={`/automation/${c.id}`} className="group flex h-full flex-col rounded-[20px] bg-card px-4 pb-4 pt-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:bg-background hover:shadow-[0_14px_34px_-16px_rgba(0,0,0,0.3)] hover:ring-1 hover:ring-border active:translate-y-0">
              <div className="flex items-start justify-between">
                <span className="grid size-8 place-items-center rounded-lg bg-hero text-hero-foreground [&_svg]:size-4">{ICON[c.id]}</span>
                <StatusDot kind={c.status.kind} count={c.status.count} />
              </div>
              <h2 className="mt-2.5 text-[14px] font-semibold">{c.title}</h2>
              <p className="mt-0.5 truncate text-[11.5px] text-muted-foreground">{c.description}</p>
              <dl className="mt-3 grid grid-cols-2 gap-3">
                {c.stats.map((s) => (
                  <div key={s.label}>
                    <dd className="text-[20px] font-medium leading-none tracking-tight tabular">
                      <CountUp value={s.value} />
                    </dd>
                    <dt className="mt-1 text-[11px] text-muted-foreground">{s.label}</dt>
                  </div>
                ))}
              </dl>
              <div className="mt-3 flex min-h-10 items-center gap-2.5 rounded-xl bg-surface-row px-3 py-2">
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
              <div className="mt-auto pt-3">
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
