# Tasks

Recorded after the work: every task is done, with the verification as it was run.

## 1. Design

- [x] 1.1 Write `docs/web-architecture.md` before any code (merge 745f7d7). Verified: read by every
  implementer; each later change updates it in the same commit.

## 2. Sun, time, coordinates

- [x] 2.1 `core/geo`, `core/sun`, `core/time`, `core/text` and their case adapters (merge b1273d2).
  Verified: `npm run test:cases` in `web/`: 34 of 34 cases of its kinds pass; PERF-3 0.13 ms; unit
  and property tests pass.

## 3. Infrastructure

- [x] 3.1 Ports, services, workers, shell, e2e seam, Vite build with `scripts/check-build.ts`
  (merge 385cd7c). Verified: `npm run build` and `npm run build:e2e` end with the build check;
  unit tests pass.

## 4. Elevation, horizon, sunshine

- [x] 4.1 `core/elevation` with the decoder, `core/horizon`, `core/sunshine`, overlay core and
  adapters (merge cca1017). Verified: 62 of 62 cases of its kinds pass.
- [x] 4.2 Stop rays early for the app's own sun and meet PERF-18 (7dada55, 3e2a760; merge 98025d6).
  Verified: `web/test/unit/terrain/perf18.test.ts` passes for every point set (53 in the Alps);
  `year-clamp.test.ts` compares 184 000 sun positions per point set with the full profile.
- [x] 4.3 B.9 smoke test of the horizon (merge 2ac8ab6). Verified: `npm run test:b9`: 180 of 180
  azimuths pass over T-INT, T-LAU, T-GRI, T-MUE, T-KS; largest difference +0.45° (Grindelwald,
  280°); CI job `cases`.

## 5. Documents

- [x] 5.1 `docs/implementation-overview.md` and the findings of section 11 (D3 to D22). Verified:
  every decision names its test; `tools/manual-checks-check.mjs` and the rule check pass.
- [x] 5.2 Update `docs/roadmap.md` (row 3). Verified: done in this record.
