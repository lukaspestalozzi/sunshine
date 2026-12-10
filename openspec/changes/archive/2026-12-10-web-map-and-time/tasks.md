# Tasks

Recorded after the work: every task is done unless marked open, with the verification as run.

## 1. Map

- [x] 1.1 Renderer, camera, gestures, tile loading, floating layout, attribution card (merge
  46eb3d4). Verified: `npm run test:unit` in `web/` passes; 140 of 190 map and map-screen-layout
  scenarios pass on the branch, the rest wait for other parts and the step fixes.
- [x] 1.2 Show `…` for the crosshair while the camera moves, keep a zoom about the centre from
  starting a horizon (3eda4e1, D44). Verified: the scenario "The badge shows … while the map
  moves" and the unit tests of `map-state`.

## 2. Time and sun panel

- [x] 2.1 Date field, clock dialog, tape, sun panel, headline, sun line, altitude, horizon and sun
  periods on the engine worker (merges 6c45330, 2da3638). Verified: 457 of 467 scenarios of its
  tags pass on the branch; the rest are the overlay's, the `#map` ring and the step-13 conflict.
- [x] 2.2 Count decoded tiles in the debug `Memory` line (merge 6a01c5b). Verified:
  `web/test/unit/app/tile-memory.test.ts` and `tile-ledger.test.ts` pass.
- [x] 2.3 Keep the tape's focus ring in view; `Now` with 10 pt corners; fix the tile request kept
  across moves (e50d2e9, c57d021, de32e4b, 2edcbb0). Verified: the full CI run after them.

## 3. Acceptance

- [x] 3.1 The app's headline shows REF-60 (merge 2ac8ab6). Verified: `npm run test:ref60`: the
  headline reads `Sunshine 10:09–14:51, 15:11–15:52`; CI job `timing` keeps the screenshot as the
  artifact `ref60-headline`.
- [x] 3.2 Full CI run on b276b79 (progress record): 1411 of 1544 scenarios pass; jobs `specs`,
  `checks`, `web`, `cases` green.

## 4. Open at the end of the record

- [x] 4.1 The `#map` focus ring under the docked panel (WEB-11 scenario): moved to the open change
  `web-review-and-docs`, task 2.7, where the fix round after the overlay handles it.

## 5. Documents

- [x] 5.1 Architecture §3, §5 and section 11 (D1 to D8, D18, D23 to D27, D42 to D50, G3). Verified:
  each decision names its test.
- [x] 5.2 Update `docs/roadmap.md` (row 5). Verified: done in this record.
