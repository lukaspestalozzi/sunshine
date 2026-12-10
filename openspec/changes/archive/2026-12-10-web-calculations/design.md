# Design

## Context

`docs/web-architecture.md` (merged 745f7d7) holds the design: §1 modules, §2 tiles, §4 time seams,
§6 workers, §7 overlay algorithm, §9 build. Decisions of this change are listed by id; their text
is in section 11 of that document, not copied here.

## Goals / Non-Goals

**Goals:** every case of the kinds sun, time, coordinates, elevation, horizon, sunshine passes
within its tolerance; PERF-3 and PERF-18 met; `core/` free of the environment.
**Non-Goals:** screens (rows 5 and 7), the overlay's image pipeline (row 6).

## Decisions

Architecture §0 (decisions at a glance), numbers 1–10 of that table: environment-free `core`
(1); libwebp in WASM through `@jsquash/webp` 1.5.0 (2); own map renderer, no map library (3); one
app clock S as a port (4); workers never wait and do no I/O (5); the test seam only in the `e2e`
build (6); two engine workers (7); the sweep of C.3 (8); storage (9); Preact, Vite, Playwright (10).
Alternatives rejected in the architecture: services-first layout where calculations read tiles
or time themselves (§1), the browser's canvas decoder (§2, Node has none), MapLibre (§3), one
worker (§6), plain DOM, Lit and React for the UI (§9).

Findings and decisions of section 11 that belong here:
- **D3 ELEV-2** (heights exact, 1/8 m at zoom 14), **D4 WEB-7** (WASM decoding rather than canvas).
- **D11 PERF-4** timing in batches of 1000; **D12 DOM-17** a date the zone skips entirely.
- **D13 SUN-4** events are the first whole millisecond past the threshold.
- **D14 MAP-10** swisstopo's formulas are no exact inverses; **D15 SRCH-22** recognised spellings.
- **D19 PSUN-6/7** sunshine scanned every 20 s, bisected to 0.5 s.
- **D21 B.7** `min_point_agreement_percent` on pinned tiles only.
- **D22 HOR-5, PERF-18** the crosshair horizon stops rays early where the sun cannot tell, exactly
  for every sunshine state; the agent's first reading (G2) that only the reference places count
  was withdrawn by the orchestrator.
- **D9 NET-3, PRIV-1** a CSP meta; **D16, D17 NET-10, NET-11** retry back-off and `Retry-After`
  (the network service of the infrastructure).
- **D5 STORE-6** held tile bytes are memory, not storage.

Dependencies added (exact pins, `web/package.json`): TypeScript 6.0.3, Vite 8.4.0, Vitest 5.1.1,
fast-check 4.10.3, Preact 11.2.0 with @preact/signals 2.11.4, @jsquash/webp 1.5.0, fake-indexeddb
6.2.8, @fontsource/atkinson-hyperlegible-next and -mono 5.3.0, @material-symbols/svg-400 0.49.0,
ESLint 10.15.0, typescript-eslint 8.74.0, Prettier 3.10.1, smol-toml 1.9.1.

## Risks / Trade-offs

- Rattenberg read 57 tiles against PERF-18's 53: fixed by D22 (7dada55); counts after: Rattenberg
  45, Interlaken 39, Lauterbrunnen 11, Kleine Scheidegg 36.
- The triangle-inequality property test failed once on a random draw: the test's own margin was
  wrong (three haversine errors, about 0.28 m); fixed, draw pinned (ec54f0e).
