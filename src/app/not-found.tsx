import Link from "next/link";
import { AxiomWordmark } from "@/components/brand";

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center p-6">
      <div className="max-w-sm text-center">
        <AxiomWordmark className="justify-center" />
        <p className="mt-6 font-mono text-xs text-muted-foreground">404</p>
        <h1 className="mt-1 text-lg font-semibold">Nothing here</h1>
        <p className="mt-1 text-sm text-muted-foreground">The record or page doesn&apos;t exist. If you followed a link from an older run, the demo data may have been reset.</p>
        <div className="mt-5 flex justify-center gap-2">
          <Link href="/workspace" className="inline-flex h-8 items-center rounded-lg bg-primary px-3 text-sm text-primary-foreground hover:bg-primary/85">
            Intent workspace
          </Link>
          <Link href="/automation" className="inline-flex h-8 items-center rounded-lg border px-3 text-sm hover:bg-muted">
            Overview
          </Link>
        </div>
      </div>
    </main>
  );
}
