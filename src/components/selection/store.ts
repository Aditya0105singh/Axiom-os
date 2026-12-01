"use client";

import { create } from "zustand";

export type SelectableType = "payment" | "product" | "order";
export type SelectedItem = { type: SelectableType; id: string; label: string };

type State = {
  scope: string | null;
  items: SelectedItem[];
  toggle: (scope: string, item: SelectedItem) => void;
  setMany: (scope: string, items: SelectedItem[], on: boolean) => void;
  clear: () => void;
};

const MAX = 50;

/** Page-scoped row selection. Switching to another table scope starts a fresh selection. */
export const useSelection = create<State>((set) => ({
  scope: null,
  items: [],
  toggle: (scope, item) =>
    set((s) => {
      const base = s.scope === scope ? s.items : [];
      const has = base.some((i) => i.id === item.id);
      return { scope, items: has ? base.filter((i) => i.id !== item.id) : [...base, item].slice(0, MAX) };
    }),
  setMany: (scope, items, on) =>
    set((s) => {
      const base = s.scope === scope ? s.items : [];
      const ids = new Set(items.map((i) => i.id));
      return { scope, items: on ? [...base.filter((i) => !ids.has(i.id)), ...items].slice(0, MAX) : base.filter((i) => !ids.has(i.id)) };
    }),
  clear: () => set({ scope: null, items: [] }),
}));

/** Serialises a selection into the workspace `sel` URL parameter: "payment:pay_000001,payment:pay_000002". */
export function selectionParam(items: SelectedItem[]) {
  return items.map((i) => `${i.type}:${i.id}`).join(",");
}
