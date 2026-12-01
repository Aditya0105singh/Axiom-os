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
import { Avatar } from "@/components/app/avatar";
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
