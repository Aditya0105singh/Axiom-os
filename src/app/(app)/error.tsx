"use client";

import Link from "next/link";
import { useEffect } from "react";
import { RotateCcw, TriangleAlert } from "lucide-react";

/** Error boundary for authenticated pages. Server error details stay on the server; the digest links the two. */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const permission = /permission/i.test(error.message);
  return (
    <div className="mx-auto mt-16 max-w-md rounded-xl border bg-card p-6 text-center">
      <TriangleAlert className="mx-auto size-6 text-[color-mix(in_oklch,var(--warning),var(--foreground)_30%)]" />
      <h1 className="mt-3 text-base font-semibold">{permission ? "Your role can't open this page" : "This page couldn't load"}</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {permission ? "Switch to a role with access from the user menu (top right)." : "Nothing was changed. Try again, or reset the demo data from the user menu if the sandbox is in an odd state."}
      </p>
      {error.digest && <p className="mt-2 font-mono text-[11px] text-muted-foreground">ref {error.digest}</p>}
      <div className="mt-4 flex justify-center gap-2">
        <button type="button" onClick={reset} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm text-primary-foreground hover:bg-primary/85">
          <RotateCcw className="size-4" /> Try again
        </button>
        <Link href="/automation" className="inline-flex h-8 items-center rounded-lg border px-3 text-sm hover:bg-muted">
          Overview
        </Link>
      </div>
    </div>
  );
}
