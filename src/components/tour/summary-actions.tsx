"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { exitGuidedDemo } from "@/app/actions/demo";
import { useStartTour, writeTour } from "./tour-state";

export function SummaryActions({ evidenceHref }: { evidenceHref: string | null }) {
  const router = useRouter();
  const { start, starting } = useStartTour();
  const [leaving, setLeaving] = useState(false);
  const btn = "inline-flex h-9 items-center gap-1.5 rounded-full border px-4 text-[13px] font-medium hover:bg-muted disabled:opacity-50";
  return (
    <div className="flex flex-wrap gap-2">
      {evidenceHref && (
        <Link href={evidenceHref} className="inline-flex h-9 items-center rounded-full bg-primary px-4 text-[13px] font-medium text-primary-foreground hover:bg-primary/85">
          Open the evidence
        </Link>
      )}
      <Link href="/workspace" className={btn}>
        Try your own objective
      </Link>
      <button type="button" onClick={() => void start()} disabled={starting} className={btn}>
        {starting && <Loader2 className="size-3.5 animate-spin" />} Replay with fresh data
      </button>
      <button
        type="button"
        disabled={leaving}
        onClick={async () => {
          setLeaving(true);
          try {
            await exitGuidedDemo();
            writeTour(null);
            router.push("/home");
            router.refresh();
          } catch {
            toast.error("Couldn't leave the demo. Try again.");
          } finally {
            setLeaving(false);
          }
        }}
        className={btn}
      >
        {leaving && <Loader2 className="size-3.5 animate-spin" />} Exit demo
      </button>
    </div>
  );
}
