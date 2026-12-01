import type { Metadata } from "next";
import Link from "next/link";
import { Bot, Cpu, FlaskConical, Palette, ScrollText, UserRound, Users } from "lucide-react";
import { db, schema } from "@/server/db";
import { getEngineControl } from "@/server/services/control";
import { getAutonomyPolicy, getPolicies } from "@/server/services/policy-settings";
import { readParams, type RawSearchParams } from "@/lib/search-params";
import { allowedLevels, effectiveLevel, EDITABLE } from "@/engine/autonomy-policy";
import { DOMAINS, capabilityAutonomy, domainOf, getDomain } from "@/engine/domains";
import { AiSettings } from "./ai-settings";
import { Check, Minus } from "lucide-react";
import { requireUser } from "@/server/auth/current-user";
import { PERMISSIONS, ROLES, ROLE_LABEL, can } from "@/server/auth/permissions";
import { CAPABILITIES } from "@/engine/registry";
import { STALE_RUN_MS } from "@/engine/pipeline";
import { MAX_RETRIES, RETRYABLE_CODES } from "@/server/rules/payments";
import { PageHeader } from "@/components/app/page-header";
import { cn } from "@/lib/utils";
import { eq } from "drizzle-orm";
import { ResetDemo, ThemeChoice } from "./settings-controls";

export const metadata: Metadata = { title: "Settings" };

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4 rounded-[20px] bg-card p-5 md:grid-cols-[220px_minmax(0,1fr)]">
      <div>
        <h2 className="text-sm font-semibold">{title}</h2>
        {description && <p className="mt-1 text-xs text-muted-foreground">{description}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2 py-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

const TABS = [
  { id: "profile", label: "Profile", icon: UserRound },
  { id: "team", label: "Team & roles", icon: Users },
  { id: "ai", label: "AI & automation", icon: Bot },
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "sandbox", label: "Sandbox", icon: FlaskConical },
  { id: "engine", label: "Engine", icon: Cpu },
] as const;
type Tab = (typeof TABS)[number]["id"];

