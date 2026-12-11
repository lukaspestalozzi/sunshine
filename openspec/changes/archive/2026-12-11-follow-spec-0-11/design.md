# Design

## Context

See proposal.md, Why. The product owner (Q) took both parts on 2026-12-11: the four fixes of the
conflicting scenarios, with their exact edits, and draft 0.11 of the spec (0fb9b3f). This design
records the decisions, the alternatives that Q rejected, how the web definition of step 75 does
several drags, and how the requirements follow draft 0.11 within what OpenSpec 2.3.0 accepts.
Three facts shape it:

- The scenarios are frozen once app code exists (9.3 point 2). They change here by Q's decision
  under PROJ-2, and by the first step of a spec revision (PROJ-9, TEST-3). Q approves them again
  by merging pull request #39.
- `openspec/STEPS.md` is shared by all three platforms. A step's new meaning binds the Android
  and iOS definitions too. Version 1.2 records it.
- OpenSpec 2.3.0 replaces a MODIFIED requirement whole and refuses one that drops or renames a
  scenario of the current spec. It also refuses REMOVED and ADDED under one name. Strict
  validation limits a requirement's text to 500 characters.

## Goals / Non-Goals

**Goals:**
- A correct app can pass all 8 scenarios of P-1 to P-3 without breaking another scenario.
- The wording of step 136 says what its definition does.
- The requirements of the 12 rules that draft 0.11 changes state the new text. NET-2's requirement
  carries the new name, so the rule check passes on it. PERF-10's scenarios check 80 %, and one
  scenario pins UI-50's new button.

**Non-Goals:**
- No change to `spec/` (PROJ-6). No change to LOC-15's scenario "The app takes at most one
  position per second".
- No change to the app or to `tools/`. Another agent changes the app for UI-50 and the rule
  check's "(website only)" marker. Here the changes are in the scenarios and requirements, in
  STEPS.md and in one step definition.
- No change to the two overlay scenarios of P-3 (SHADE-11, SHADE-12). Step 75 changes instead.
- No change to the definition of step 136.

## Decisions

### 1. P-1: one second passes after the second position report

Two scenarios get `AND 1 s passes` right after the second `WHEN the device reports the position
46.6830° N, 7.8580° E…` line: LOC-3 "A fresh position turns a waiting button ready and keeps a
ready button ready" and LOC-11 "The dot and its accuracy circle show the latest position". Both
reports still arrive at the same instant of S, as in LOC-15's own scenario. The checks run once
the cap has passed, so they test LOC-11's "the device's latest position" together with LOC-15's
"at most one per second": a position held back by the cap is taken, not lost.

Alternatives that Q rejected:
- **Reword LOC-15 as a cap on the rate that the app requests.** This changes the spec, and it would
  turn LOC-15's own scenario and step 206 into the wrong side. "Receive … at most one per second"
  fits a cap on the positions taken, which is how step 206 and the cap scenario read it.
- **Space the reports** (`1 s passes` between the two reports). This also passes, but the second
  position would no longer arrive within the cap. So the scenarios would no longer show that the
  latest position is drawn after the cap.

Draft 0.11 settles the reading: LOC-15 now says that the app takes at most one position per
second, however often the platform reports one.

### 2. P-2: the hold is lifted before the held requests are answered

The four scenarios get `every elevation tile is answered normally again` (step 14) just before
`the held requests to `tiles.mapterhorn.com` are answered` (step 13). The SHADE-11 scenario "After
a drag of the time tape the overlay is that of its final position" already does this, and so do
26 of the 32 uses of step 13 for `tiles.mapterhorn.com`. Where step 13 was a `WHEN`, step 14
takes the `WHEN` and step 13 becomes an `AND`. Where step 13 was already an `AND` (after the bounds
are noted), both are `AND`. The requests that the app sends after the hold is lifted are answered
at once, so the horizon can be completed without S moving.

Alternatives that Q rejected:
- **Redefine step 13** so that it also lifts the hold. Step 13 has 35 uses. Some rely on
  later requests staying held, for example screens-and-navigation "A return to the map screen does
  not wait for a pending altitude", whose altitude needs only the tiles already held. The change
  would also touch the definitions of all three platforms to fix 4 scenarios.
- **Hold fewer tiles**, for example one named elevation tile, as the SHADE-12 scenarios do. Which
  tiles the horizon needs depends on the view and the terrain. The scenarios would then name a
  tile key instead of the situation they test, every elevation tile held.

### 3. P-3: step 75 means as many drags as needed

The new meaning: as many drags as needed, each within the visible strip and ending without a
fling. The last drag ends with that time of the selected day exactly under the needle. The S
column (σ) and the platforms (`all`) stay the same. So the step works on every window width. A
user also reaches a time far away on the tape with several drags.

