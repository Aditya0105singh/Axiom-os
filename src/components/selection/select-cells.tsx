"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { Checkbox } from "@/components/ui/checkbox";
import { useSelection, type SelectedItem } from "./store";

export function SelectCell({ scope, item }: { scope: string; item: SelectedItem }) {
  const checked = useSelection((s) => s.scope === scope && s.items.some((i) => i.id === item.id));
  const toggle = useSelection((s) => s.toggle);
  return <Checkbox checked={checked} onCheckedChange={() => toggle(scope, item)} aria-label={`Select ${item.label}`} />;
}

export function SelectAllCell({ scope, items }: { scope: string; items: SelectedItem[] }) {
  const selected = useSelection((s) => (s.scope === scope ? s.items.filter((i) => items.some((x) => x.id === i.id)).length : 0));
  const setMany = useSelection((s) => s.setMany);
  const all = items.length > 0 && selected === items.length;
  return (
    <Checkbox
      checked={all ? true : selected > 0 ? "indeterminate" : false}
      onCheckedChange={() => setMany(scope, items, !all)}
      aria-label={all ? "Clear selection on this page" : "Select all rows on this page"}
    />
  );
}

/** Clears a stale selection when the user leaves the page it belongs to. */
export function SelectionScopeGuard({ scope }: { scope: string }) {
  const pathname = usePathname();
  const clear = useSelection((s) => s.clear);
  const current = useSelection((s) => s.scope);
  useEffect(() => {
    if (current && current !== scope) clear();
  }, [pathname, scope, current, clear]);
  return null;
}
