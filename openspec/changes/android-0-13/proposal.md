# Android follows spec draft 0.13

## Why

Spec draft 0.13 (commit `6ed9514`, "spec: draft 0.13 with the first alpha tester's feedback")
revises four things a user sees, and `openspec/STEPS.md` 1.4 adds step 264 and the test ids of
the recent entries. GEN-18: after a revision each implementation follows through one OpenSpec
change per platform; this is Android's. It implements spec commit `6ed9514` on the Android app
built by the change `android-app` (version 0.1.0).

## What Changes

- **The attribution button (VIEW-10, VIEW-13, VIEW-11, LOOK-5).** The button, an information
  symbol named `Map information` (was `Map attribution`), is always shown. A tap opens the
  attribution card where it is not shown and closes it where it is; a card the button opened
  stays as it is until the next tap (no gesture and no time collapses it, was 5 s). While the
  first-run hint shows, the open card stands in its place. A card the button opened does not hide
  for lack of room; it scrolls, and the status card and then the debug box give way before it.
  The card is still expanded at launch and collapses at the first gesture or tap on the map or
  after 5 s, and after `Got it`.
- **The legend (VIEW-13, OVL-5, VIEW-10).** The legend of `Shade` and `Unknown` moves from the
  overlay's status card into the attribution card, shown also with the overlay `Off`. The status
  card holds only the overlay's notice and is absent without one.
- **The sun line (INFO-10).** About two ninths of the map's shorter side long (was a third).
- **Recent entries (FIND-8, FIND-1, FIND-2, CFG-2).** The search page records the chosen entry,
  or the text it was left with (trimmed, whitespace collapsed), never coordinates; a repeated
  entry moves to the top; 5 are kept. While the field is empty the list shows the heading
  `Recent` and the entries (`search-recent-<n>` with `-title`, `-line`, `-distance`), without the
  search attribution. A recent place acts as a result; a recent text goes into the field as if
  typed. They are kept with the saved places (out of backups) and `Clear saved places` removes
  them.
- **The harness.** The definition of step 264 `the recent entries are:` (like step 110), on the
  JVM and on the emulator, with self-test scenarios against the stub.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None as a delta: the requirements and scenarios of draft 0.13 are already in `openspec/specs/`
(commit `6ed9514` updated them, QA-1), so this change has no spec delta and its
`.openspec.yaml` carries `skip_specs: true`, as `android-app` does. It implements, for the
platform `android`, the changed requirements of `map-screen` (VIEW-10, VIEW-11, VIEW-13),
`sun-and-shade-overlay` (OVL-1, OVL-5), `look-and-accessibility` (LOOK-1, LOOK-3, LOOK-5),
`time-and-sun-information` (INFO-10), `place-search` (FIND-1, FIND-2, FIND-8), `settings`
(CFG-2) and `common-states` (STATE-1).

## Impact

- `android/core/`: `Recent.kt` (what is recorded and the order kept), with its unit test.
- `android/applib/`: the attribution card, its button and state, the status card, the layout's
  giving way, the sun line, the search's state, page and storage (`places.db`, table `recent`),
  the test ids; their unit tests.
- `android/harness/`: step 264, the stored format of `places.db`, the self-test's stage and
  scenarios.
- `android/README.md`, `docs/implementation-overview.md` (decisions a user could notice).
- No new dependency, permission or CI job; the version stays 0.1.0.
