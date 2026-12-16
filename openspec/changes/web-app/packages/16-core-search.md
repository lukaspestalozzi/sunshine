# Package 16: calculations of the place search

Wave 3 (needs only packages 01, 03, 04). Read `00-common.md` first; design D4.1 (`coords.ts`),
D4.4, D8 decision 5; SPEC FIND-2 to FIND-7, NETW-7, EARTH-5, EARTH-6, in full;
`spec/cases/README.md`; the findings about FIND.

## Goal

`core/coords-parse.ts` and `core/search.ts` are implemented as pure code, and the cases of the
kind `coordinate-search` pass.

## Files you own

- `web/src/core/coords-parse.ts`, `search.ts` (stubs of package 04) and their tests
- `web/tests/cases/kinds/coordinate-search.ts`

## What to build

`parseCoordinates` (every form of FIND-6, with its marks and limits); `normaliseQuery`,
`searchBias` and `searchUrl` (NETW-7, with the percent-encoding of the address fixed by unit
tests); `placesOfAnswer` (FIND-4: titles, kinds, second lines, drops; an unreadable body
throws); `mergeEntries` (D8 decision 5: 300 m; needs a distance: use `distanceMetres` of
`core/earth.ts`, which package 14 writes in this wave; a private great-circle helper until
then, named in your delivery); `matchesTyped` (FIND-5); `distanceText` (FIND-4). Unit tests
from every example of the rules.

## Rules

FIND-4, FIND-5 (matching), FIND-6, NETW-7. QA-4.

## Checks (beside the common ones)

- `pnpm --dir web test:cases --kind coordinate-search` passes.

## Out of scope

The request, the saved places, the page (17, 24).
