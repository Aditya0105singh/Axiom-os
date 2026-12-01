import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/current-user";
import { AxiomWordmark } from "@/components/brand";
import { AccountPicker } from "./account-picker";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/automation");
  return (
    <main className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden overflow-hidden border-r bg-sidebar lg:flex lg:flex-col lg:justify-between lg:p-12">
        <AxiomWordmark className="text-lg" />
        <div className="max-w-md space-y-6">
          <h1 className="text-4xl font-semibold leading-tight tracking-tight">
            Stop navigating.
            <br />
            <span className="text-primary">Start accomplishing.</span>
          </h1>
          <p className="text-muted-foreground">
            State an objective. AXIOM compiles it into a typed goal, plans the shortest valid workflow, checks your
            permissions, previews every change and verifies the result against the database.
          </p>
          <ol className="space-y-3 text-sm">
            {[
              ["Compile", "Language becomes a typed, validated goal"],
              ["Plan", "Shortest valid path over registered capabilities"],
              ["Authorize", "Checked at plan, approval and execution"],
              ["Verify", "Outcome compared with real database state"],
            ].map(([t, d], i) => (
              <li key={t} className="flex gap-3">
                <span className="grid size-6 shrink-0 place-items-center rounded-md border bg-background font-mono text-xs text-muted-foreground">
                  {i + 1}
                </span>
                <span>
                  <span className="font-medium">{t}.</span> <span className="text-muted-foreground">{d}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
        <p className="text-xs text-muted-foreground">
          Sandbox environment. All data is synthetic; payment actions use a simulated gateway.
        </p>
      </section>

      <section className="flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md space-y-8">
          <div className="space-y-2">
            <AxiomWordmark className="text-lg lg:hidden" />
            <h2 className="text-2xl font-semibold tracking-tight">Choose a demo account</h2>
            <p className="text-sm text-muted-foreground">
              Each role has different permissions, so the same objective produces a different plan.
            </p>
          </div>
          <AccountPicker />
        </div>
      </section>
    </main>
  );
}
