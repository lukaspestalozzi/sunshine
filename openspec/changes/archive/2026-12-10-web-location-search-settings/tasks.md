# Tasks

Recorded after the work: every task is done, with the verification as it was run.

## 1. Search, settings, About, debug box

- [x] 1.1 Search page, results, saved places, coordinates, settings and Custom resolution pages,
  About, debug box (merge 185da15). Verified: 371 of 499 scenarios of its capabilities pass on
  the branch (the rest waited for other parts and for fixes of definitions); unit tests under
  `web/test/unit/search`, `geo`, `debug` pass.
- [x] 1.2 The Settings page asks for location through the location feature (4a2ccf4). Verified:
  `web/test/unit/location/controller.test.ts` and the settings scenarios.
- [x] 1.3 Debug lines `Horizon`, `Sun periods`, `Memory` (6a5e9b8, 37500df). Verified:
  `web/test/unit/app/tile-ledger.test.ts`, `tile-memory.test.ts`, `debug/debug-lines.test.ts`.

## 2. My location

- [x] 2.1 Location button, access, dot, accuracy circle, notices (merge ba074e2). Verified: 143 of
  163 location scenarios pass on the branch; the rest the definition's step 27 (11) and the
  LOC-15 conflict (2); `core.test.ts` and `controller.test.ts` pass.
- [x] 2.2 Log the conflict C1 with the computed and expected values. Verified: in
  `docs/generation/web-findings.md` and architecture §11.

## 3. State at the record

- [x] 3.1 Full CI run on b276b79: 1411 of 1544 scenarios pass; the failures left that are not the
  overlay's: the 4 step-13 scenarios, the 2 LOC-15 scenarios (PROJ-2 conflicts) and the `#map` ring
  (`web-map-and-time`).
- [x] 3.2 Update `docs/roadmap.md` (row 7). Verified: done in this record.
