import type { Metadata } from "next";
import { Check, Minus } from "lucide-react";
import { requireUser } from "@/server/auth/current-user";
import { PERMISSIONS, ROLES, ROLE_LABEL, can } from "@/server/auth/permissions";
import { CAPABILITIES } from "@/engine/registry";
import { STALE_RUN_MS } from "@/engine/pipeline";
import { MAX_RETRIES, RETRYABLE_CODES } from "@/server/rules/payments";
import { PageHeader } from "@/components/app/page-header";
import { cn } from "@/lib/utils";
import { ResetDemo, ThemeChoice } from "./settings-controls";

export const metadata: Metadata = { title: "Settings" };

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4 border-t py-6 first:border-t-0 first:pt-0 md:grid-cols-[240px_minmax(0,1fr)]">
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

export default async function SettingsPage() {
  const user = await requireUser();
  const llm = Boolean(process.env.GEMINI_API_KEY);
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Settings" description="Read-only configuration for this sandbox, plus your theme. Roles and permissions are enforced on the server from this matrix." />

      <Section title="Profile" description="Demo accounts are seeded. Switch role from the user menu to see how plans change.">
        <dl className="divide-y rounded-xl border bg-card px-4">
          <Row label="Name">{user.name}</Row>
          <Row label="Email">{user.email}</Row>
          <Row label="Role">{user.title}</Row>
        </dl>
      </Section>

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

      <Section title="Appearance" description="Stored in this browser only.">
        <ThemeChoice />
      </Section>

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

      <Section title="Engine" description="How objectives are interpreted and executed on this deployment.">
        <dl className="divide-y rounded-xl border bg-card px-4">
          <Row label="Intent compiler">Deterministic rules compiler (always runs first)</Row>
          <Row label="Language model fallback">{llm ? `Enabled · ${process.env.GEMINI_MODEL ?? "gemini-2.5-flash"}, output scope-guarded` : "Off · no API key configured"}</Row>
          <Row label="Registered capabilities">{CAPABILITIES.length}</Row>
          <Row label="Planner">Uniform-cost search over abstract facts</Row>
          <Row label="Interrupted run recovery">after {STALE_RUN_MS / 1000} s without a heartbeat</Row>
        </dl>
      </Section>
    </div>
  );
}
