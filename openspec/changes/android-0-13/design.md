# Design: Android follows spec draft 0.13

## Context

The Android app (change `android-app`, version 0.1.0) implements draft 0.12. Draft 0.13 (spec
commit `6ed9514`) changes VIEW-10, VIEW-11, VIEW-13, OVL-5, INFO-10, LOOK-5, FIND-1, FIND-2 and
CFG-2 and adds FIND-8; `openspec/STEPS.md` 1.4 adds step 264 and the ids `search-recent-heading`
and `search-recent-<n>` (with `-title`, `-line`, `-distance`), and moves `overlay-legend` into the
attribution card. The requirements and scenarios are already in `openspec/specs/`. The website
follows in a change of its own; this design reads no website code (GEN-7).

## Goals / Non-Goals

Goals: every changed Android scenario passes on the JVM, and on the emulator in CI; the
decisions a user could notice are recorded (GEN-3). Non-goals: no other behaviour changes, no
new dependency, no version change.

## Decisions

### E1 The attribution card's state

`AttributionCardState` keeps `expanded` and `raised` (opened by the button). The 5 s timer and
the collapse at a map gesture apply only to a card that is expanded and not raised. A tap on the
button calls `toggle()`: it closes the card where it is on the screen now, and else opens it
raised. Whether the card is on the screen is what the map screen's layout measured last
(`shown`): the card is "not shown" also while it is expanded but the first-run hint stands in its
place, or while it hid for lack of room, and a tap then opens it. Alternative: toggle on
`expanded` alone; rejected, because a tap while the hint shows at launch (the card expanded but
behind the hint) would then close an invisible card, against the scenario "While the first-run
hint shows, the attribution button opens the card in its place".

The top card stays as `topCardOf` chose it: a raised card first, else the hint (not with
`Sun & shade`), else the expanded card.

### E2 Giving way with a raised card

VIEW-11's order applies to every top card: the debug lines, the top card scrolls, the status
card scrolls, the top card hides, the status card hides. A raised card skips "the top card
hides": the status card hides, then the debug box, and the card scrolls in the room left, however
little. Alternative: keep 0.12's own decision that a raised card goes before the status card in
the whole order; dropped, since the spec now gives the order.

### E3 The legend and the status card

The legend (`OverlayLegend`, `Legend`, the website's decision 14) stands under the two
attribution lines inside the attribution card; the first-run hint does not show it (VIEW-12 lists
its contents). The status card's slot exists only while `Sun & shade` is selected and the overlay
has a notice.

### E4 The sun line

`SUN_LINE_FRACTION = 2/9` of the map's shorter side, still shortened before controls and the
map's edge.

### E5 Recent entries

- Pure rules in `sunshine.core` (`Recent.kt`): `recentTextOf` (trim and collapse; none for an
  empty text or coordinates), `recentPlaceOf` (none for the entry of typed coordinates),
  `withRecent` (same map object, or same text ignoring case by `Locale.ROOT` lower case, moves
  up as first recorded; 5 kept).
- `SearchState` records at the page's close: `choose` records the place and marks the session
  chosen, `leave` records the text where nothing was chosen. While the text is empty (a text of
  spaces alone counts as empty, as FIND-2 already treats it) the list shows the recent entries;
  `chooseRecent` acts as FIND-7 for a place and types the text for a text.
- Storage: the table `recent(position, kind, value)` in `places.db` in `noBackupFilesDir`, the
  saved places' database, so they are kept across restarts and left out of backups as saved
  places are (KEEP-1, PRIVACY-3), and `Clear saved places`, which removes the database's files,
  removes them too. The list in memory changes at once; each record writes the table again on
  `Tasks.io` (only the latest list is written; none after a clear). A place is stored as a JSON
  object of its listed parts, so it shows as it was first recorded. Alternative: a preferences
  file; rejected, since the clear and the backup rules would need a second path.
- The page: a heading `Recent` (Slate, semibold, a heading to the screen reader), then the
  entries, each at least 48 dp; a text's second line is `search` and it has no distance element.

### E6 Step 264

The definition of step 110 is generalised over the id prefix (`search-result`,
`search-recent`) and registered for both steps, so the JVM and the emulator read both alike. The
self-test's stage `elements` shows two recent entries, with one passing and three failing
scenarios of step 264.

## Risks / Trade-offs

- The emulator's scenarios run only in CI (no KVM here); the JVM runs the changed scenarios.
- A record written while the saved places are first read at launch could be overwritten by the
  read; a user cannot leave Search before the read ends in practice.
