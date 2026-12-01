"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { Monitor, Moon, RotateCcw, Sun } from "lucide-react";
import { resetDemoData } from "@/app/actions/session";
import { cn } from "@/lib/utils";

export function ThemeChoice() {
  const { theme, setTheme } = useTheme();
  const opts = [
    { value: "light", label: "Light", icon: <Sun className="size-3.5" /> },
    { value: "dark", label: "Dark", icon: <Moon className="size-3.5" /> },
    { value: "system", label: "System", icon: <Monitor className="size-3.5" /> },
  ];
  return (
    <div role="radiogroup" aria-label="Theme" className="inline-flex rounded-lg border p-0.5">
      {opts.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={theme === o.value}
          onClick={() => setTheme(o.value)}
          className={cn("inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs", theme === o.value ? "bg-muted font-medium" : "text-muted-foreground hover:text-foreground")}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function ResetDemo() {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const id = toast.loading("Resetting demo data…");
          const res = await resetDemoData();
          if (res?.error) toast.error(res.error, { id });
          else {
            toast.success(`Demo data restored (${res.ms} ms)`, { id });
            router.refresh();
          }
        })
      }
      className="inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs hover:bg-muted disabled:opacity-50"
    >
      <RotateCcw className="size-3.5" /> {pending ? "Resetting…" : "Reset demo data"}
    </button>
  );
}
