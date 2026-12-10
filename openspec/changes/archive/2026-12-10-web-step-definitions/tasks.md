# Tasks

Recorded after the work: every task is done, with the verification as it was run.

## 1. Definitions

- [x] 1.1 Define the steps of STEPS.md 1.1 against the test seam (merge 1dd9c58). Verified: 217
  definitions; `npm run bdd:gen` in `web/`: 0 missing, 0 ambiguous; `npm run test:bdd-support`
  passes (covers STEPS.md section 6).
- [x] 1.2 The simulated world of the seam, `web/test/world/`. Verified: `web/test/unit/world`
  passes.

## 2. Fixes found by the features

- [x] 2.1 Round 1 (merge a671f92): steps 66, 240, bounds markers. Verified: the full CI run after the
  round (progress record); web-map had 140 of 190 map scenarios on its own branch before it.
- [x] 2.2 Round 2 (merge efb4884): `aria-valuetext`, scroll containers, scrolling into view.
  Verified: the full CI run after the
  round; web-search-settings had 371 of 499 scenarios of its capabilities on its own branch before.
- [x] 2.3 Round 3 (merge d376e0f): step 27's screenshot of a dot outside the window. Verified: the full CI
  run after the round; web-location had 143 of 163 location scenarios before, 11 held up by step 27.
- [x] 2.4 Round 4 (merge 34f4b27): foreground colour read by the drawn colour, counted pixels
  without the crosshair strokes, a new foreground sample when Chromium fails a capture. Verified:
  CI `scenarios` after the round; failures left were conflicts or the overlay, none of a definition.

## 3. Documents

- [x] 3.1 Log the definitions' decisions and defects in `docs/generation/web-findings.md`.
  Verified: section "web-step-definitions" there.
- [x] 3.2 Update `docs/roadmap.md` (row 4). Verified: done in this record.
