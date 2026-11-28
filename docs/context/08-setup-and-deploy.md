# 08. Setup and deploy

## Requirements

- Node.js 20 or newer (developed on 22.19).
- npm.
- Optional: Python 3 with numpy and scipy, only to regenerate cached datasets.
- Optional: Playwright browsers for tests (`npx playwright install chromium`).

## Install and run

```bash
npm install
npm run dev            # http://localhost:3000
```

The repository root is the Next.js app. In the original workspace it lives at `C:\Build_2036\karkhana`, beside the planning documents.

## Quality gates (run before every commit)

```bash
npx tsc --noEmit -p .
npx eslint app components lib tests
npm run check:engine   # DSP, diagnosis, prognosis, phone resampling, line model
npm run build
npm test               # Playwright smoke tests against `next start -p 3100` (builds must be current)
```

Screenshot sweep for before/after comparisons (uses the production build on port 3100):

```bash
SHOTS_DIR=docs/context/screenshots/after npx playwright test -c shots
```

`SHOTS_DIR` is resolved from the directory where the command runs; run it from the repository root.

## Environment variables (names only)

| Name | Required | Effect |
|---|---|---|
| `DATABASE_URL` | No | Postgres connection string. It enables the durable plant store (Neon serverless driver). `POSTGRES_URL` is accepted as an alias. |

Nothing else is needed: maps, geocoding, buildings and PVGIS use public, keyless services. Never commit `.env*` files; `.gitignore` excludes them.

## Deploy (Vercel)

1. Import the GitHub repository as a Next.js project. The framework is detected automatically and the root directory is the repository root.
2. Optional: add a Postgres database (Vercel Marketplace, for example Neon) and expose its URL as `DATABASE_URL`. The table is created on first request.
3. Deploy. All pages are static except the API routes, which are dynamic route handlers.

The MapLibre worker file in `public/vendor/` must match the installed `maplibre-gl` version.

## Data scripts

| Command | What it does |
|---|---|
| `npm run data:fetch` | Re-downloads the CWRU subsets, the OSM demo buildings and the PVGIS fallback (`scripts/fetch_data.py`). Raw files go to `scripts/.raw/`, which is gitignored. |
| `npm run data:sample` | Regenerates `public/data/sample-cnc04-vibration.csv` from the simulation |

## Troubleshooting

- **Stale CSS or chunks in dev:** stop the dev server, delete `.next/`, then restart.
- **Hydration warnings:** wrap computed workspaces in `ClientOnly`; never prerender simulated floats.
- **WebGL in headless tests:** the shots config launches Chromium with `--use-angle=swiftshader`. Rendering is slow, so allow several seconds per 3D page.
- **Port 3100 already in use:** Playwright reuses an existing server (`reuseExistingServer: true`). Make sure it is serving the current build.