The web definition (`web/test/bdd/steps/6.08-time-tape.steps.ts`, planning in
`web/test/bdd/support/tape-drags.ts`):
- **Plan.** For a distance D between where the time is drawn and the needle, the plan has
  n = ⌈|D| / (w − 4)⌉ drags of D / n each on a strip w pt wide. It is empty when D is 0. Each drag
  is centred on the strip, so it starts and ends at least 2 pt inside the strip's edges, the
  margin of step 74's definition. On the 368 pt strip of the default window, 700 pt is 2 drags of
  350 pt and −1400 pt is 4 drags of −350 pt.
- **Re-plan after each drag.** A drag ends with the needle on the nearest step (TIME-10). So after
  each drag the definition waits until the app is idle and reads again where the time is drawn
  (`tape.pointAt`). Then it plans the rest again. The last drag is planned from where the needle
  actually rests, and so it ends with the time exactly under the needle. S does not move between
  the drags, and the step takes σ once, at its end.
- **Bound.** The definition fails after more drags than the first plan holds plus 2, and names the
  distance that is left, instead of dragging without end.

Alternatives considered for the definition:
- **Full-width drags, then the rest.** Rejected: the last drag can be a few pt long, and a short,
  quick drag on the tape is a tap (the web tape takes less than 10 pt within 500 ms as a tap). With
  equal parts, every part of a plan with 2 or more drags is longer than half the strip.
- **Execute the first plan without reading again.** Rejected: an intermediate drag that ends
  between two steps snaps to one of them, so the last drag would miss the time by up to half a
  step.

Alternative that Q rejected for the scenarios:
- **Reachable drag targets**: a target within ±5 h (350 pt), or a launch nearer the target. The
  scenarios' times (02:00, 22:00) are what they test: night steps far from the launch time, with
  daytime steps waiting for terrain. Also, what one drag can reach depends on the window, which
  differs between platforms and devices.

### 4. Step 136 states what its definition does

The foreground of step 136 becomes the colour in which the element's text and icons are drawn. The
new wording describes how the definition reads that colour (`foregroundOf` in
`web/test/bdd/support/colour.ts`, since 798eb03), with its numbers. Antialiasing blends the drawn
colour into the background. The definition takes the blends of one colour and, in each channel,
the value that lies farthest from the background. The background and the ±8 per channel stay as
they were.

Alternative considered: **keep the old wording and go back to the old definition** (the most
common colour of the other pixels). Rejected: in Chromium that colour is often a pale fringe of
the text, not its colour. CI read #FFF9E2 for Slate text, so correct pages fail. The definition is
the reading of UI-53 and the colour rules that Q approved.

### 5. Version 1.2 of STEPS.md

Section 9 of STEPS.md holds the version and changelog table. Version 1.2 adds a row that names
the changed meanings of steps 75 and 136. No step is added or removed, so the step numbers stay.
`CLAUDE.md` names the version and is updated with it.

### 6. Draft 0.11: each changed rule's requirement takes the new text

Each requirement whose text quotes a changed sentence is copied whole under MODIFIED, and only
that sentence changes, in the spec's words: TIME-8, "DOM-31 Units – other quantities", "UI-50 Map
attribution – button", AND-13, "IOS-12 Screen and text – text size", WEB-19, OFF-8, SHADE-6,
LOC-15 and SRCH-20. LOC-15's text becomes 499 characters and TIME-8's 493, both within the limit.
The requirements of these rules that quote no changed sentence stay as they are.

Alternative considered: **one MODIFIED block for every requirement of a changed rule.** Rejected:
it repeats text that does not change and makes the product owner's diff longer.

### 7. Draft 0.11: NET-2 is renamed

The rule check wants a requirement name that is the rule's title or the title followed by
" – <aspect>". So "NET-2 Website identification" is RENAMED to "NET-2 Website identification
(website only)". Its text, which starts "Web:", and its two `@web` scenarios stay. The rule check's
handling of the "(website only)" marker as a platform scope is in `tools/` and is another agent's.

### 8. Draft 0.11: UI-47's bound sits in the renamed sibling

Draft 0.11 adds "up to the level that the platform's section names (AND-13, IOS-12, WEB-19);
beyond it the layout is best effort" to UI-47's first sentence. In "UI-47 Text size" that would make
564 characters. So "UI-47 Text size" says "Texts MUST follow the platform's text size setting, up
to the level in scope" (478 characters). Its sibling "UI-47 Text size – sizes that do not change",
which already holds the rule's other scope sentence (the fit statements at the default text size),
is RENAMED "UI-47 Text size – level in scope and sizes that do not change" and starts "The level in
scope is the one that the platform's section names (AND-13, IOS-12, WEB-19); beyond it the layout
is best effort". No scenario moves.

