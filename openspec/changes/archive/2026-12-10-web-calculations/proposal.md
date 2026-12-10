# Proposal

## Why

The website's results rest on its calculations: sun position, time, coordinates, elevation, terrain
horizon and sunshine at a point. The approved cases (TEST-4) judge them within their tolerances, so
they are built first, as pure code, before any screen. The design of the whole website was decided
before this code (spec 9.3).

## What Changes

- `web/src/core/` (no DOM, timers, fetch or Date.now): `geo`, `sun`, `time`, `text`, `elevation`
  with the WebP decoder, `horizon`, `sunshine`, `overlay` core, `settings`, `ports`.
- Adapters of the case kinds in `web/test/cases/kinds/`; the engine workers.
- The app's infrastructure the calculations run in: Vite build, ports, services, workers, shell
  and the e2e seam (`web-app-infra`).
- B.9 smoke test of the horizon (180 azimuths) and the PERF-18 tile counts.
- `docs/web-architecture.md` and `docs/implementation-overview.md`.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
None. No spec-level behaviour changes: `skip_specs: true`.

## Impact

- Implements row 3 of `docs/roadmap.md`, for `spec/SPEC.md` draft 0.10 at commit 4b3df51 (PROJ-9).
- Platform folder: `web/`; it reads no code of another platform (PROJ-7).
- Trust-critical files added or changed: `web/package.json`, `web/package-lock.json`,
  `web/tsconfig*.json`, `web/*.config.*`, `web/scripts/check-build.ts`, `web/src/e2e/test-api.ts`
  (PROJ-3).
- Recorded after the work, at the end of the run. Merge commits: 745f7d7 (architecture), b1273d2
  (sun, time, coordinates), 385cd7c (app infrastructure), cca1017 (elevation, horizon, sunshine,
  overlay core), 98025d6 (PERF-18 and the early stop of rays), 2ac8ab6 (B.9 smoke test).
