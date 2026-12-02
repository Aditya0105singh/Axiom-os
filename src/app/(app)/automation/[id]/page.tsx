import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, BarChart3, CreditCard, Eye, FileText, Flag, Lock, MousePointerClick, Package, PenLine, Sparkles, Telescope, Boxes, Zap } from "lucide-react";
import { requireUser } from "@/server/auth/current-user";
import { getDomainDetail } from "@/server/services/automation";
import { getEngineControl } from "@/server/services/control";
import { AUTONOMY, AUTONOMY_LABEL, GUARDRAILS, type DomainId } from "@/engine/domains";
import { TonePill, pillOutline, pillSolid } from "@/components/automation/autonomy-bar";
import { ActionsChart } from "@/components/automation/actions-chart";
import { PageHeader } from "@/components/app/page-header";
import { cn } from "@/lib/utils";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const d = await getDomainDetail((await params).id, await requireUser());
  return { title: d?.domain.title ?? "Automation" };
}

const ICON: Record<DomainId, React.ReactNode> = {
  payments: <CreditCard className="size-5" />,
  escalations: <Flag className="size-5" />,
  catalog: <Package className="size-5" />,
  stock: <Boxes className="size-5" />,
  reports: <FileText className="size-5" />,
  navigation: <MousePointerClick className="size-5" />,
};

const KIND_ICON = { observe: Eye, recommend: Sparkles, draft: PenLine, approve_first: Lock, autonomous: Zap } as const;

const time = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const initials = (n: string) =>
  n
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2);