Alternatives considered:
- **Move the sentence "No text MUST be cut off …" and its scenario into a new requirement.**
  Rejected: OpenSpec 2.3.0 moves no scenario out of a MODIFIED block. Doing it by removing and
  adding the requirement would move UI-47 to the end of its spec file, and the diff would show
  the whole rule as new.
- **A new requirement for the bound, with a new scenario.** Rejected: every level in scope is
  already pinned by the platform requirements' scenarios (WEB-19 at 200 %, the largest Dynamic
  Type size on iOS). A new scenario would repeat one.

### 9. Draft 0.11: PERF-10 at 80 %, in its text and in both scenarios

The timing scenario becomes "The day after a pan takes at most 80 % of a fresh day on flat terrain"
with `THEN the measurement `reused` is at most 0.8 times the measurement `fresh``. The manual check
becomes "Manual check: the day after a pan takes at most 80 % of a fresh day on the device", with
"at most 80 %" in its THEN. The web definition of step 197 reads the factor from the step text
(`{n}`), not from a constant, so it needs no change. `docs/manual-checks.md` is generated again
with `node tools/write-manual-checks.mjs --write`.

OpenSpec 2.3.0 renames no scenario under MODIFIED, and it refuses REMOVED and ADDED under one name.
So the delta renames the old block to "PERF-10 Day after a pan – at most 70 %", removes it under
that name, and adds the new block whole as "PERF-10 Day after a pan". The final spec holds only
the new block. Archive appends it at the end of `openspec/specs/performance/spec.md`, so PERF-10
moves after PERF-19 there. Alternative considered: **keep the scenario titles at "70 %" and change
only the checks**. Rejected: a title that says 70 % over a check of 0.8 misleads whoever reads the
test report.

### 10. Draft 0.11: one scenario pins UI-50's button at once

No existing scenario contradicts the new UI-50 text. "An attribution card hidden for lack of room
still collapses after its 5 s" checks the button only after 6 s, once the card has collapsed by
the 5 s rule (UI-14 keeps it). The other scenarios that hide the button run in windows with room
for the card. So nothing is corrected, and one scenario is added to "UI-50 Map attribution –
button": "In a window too low for the attribution card the button is shown at once". It uses the
neighbouring lack-of-room scenarios' window (640 × 300 pt with the insets L 48 pt; without the
insets that window takes the wide layout, UI-13) and their tag `@web`: insets exist only on the
website (step 44), and iOS has no such window. The hint is dismissed, so the card is the top card.
At 1 s, well before the card's 5 s, `#attribution` is not shown and `#attribution-button` is shown.

Alternative considered: **also pin the hint's case** (the hint not shown for lack of room). Not
added: the instruction for this change asks for one scenario, and the hint's case is the same
branch of the new text.

### 11. Draft 0.11: the scenarios of the other changed rules still hold

- OFF-8: the scenarios' widths and heights (10.5 km, 22.3 km and 22.9 km at ±1 %) are above 5 km,
  where ±1 % is the larger tolerance, so the new "±0.05 km, whichever is larger" changes nothing.
- UI-47, WEB-19: no `@web` scenario sets a text size above 200 %. The 310 % scenario is `@ios`
  ("At the largest Dynamic Type size Now moves to a second line"), within IOS-12's "every Dynamic
  Type size".
- SRCH-20: no scenario expects a result that SRCH-11 leaves out to be saved.
- SHADE-6, TIME-8, DOM-31, LOC-15: the changes clarify. The scenario "Without elevation data the
  cells and the point are both unknown" agrees, and DOM-31's example `7 days` is shown by the
  settings scenarios of `Reuse searches for`.

## Risks / Trade-offs

- [The Android and iOS definitions of step 75 must do several drags too] → STEPS.md is the
  contract. The changelog names the change, and those generations write their definitions from
  version 1.2.
- [A distance under 10 pt would still be one short drag, which the web tape takes as a tap] → No
  scenario drags to a time less than one step away. The plan has no drag for a distance of 0.
- [The new UI-50 scenario fails until the app shows the button at once] → Another agent changes
  the app; the scenario is the test of that change.
- [PERF-10's block moves to the end of its spec file] → Only its place changes; the rule check, the
  scenario check and the report key it by name.
- [The waits for idle between drags let the app work on intermediate selected times] → They take
  no S, as a user's pauses between drags take no part of the scenario's time. SHADE-11 checks
  only the final overlay, and SHADE-12 checks that a step held by terrain stays not computed.
