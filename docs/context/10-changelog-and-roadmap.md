# 10. Changelog and roadmap

## Changelog

### Session 4: state-of-the-art redesign (branch `feat/state-of-the-art`)
- **Phase 0:** before-baseline screenshots (`docs/context/screenshots/before/`), the screenshot sweep (`shots/`) and the UI audit ([09-ui-audit.md](09-ui-audit.md)).
- **Phase 1:** these context documents and the README "Start here" section.
- **Phase 2:**
  - The shared high-end 3D kit (`components/three/kit/`): adaptive quality tiers with a low-end fallback, `KitCanvas` (HDRI, AO, selective bloom, SMAA, AgX), PBR texture hooks, and a detail-part library.
  - CC0 Poly Haven assets fetched by `scripts/fetch_assets.py`: two HDRIs and three 1K texture sets, 9.1 MB in total.
  - Added `gsap` and `@react-three/postprocessing`.
  - This was the unfinished groundwork from the previous roadmap ("performance: static fallback, DPR scaling").
- **Phase 4 (core, built before Phase 3):** the landing page needs the new machines, so the twins came first.
  - The CNC-04 model is rewritten with about four times the detail.
  - New LATHE-05, COMP-06 and PV-ROOF models.
  - The scenario framework (`lib/twins/`): 13 scenarios with normal, degrading, fault and recovery stages.
  - The `/twins/[machine]` viewer with x-ray, exploded and thermal views, timeline replay, live channel traces and stage stories.
  - Geist and Geist Mono replace Barlow and Martian Mono for body and data; Barlow Condensed remains for engraved plates.
  - A `.glass` HUD style for panels over 3D.
  - Fixes:
    - Materials did not recompile when switching to x-ray (now keyed by transparency).
    - The Next 16 `params` access needed a Suspense boundary.
- **Phase 3:** the landing page was rebuilt from scratch.
  - GSAP ScrollTrigger and Lenis.
  - A pinned cinematic hero with the high-detail CNC-04 that goes from exterior to x-ray, then the bearing failing with sparks, then exploded, with scrubbed captions and a live BPFO readout.
  - A marquee, a pinned word-scrub statement, and a pinned horizontal gallery of twin renders.
  - A gapless bento of six live instruments.
  - Stacked decision cards and a massive CTA with a footer.
  - Old `StoryScene`, `SunRoof` and `LiveLab` removed.
  - Verified by desktop and mobile viewport sweeps (`shots/sweep.spec.ts`): no dead bands.
  - Fixes: the marquee wrapped into a block; the H1 broke onto three lines; stacked cards dimmed too early.
  - Playwright now runs with SwiftShader WebGL. There are 17 tests, including the landing and all four twins.
- **Phase 5:** the plant was rebuilt as a detailed facility (see 07-digital-twins.md, "The plant").
  - `ShopProps.tsx` removed.
  - `KitCanvas` keeps a constant soft shadow mode; switching shadow modes on tier changes re-created labels.
- **Phase 6:**
  - Grouped top bar with dropdowns and a mobile sheet (fixes the overflow).
  - The live agent activity feed (`lib/agents/feed.ts`, `components/shell/AgentFeed.tsx`).
  - The guided incident walkthrough on Diagnosis.
  - All workspace H1s moved to the Geist headline style.
  - `.surface-pop` for menus and drawers over flat pages.
  - 3 new tests, for 20 in total.
- **Verification:**
  - Every gate passes: `tsc`, `eslint`, `npm run check:engine` (twins: 4 machines, 13 scenarios), `next build`, Playwright with 20 passing.
  - After screenshots captured. The 3D pages are shot standalone, because a long sequential sweep under software WebGL can starve later canvases.

### Session 7: a prototype that sells itself (same branch)
- Autopilot film: `lib/demo/script.ts` (the story as data) and `components/demo/Autopilot.tsx` (the runner: navigation, a moving cursor with click ripples, smooth scrolling, sliders, chapter cards, captions, pause, skip, narration, Esc).
- Entry points: the landing hero "Watch it work · 3 min", the top-bar "Watch the story", the Ctrl K palette, `?autoplay=1`, and a landing attract prompt after 25 seconds idle.
- `/story`: one month with and without Karkhana, with animated lanes, before/after tiles and the source of every rupee.
- A recorded film of the autopilot (`public/film/karkhana-story.mp4`, 3 min 52 s, recorded headless with software WebGL), plus README GIFs and a twin grid in `docs/media/`.
- Ideation for self-selling features: [12-self-selling-demo.md](12-self-selling-demo.md).

