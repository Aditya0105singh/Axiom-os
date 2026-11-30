# AXIOM OS — UI Stack Decision

Reviewed 1 Dec 2026: amicro.dev, layro.dev, rareui.com, kobra.systems, easyui.site, pinui.xyz,
ui.aceternity.com, boardui.com, usevitrum.com, uiarc.dev, ui.wensity.com, beui.dev.

## Rule: one base system, few accents
Mixing several design systems (Radix vs React Aria vs Base UI, different token sets) makes the app look
stitched together. That is the "hackathon project" look judges punish under UX (15%).
**Base = shadcn/ui (Radix + Tailwind v4) + Arc UI free.** Everything else is an accent or a reference only.

## Verdict per site

| Site | What it is | License / cost (as checked) | Use in AXIOM |
|---|---|---|---|
| **uiarc.dev (Arc UI)** | 259 components, 122 free; shadcn registry; MCP | Free core is **MIT** | **Primary app library** (see mapping) |
| **shadcn/ui** | Base primitives | MIT | **Base** (already in contract) |
| boardui.com | Dashboard + agentic design system, React Aria based | Free tier: unlimited projects; Pro €149+ | Reference only. Different primitive stack (React Aria) and token system; don't mix |
| kobra.systems | shadcn motion components incl. plan-card, trace-waterfall, question-card, task-list | Free = 11 components, **personal use only**; Pro $199 | **Do not install** (cash-prize submission ≠ personal use). Layout inspiration only, no copied code |
| ui.aceternity.com | Animated sections, landing blocks | License permits end products | 1–2 effects on login/landing hero only |
| amicro.dev | 160+ micro-interactions | Free, open source | 2–3 button morphs (copy, submit, reload) |
| beui.dev | Motion components, context meter, OTP, toast stack | Free + Pro (license not verified) | Optional: context meter or toast stack. Verify license before use |
| easyui.site | Animated components (data table, area chart) | Open source (license not verified) | Skip; Arc covers it |
| rareui.com | Rare animated components (orb, gravity letters) | Free, open source | Skip; portfolio-style, not ops UI |
| pinui.xyz | Playful skeuomorphic widgets | Not verified | Skip |
| ui.wensity.com | Cinematic WebGL heroes, email templates | Free + Pro | Skip; decorative, heavy |
| usevitrum.com | Logo → 3D icon (PNG/GLB/STL) | Tool, not a library | Optional: 3D AXIOM logo for deck / login |
| layro.dev | MCP marketplace of reviewed components | Sign-in needed | Not needed; shadcn CLI with registry URLs is enough |

## Arc UI (free) → AXIOM screens

| AXIOM need | Arc free component |
|---|---|
| Ctrl/Cmd+K intent bar | Command palette |
| Orders / payments tables | Sortable data table, Filter toolbar, Pagination, Tree table |
| KPIs | Metric card, Animated counter, Sparkline, Gauge |
| Charts | Line chart, Bar chart, Donut chart, Treemap, Activity heatmap |
| Workflow progress | Stepper, Progress, Timeline |
| Compiled intent / UI spec / diff viewer | JSON viewer, Code block |
| Approvals | Hold to confirm, Confirm morph, Dialog, Drawer |
| Audit explorer | Timeline, Tree view, Comment thread |
| Product comparison | Comparison table |
| Report filters | Date range picker, Money input, Segmented control |
| Feedback | Toast stack, Notification center, Alert, Empty state, Skeleton |
| Shell | Page header, Tabs, Breadcrumb, Resizable panels, Login and sign up (free variant) |

Not in Arc free, build ourselves on shadcn: sidebar, plan graph (@xyflow/react), plan card with pruned
alternatives, clarification card, trace waterfall for workflow runs.

## Install
```bash
npx shadcn@latest add https://uiarc.dev/r/arc-foundation.json   # once; map its tokens to AXIOM palette
npx shadcn@latest add https://uiarc.dev/r/<component>.json
```
Arc ships CSS modules + its own foundation tokens. Map Arc tokens to the AXIOM palette on day 1 so
shadcn and Arc share one look.

## Reconciled with the second research pass (1 Dec)
Accepted additions:
- **beUI agent components** (site says open source): Tool Approval, Approval Card, Tool Result, File Diff,
  Todo List, Agent Activity. Candidates for approvals, step results and before/after diffs.
  Check the GitHub LICENSE before installing; restyle to AXIOM tokens. Avoid Prompt Input / Message (chat look).
- **Amicro** reported MIT on GitHub: download/confirm button morphs for export and approve.
- **Rare UI** Step Player / Inline AI Status: optional for the execution panel.
- **EasyUI Anti-Slop UI skill** (`npx skills add Surajmaurya1/anti-slop-ui --skill anti-slop-ui`):
  review its contents before installing; useful as design guardrails for coding sessions.

Not accepted:
- Kobra as a "primary" library: free tier is 11 components, personal use only; Plan Card and Trace Waterfall
  are Pro. Reference for layout only; we build our own plan card and trace view.
- BoardUI as a primary library: React Aria + its own `init` tokens would fight shadcn/Radix. Reference only.
- Wensity / Aceternity Pro blocks in a **public repo**: Aceternity's license forbids redistributing source
  files, and a public GitHub repo is redistribution. Use only MIT/free items in committed code.
- Landing page with Aceternity + Wensity + Vitrum: landing page is ≤ half a day (BUILD_PLAN). One hero on login.
- New features named in that pass (IntentLens, Intent Passport, Counterfactual simulator, Judge Challenge Mode)
  are **not in scope** unless they map to an existing gate. Most are renamings of planned screens:
  IntentLens ≈ plan graph, Counterfactual simulator ≈ pre-execution simulation, Judge Challenge Mode ≈ red-team panel
  in Evaluation Lab. Intent Passport is new → backlog.

## Motion rules
- Motion explains state change (workspace recompose, step complete, blocked) — never decoration.
- Respect `prefers-reduced-motion`.
- No glow, no gradients-everywhere, no 3D in the working app.

## Disclosure
List every library above that ends up in the code in `docs/THIRD_PARTY.md` with its license.
