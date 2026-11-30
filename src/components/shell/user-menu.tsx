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

export function UserMenu({ user }: { user: { id: string; name: string; title: string } }) {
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
      <DropdownMenuTrigger className="flex items-center gap-2 rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
        <span className="grid size-7 place-items-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">{initials}</span>
        <span className="hidden leading-tight sm:block">
          <span className="block text-sm font-medium">{user.name}</span>
          <span className="block text-[11px] text-muted-foreground">{user.title}</span>
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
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
