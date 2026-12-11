# Design

## Context

See proposal.md, Why. The product owner (Q) decided the four items on 2026-12-11 and approved the
exact edits. This design records those decisions, the alternatives that Q rejected, and how the
web definition of step 75 does several drags. Two facts shape it:

- The scenarios are frozen once app code exists (9.3 point 2). They change here only by Q's
  decision under PROJ-2, and Q approves them again by merging pull request #39.
- `openspec/STEPS.md` is shared by all three platforms. A step's new meaning binds the Android
  and iOS definitions too. Version 1.2 records it.

## Goals / Non-Goals

**Goals:**
- A correct app can pass all 8 scenarios of P-1 to P-3 without breaking another scenario.
- The wording of step 136 says what its definition does.

**Non-Goals:**
- No change to `spec/` (PROJ-6). No change to LOC-15 or to its scenario "The app takes at most one
  position per second".
- No change to the app. The fixes are in the scenarios, in STEPS.md and in one step definition.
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

## Risks / Trade-offs

- [The Android and iOS definitions of step 75 must do several drags too] → STEPS.md is the
  contract. The changelog names the change, and those generations write their definitions from
  version 1.2.
- [A distance under 10 pt would still be one short drag, which the web tape takes as a tap] → No
  scenario drags to a time less than one step away. The plan has no drag for a distance of 0.
- [The waits for idle between drags let the app work on intermediate selected times] → They take
  no S, as a user's pauses between drags take no part of the scenario's time. SHADE-11 checks
  only the final overlay, and SHADE-12 checks that a step held by terrain stays not computed.
