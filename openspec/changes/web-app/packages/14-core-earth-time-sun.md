# Package 14: calculations of the earth, time and sun

Wave 3 (needs only packages 01, 03, 04). Read `00-common.md` first; design D3 (the `core/` row),
D4.1, D6.1, D6.5; SPEC EARTH-1 to EARTH-6,
SKY-1 to SKY-4 and CLOCK-1 to CLOCK-4, in full; `spec/cases/README.md`; the `NOTES.md` of your
cases.

## Goal

`core/earth.ts`, `core/coords.ts`, `core/time.ts` and `core/sun.ts` are implemented as pure
code, and the cases of their kinds pass.

## Files you own

- `web/src/core/earth.ts`, `coords.ts`, `time.ts`, `sun.ts` (stubs of package 04) and their tests
- `web/tests/cases/kinds/wgs84-to-lv95.ts`, `lv95-to-wgs84.ts`, `coordinate-text.ts`,
  `distance.ts`, `map-scale.ts`, `sun-position.ts`, `sun-events.ts`
- `web/tests/proof/wrong-sun.test.ts`

## What to build

1. The signatures of D4.1, with the formulas that the rules name, and no dependency. `time.ts`
   is the only file of `core/` that uses `Intl`: `zoneRules(id)` reads offsets with
   `Intl.DateTimeFormat` and an explicit `timeZone`, finds transitions by bisection and caches
   them; every other function takes the rules as an argument. No function reads the current
   time or the device's zone.
2. Unit tests from the rules' own examples: the limits and the literal of EARTH-2 (D9 gap 3),
   the 512 pt convention of EARTH-4, each format of EARTH-5 with its carries and rounding,
   days of 23, 24 and 25 hours, a skipped and a repeated wall-clock time, a skipped midnight,
   the steps and rounding of CLOCK-4, polar day and night, the events' order.
3. The case kinds, by the contract in `web/tests/cases/README.md` (package 03).
4. The proof for a sun case (D6.5): `sunPosition` with the elevation raised by 0.3° fails it.

## Rules

EARTH-1 to EARTH-6, CLOCK-1 to CLOCK-4 (the calculations), SKY-1 to SKY-4; BUDGET-4 (sun
position, events and day length ≤ 5 ms). QA-4: within the case's tolerance and no other.

## Checks (beside the common ones)

- `pnpm --dir web test:cases --kind <kind>` passes for each of your seven kinds; give the
  counts.
- A unit test measures `sunPosition` plus `sunEvents` for one day in Node; report the median.

## Out of scope

Terrain (15), sunshine (19), the parsing of FIND-6 (16), anything with a DOM.
