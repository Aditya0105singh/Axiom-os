import Link from "next/link";
import { BadgeCheck, CircleDashed, X } from "lucide-react";
import { COVERAGE_MAP } from "@/engine/benchmark/coverage-map";
import record from "@/engine/benchmark/coverage.json";
import { formatDateTime } from "@/lib/format";

type Rec = {
  recordedAt: string | null;
  commit: string | null;
  environment: string | null;
  suites: { vitest: { passed: number; total: number }; playwright: { passed: number; total: number } } | null;
  requirements: { id: string; tests: number; passed: number; verified: boolean; failing: string[] }[];
};

/** Problem-statement coverage, as recorded by scripts/record-coverage.ts. Nothing here is computed from the UI. */
export function Coverage() {
  const r = record as Rec;
  const byId = new Map(r.requirements.map((x) => [x.id, x]));
  const verified = r.requirements.filter((x) => x.verified).length;
  return (
    <section id="coverage" data-tour="coverage" className="mb-4 scroll-mt-24 rounded-[20px] bg-card">
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b px-4 py-3">
        <h2 className="text-sm font-medium">SNH-WD-05 coverage</h2>
        <p className="order-last min-w-0 basis-full text-[12px] text-muted-foreground md:order-none md:flex-1 md:basis-0">
          {r.recordedAt ? (
            <>
              {verified} of {COVERAGE_MAP.length} verified in the last recorded run · {formatDateTime(r.recordedAt)} · commit <span className="font-mono">{r.commit}</span> · {r.environment}
              {r.suites && (
                <>
                  {" "}
                  · Vitest {r.suites.vitest.passed}/{r.suites.vitest.total}, Playwright {r.suites.playwright.passed}/{r.suites.playwright.total}
                </>
              )}
            </>
          ) : (
            "No run recorded yet. Run scripts/record-coverage.ts."
          )}
        </p>
        <Link href="/data" className="text-[12px] font-medium text-brand-ink hover:underline">
          Data & methodology
        </Link>
      </header>
      <ul className="divide-y">
        {COVERAGE_MAP.map((c) => {
          const x = byId.get(c.id);
          const icon = !x || x.tests === 0 ? (
            <CircleDashed className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-label="Not verified in the recorded run" />
          ) : x.verified ? (
            <BadgeCheck className="mt-0.5 size-4 shrink-0 text-success" aria-label="Verified" />
          ) : (
            <X className="mt-0.5 size-4 shrink-0 text-destructive" aria-label="Failed" />
          );
          return (
            <li key={c.id} className="flex items-start gap-3 px-4 py-2.5">
              {icon}
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium">{c.requirement}</p>
                <p className="text-[12px] text-muted-foreground">{c.proves}</p>
                {x && !x.verified && x.failing.length > 0 && <p className="mt-0.5 text-[11.5px] text-destructive">Failing: {x.failing.join("; ")}</p>}
              </div>
              <span className="w-[38%] max-w-[220px] shrink-0 text-right text-[11.5px] text-muted-foreground">
                <span className="block tabular">{x ? `${x.passed}/${x.tests} tests` : "not run"}</span>
                <Link href={c.evidence.href} className="text-brand-ink hover:underline">
                  {c.evidence.label}
                </Link>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
