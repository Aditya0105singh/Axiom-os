"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { Check, LogOut, Moon, RotateCcw, Sun } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { resetDemoData, signOut, switchRole } from "@/app/actions/session";

const ROLES = [
  { id: "usr_analyst", label: "Operations Analyst" },
  { id: "usr_ops", label: "Operations Manager" },
  { id: "usr_finance", label: "Finance Manager" },
];

export function UserMenu({ user, compact = false }: { user: { id: string; name: string; title: string }; compact?: boolean }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const initials = user.name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`${user.name}, ${user.title}. Account menu`}
        className="relative size-10 overflow-hidden rounded-full ring-2 ring-background shadow-sm transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Avatar seed={user.id} />
        <span className="sr-only">{initials}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={compact ? "start" : "end"} side={compact ? "right" : "bottom"} className="w-60">
        <div className="px-2 py-1.5">
          <p className="text-sm font-medium">{user.name}</p>
          <p className="text-xs text-muted-foreground">{user.title}</p>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-xs text-muted-foreground">Switch demo role</DropdownMenuLabel>
        {ROLES.map((r) => (
          <DropdownMenuItem
            key={r.id}
            disabled={pending}
            onSelect={() =>
              start(async () => {
                if (r.id === user.id) return;
                const res = await switchRole(r.id);
                if (res?.error) toast.error(res.error);
                else {
                  toast.success(`Now acting as ${r.label}`);
                  router.refresh();
                }
              })
            }
          >
            <Check className={r.id === user.id ? "opacity-100" : "opacity-0"} />
            {r.label}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
          {resolvedTheme === "dark" ? <Sun /> : <Moon />}
          {resolvedTheme === "dark" ? "Light theme" : "Dark theme"}
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={pending}
          onSelect={() =>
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
        >
          <RotateCcw />
          Reset demo data
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => start(() => signOut())}>
          <LogOut />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Illustrated person avatar (no photos of real people). Colours vary by account so roles are told apart. */
const PALETTES = [
  ["#f6d2b4", "#d9825a", "#3b2a22", "#5b4bd8"],
  ["#e9c4a4", "#b9714c", "#1f1a17", "#1d8a5a"],
  ["#f3d9c6", "#c98d6a", "#6b3e26", "#c2502c"],
];
function Avatar({ seed }: { seed: string }) {
  const n = [...seed].reduce((a, c) => a + c.charCodeAt(0), 0) % PALETTES.length;
  const [skin, shade, hair, shirt] = PALETTES[n];
  return (
    <svg viewBox="0 0 40 40" className="size-full" aria-hidden>
      <rect width="40" height="40" fill={shade} opacity="0.35" />
      <path d="M6 40c1.5-8 7-12 14-12s12.5 4 14 12z" fill={shirt} />
      <rect x="16.5" y="21" width="7" height="8" rx="3" fill={shade} />
      <circle cx="20" cy="16.5" r="7.5" fill={skin} />
      <path d="M12.3 16c-.4-5.6 3.2-9 7.9-9 4.6 0 8.1 3.1 7.6 8.6-1.3-2.4-3.7-3.6-7.7-3.6-3.7 0-6.4 1.3-7.8 4z" fill={hair} />
    </svg>
  );
}
