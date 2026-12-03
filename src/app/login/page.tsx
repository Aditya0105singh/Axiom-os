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
  { icon: Lock, t: "Authorize", d: "Checked at plan, approval and every write" },
  { icon: BadgeCheck, t: "Verify", d: "Outcome compared with the database" },
];

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/home");
  return (
    <main className="min-h-dvh bg-backdrop p-2 sm:p-3">
      <div className="grid min-h-[calc(100dvh-16px)] overflow-hidden rounded-[28px] bg-background shadow-[0_12px_40px_-12px_rgba(0,0,0,0.12)] ring-1 ring-black/[0.04] sm:min-h-[calc(100dvh-24px)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] dark:ring-white/[0.06]">
        <section className="hero-glow relative m-2 hidden flex-col overflow-hidden rounded-[22px] bg-hero p-10 text-hero-foreground ring-1 ring-white/5 lg:flex xl:p-12">
          {/* Faint dot grid, fading out toward the bottom. */}
          <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.22] [background-image:radial-gradient(rgba(255,255,255,0.35)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_bottom,black,transparent_70%)]" />
          <Link href="/" className="relative w-fit">
            <AxiomWordmark inverted className="text-lg" />
          </Link>

          <div className="relative my-auto max-w-[520px] py-10">
            <p className="inline-flex items-center gap-2 rounded-full bg-white/[0.06] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-hero-muted ring-1 ring-white/10">
              <EngineRing paused={false} className="size-3.5" /> Intent-native operations
            </p>
            <h1 className="mt-6 text-[clamp(40px,3.6vw,56px)] font-semibold leading-[1.02] tracking-[-0.035em]">
              Stop navigating.
              <br />
              <span className="neon-text text-hero-accent">Start accomplishing.</span>
            </h1>
            <p className="mt-5 max-w-[440px] text-[15.5px] leading-relaxed text-hero-muted">
              State an objective. AXIOM plans the shortest valid workflow, checks your permissions, previews every change and verifies the result against the database.
            </p>

            <ol className="mt-9 grid grid-cols-2 gap-2.5">
              {STEPS.map((s, i) => (
                <li key={s.t} className="group rounded-2xl bg-hero-panel/80 p-4 ring-1 ring-white/[0.06] backdrop-blur-sm transition-colors hover:ring-hero-accent/40">
                  <div className="flex items-center justify-between">
                    <span className="grid size-8 place-items-center rounded-lg bg-hero-accent/10 text-hero-accent ring-1 ring-hero-accent/25">
                      <s.icon className="size-4" />
                    </span>
                    <span className="font-mono text-[11px] text-hero-muted">0{i + 1}</span>
                  </div>
                  <p className="mt-3 text-[14px] font-medium">{s.t}</p>
                  <p className="mt-0.5 text-[12.5px] leading-snug text-hero-muted">{s.d}</p>
                </li>
              ))}
            </ol>
          </div>

          <p className="relative flex items-center gap-2 text-[12px] text-hero-muted">
            <ShieldCheck className="size-3.5 text-hero-accent" /> Sandbox environment. All data is synthetic; payments use a simulated gateway.
          </p>
        </section>

        <section className="flex items-center justify-center px-6 py-10 sm:px-12">
          <div className="w-full max-w-[480px]">
            <Link href="/" className="mb-8 inline-block lg:hidden">
              <AxiomWordmark className="text-lg" />
            </Link>
            <p className="inline-flex items-center gap-2 rounded-full bg-card px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground ring-1 ring-border">
              <span className="size-1.5 rounded-full bg-brand neon-dot" aria-hidden /> Sandbox demo access
            </p>
            <h2 className="mt-4 text-[32px] font-semibold leading-tight tracking-[-0.025em]">Choose a demo account</h2>
            <p className="mt-2 text-[14.5px] leading-relaxed text-muted-foreground">Each role sees a different plan for the same objective. You can switch roles any time from your avatar.</p>
            <div className="mt-7">
              <AccountPicker />
            </div>
            <p className="mt-6 flex items-start gap-2 text-[12px] leading-relaxed text-muted-foreground">
              <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden /> No sign-up and no passwords. These are seeded demo identities; the session is a signed cookie.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