### Session 6: ideation round 2 (branch `feat/ideation-round-1`)
- Built B1 OEE, B5 demand guard, B9 carbon ledger, B12 health record, A9 andon, A6 listen and A4 follow alerts (see 11-ideation.md, section E).
- New engine: `lib/engine/shift.ts`. Engine checks now cover OEE ranges, classifier agreement, the CNC-04 OEE drop and peak reduction by stagger.
- Navigation: OEE and Andon under Plant, Health record under Decide, Carbon ledger under Grow. There are palette commands for each.
- There are 27 Playwright tests.
- Known gap: the Energy Sankey still uses the static daily model in `lib/energy.ts` (about 923 kWh/day), while the OEE, carbon and demand tools use the shift simulation (about 941 kWh/day). They should be unified.

### Session 5: README, ideation and showcase elements
- Opened [vizsh/KarKhana-Build2036#1](https://github.com/vizsh/KarKhana-Build2036/pull/1) from `feat/state-of-the-art` into `main`.
- The README was rewritten:
  - the problem and India context, with sources
  - who it is for and what it does
  - how the AI solves it (signal intelligence, explainable diagnosis, prognosis, decision intelligence, agents without LLM hallucination, twins, OCR and vision)
  - why it matters for India in 2036
  - an illustrated tour, real vs simulated, architecture, APIs, datasets and assets
- Added [11-ideation.md](11-ideation.md): how the showcase layer evolves (A1 to A9) and features beyond predictive maintenance (B1 to B18), prioritised.
- Built A1, the 3D spectral waterfall; A2, the flowing energy Sankey; and A3, the spoken shift briefing.
- There are 22 Playwright tests.

### Session 3 (commit 4f274ee)
- Landing page at `/` with a scroll-driven 3D story, live engine lab, cost dial, rooftop sun and tool index; the floor moved to `/floor`.
- Backend:
  - `lib/server/db.ts`: the plant store (Postgres or memory).
  - `/api/sync`, `/api/telemetry` (server-side DSP) and `/api/health`.
  - `lib/sync.ts`: outbox and polling sync across devices.
- `/live` (oscilloscope, plant strips, device ingest), `/flow` (discrete-event line model) and the Ctrl K command palette.
- Fixes:
  - A fractional cycle time froze the line model.
  - A negative first-frame rAF delta crashed `/flow`.

### Session 2 (commit a747eab)
- `/owner` phone approval view (EN/हिं) with cross-tab sync, and `lib/approval.ts` shared with the desk.
- The experimental time-to-alarm band (`lib/engine/prognosis.ts`), compared with the planned window.
- The phone accelerometer source in Signals (`PhoneRecorder`, `lib/phone.ts`).
- Planned windows corrected to real Sundays (6, 13 and 20 Dec 2026).

### Session 1 (commit 3546ca3)
- The initial prototype: plant floor, CNC-04 twin, signals, diagnosis, maintenance, Growth Lab, energy, onboarding, import, vision, Playwright tests and engine checks.

## Known issues
- Sync is polling (2.5 s), not push. There are no user accounts or authentication; anyone with the URL can approve or reset.
- Server memory storage can reset on serverless instance recycling unless `DATABASE_URL` is set.
- Fault scoring thresholds are engineering judgement on simulated data; they have not been validated on field failures.
- The 3D models are procedural and proportioned like real machines, but are not CAD-accurate.

## Roadmap (next)
1. A motion and visual pass on Energy (animated Sankey flows), Import, Vision and Maintenance, so they match the new language.
2. glTF export of the procedural machines with meshopt compression, so the plant can use instanced LODs for larger floors.
3. More twins:
   - an induction motor and pump set (cavitation, misalignment)
   - a press brake (hydraulic leak)
   - a spray booth (filter loading)
4. Push updates (Server-Sent Events) instead of polling, once the hosting supports long-lived responses.
5. Authentication and roles (owner, supervisor, technician) before any real pilot.
6. A real device pilot: an ESP32 with an accelerometer and current clamp posting to `/api/telemetry`, with a per-machine baseline learned from the first week.
7. Field validation with 2 to 3 MSME owners in Indore or Pithampur, and real quotes on the landing page.

## Self-selling, round two
- Persona tours (full, owner, supervisor, evaluator) and two new chapters: the live API and the verifiable record.
- Hindi track for every chapter, toggled in the caption bar or the landing tour picker.
- Chapter deep links with `tour`, `chapter`, `lang` and `loop`; a copy-link button in the caption bar.
- Bring your own plant on `/story`, with a 1080x1350 shareable result card.
- Spot the fault: a 30-second challenge on the floor.
- Kiosk loop: `/andon?kiosk=1` alternates the andon board with the film.
