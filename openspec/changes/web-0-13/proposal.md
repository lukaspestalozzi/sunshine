# The website for spec draft 0.13

## Why

Spec draft 0.13 (commit `6ed9514`, "spec: draft 0.13 with the first alpha tester's feedback")
revises four things a user meets on the map screen and in `Search`. GEN-18: after a revision of
the spec, each implementation follows through one OpenSpec change per platform; this is the
website's. The commit already holds the rewritten requirements and scenarios in `openspec/specs/`
and STEPS.md 1.4 (step 264 and the test ids `search-recent-*`), so this change only implements
them.

## What Changes

- **VIEW-13, VIEW-11, VIEW-12, LOOK-5:** the attribution button, an information symbol named
  `Map information`, is always shown. The card is expanded at launch and collapses at the first
  map gesture or tap or after 5 s; once the button is tapped, a tap opens the card where it is
  not shown and closes it where it is shown, and no gesture or time collapses it any more. While
  the first-run hint shows, the card that the button opened stands in the hint's place. A card
  that the button opened does not hide for lack of room; it scrolls.
- **VIEW-13, OVL-5, VIEW-10:** the legend (`Shade`, `Unknown`) moves from the status card into
  the attribution card, also with the overlay `Off`. The status card holds only the overlay's
  notice and is absent without one.
- **INFO-10:** the sun line is about two ninths of the map's shorter side long (was a third).
- **FIND-8 (new), FIND-1, FIND-2, CFG-2:** recent entries in `Search`: the chosen entry, or the
  text with which the page was left, is recorded; the 5 most recent show under `Recent` while
  the field is empty; they are kept across restarts and `Clear saved places` removes them.
- **Tests:** the step definition of step 264 (`the recent entries are:`), the stub's kinds and a
  self-test of it; unit tests of the recent entries, the attribution card's state and the sun
  line's length.
- **Documents:** `docs/implementation-overview.md` (the decisions a user could notice, GEN-3).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None in this change: the commit of the spec revision changed `map-screen`, `place-search`,
`sun-and-shade-overlay`, `time-and-sun-information`, `look-and-accessibility`, `settings` and
`common-states` already. The change has no spec delta; its `.openspec.yaml` carries
`skip_specs: true`, as the change `web-app` does
(`docs/generation/openspec-2.4.1-validation.md`).

## Impact

- **Rules:** VIEW-10, VIEW-11, VIEW-12, VIEW-13, OVL-1, OVL-5, INFO-10, FIND-1, FIND-2, FIND-7,
  FIND-8, CFG-2, LOOK-1, LOOK-3, LOOK-5, STATE-1 for the platform `web`.
- **Code:** `web/` only: `src/ui/chrome/` (attribution card and button, status card, map
  screen), `src/ui/map/sun-line.ts`, `src/state/search.ts`, `src/data/places.ts`,
  `src/data/recent-format.ts`, `src/ui/pages/SearchPage.tsx`, `tests/steps/elements.ts`,
  `tests/stub/kinds.ts`, the self-test.
- **Stored data:** a new localStorage entry `sunshine.recent`; nothing else changes its format.
