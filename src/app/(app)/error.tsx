"use client";

import Link from "next/link";
import { useEffect } from "react";
import { RotateCcw, TriangleAlert } from "lucide-react";

type Kind = "permission" | "session" | "offline" | "server";

/** Names the cause and the next step. Server error details stay on the server; the digest links the two. */
function classify(error: Error): Kind {
  const m = error.message;
  if (/permission|not allowed|forbidden/i.test(m)) return "permission";
  if (/unauthori[sz]ed|session|sign in/i.test(m)) return "session";
  if (/fetch failed|network|failed to fetch|load failed/i.test(m)) return "offline";
  return "server";
}

const COPY: Record<Kind, { title: string; body: string }> = {
  permission: {
    title: "Your role can't open this page",
    body: "The server refused because your role lacks the permission this page needs. Switch role from the account menu (top right), or ask a manager.",
  },
  session: { title: "Your session has ended", body: "Sign in again to continue. Nothing you approved earlier is lost; it is in the activity log." },
  offline: {
    title: "Connection lost",
    body: "The page couldn't reach the server. If you had just started a workflow, check its recorded operation in Executions before running it again.",
  },
  server: {
    title: "This page couldn't load",
    body: "The server hit an error while building this page. Nothing was changed by loading it. Try again; if it keeps happening, reset the sandbox from the account menu.",
  },
};

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const kind = classify(error);
  const c = COPY[kind];
  return (
    <div role="alert" className="mx-auto mt-16 max-w-md rounded-[20px] bg-card p-6 text-center">
      <TriangleAlert className="mx-auto size-6 text-[color-mix(in_oklch,var(--warning),var(--foreground)_30%)]" aria-hidden />
      <h1 className="mt-3 text-base font-semibold">{c.title}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{c.body}</p>
      {kind === "permission" && error.message && <p className="mt-2 font-mono text-[11px] text-muted-foreground">{error.message}</p>}
      {error.digest && <p className="mt-2 font-mono text-[11px] text-muted-foreground">ref {error.digest}</p>}
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {kind === "session" ? (
          <Link href="/login" className="inline-flex h-8 items-center rounded-lg bg-primary px-3 text-sm text-primary-foreground hover:bg-primary/85">
            Sign in
          </Link>
        ) : (
          <button type="button" onClick={reset} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm text-primary-foreground hover:bg-primary/85">
            <RotateCcw className="size-4" aria-hidden /> Try again
          </button>
        )}
        {kind === "offline" ? (
          <Link href="/executions" className="inline-flex h-8 items-center rounded-lg border px-3 text-sm hover:bg-muted">
            Check executions
          </Link>
        ) : (
          <Link href="/home" className="inline-flex h-8 items-center rounded-lg border px-3 text-sm hover:bg-muted">
            Go to Home
          </Link>
        )}
      </div>
    </div>
  );
}