function SettingsNav({ tab }: { tab: Tab }) {
  return (
    <nav aria-label="Settings sections" className="h-fit min-w-0 rounded-[20px] bg-card p-2 lg:sticky lg:top-4">
      <ul className="flex gap-1 overflow-x-auto lg:flex-col">
        {TABS.map((t) => (
          <li key={t.id}>
            <Link
              href={`/settings?tab=${t.id}`}
              aria-current={t.id === tab ? "page" : undefined}
              className={cn(
                "flex h-9 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-xl px-3 text-[13px]",
                t.id === tab ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <t.icon className="size-4" /> {t.label}
            </Link>
          </li>
        ))}
        <li>
          <Link href="/audit" className="flex h-9 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-xl px-3 text-[13px] text-muted-foreground hover:text-foreground">
            <ScrollText className="size-4" /> Activity log
          </Link>
        </li>
      </ul>
    </nav>
  );
}

export default async function SettingsPage({ searchParams }: { searchParams: RawSearchParams }) {
  const user = await requireUser();
  const p = await readParams(searchParams);
  const tab: Tab = (TABS.find((t) => t.id === p.tab)?.id ?? "ai") as Tab;
  const llm = Boolean(process.env.GEMINI_API_KEY);
  const nav = <SettingsNav tab={tab} />;

  if (tab === "ai") {
    const [policy, policies, control, people, pending] = await Promise.all([
      getAutonomyPolicy(),
      getPolicies(),
      getEngineControl(),
      db.select({ name: schema.users.name, title: schema.users.title, role: schema.users.role }).from(schema.users),
      db.select({ id: schema.approvals.id }).from(schema.approvals).where(eq(schema.approvals.decision, "pending")),
    ]);
    const caps = EDITABLE.map((c) => {
      const d = domainOf(c.id);
      return { id: c.id, title: c.title, domain: d ? getDomain(d)!.title : "", levels: allowedLevels(c), max: capabilityAutonomy(c), live: effectiveLevel(c, policy) };
    });
    // Approvers come from the permission each approval gate requires: whoever holds it can decide.
    const holders = (perm: Parameters<typeof can>[1]) => people.filter((u) => can(u.role, perm) && can(u.role, "approvals.decide")).map((u) => ({ name: u.name, title: u.title }));
    const approvers = [
      ...CAPABILITIES.filter((c) => c.approval && c.permission).map((c) => ({ action: c.title, permission: c.permission!, who: holders(c.permission!) })),
      // Handoffs created by "Hand retries to Finance" carry the retry permission as their requirement.
      { action: "Retry handoffs from analysts", permission: "payments.retry", who: holders("payments.retry") },
    ];
    const writers = DOMAINS.filter((d) => d.capabilities.some((id) => EDITABLE.some((c) => c.id === id && c.mutates)));
    return (
      <div className="w-full">
        <AiSettings
          nav={nav}
          caps={caps}
          canEdit={can(user.role, "approvals.decide")}
          paused={control.paused}
          impact={{ domains: writers.length, queued: pending.length, writers: writers.map((d) => d.title) }}
          approvers={approvers}
          policies={policies}
        />
      </div>
    );
  }

  return (
    <div className="w-full">
      <PageHeader title="Settings" />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[200px_minmax(0,1fr)]">
        {nav}
        <div className="min-w-0 space-y-4">
          {tab === "profile" && (
            <>
      <Section title="Profile" description="Demo accounts are seeded. Switch role from the user menu to see how plans change.">
        <dl className="divide-y rounded-xl border bg-card px-4">
          <Row label="Name">{user.name}</Row>
          <Row label="Email">{user.email}</Row>
          <Row label="Role">{user.title}</Row>
        </dl>
      </Section>
            </>
          )}
          {tab === "team" && (
            <>
      <Section title="Roles and permissions" description="The single source of truth used by pages, services and the policy engine at plan, approval and execution time.">
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full text-xs">
            <caption className="sr-only">Permissions granted to each role</caption>
            <thead>
              <tr className="border-b">
                <th scope="col" className="px-3 py-2 text-left font-medium text-muted-foreground">
                  Permission
                </th>
                {ROLES.map((r) => (
                  <th key={r} scope="col" className={cn("px-3 py-2 text-center font-medium", r === user.role ? "text-primary" : "text-muted-foreground")}>
                    {ROLE_LABEL[r]}
                    {r === user.role && <span className="block text-[10px] font-normal">you</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {PERMISSIONS.map((p) => (
                <tr key={p}>
                  <th scope="row" className="px-3 py-1.5 text-left font-mono font-normal">
                    {p}
                  </th>
                  {ROLES.map((r) => (
                    <td key={r} className={cn("px-3 py-1.5 text-center", r === user.role && "bg-primary/5")}>
                      {can(r, p) ? <Check className="mx-auto size-3.5 text-success" aria-label="Granted" /> : <Minus className="mx-auto size-3.5 text-muted-foreground/50" aria-label="Not granted" />}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
            </>
          )}
          {tab === "appearance" && (
            <>
      <Section title="Appearance" description="Stored in this browser only.">
        <ThemeChoice />
      </Section>
            </>
          )}
          {tab === "sandbox" && (
            <>
      <Section title="Sandbox" description="Everything here is synthetic. Resetting restores payments, tasks, approvals and workflow history for everyone using this demo.">
        <dl className="divide-y rounded-xl border bg-card px-4">
          <Row label="Data">Seeded, fictional brands, INR, timestamps re-anchored to now</Row>
          <Row label="Payment gateway">Simulated sandbox with deterministic outcomes and fault injection</Row>
          <Row label="Retryable failure codes">{[...RETRYABLE_CODES].map((c) => c.replace(/_/g, " ")).join(", ")}</Row>
          <Row label="Maximum retries per payment">{MAX_RETRIES}</Row>
        </dl>
        <div className="mt-3">
          <ResetDemo />
        </div>
      </Section>
            </>
          )}
          {tab === "engine" && (
            <>
      <Section title="Engine" description="How objectives are interpreted and executed on this deployment.">
        <dl className="divide-y rounded-xl border bg-card px-4">
          <Row label="Intent compiler">Deterministic rules compiler (always runs first)</Row>
          <Row label="Language model fallback">{llm ? `Enabled · ${process.env.GEMINI_MODEL ?? "gemini-2.5-flash"}, output scope-guarded` : "Off · no API key configured"}</Row>
          <Row label="Registered capabilities">{CAPABILITIES.length}</Row>
          <Row label="Planner">Uniform-cost search over abstract facts</Row>
          <Row label="Interrupted run recovery">after {STALE_RUN_MS / 1000} s without a heartbeat</Row>
        </dl>
      </Section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
