# Package 24: place search

Wave 4. Read `00-common.md` first; design D4.4, D4.6 (`places.ts`), D4.7 (`PhotonClient`),
D4.10 (`search.ts`), D8 decisions 4 and 5; SPEC FIND-1 to FIND-7, NETW-7, CFG-2, STATE-1,
SRC-2, in full; `openspec/STEPS.md` step 94 and 110; the findings about FIND.

## Goal

The `Search` page finds coordinates, saved places and Photon's results, saves answers, and
moves the map to a chosen entry.

## Files you own

- `web/src/data/places.ts`, `web/src/state/search.ts` and their tests
- `web/src/ui/pages/SearchPage.tsx`

## What to build

The store over `platform.db` and `PLACE_DB` (matching by the index on folded words; an answer
with its places; `clear` in one transaction; everything works where storage is refused, without
saving); the controller: on every change of text and of connectivity what FIND-2 says, with the
pause of 300 ms on `clock`, one request at most, reuse by `Reuse searches for` (FIND-5), the
notice line (FIND-3), the list of at most 10 entries with distances from the map centre
(FIND-4), choosing (FIND-7: the camera's `moveTo` or `fit`, back to the map); the page with
its field, clear button, list and attribution.

## Rules

FIND-1 to FIND-7, NETW-7, CFG-2 (clearing), PRIVACY as far as search goes.

## Checks (beside the common ones)

- Unit tests with the fake platform for the typing sequence, the pause, cancellation, reuse
  and its age, offline and failure, 20 000 saved places matched within one frame's time.
- Run the scenarios of your rules with `pnpm --dir web test:scenarios --rule <ID>` after
`pnpm --dir web build`. For each rule, report how many of its scenarios pass, and for each that
fails, the failing step and what it waits for (a package of your wave or of a later one). Rules: FIND-1 to FIND-7, NETW-7.

## Out of scope

The pill on the map (25). The pure functions of `core/search.ts` (16).
