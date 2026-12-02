import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BadgeCheck, GitBranch, ListChecks, Lock, ShieldCheck } from "lucide-react";
import { getCurrentUser } from "@/server/auth/current-user";
import { AxiomWordmark } from "@/components/brand";
import { EngineRing } from "@/components/app/engine-ring";
import { AccountPicker } from "./account-picker";

export const metadata: Metadata = { title: "Sign in" };

const STEPS = [
  { icon: ListChecks, t: "Compile", d: "Language becomes a typed, validated goal" },
  { icon: GitBranch, t: "Plan", d: "Shortest valid path over registered capabilities" },
  { icon: Lock, t: "Authorize", d: "Checked at plan, approval and before every write" },
  { icon: BadgeCheck, t: "Verify", d: "Outcome compared with real database state" },
];

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/home");
  return (
    <main className="min-h-screen bg-backdrop p-2 sm:p-3">
      <div className="grid min-h-[calc(100vh-16px)] overflow-hidden rounded-[28px] bg-background shadow-[0_12px_40px_-12px_rgba(0,0,0,0.12)] ring-1 ring-black/[0.04] sm:min-h-[calc(100vh-24px)] lg:grid-cols-[1.05fr_1fr]">
        <section className="relative m-2 hidden flex-col justify-between overflow-hidden rounded-[22px] bg-hero p-10 text-hero-foreground lg:flex">
          <Link href="/" className="w-fit">
            <AxiomWordmark inverted className="text-lg" />
          </Link>
          <div className="max-w-md">
            <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-hero-muted">
              <EngineRing paused={false} className="size-4" /> Intent-native operations
            </p>
            <h1 className="mt-4 text-[44px] font-semibold leading-[1.04] tracking-[-0.03em]">
              Stop navigating.
              <br />
              <span className="text-hero-accent">Start accomplishing.</span>
            </h1>
            <p className="mt-5 text-[15px] leading-relaxed text-hero-muted">
              State an objective. AXIOM compiles it, plans the shortest valid workflow, checks your permissions, previews every change and verifies the result against the database.
            </p>
            <ol className="mt-8 grid gap-2">
              {STEPS.map((s, i) => (
                <li key={s.t} className="flex items-center gap-3 rounded-2xl bg-hero-panel px-4 py-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/10">
                    <s.icon className="size-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="text-[13px] font-medium">{s.t}</span>
                    <span className="block text-[12px] text-hero-muted">{s.d}</span>
                  </span>
                  <span className="ml-auto font-mono text-[11px] text-hero-muted">0{i + 1}</span>
                </li>
              ))}
            </ol>
          </div>
          <p className="flex items-center gap-2 text-[12px] text-hero-muted">
            <ShieldCheck className="size-3.5" /> Sandbox environment. All data is synthetic; payment actions use a simulated gateway.
          </p>
        </section>

        <section className="flex items-center justify-center p-6 sm:p-12">
          <div className="w-full max-w-[460px]">
            <Link href="/" className="mb-8 inline-block lg:hidden">
              <AxiomWordmark className="text-lg" />
            </Link>
            <p className="inline-flex items-center gap-1.5 rounded-full bg-card px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">Sandbox demo access</p>
            <h2 className="mt-2 text-[30px] font-semibold leading-tight tracking-[-0.02em]">Choose a demo account</h2>
            <p className="mt-2 text-[14px] text-muted-foreground">
              <span className="font-medium text-foreground">Try the same objective as two roles and the plan changes.</span> Switch roles any time from your avatar.
            </p>
            <div className="mt-7">
              <AccountPicker />
            </div>
            <p className="mt-6 text-[12px] text-muted-foreground">No sign-up and no passwords: these are seeded demo identities, and the session is a signed cookie.</p>
          </div>
        </section>
      </div>
    </main>
  );
}
