# Roadmap

Ordered list of the OpenSpec changes of the website's generation, the steps of spec/SPEC.md 9.3.
Each step is one change under `openspec/changes/`, proposed, applied, verified and archived. No
change waits for approval: the approved spec approves the whole generation (9.3). Step 2 writes
every requirement and scenario; the later changes set `skip_specs: true` and change no spec.

| # | Change | Scope | Status |
|---|--------|-------|--------|
| 1 | `setup` | The OpenSpec scaffold, CI, the local check script, this roadmap and the instructions for agents | done |
| 2 | `add-specs` | The requirements and scenarios of every rule, for all three platforms (TEST-2, TEST-3); `openspec/STEPS.md` | planned |
| 3 | `add-test-harness` | The feature generator, the rule check, the lock (TEST-5), the report check (TEST-7), the CI list of trust-critical files and changed scenarios, the website's case runner | planned |
| 4 | `web-calculations` | Sun, time, elevation, horizon, sunshine at a point, coordinates and LV95 (2, 3.2–3.6, 3.10) | planned |
| 5 | `web-map-and-time` | The map, the crosshair, time selection, the sun panel and the sun line (3.1–3.6, 4) | planned |
| 6 | `web-overlay` | `Sun & shade` (3.7) | planned |
| 7 | `web-location-search-settings` | My location, place search, settings, About and debug info (3.9–3.11) | planned |
| 8 | `review-and-documents` | A fresh-context review, the fixes, the documents of PROJ-12, the generation report | planned |

v1 = the website with every point of 9.6 holding. The Android and iOS apps follow in their own
generations (9.1), which skip steps 1 to 3.

Decided (by the product owner in the phase-1 check of the web generation, 2026-12-08):
- **OpenSpec 2.3.0**, the latest stable version, although only days old.
- **CI** runs on every pull request (no branch filter), on pushes to `main` and by hand; the lock
  of TEST-5 compares a pull request with its own base branch.
- **The five runs of 9.6** run locally when CI cannot start a job by hand.
