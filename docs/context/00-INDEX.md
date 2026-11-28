# Karkhana AI: context index

Start here. These documents let a new engineer, or a fresh AI session with no history, pick up the project and keep building. They are kept current at the end of every work phase.

## Reading order

| # | File | Read it when you need |
|---|---|---|
| 01 | [01-overview.md](01-overview.md) | The problem, the users, the value proposition and what makes the product different. Read first. |
| 02 | [02-features.md](02-features.md) | Every feature: what it does, the files it lives in, and its status. |
| 03 | [03-tech-stack.md](03-tech-stack.md) | Every library, version, and why it is used. Third-party assets and their licences. |
| 04 | [04-architecture.md](04-architecture.md) | How the layers fit together: UI, state, engine, agents, server, external services. Mermaid diagrams. |
| 05 | [05-frontend.md](05-frontend.md) | Routing, component tree, design system and tokens, state, 3D and motion setup, conventions and lint rules. |
| 06 | [06-backend-and-data.md](06-backend-and-data.md) | API routes, schemas, storage, data sources, what is real and what is simulated, the engine and agent logic. |
| 07 | [07-digital-twins.md](07-digital-twins.md) | Each 3D twin and scenario: what it simulates, inputs and outputs, and how to add a new one. |
| 08 | [08-setup-and-deploy.md](08-setup-and-deploy.md) | Install, environment variable names, run, test, build, deploy. |
| 09 | [09-ui-audit.md](09-ui-audit.md) | The UI audit from the redesign, with before screenshots and the redesign plan. |
| 10 | [10-changelog-and-roadmap.md](10-changelog-and-roadmap.md) | What changed per session, known issues, and what to build next. |
| 12 | [12-self-selling-demo.md](12-self-selling-demo.md) | The autopilot film, the before/after story and further ideas for a prototype that explains itself. |
| 11 | [11-ideation.md](11-ideation.md) | Where the product goes beyond predictive maintenance, and how the showcase layer evolves; what is built, next and later. |

Related files outside this folder:
- `README.md`: the short public readme, with the dataset registry and the real-vs-simulated table.
- `../PRODUCT.md` (one level above the repo, in the planning workspace): product brief. Not in this repository.
- `AGENTS.md`: written by `next dev`. It warns that Next.js 16 differs from older versions; read `node_modules/next/dist/docs/` before using an unfamiliar API.

## Current status at a glance

- **Branch:** `feat/state-of-the-art`, building on `main`.
- **App:** Next.js 16 App Router, React 19, TypeScript, Tailwind 4, React Three Fiber. It deploys to Vercel with no required environment variables.
- **Works today:**
  - Landing page, 3D plant floor, digital twins of four machines, CNC-04 inspection bench, signal workbench, diagnosis with an experimental time-to-alarm band, repair decision and owner approval.
  - Owner phone view, live console with a device ingest API, line-flow simulator, energy, Growth Lab (rooftop solar on OpenStreetMap), machine onboarding with OCR, data import and visual inspection.
  - Command palette (Ctrl K).
- **Backend:** `/api/sync`, `/api/telemetry` and `/api/health`, on Postgres when `DATABASE_URL` is set and server memory otherwise. Cross-device sync works through polling.
- **Quality gates:** `npx tsc --noEmit`, `npx eslint app components lib tests`, `npm run check:engine`, `npm run build`, `npm test` (Playwright, 27 tests).
- **This session (state-of-the-art redesign) delivered:**
  - A GSAP scroll-story landing page.
  - Four high-detail digital twins with 13 failure scenarios at `/twins/[machine]`.
  - A rebuilt 3D plant.
  - A shared 3D kit (HDRI, post-processing, adaptive quality).
  - Grouped navigation, an agent activity feed and a guided incident walkthrough.
  - See [09-ui-audit.md](09-ui-audit.md) for before and after, and [10-changelog-and-roadmap.md](10-changelog-and-roadmap.md) for what is next.

## Ground rules that every change must respect

1. **Numbers come only from the engine.** Agents narrate engine output and never invent values. There is no LLM call anywhere.
2. **Every value carries provenance:** Observed, Calculated, Inferred or Simulated (`components/world/Marks.tsx`, `ProvenanceMark`). Anything synthetic is labelled.
3. **Never fabricate customers, pilots, testimonials, quotes or prices.** Statistics on the landing page are quoted from named sources (see 01-overview.md).
4. **Nothing claims to have contacted a supplier, placed an order, connected a PLC or scheduled a technician.**
5. **Reduced motion and keyboard paths** must work in the core flow.
6. **No secrets in the repository.** Environment variables are documented by name only.
