# Design

## Context

Architecture §6 (workers) and §7 (overlay algorithm and cost) hold the design; section 11 holds the
decisions below, their text stays there.

## Goals / Non-Goals

**Goals:** the overlay scenarios pass; PERF-7 to PERF-11 hold; the overlay's cell states agree with
the point tracer (SHADE-6, DEBUG-7).
**Non-Goals:** search, location, settings (`web-location-search-settings`).

## Decisions

- **Sweep of C.3 on packed 2-bit grids, north-up Mercator images at 1 px per pt** (§0 decision 8).
- **Two workers with fixed roles** (§0 decision 7; §6 rejects one worker and a pool). D55: every job
  runs on worker B, the selected time's step at the highest priority, a running background step is
  stopped and recomputed later; on F the selected step had waited behind a horizon that may wait
  for a tile without end.
- **D20 SHADE-3** each cell's line gets one terrain point exactly 5 m upwind of its sample point,
  or steep ground at the sample point disagreed with the point state.
- **D51 SHADE-12** night steps first, then the others nearest the selected time first.
- **D52 SHADE-14** reuse of kept days of the same date, zone, cell and step whose area overlaps
  (zoom the same or higher); no minimum share and no rectangles of the uncovered part (C.3's
  shipped version). Measured: 0.72 of a fresh day in Node and 0.76 in the browser on flat terrain
  after a half-screen pan east at Lauterbrunnen on 21 Dec, against PERF-10's CI ratio 0.70: not met
  at that record.
- **D53, D54 DEBUG-4, DEBUG-6, DEBUG-7** the debug lines `Grid`, `image`, `Day`, `Reused`; the
  agreement check compares 64 random cells.
- **D56 SHADE-4, PERF-9, PERF-10** three exact speed-ups of the sweep: a galloping and bisecting
  tangent search, segments of 32 points skipped when block maxima cannot reach the upper edge, a
  line that stops once its nearest point reaches the upper edge. A `Normal` day on flat terrain
  takes about 4–7 s (it took 47 s, past STEPS 5.5's 660 s). Tests: `terrain/overlay.test.ts`
  compares states with and without the skipping, and the hull against a brute force.
- **Dependencies:** none beyond `web-calculations`.

## Risks / Trade-offs

- PERF-10's CI ratio (C.3: 43–63 % against 70 %) is an architecture risk (§10); far-field
  bundling (C.3) would lower both days alike and is not built.
- Scenarios "After a drag of the time tape the overlay is that of its final position" (SHADE-11)
  and "A night step is ready while daytime steps wait for terrain" (SHADE-12) conflict with UI-19
  and step 75: from the launch time to 02:00 is 700 pt, the strip is 368 pt wide. No correct app
  passes them (PROJ-2); logged, not changed.
- Memory (PERF-19) by byte budgets per cache; a manual check.
