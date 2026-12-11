# Tasks

Recorded after the work. Done tasks are `[x]` with the verification as run; open tasks are `[ ]`.
This change is not archived: it is in progress.

## 1. Overlay core and day

- [x] 1.1 Overlay core and its case adapter (merge cca1017). Verified: `npm run test:cases`: 62 of
  62 cases of its kinds (with elevation, horizon and sunshine) pass.
- [x] 1.2 The `Sun & shade` day, kept days, reuse and pictures (52ece3b). Verified:
  `web/test/unit/terrain/overlay-day.test.ts`, `web/test/unit/overlay/day-manager.test.ts` pass.
- [x] 1.3 Toggle and status card (8595e30); timing works and debug lines (eac0fc5, 6a5e9b8);
  agreement check against the point tracer (0323659). Verified:
  `web/test/unit/overlay/agreement-check.test.ts`, `overlay-job.test.ts`, `sun-shade.test.ts` pass.

## 2. Worker B and speed

- [x] 2.1 Run the Sun & shade steps on worker B, the selected time's first (3e32a32, D55).
  Verified: `day-manager.test.ts` and the SHADE-11/12 scenarios that a correct app can pass.
- [x] 2.2 Sweep a step without walking the hull or reading terrain that cannot shade (c64cc62, D56;
  merge 200b1dd). Verified: `terrain/overlay.test.ts` and `elevation.test.ts` (`maxIn`) pass.
- [x] 2.3 Bound the triangle inequality test by three haversine errors (ec54f0e). Verified:
  `web/test/unit/geo/geo.test.ts` passes with the failing draw pinned.

## 3. Open

- [x] 3.1 PERF-10: reuse ratio 0.70 or less on the CI machine. Verified when: the timing scenario
  of PERF-10 passes in CI job `timing`. At the record: 0.72 and 0.76 measured before D56's
  speed-ups; no later measurement recorded. Result: not met reliably, reported (spec 9.6). The
  scenario passed in CI on 88aa9dc, 0c4e3c7, 1bbfff3 and c807126 and failed at 0.71–0.72 on the
  same timed code (83d240b, 26c257b, 72e4f0d). One fix attempt was reverted; the cause and C3 are
  in `docs/web-architecture.md` and section 9 of `docs/generation/web-report.md`.
- [x] 3.2 A full CI run after the merge 200b1dd. Verified when: `npm run test:scenarios` passes the
  overlay scenarios (61 failed before the merge) and the debug-info scenarios (19 failed) except
  the two of UI-19/step 75, which stay logged conflicts. Done: CI 48676231521 (88aa9dc) and every
  later run; the overlay and debug-info scenarios pass apart from those two.
- [x] 3.3 Stability (spec 9.6): two more full CI runs on the final head with the same verdicts.
  Done: S1 48707550963 (c807126), S2 48711087860 and S3 48714711694 (documents only), each 1536 of
  1544 with the same 8 PROJ-2 failures; timing green in all three.
- [x] 3.4 Update `docs/roadmap.md` (row 6) when done. Verified: row 6 shows done and its archive
  folder.