export default async function DomainPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const [d, control] = await Promise.all([getDomainDetail(id, user), getEngineControl()]);
  if (!d) notFound();
  const t = d.today;
  const done = t.succeeded + t.failed + t.waiting || 1;
  const guardrails = GUARDRAILS[d.domain.id];

  return (
    <div className="w-full">
      <PageHeader
        title={d.domain.title}
        leading={
          <Link href="/automation" aria-label="Back to Automation" className="grid size-9 shrink-0 place-items-center rounded-full border hover:bg-muted">
            <ArrowLeft className="size-4" />
          </Link>
        }
        actions={
          <>
          <span className={cn("inline-flex h-9 items-center gap-2 rounded-full px-3 text-[13px] font-medium", control.paused ? "bg-warning-soft text-warning" : "bg-brand-soft text-brand")}>
            <span className={cn("relative h-[18px] w-8 rounded-full", control.paused ? "bg-warning/40" : "bg-brand")} aria-hidden>
              <span className={cn("absolute top-[3px] size-3 rounded-full bg-white transition-all", control.paused ? "left-[3px]" : "left-[17px]")} />
            </span>
            {control.paused ? "Writes paused" : "Domain active"}
          </span>
          <Link href="/settings?tab=ai#capabilities" className={pillOutline}>
            <Telescope className="size-3.5" /> Test in sandbox
          </Link>
          <Link href={`/workspace?${new URLSearchParams({ q: d.domain.objective, from: `/automation/${d.domain.id}` })}`} className={pillSolid}>
            <ArrowRight className="size-3.5" /> Plan objective
          </Link>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4 [&>section]:animate-in [&>section]:fade-in [&>section]:slide-in-from-bottom-2 [&>section]:fill-mode-both [&>section]:duration-500 [&>section:nth-child(2)]:delay-75 [&>section:nth-child(3)]:delay-150 [&>section:nth-child(4)]:delay-200">
          <section className="flex items-center gap-5 rounded-[22px] bg-hero p-5 text-hero-foreground">
            <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-brand text-brand-foreground">{ICON[d.domain.id]}</span>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-hero-muted">
                {d.domain.title} · {d.capabilities.length} registered capabilit{d.capabilities.length === 1 ? "y" : "ies"} · rules-v2
              </p>
              <p className="mt-1.5 text-[17px] leading-snug">{d.domain.mission}</p>
            </div>
          </section>

          <section className="rounded-[20px] bg-card p-5">
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {[
                { l: "Steps today", v: t.total, hint: `${d.capabilities.length} capabilities` },
                { l: "Succeeded", v: t.succeeded, hint: t.total ? `${Math.round((t.succeeded / t.total) * 100)}% of today` : "none yet", cls: "text-success" },
                { l: "Failed or blocked", v: t.failed, hint: "reasons in the audit trail" },
                { l: "Waiting", v: t.waiting, hint: t.oldestMin != null ? `oldest ${t.oldestMin < 60 ? `${t.oldestMin} min` : `${Math.round(t.oldestMin / 60)} h`}` : "nothing waiting", cls: "text-warning" },
              ].map((m) => (
                <div key={m.l}>
                  <dt className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">{m.l}</dt>
                  <dd className={cn("mt-1.5 text-[30px] font-medium leading-none tracking-tight tabular", m.cls)}>{m.v}</dd>
                  <dd className="mt-1 text-[11px] text-muted-foreground">{m.hint}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-4 flex h-1.5 gap-1" aria-hidden>
              <span className="rounded-full bg-success" style={{ flexGrow: t.succeeded || 0.001 }} />
              <span className="rounded-full bg-foreground/10" style={{ flexGrow: t.failed || (t.total ? 0.001 : 1) }} />
              <span className="rounded-full bg-warning" style={{ flexGrow: t.waiting || 0.001 }} />
            </div>
            <span className="sr-only">
              {t.succeeded} of {done} steps succeeded today
            </span>
          </section>

          <section className="rounded-[20px] bg-card p-5">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="text-[15px] font-semibold">What this domain can do</h2>
                <p className="text-[12px] text-muted-foreground">The highest autonomy each capability has, as enforced by the policy engine. Anything above Draft is logged.</p>
              </div>
              <Link href="/settings?tab=ai#capabilities" className="text-[12px] font-medium hover:underline">
                Edit limits
              </Link>
            </div>
            <ul className="space-y-2">
              {d.capabilities.map((c) => {
                const Icon = KIND_ICON[c.autonomy];
                return (
                  <li key={c.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-surface-row px-3.5 py-2.5">
                    <Icon className="size-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-medium">
                        {c.title}
                        {c.limited && <span className="ml-2 rounded bg-warning-soft px-1.5 py-0.5 text-[10px] font-medium text-warning">limited by policy</span>}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">{c.description}</p>
                    </div>
                    <div className="flex max-w-full overflow-x-auto rounded-lg bg-muted p-0.5 text-[11px]" role="img" aria-label={`Autonomy: ${AUTONOMY_LABEL[c.autonomy]}`}>
                      {AUTONOMY.map((a) => (
                        <span
                          key={a}
                          className={cn(
                            "inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1",
                            a === c.autonomy ? "bg-background font-medium text-foreground shadow-sm" : "text-muted-foreground",
                          )}
                        >
                          {a === "approve_first" && <Lock className="size-2.5" />}
                          {AUTONOMY_LABEL[a]}
                        </span>
                      ))}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="rounded-[20px] bg-card p-5">
            <div className="mb-4 flex flex-wrap items-center gap-4">
              <h2 className="flex items-center gap-2 text-[15px] font-semibold">
                <BarChart3 className="size-4 text-muted-foreground" /> Actions per day · last 30 days
              </h2>
              <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <span className="size-2 rounded-sm bg-foreground" /> Automatic
              </span>
              <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <span className="size-2 rounded-sm bg-brand" /> Needed approval
              </span>
            </div>
            <ActionsChart days={d.days} />
          </section>
        </div>

        <aside className="space-y-4 [&>section]:animate-in [&>section]:fade-in [&>section]:slide-in-from-bottom-2 [&>section]:fill-mode-both [&>section]:duration-500 [&>section]:delay-100 [&>section:nth-child(2)]:delay-200">
          <section className="rounded-[20px] bg-card p-5">
            <h2 className="text-[15px] font-semibold">Guardrails</h2>
            <p className="text-[12px] text-muted-foreground">Hard limits this domain can never cross.</p>
            <ul className="mt-3 space-y-3.5">
              {guardrails.map((g) => (
                <li key={g.title} className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-medium">{g.title}</p>
                    <p className="text-[11px] text-muted-foreground">{g.detail}</p>
                  </div>
                  <span
                    role="switch"
                    aria-checked={g.on}
                    aria-readonly
                    aria-label={`${g.title}: ${g.on ? "enforced" : "not done by design"}`}
                    title={g.on ? `Enforced in ${g.where}` : "Not done by design"}
                    className={cn("relative mt-0.5 h-5 w-9 shrink-0 rounded-full", g.on ? "bg-brand" : "bg-foreground/15")}
                  >
                    <span className={cn("absolute top-[3px] size-3.5 rounded-full bg-white shadow-sm", g.on ? "left-[19px]" : "left-[3px]")} />
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-[11px] text-muted-foreground">Rules live in code, so they can&apos;t be switched off from the UI.</p>
          </section>

          <section className="rounded-[20px] bg-card p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[15px] font-semibold">Recent decisions</h2>
              <Link href="/executions" className="inline-flex items-center gap-1 text-[12px] font-medium text-brand hover:underline">
                All <ArrowRight className="size-3" />
              </Link>
            </div>
            {d.decisions.length ? (
              <ul className="space-y-2">
                {d.decisions.map((r) => (
                  <li key={r.id}>
                    <Link href={`/executions/${r.id}`} className="flex gap-3 rounded-xl bg-surface-row p-3 hover:shadow-sm">
                      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#f4c7a1] to-[#c96f4a] text-[10px] font-semibold text-white">{initials(r.userName)}</span>
                      <div className="min-w-0">
                        <p className="line-clamp-2 text-[12px] font-medium">{r.text}</p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {r.userName} · {time(r.createdAt)}
                        </p>
                        <TonePill
                          className="mt-1.5"
                          tone={r.pending ? "pending" : r.status === "succeeded" ? (r.gated ? "auto" : "ok") : r.status === "failed" ? "failed" : "neutral"}
                        >
                          {r.pending ? "Pending approval" : r.status === "succeeded" ? (r.gated ? "Approved & verified" : "Ran unattended") : r.status.replace(/_/g, " ")}
                        </TonePill>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-xl bg-surface-row p-4 text-[12px] text-muted-foreground">No runs touched this domain in the last 30 days.</p>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
