# Package 23: selected time, information panel, time tape

Wave 4. Read `00-common.md` first; design D4.1 (`time.ts`), D4.9 (`PointService`, read only),
D4.10 (`selection.ts`), D4.11, D5.1 (no polling; `Now`), D8 decisions 6, 8, 10; SPEC CLOCK-1 to
CLOCK-4, INFO-3 to INFO-5, INFO-9, INFO-11, STATE-3, STATE-4, SITE-4, LOOK-4, BUDGET-3, in
full; `openspec/STEPS.md` 6.8 and 10.3; the findings about INFO and CLOCK.

## Goal

The selected time and day exist with `Now`; the panel shows the chips, their dialogs, the tape
with its needle and hour labels, and the details.

## Files you own

- `web/src/state/selection.ts` and its tests
- `web/src/ui/panel/SunPanel.tsx`, `DateChip.tsx`, `TimeChip.tsx`, `NowButton.tsx`,
  `DateDialog.tsx`, `TimeDialog.tsx`, `TimeTape.tsx`, `tape-gestures.ts`, `Details.tsx` and
  the tests of their pure parts

## What to build

1. **Selection** (D4.10): the zone read at launch and at each return to the front (CLOCK-1);
   the time to the minute; `Now` following the clock by a timer for the next minute; the
   day's window and steps from `core/time.ts` and the settings' step size.
2. **Chips and dialogs** (INFO-4, D8 decision 8 with its contract for the tests): the range of
   dates the rule gives, a skipped or repeated time as CLOCK-2 says, 24-hour whatever the
   locale.
3. **Tape** (INFO-5): one canvas or DOM strip that draws the visible span; drag, fling (ends
   by S, D8 decision 6), tap, keys Left and Right on the focused tape; the role, name and
   value of D8 decision 10; the readable states `needle-time` and `hour-labels`; the strip's
   and the progress's places, which package 26 fills (`TapeStrip`, `TapeProgress`).
4. **Details** (INFO-9) with their toggle, kept expanded or collapsed (STATE-4), reading
   `ctx.point` and `ctx.selection`; the panel hosts `StateBadge` and `Headline` (package 26).

## Rules

CLOCK-1 to CLOCK-4, INFO-3, INFO-4, INFO-5, INFO-9, INFO-11, the tape's part of SITE-4.

## Checks (beside the common ones)

- Run the scenarios of your rules with `pnpm --dir web test:scenarios --rule <ID>` after
`pnpm --dir web build`. For each rule, report how many of its scenarios pass, and for each that
fails, the failing step and what it waits for (a package of your wave or of a later one). Rules: CLOCK-1 to CLOCK-4, INFO-3, INFO-4, INFO-5, INFO-9, INFO-11. The
  details' values come with package 26.

## Out of scope

The strip's colours, badge, headline, sun line (26).
