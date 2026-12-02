import Link from "next/link";
import { AxiomWordmark } from "@/components/brand";

export const metadata = { title: "Not found" };

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center p-6">
      <div className="max-w-sm text-center">
        <AxiomWordmark className="justify-center" />
        <p className="mt-6 font-mono text-xs text-muted-foreground">404</p>
        <h1 className="mt-1 text-lg font-semibold">This record or page doesn&apos;t exist</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          If you followed a link to a run, approval or order from before a sandbox reset, that record was removed with the reset. Open the list to find the current one.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link href="/executions" className="inline-flex h-8 items-center rounded-lg bg-primary px-3 text-sm text-primary-foreground hover:bg-primary/85">
            Executions
          </Link>
          <Link href="/orders" className="inline-flex h-8 items-center rounded-lg border px-3 text-sm hover:bg-muted">
            Orders
          </Link>
          <Link href="/home" className="inline-flex h-8 items-center rounded-lg border px-3 text-sm hover:bg-muted">
            Home
          </Link>
        </div>
      </div>
    </main>
  );
}
