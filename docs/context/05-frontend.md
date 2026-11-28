# 05. Frontend

## Routing (App Router)

| Route | Page file | Workspace component | Client-only |
|---|---|---|---|
| `/` | `app/page.tsx` | `components/landing/Landing.tsx` | yes |
| `/floor` | `app/floor/page.tsx` | `components/floor/FloorWorkspace.tsx` | no (3D is dynamic, `ssr:false`) |
| `/inspect` | `app/inspect/page.tsx` | `components/inspect/InspectWorkspace.tsx` | yes |
| `/twins` | added in Phase 4 | `components/twins/*` | yes |
| `/signals` | `app/signals/page.tsx` | `components/signals/SignalsWorkspace.tsx` | yes |
| `/diagnosis` | `app/diagnosis/page.tsx` | `components/diagnosis/DiagnosisWorkspace.tsx` | yes |
| `/maintenance` | `app/maintenance/page.tsx` | `components/maintenance/MaintenanceWorkspace.tsx` | yes |
| `/owner` | `app/owner/page.tsx` | `components/owner/OwnerView.tsx` | yes |
| `/live` | `app/live/page.tsx` | `components/live/LiveConsole.tsx` | yes |
| `/flow` | `app/flow/page.tsx` | `components/flow/FlowWorkspace.tsx` | yes |
| `/energy` | `app/energy/page.tsx` | `components/energy/EnergyWorkspace.tsx` | yes |
| `/growth` | `app/growth/page.tsx` | `components/growth/GrowthLab.tsx` | map is client-side |
| `/onboard`, `/data`, `/vision` | `app/*/page.tsx` | `components/{onboard,data,vision}/*` | client components |

`app/layout.tsx` renders, in order: `<StoreSync/>`, `<TopRail/>` (which returns null on `/` and `/owner`), the page, and `<CommandPalette/>`. Page metadata is a static `export const metadata` in each page file.

## Design system ("Plate & Tag")

Tokens are CSS variables in `app/globals.css` (`:root`), mapped into Tailwind with `@theme`.

| Token | Value | Role |
|---|---|---|
| `--graphite`, `-2`, `-3`, `--steel` | #181b1c, #202425, #2a2f30, #3a4041 | Backgrounds and surfaces (dark instrument room) |
| `--aluminium`, `-hi`, `-lo` | #c8c5b9 / #dedbd0 / #a9a69a | Engraved nameplates (`.mat-aluminium`) |
| `--paper`, `--paper-lo` | #e5e1d4 / #d3cebe | Tags and paper (`.mat-paper`) |
| `--ink`, `--ink-soft` | #1c1f20 / #4a4e4c | Text on metal and paper |
| `--fg`, `--fg-dim`, `--fg-faint` | #e5e1d4 / #a8a69d / #7c7c75 | Text on dark |
| `--brass`, `--brass-lo` | #b99b70 / #8c7350 | Accent: kickers, rivets, active progress |
| `--signal` | #b9d0cb | Data traces and links |
| `--ok`, `--inspect`, `--stop` | #9aae90 / #db8d69 / #c46b5a | State colours |
| `--rule` | rgb(229 225 212 / 0.14) | Hairlines |

Utility classes in `globals.css`:
- `.mat-aluminium`: brushed plate with an engraved feel.
- `.mat-paper`: tag paper.
- `.engraved` / `.stamped`: text treatments.
- `.instrument`: matte analytical panel.
- `.machined`: range input styling. The track fill comes from `--p`.
- `.workspace`: viewport-height canvas below the rail.
- `.no-scrollbar`.

Typography roles:
- `font-display` (Barlow Condensed): headings and engraving.
- `font-sans` (Barlow): body.
- `font-mono` (Martian Mono): instrument labels and numbers.
- `font-deva` (Mukta): Hindi.

One radius system: 1 to 2 px on plates and buttons, die-cut corners on tags. The icon set is Phosphor only.

Shared primitives:
- `components/world/`: `Plate` (with `Rivets`), `Engraved`, `PlateField`, `InspectionTag` (xs/sm/lg, swinging), `ProvenanceMark`, `KeyButton` (metal or graphite), `RulingLayer` (SVG leader lines between DOM elements marked `data-rule`).
- `components/ui/controls.tsx`: `Keys` (segmented), `Slide` (labelled range), `PanelHead`, `GhostButton`.

## State management

- `useKarkhana` (`lib/store.ts`) is one Zustand store holding:
  - `sim`, `scenario`, `mode`
  - selection: `selectedComponent`, `selectedSensor`, `selectedEvidence`, `markerHz`
  - `decision`, `chosenSupplier`, `workOrders`, `timeline`, `saved`, `onboarded`, `tagTorn`
  - actions, including `mergeRemote`
- Persisted with `persist` and `skipHydration: true`. `StoreSync` calls `persist.rehydrate()` after mount (avoiding hydration mismatches), then `startSync()`.
- The outbox: `setOutbox(fn)` is registered by `lib/sync.ts`. `upsertWorkOrder`, `setWorkOrder`, `log`, `completeRepair` and `reset` call `send(...)`.
- Derived data hooks:
  - `useAnalysis()`: deferred simulation plus analysis.
  - `useDecision()`.
  - `useMachineTag(id, fallback)`: combines analysis with work-order state.
  - `usePlan(purchase)` (`lib/approval.ts`): the repair plan and the approve, defer and reject actions shared by the desk and the phone.
- Session-only stores: `useImported` (imported signal; too large for localStorage) and `useSync` (sync status).

## 3D setup

- The canvas is created per scene with `dpr={[1, 1.75]}`, ACES filmic tone mapping, soft shadows, a drei `Environment` (Lightformers, or an HDRI from Phase 2) and `ContactShadows`.
- The camera is drei `CameraControls` in the twin and floor; the landing uses a custom rig driven by a mutable `story` object.
- Moving parts animate in `useFrame` from refs and the `playhead`; no React state changes per frame.
- Labels use drei `Html` with `zIndexRange` set; component labels carry `data-rule` for the ruling layer.

## Motion

- `motion/react` handles enter transitions, layout springs and scroll-linked values.
- Lenis provides smooth scroll on the landing page only.
- GSAP ScrollTrigger is used for pinned, scrubbed landing sections (Phase 3).
- Every animated component checks `useReducedMotion()` and falls back to a static or instant state.

## Conventions and gotchas

- The React compiler lint rules are enforced:
  - Put `Date.now()` and `performance.now()` behind module-level helpers (for example `clock()` in `lib/approval.ts`, `stopwatch()` in `LiveLab.tsx`), or call them only in handlers and effects.
  - Do not mutate values returned from hooks. Keep scratch vectors in `useRef`.
  - Do not read `ref.current` during render.
- In rAF loops, clamp `now - last` at 0. The first rAF timestamp can be earlier than `performance.now()` taken in the effect, which once crashed `/flow` with a negative index.
- File edits on Windows: keep files UTF-8 without a BOM. Do not use PowerShell `Set-Content` for source files.
- Rupee formatting uses `inr()` from `lib/engine/decision.ts`, `en-IN` locale.
