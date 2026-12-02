"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Telescope } from "lucide-react";
import { planFlagshipForLensAction } from "@/app/actions/intent";
import { Button } from "@/components/ui/button";

/** One click: plans the flagship objective as you (nothing runs), then opens it in IntentLens. */
export function TryFlagship() {
  const [pending, start] = useTransition();
  return (
    <Button
      variant="brand"
      className="mt-2"
      loading={pending}
      loadingText="Planning…"
      onClick={() =>
        start(async () => {
          const r = await planFlagshipForLensAction();
          if (r && "error" in r) toast.error(r.error);
        })
      }
    >
      <Telescope className="size-4" aria-hidden /> Plan the flagship and open IntentLens
    </Button>
  );
}
