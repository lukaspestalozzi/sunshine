# Web generation 2: report

This report covers the second full generation of the Sunshine website (spec 9.1). The run started
from spec draft 0.10 (`main` at 4b3df51) and worked on the branch `web-generation-2`. Spec 9.5 sets
the core of the report. The progress record of the run is `docs/generation/web-progress.md`, and
the findings log is `docs/generation/web-findings.md`.

## 1 Summary

The website is generated. Every rule of the spec has its requirements and scenarios (701
requirements, 1937 scenarios, 1545 of them automated for the web), and every feature is built.
When pull request #39 opened, CI passed 1536 of the 1544 web scenarios and all 96 cases in each of
three runs (S1 to S3, section 9). The 8 failing scenarios disagreed with the spec. They formed
three PROJ-2 conflicts, and no correct app passed them (section 5). The app's own headline shows
REF-60 exactly, and the B.9 smoke test passes 180 of 180 azimuths.

After the pull request opened, the product owner decided the open items and approved spec draft
0.11 (pull request #40, merged into `main` as f46d443). The change `follow-spec-0-11` corrected the
8 scenarios and took in the new requirement texts. The app now shows the attribution button at
once when the top card has no room. Draft 0.11 also raised PERF-10's limit from 70 % to 80 %.
On 309ad52, two CI runs pass all 1545 web scenarios and all 96 cases. Section 17 covers this work.

Two reviewers with a fresh context found 43 issues. Of these, 42 are fixed and one was not
reproduced (section 10). A third fresh agent checked the classes of all findings. The spec has 6
contradictions, and after that check no everyday gap remains (section 4).

Not done or not settled:

- Mutation testing did not finish. Six of seven calculation folders are done, and the overlay only
  in part (section 11). The product owner leaves it as reported.
- The 47 manual checks are for the product owner (section 13).
- Seven commits of one agent carry attribution lines, contrary to the run prompt. The product owner
  chose a squash merge (section 14).

Section 15 lists what the product owner must still do.

## 2 State against each point of 9.6

| Point of 9.6 | State | Evidence |
| --- | --- | --- |
| All scenarios and cases pass, apart from PROJ-2 conflicts | Pass | CI on 309ad52 (section 17.4): 1545 of 1545 scenarios and 96 of 96 cases pass, in two runs. When the pull request opened, the 8 scenarios of the three conflicts of section 5 failed. The product owner's fixes are in (section 17). |
| Strict validation, scenario check (TEST-1), rule check, report check (TEST-7), lock (TEST-5) | Pass | CI jobs `specs` and `checks` in every run from 48676231521 to 48733130455, and again since 309ad52. While draft 0.11 was on this branch alone (0fb9b3f to ff4ee20), the lock failed on `spec/SPEC.md` and the rule check on the NET-2 name (section 17). `report` checks the complete report. |
| Stable in CI's configuration, timing tests serial (PERF-1) | Shown | Section 9 for the code of S1 to S3, section 17 for the final code. PERF-10 came and went against its old limit of 70 %. |
| REF-60 in the app's own headline at Interlaken, 21 December 2025, pinned T-INT | Pass | CI job `timing`, artifact `ref60-headline`: "Sunshine 10:09–14:51, 15:11–15:52", expected 10:09–14:51, 15:11–15:52 (±5 min per boundary). Exact. |
| Fresh-context review; each finding fixed or listed | Done | Section 10: 43 findings. 42 are fixed (B26 in the document), and A10 was not reproduced, with one edge listed. |
| The build of 9.4 as a CI artifact | Pass | CI job `web`, artifact `sunshine-web-static` (the production build `web/dist/`). |
| The documents of PROJ-12 match the implementation | Done | `docs/README.md` is the index: `implementation-overview.md`, `web-architecture.md` (decisions D1–D78, C1 to C3, G3), `web-guide.md`, `manual-checks.md`, `trust-critical-files.md`. |
| Pull request open, CI green apart from PROJ-2 conflicts | Open, CI green | Pull request #39 from `web-generation-2` to `main`, opened as ready on 11 December 2026 at 05:40 UTC. CI runs on it with the same jobs (sections 9 and 17). |
| The generation report is written | Done | This file. |

## 3 The run

### 3.1 Phase 1: questions and answers

1. How much of the budget may the run use? Answer: until 10 % of the weekly usage budget is left.
   There is no separate limit on time or CI minutes.
2. Which branch is the base for the lock of TEST-5? Answer: `main`.
3. Which permission mode? Answer: the session's auto mode.

The go came on 2026-12-10 at 14:38 UTC.

### 3.2 Steps, time and usage

Usage is the cost in USD that the session reports for itself, read at the times in the table. The
split between steps that overlap is approximate. Whether the figure includes the agents' usage could
not be checked: it rose by only 15 USD from 03:07 to 04:56 while four agents worked, so it likely
leaves out part of it.

| Step | Time (UTC) | Usage (USD) | Result |
| --- | --- | --- | --- |
| Phase 1: checks and questions | 10 Dec 13:47–14:38 | – | 3 questions, answered |
| 1 Scaffold with OpenSpec 2.3.0, CI, verify script, hook | 14:40–15:02 | 24 (to 15:08) | merged 7178551 |
| 2a Step vocabulary `openspec/STEPS.md` | 15:02–15:25 | 158 (15:08–16:11, with 2b) | merged 7330545 |
| 2b Requirements and scenarios (13 writers), harness, architecture | 15:28–16:11 | (with 2a) | 31 files, 695 requirements, 1845 scenarios |
| 2c Scenario check (7 checkers), STEPS.md 1.1 | 16:11–17:04 | 140 (16:11–17:26, with calc-sun) | about 200 defects fixed; 701 requirements, 1936 scenarios, 250 steps; final at b01fd42 |
| 3–6 Code: calculations, step definitions, app, map, time panel, search, settings, location, overlay, acceptance | 17:05–23:41 | 285 (17:26–22:58) | every feature merged at 2683010 |
| 7 CI fix rounds, review, documents, records, mutation, report | 22:58–05:30 | 224 (22:58–04:56) | sections 9–11 |
| Total | 10 Dec 13:47 – 11 Dec 05:30 | 831 (at 04:56) | |

Readings of the session's cost: 24 at 15:08, 182 at 16:11, 322 at 17:26, 409 at 18:20, 509 at
19:56, 607 at 22:58, 815 at 03:07 (11 December), 831 at 04:56.

The container restarted three times (19:19, 23:44 and about 00:48 UTC on 11 December), probably
from memory pressure with several browser runs at once. Files stayed. Running processes were lost,
and the agents started their runs again. After the third restart, each agent ran at most 2
Playwright workers, one run at a time.

### 3.3 Technology

The website uses TypeScript 6.0.3, Vite 8.4.0, Preact 11.2.0 with @preact/signals, a canvas map
renderer of its own, two engine web workers (F for the crosshair's horizon, B for the `Sun & shade`
steps), and libwebp in WebAssembly (@jsquash/webp 1.5.0) for the elevation tiles. The tests use
Vitest 5.1.1 with fast-check 4.10.3, Playwright 1.65.1 (Chromium build 1255) with playwright-bdd
9.2.1, and Stryker 10.1.1. The toolchain is Node 22.23.5 and npm 11.21.3.
`docs/implementation-overview.md` says where each part is, and `docs/web-architecture.md` gives
the design and the decisions.

### 3.4 Budgets of section 5 measured

Every timing scenario of CI passes, apart from PERF-10, which comes and goes (section 9). The run
measured these figures on the shared VM or in CI:

- PERF-3, the sun's position and events: 0.13 ms.
- PERF-6, the sun periods of a day with the exact search of D19: 1.7–7.7 ms.
- PERF-18, tiles read: every point set stays within its limit, for example Rattenberg 45 (limit
  53), Interlaken 39, Lauterbrunnen 11 and Kleine Scheidegg 36. The overlays of T-INT-O and
  T-LAU-O at 13 instants read 34–65 (limit 70).
- A `Normal` overlay day on flat terrain: 4.4–5.0 s after D56 (47 s before).
- PERF-10, the day after a pan against a fresh day: 0.61–0.68 locally in the browser, and
  0.71–0.72 in the CI runs that failed it.
- The night step of the overlay: within PERF-7's 20 ms in every CI run.

## 4 Contradictions and everyday gaps (PROJ-6)

### 4.1 Contradictions

Draft 0.11 settles all six (section 17). The readings below are those the run took under draft
0.10. Only C-3 changed the app: under draft 0.11 the button shows at once.

| # | Rules | Who meets it, how often | Reading | Tests that pin it |
| --- | --- | --- | --- | --- |
| C-1 | TIME-8 against TIME-10 and TIME-11 | Every user who drags the tape (the needle lies between steps during a drag), and anyone who presses `Now` after the day's last step. Often, but no user sees two behaviours, because the specific rules decide. | TIME-10 and TIME-11 apply. TIME-8 holds at rest on a step and for exact times between steps. | time-selection: "During a drag the selected time is the step nearest to the needle" and "A time after the day's last step is shown at the last step's place" |
| C-2 | DOM-31 against SET-5, SET-15 and NET-7 | No user. DOM-31 lists durations in ms, s, min and h. `Reuse searches for` offers `1 hour`, `1 day`, `7 days`, `30 days`, `365 days`, and NET-7 says "7 days". Never met in use. | Texts in backticks are shown as written (0.2). DOM-31 applies where the spec gives no text. | None |
| C-3 | ABOUT-1's example against UI-14, UI-17 and UI-50 | Users in low windows, where the top card gives way: phones in landscape (640 × 300 pt with L 48 pt is compact), low browser windows, large text. For the first 5 s after each launch neither the card nor the button is visible. Sometimes (an estimate). | UI-14 and UI-50 as written: the hidden card keeps its state and collapses after 5 s, then the button shows. G6 is merged here: a hint hidden for lack of room counts as not shown, so the button shows after the card's 5 s. | map-screen-layout "An attribution card hidden for lack of room still collapses after its 5 s" (`@web`). It checks only after 6 s, so both readings pass it. `web/test/unit/app/top-card.test.ts` (block "G6"). |
| C-4 | UI-18 against UI-14 and UI-47 (logged as G5, review B6) | Website users at very large browser zoom in a small window, such as 400 % on 1280 × 800 (320 × 200 CSS px). Rare. | The whole panel, date/time row included, scrolls only when the room is less than the row's own height (`panelUnpinsRow` in `web/src/ui/layout.ts`, and C2 in `docs/web-architecture.md`). | `web/test/unit/map/panel-unpin.test.ts`, and probes at 320 × 256 and 320 × 200 |
| C-5 | OFF-8 within itself (apps only, logged D) | App users who download a small region: an area at map zoom 13 or more is under 5 km wide (zoom 11 is 10.5 × 22.3 km). Sometimes. | ±1 % applies before rounding (scenario writer). | None. The zoom-17 scenario "The estimate counts the tiles of the region that are already stored" accepts any `<w>` and `<h>`. |
| C-6 | SHADE-6 against SHADE-3 and SHADE-4 (logged D) | Practically no user. It needs a server that fails only the overlay's zoom. | SHADE-4 decides, and the scenarios avoid the case. | None |

Why each one is a contradiction:
- **C-1.** TIME-8 says "the selected time is the time under the needle". TIME-10 says "During the drag the selected time MUST always be the step nearest to the needle", and TIME-11 says that a time "after the day's last step MUST be shown at the last step's position". The three texts cannot all hold. A checker called it D ("nothing is left open"), but an obvious reading does not make the texts agree. One clause would fix it.
- **C-2.** Section 2 opens with "where one seems to differ, this section applies, and the difference is a contradiction". The domain checker kept C, and the search checker said D. By the letter of section 2 it is C. If the reading followed the precedence that section 2 itself sets, `1 day` would turn into hours, so the reading departs from it on purpose.
- **C-3.** The example says "either the card or the attribution button is visible, except while the first-run hint holds the two lines". UI-14 lets the top card be "not shown" for lack of room. UI-50 shows the button "only while the card is collapsed".
  - 0.1 says "Where a requirement's text and one of its examples disagree, the example applies". The reading follows the texts instead. Under 0.1 the button would show at once. The product owner should say which applies.
  - G6 is no gap. UI-14's "not shown" together with UI-50's "no first-run hint is shown" gives the answer, and the case is rare. The code before the fix had a defect against UI-50.
- **C-4.** Row 1 and row 2 "always keep their size" (UI-14), and the buttons sit between the top column and the panel. When the room left is shorter than the date/time row (24 pt for a 48 pt row at 320 × 200), three rules collide:
  - UI-18: "The row MUST stay at the top of the panel while the rest of the content scrolls".
  - UI-14: room for the buttons.
  - UI-47: "No text is cut off".

  The spec does not adopt WCAG 1.4.10. At 320 × 256 all three hold (48 of 80 pt, 3 pt to scroll). That layout is hard to use but conformant, and the app keeps the row pinned there.
- **C-5.** OFF-8 asks for "each in km with one decimal, within ±1 %". A value with one decimal can be 0.05 km off, and below 5 km that is more than 1 %. For 2.64 km, `2.6` is −1.5 %, and no value with one decimal is within ±1 %.
- **C-6.** SHADE-6 requires 99.5 % (99 %) agreement "also when elevation tiles are unavailable". The overlay reads SHADE-3's zooms, and the point reads those of HOR-2 and HOR-4. With only z_v unavailable, every cell is unknown while the point state is known. The checker found that "99 % agreement cannot hold". The priority is low.

### 4.2 Everyday gaps, and items reclassified

No everyday gap remains. Every other item that the log or the reviews marked C or G:

| Item (source) | Now | Why, in one line |
| --- | --- | --- |
| C NET-2 against 0.2 (orchestrator) | D, settled by draft 0.11 | Every sentence of NET-2 says "the website MUST". 0.2 defined only "(apps only)" and `Web:`, so the rule's own words gave its scope, through a special case in the rule check. Draft 0.11 marks NET-2 "(website only)". The rule check reads that mark, and the special case is removed (c056d95). |
| C1 LOC-15 against two scenarios (web-location) | PROJ-2 conflict (P-1) | The spec agrees with itself. The scenarios do not agree with LOC-15. |
| C step 27 "without an accuracy" (step definitions) | STEPS.md item (7.2) | A defect of the step vocabulary. No web scenario uses the step. |
| G1 MAP-12/WEB-22 "its own request limits" (architect) | D | WEB-22 applies "on top of NET-5", its bullet speaks of its own table, and MAP-12 cites WEB-22. |
| G AND-9/UI-2 (writer) | D | UI-2: "the back arrow … and the platform's back navigation MUST do the same thing". |
| G2 PERF-18 counts reference places only | Not a gap (withdrawn) | B.11: "The point and overlay sets also serve the tile counts of PERF-18". |
| G3 STEPS 4.3, HOR-8, TIME-15 | STEPS.md item (7.2) | HOR-8 is clear. The issue is how a test's injected horizon meets it. No user meets it. |
| G4 ABOUT-1/UI-50, 5 s for keyboard users (review B3) | No gap. The app departed from the rule and was corrected (4.3) | ABOUT-1 fixes the 5 s. UI-50 names what does not collapse the card (taps) and what counts (pages). The spec cites WCAG 2.4.13, 2.5.1 and 1.4.12, not 2.2.1. |
| G5 400 % zoom (review B6) | C-4 | When the row is taller than the room, the rules cannot all hold. |
| G6 hint hidden for lack of room (review B13) | D, merged into C-3 | UI-14's "not shown" with UI-50 gives the reading, and it is rare. |
| G step 51 while running and G step 239 across a relaunch | STEPS.md items (7.2) | Gaps of the step vocabulary. No user meets them. |
| D OFF-8 (writer) | C-5 | Arithmetic: one decimal cannot meet ±1 % under 5 km. |
| D SHADE-4 against SHADE-6 (checker) | C-6 | The two rules cannot both hold in a case that can occur. |

### 4.3 Departures from a rule found by the check, corrected

The check found two places where the fixes of review B departed from a rule. Both were corrected
in 0ed4570:

- The 5 s of ABOUT-1 stood still while keyboard focus or a pointer was on the card, against "MUST
  collapse … 5 s after it was shown". The pause is removed. The focus still moves to the
  attribution button when the card leaves while it holds the focus (D71). S-7 keeps the
  accessibility point for the product owner.
- The date and time row unpinned below 96 pt of room, even where it still fit, against UI-18. It
  now scrolls with the panel only when the room is less than its own height (C-4).

## 5 Conflicts of scenarios with the spec (PROJ-2)

The product owner decided the fixes after the pull request opened, and `follow-spec-0-11` made
them. In P-1, 1 s passes between the two positions. In P-2, every elevation tile is answered
normally again before step 13. In P-3, step 75 allows as many drags as needed (STEPS.md 1.2). The
8 scenarios pass since 309ad52 (section 17). The rest of this section is the state when the pull
request opened.

All three conflicts are real. They are the 8 functional failures of CI run 48689668068 (26c257b): 1519 functional scenarios passed and these 8 failed. The report check (TEST-7) passed with 1640 entries and listed these 8 as failed. Run 48681227076 (83d240b) also failed these 8, among others.

**P-1 (2 scenarios, all `@android @ios @web`)**
- Scenarios: my-location (LOC-3) "A fresh position turns a waiting button ready and keeps a ready button ready" and my-location (LOC-11) "The dot and its accuracy circle show the latest position".
- Rule: LOC-15, "The app MUST receive position updates only while the map screen is visible, at most one per second".
- Why no correct app passes:
  - Step 27 takes no S, so both positions arrive at start + 2 s. The scenarios expect the second one to be drawn at once, which needs two positions taken within 1 s.
  - LOC-15's own scenario, "The app takes at most one position per second", allows at most one. No app passes all three.
- CI: "the position dot is at 46.69, 7.87, not 46.683, 7.858 (±0.0001°)". Computed 46.6900° N, 7.8700° E. Expected 46.6830° N, 7.8580° E.

**P-2 (4 scenarios)**
- Scenarios: test-ids (UI-54) "The badge exposes the state that its text shows", map-screen-layout (UI-51) "The headline stays beside the badge while the state changes from computing to sun" and "The badge keeps its bounds while the state changes from computing to sun", and accessibility-and-language (UI-46, `@android @web`) "The strip's progress and the state badge are not announced when they change".
- Rules: NET-5 (elevation tiles "5 in progress per server"), HOR-4 (terrain "from 5 m to 150 km"), HOR-5.
- Why no correct app passes:
  - Each scenario holds every elevation tile (step 10), releases the held requests once (step 13) and expects `Sun`.
  - STEPS 6.2 applies a rule "to the requests sent from then on", so later requests are held again. NET-5 means at most 5 are held when step 13 runs.
  - On the default plain at 500 m (STEPS 4.1) the horizon needs dozens of tiles. Where the sun can stand near 0° (about 54°–126° and 234°–306° at Interlaken), HOR-5 lets no ray stop before 150 km.
  - S does not move after step 13, so NET-6's 20 s timeouts never fire. TIME-15 and SUN-9 tie "not computed yet" to the horizon being computed.
- CI: `#sun-state` computed `…`, expected `Sun`, in all 4 scenarios.

**P-3 (2 scenarios, all `@android @ios @web`)**
- Scenarios: sun-and-shade-overlay (SHADE-11) "After a drag of the time tape the overlay is that of its final position" and sun-and-shade-overlay (SHADE-12) "A night step is ready while daytime steps wait for terrain".
- Rules: UI-19 ("The scale is 70 pt per hour (±1 pt)") and TIME-10 ("the scale follows the finger").
- Why no correct app passes: step 75 is "one drag that ends with that time … exactly under the needle". Going from 12:00 to 02:00 takes 700 pt, and from 02:00 to 22:00 takes 1400 pt. The window is 400 pt wide and the strip 368 pt.
- CI: the step fails before any check, with "a drag of 700 pt does not fit on the strip (368 pt wide)" and "-1400 pt". Expected: shade over the whole visible area, with no `#overlay-notice`.

Doubts:
- **P-1.** "Receive … at most one per second" could mean only the rate that the app requests. Then LOC-15's own scenario would be the wrong one. Step 206 and LOC-15's scenario read it as a cap on the positions taken, and "receive" fits that. Either way, some conflict exists.
- **P-2.** In theory an app could decide the badge alone from the tiles along the sun's azimuth. But TIME-15 ("every step is not computed yet while the horizon is being computed") and SUN-9 tie the state to the whole horizon, and the altitude alone takes up to 4 tiles (PERF-18).
- **Cause of P-2 and P-3.** It lies in how the scenario writers used STEPS step 13 and step 75. The scenarios are frozen after code (9.3 point 2).

## 6 Decisions a user could notice (PROJ-14, 9.5)

Once these decisions are in `docs/implementation-overview.md`, they bind Android and iOS (PROJ-7). The ids are those of web-architecture section 11.

### 6.1 Texts and accessible names the spec does not give

| Text | Where | Source |
| --- | --- | --- |
| `Enter a time from 00:00 to 23:59.` | Clock dialog, after a text that is no time | D59 |
| `Sunshine 0.2.0+83d240b` (`<package version>+<commit>`) | About, version line | D63 |
| `1 result` / `<n> results` | Screen-reader announcement of the results count (UI-46, SRCH-3) | D76; `ui/search/SearchPage.tsx` |
| Dialog names `Choose the date`, `Choose the time`; field names `Date`, `Time, 24-hour clock, HH:MM` | Date and clock dialogs | D74; `ui/time/DateTimeRow.tsx` |
| `Results` (list), `First-run hint` (region), `Map` (region) | Names for assistive technology | D75; `SearchPage.tsx`, `TopCard.tsx`, `MapView.tsx` |
| Debug formats beyond the labels: durations, `Cache <n> day(s)[, <m> MiB]`, `Horizon`/`tiles`, memory/network/unavailable counts, `Grid`, `image`, `Day`, `Reused`, `Agreement` over 64 cells | Debug box | D29, D49, D53, D54 |

### 6.2 Behaviour

| Area | Ids | What the user sees | Reason |
| --- | --- | --- | --- |
| Map gestures | D6, D7, D8, D24 | A tap centres 250 ms later. The map rests 150 ms after the last wheel event. One wheel notch is half a level, and keys act at once. A tap moves ≤ 6 pt, and a fling needs ≥ 300 pt/s. Two-finger gestures do not fling, and the secondary mouse button does nothing. | A double tap must stay possible. A whole level per notch would put two notches from zoom 12 exactly on 13, where the scenario's 12.505 ± 0.495 leaves no room for floating-point error. |
| Failed map tiles | D16, D25, D67 | Retry after 1 s, doubling up to 64 s, and at once when the tile is needed again or the network returns. No second request for a 404. No stand-in tile. After 2048 failures, an enlarged parent may show. | NET-10 gives no schedule. Memory is bounded (B24). |
| Last view | D23 | Stored at every rest of the map. | A closed tab need not fire a hidden event. |
| Look | D26, D48, D57, D50, D32, D33 | Crosshair stroke 3 pt (C.7 says 2 pt). Badge fill 1 pt beyond its box. Square swatch corners. 10 pt corners on `Now`. Page text 20/18/17 pt on 24 pt lines. A native switch. | Stable pixels in Chromium, and reading outdoors. D32's reason may be stale (7.2). |
| DMS glyphs | D2 | ′ and ″ drawn by the browser's fallback font. | Atkinson Hyperlegible has no such glyphs, and UI-36 allows the fallback. |
| Elevation decoding | D4 | In iOS Lockdown Mode (no WebAssembly) every elevation result is unknown, and the guide says so. | WASM avoids noisy canvas readback. The overview calls D4 invisible. |
| Offline in a page load | D5 | Tiles already loaded still serve results. | "Held" (DOM-10) read as bytes in memory. |
| Clock and date | D1, D12, D46, D59 | The clock dialog is a native `<dialog>` with a 24-hour `HH:MM` text field. A date that the zone skips entirely cannot be selected. Dates from 1900 to 2199. `OK` compares the parsed time. | `<input type="time">` shows 12-hour time in en-US, against TIME-7 and DOM-32. |
| Tape | D42, D43, D58, D62 | Hour labels grow with the text size. Tap and fling feel are the agent's choice. During a move the strip keeps the last rest's states. Up, Down, PgUp and PgDn act as Later and Earlier. Home and End do nothing. | Screen readers send Up and Down to adjust a slider (A12, B15). |
| Panel while moving | D44 | `…` at the first move. A zoom about the crosshair keeps the values. | PSUN-9 and PSUN-10 (A9). |
| Screen readers, keyboard | D45, D47, D61, D69 | Each detail cell is a group. The tape is a read-only text field with role `slider`. A page focuses its title, and focus returns to the opener. The toggle is a radio group (one Tab stop, arrow keys). | Chromium reads a `div` slider as its number. Before this, focus landed on `<body>` (B1, B14). |
| Attribution | D18 | The card is expanded at each launch and collapses as ABOUT-1 says, also under the hint. When `Sun & shade` hides the hint, the card shows if it is still expanded, and otherwise the button shows. | MAP-14's example. |
| Overlay order | D51 | Night steps first, then the nearest steps. | SHADE-12: night is "ready at once". |
| Location | D10, D34–D41 | F = 30 s, and hidden time does not count. At most 1 position/s, the latest taken after 1 s. "Location off" means the browser answers "unavailable" within 500 ms. Notices stay 10 s. The dot is 20 pt, and the accuracy circle has a 12 % fill. The browser's last known position is drawn grey. Permission changes apply when they come. Without the Permissions API nothing starts at launch. `Start at` `My location` applies only at launch. | Browsers give no rate and no "location off" signal (WEB-13). LOC-8 asks for ≥ 8 s. |
| Search | D15, D28 | Only the listed coordinate spellings are recognised. Results within 250 m merge. Results that SRCH-11 leaves out are not saved (see 6). | SRCH-22 ("other spellings MAY") and C.5. |
| Settings, storage | D30, D31, D65, D68 | The `Start at` note shows for `prompt`/`denied`, not for `unknown`, and choosing `My location` asks once. In choice dialogs the arrows move the mark and Enter/Space applies. A database not open within 3 s: the search goes on without saved places, and `Clear saved places` fails. The wake lock is asked for once more. | Browser limits (B11, B25). |
| History | D60 | A forward move to a page of this launch goes straight back. Entries of an earlier launch are passed over. | UI-2: "only as listed". |
| Robustness | D64, D66 | A device clock change neither holds requests nor ages positions. An undecodable tile becomes unavailable and is fetched again at the next need. | B10, B8, B12. |
| Readings once logged as gaps | D73 (was G1), D72 (was G6) | The slowed notice shows only for WEB-22's windows. The button shows when the hint has no room. | Section 4. |

### 6.3 Readings pinned by scenarios on every platform (scenario writers and checkers)
- LOC-3: idle while the permission dialog is open.
- LOC-8: the action is part of the notice (`<text> Settings` on the apps, the text alone on the web).
- LOC-10/LOC-2: the dot stays fresh until F after a tap that finds location off.
- LOC-12 (apps): an old position is shown on return from a page.
- LOC-5/LOC-9 (apps): an approximate answer shows the approximate notice.
- LOC-6/SET-8: `My location` after the launch does not move the map.
- TIME-6/TIME-7: "shown" means selected, at any zoom.
- SRCH-3: the attribution line ends the list only while the list shows an entry.
- SRCH-16/SRCH-20: nameless entries never merge.
- UI-2: a new tab with nothing behind it stays on the map screen.
- OFF-14 (apps): waiting is not downloading.
- AND-4: the permission names.
- UI-30/UI-53: a native iOS alert keeps the system red.

The other scenario-writer D's in the log are about test design, not app behaviour.

### 6.4 Not noticeable by a user
D3, D9 (the host must send `frame-ancestors` as a header, as the guide says), D11, D13, D14, D17, D19 (required by PSUN-6, not a choice), D20, D21, D22, D52, D55, D56, D70, G3.

## 7 Defects of the harness, step definitions, STEPS.md and own tests

### 7.1 Step definitions (`web/test/bdd`), all fixed
1. Step 66's pinch put a finger on `#first-run-hint` or `#sun-panel`, so a correct app failed (UI-11). Fixed in 764c090.
2. Step 240 rejected `(±1 %)`. Fixed in 764c090.
3. The bounds-marker lookup took a marked child's bounds. Fixed in 764c090.
4. Step 186 read Chromium's AX `valuetext` instead of `aria-valuetext`. Fixed in ce738db.
5. Step 132 counted text below the fold of a scroller as cut off. Fixed in ce738db.
6. Steps 136 and 137 did not scroll the element into view. Fixed in ce738db.
7. The dot check (logged as step 27) threw when the dot lay outside the window (11 scenarios). Fixed in 2683587.
8. The counted overlay pixels left out the crosshair's whole box instead of the "within 2 pt" of STEPS 6.12, so a wrong overlay could pass there. Fixed in aa8b225.
9. Step 136 took the most common fringe colour (CI read `#FFF9E2` for Slate). Fixed in 798eb03. See 7.2.
10. A failed Chromium capture is now retried. Fixed in a264193.
11. Steps 44 and 45 let σ pass before the page had the new size. "After a rotation the overlay covers the new map size" and "Side insets decide the layout of a low landscape window" came and went in CI. Fixed in 826df50.
12. Still watched: "The hint's attribution lines carry their links" (MAP-14) failed once under load, then passed 4 of 4.

Rule check: it gave a rule that is all `Web:` (STORE-6) the wrong scope. Fixed in f997bb1. The special case for NET-2 was removed after draft 0.11 (c056d95, 4.2).

### 7.2 STEPS.md 1.1 (approved, frozen since b01fd42)

STEPS.md 1.2 (`follow-spec-0-11`, section 17) settles step 136 and step 75. Step 13 is unchanged:
its four scenarios now release the hold first.

- **Step 136.** Its foreground ("the colour of most of its other pixels") is not the colour of antialiased text. The definition now reads the drawn colour (798eb03), so the definition and the STEPS.md wording differed. The product owner had the wording changed: STEPS.md 1.2 states what the definition does. D32's 17 pt was chosen for the old definition (ec31750, 19:07, before 798eb03 at 21:40), so its stated reason may be stale.
- **Step 13** (6.2: later requests are held again) and **step 75** ("one drag") caused P-2 and P-3.
- **Step 27 `without an accuracy`** is marked available on all platforms, but browsers always report an accuracy. Only an `@android @ios` scenario uses it.
- **Step 51 while the app runs:** STEPS does not say what happens to the running tab. The definition hides it and freezes its clock.
- **Step 239 across a relaunch:** the definition checks only the frames of the current launch.
- **STEPS 4.3 (G3):** an injected horizon "reads no terrain", but the scenario "With the ground height unknown every step that is not night is unknown" expects HOR-8. Reading: the profile replaces the tracing, and its ground is the altitude's (`test/unit/app/terrain.test.ts` "takes an injected profile").
- **Step 241** cannot tell days apart, so a SHADE-12 stop on another date, resolution or area is untested. The step for a granted notification permission would merge the Android and iOS twins.

### 7.3 Own tests
- `web/test/unit/geo/geo.test.ts` (triangle inequality): the margin was 0.1 m, too small near antipodes. It is now 3·R·√ε ≈ 0.28 m, with the failing draw pinned.
- `web/test/unit/terrain/horizon.test.ts` "stops rays exactly" found a real 1-ulp difference against D22. The code was fixed (ae86f0d), and so was DOM-25's longitude wrap (9532ecc).
- `web/test/unit/app/point.test.ts` pinned the old D44 and was changed with it (review A9).

### 7.4 Tests thought wrong, weak or missing
- **Wrong:** the 8 scenarios of section 5.
- **Weak** (per the checkers): the crosshair centre pixel at device pixel ratio 1, UI-17's short-right-column scenario, and UI-4's distance scenarios. The two tight margins were verified safe.
- **No discriminating test:**
  - Candidate extra cases, none added: ELEV-4's bilinear fallback, PSUN-6's omission of periods under 1 min, SRCH-24's 2 600 000 / 1 200 000 example.
  - Also untested: DEBUG-7's 49-of-50 example, SHADE-14's seam, UI-40's disabled `Clear browsed tiles`, IOS-6's second rule, NET-7 "then without `If-Modified-Since`", UI-18's wrapped-headline rows, and LOC-5's "centring when ready" branch (no path found).
  - SRCH-15's sub-kilometre distances would need a new case kind, which the report should propose (TEST-4).

## 8 Spec improvement suggestions

The product owner decided each suggestion after the pull request opened (section 17.2).

- **S-1 TIME-8:** "the needle marks the selected time, except during a drag (TIME-10) and after the last step (TIME-11)".
- **S-2 DOM-31:** add days to the durations, or say that DOM-31 gives the units of the spec's quantities and that texts carry their own.
- **S-3 ABOUT-1/UI-50:** say whether the button shows while the card or hint has no room. Say whether 0.1's "the example applies" covers an example that disagrees with another rule.
- **S-4 UI-18:** let the date/time row scroll (or let the panel cover the crosshair) when the row does not fit.
- **S-5 OFF-8:** "within ±1 % or ±0.05 km, whichever is larger".
- **S-6 SHADE-6:** count only cells whose two computations read the same available data, or drop "also when elevation tiles are unavailable".
- **S-7 ABOUT-1:** if wanted, pause the 5 s while the keyboard focus is in the card (WCAG 2.2.1).
- **S-8 NET-2 and 0.2:** mark NET-2 as website-only, or say in 0.2 that a rule whose subject is one platform has that scope.
- **S-9 LOC-15:** say whether "at most one per second" caps the positions taken or only the request.
- **S-10 SRCH-20 with SRCH-11:** say whether left-out results are saved.
- **S-11 PERF-10 with C.3, DOM-13 and SHADE-3:** C.3's pan spike (43–63 %) computed the uncovered part as its own area, with z_v only within it and 1.5 km beyond. DOM-13 with SHADE-3 make the computed area the whole new visible area, so this design reaches about 0.70 on the reference view (section 9). Either allow the spike's method for new cells, or set PERF-10's limit from a design that the rules allow.
- **Scenario fixes, not spec** (a change the product owner approves):
  - Step-13 scenarios: add `every elevation tile is answered normally again` before step 13, as the SHADE-11 scenario does.
  - Tape scenarios: target a time within reach (±5 h needs 350 pt), or launch nearer the target.
  - Location scenarios: let 1 s pass between the two positions.

## 9 Stability (9.6) and the timing tests (PERF-1)

CI runs every automated web scenario in 4 shards with Playwright's default parallelism. It runs
the timing scenarios one at a time in their own job `timing`, the cases and B.9 in `cases`, and
the harness's self-tests in `web` and `checks`. Every run below ran all 1544 web scenarios and the
96 cases.

| CI run | Head | Scenarios passed | Failed besides the 8 PROJ-2 conflicts |
| --- | --- | --- | --- |
| 48676231521 | 88aa9dc (every feature merged) | 1533 | legend swatch corners (fixed, D57), `#map` focus ring (fixed, 411236e), "After a rotation the overlay covers the new map size" (came and went, fixed in 826df50) |
| 48681227076 | 83d240b (docs only against 88aa9dc) | 1532 | PERF-10: 0.72, and the legend swatch, the `#map` focus ring and the rotation scenario, as before |
| 48689668068 | 26c257b | 1535 | PERF-10: 0.71 |
| 48694585982 | 72e4f0d (review A fixes) | 1535 | PERF-10: 0.72 |
| 48698398230 | 0c4e3c7 (review B fixes) | 1536 | none |
| 48703435946 | 1bbfff3 (corrections after the findings check) | 1536 | none |
| 48707550963 | c807126, the final code (with B16): S1 | 1536 | none |
| 48711087860 | 77f4475 (documents only against c807126): S2 | 1536 | none, the same 8 failures as S1 |
| 48714711694 | 03d1de7 (documents only against c807126): S3 | 1536 | none, the same 8 failures as S1 |
| 48719937156 | 18224f7, push to the branch of pull request #39 (documents only) | 1536 | none, the same 8 failures as S1 |
| 48719945184 | 18224f7, the run of pull request #39 | 1535 | PERF-10: 0.71 |
| 48724563448 | 78b9682 (documents only), push | 1535 | PERF-10: 0.704 |
| 48724569344 | 78b9682, pull request | 1535 | PERF-10: 0.72 |
| 48733123952 | ca9518a (fixes of the Copilot review, section 17), push | 1536 | none |
| 48733130455 | ca9518a, pull request | 1536 | none |

The runs on 0fb9b3f, b2a5d60 and ff4ee20 (draft 0.11 on its way in) were cancelled by the next
push, and section 17 gives the runs of the final code.

The stability of 9.6 rests on S1 to S3: three full runs of the final code in CI's configuration.
Every scenario, case and self-test got the same verdict in each of them. The two runs before them
(0c4e3c7, 1bbfff3) gave the same verdicts on code that differed only by the corrections of the
findings check and B16.

Failures that came and went, and what became of them:

- "After a rotation the overlay covers the new map size" and "Side insets decide the layout of a
  low landscape window": a defect of the step definitions. In Chromium `page.setViewportSize`
  resolves before the page has the new size, so σ could pass before the app saw it. Fixed in
  826df50 (one attempt).
- "The coordinates follow the map while the finger still drags it" (MAP-9): Chromium handed a CDP
  touch move to the page only with the next frame when the map had no cancelable `touchmove`
  listener. Fixed in 411236e (one attempt).
- Two property tests of our own failed on one random draw each: the triangle inequality of
  `geo.test.ts` (the margin was too small near antipodes, fixed in ec54f0e) and "stops rays
  exactly" of `horizon.test.ts` (a real 1-ulp difference, fixed in ae86f0d).
- **PERF-10, settled by draft 0.11 (limit 80 %).** Against the old limit, "The day after a pan
  takes at most 70 % of a fresh day on flat terrain" passed in 13 CI runs and failed in 8, at 0.704
  to 0.72. Up to the pull request it passed in 7 runs (88aa9dc, 0c4e3c7, 1bbfff3, S1 to S3, and the
  push run of 18224f7) and failed in 4 (83d240b, 26c257b, 72e4f0d, and the pull request's run of
  18224f7), on code whose timed path is the same (83d240b changes only a document against
  88aa9dc). Later it failed in both runs of 78b9682 and in the pull request's runs of b2a5d60 and
  ff4ee20, and passed in the other 6 runs up to ff4ee20. Locally the same code gives
  0.61–0.68 in the browser and 0.68–0.76 in Node, depending on load. On this view the design does
  about 0.70 of a fresh day's work per reused step: 0.50 of the cells, but 0.78 of the swept lines.
  One cause is that the winter sun's lines run diagonally across the tall 400 × 850 view. The other
  is that SHADE-3 with DOM-13 makes the computed area the whole new visible area, so the lines of
  the uncovered half are swept through the covered half at z_v. One fix attempt planned and skipped
  segments in exact groups of 8 per tile. It made both days about 24 % faster but left the ratio as
  it was, and it was reverted. This design can reach about 0.63 at best. That margin is too thin to
  settle the check in CI, so no second attempt was made (9.6). See suggestion S-11 in section 8.
  The product owner raised the limit to 80 % in draft 0.11.
- "The hint's attribution lines carry their links" (MAP-14) failed once locally under heavy load
  (the new tab was not recorded in time) and then passed 4 of 4 locally and in every CI run.

Every other timing scenario passed in every run. The timing report keeps no measurements of a
passed scenario, so CI does not show the margin of a pass.

## 10 The fresh-context review

Two agents that wrote none of the code reviewed the result against the spec: review A (sections 1
to 3, 15 findings) and review B (sections 4 and 5, WEB and code quality, 28 findings, B1 to B28).
Each finding was first confirmed by a test or a probe that failed on the old code and then fixed,
or it is listed here.

- Fixed: A1 to A9, A11 to A15, B1 to B28. The fixes and their decisions (D58 to D77)
  are in `docs/generation/web-findings.md` and in section 11 of `docs/web-architecture.md`.
- Not reproduced: A10 (the altitude of a held zoom-12 tile). A test with the real pinned tile
  shows that it resolves before the next frame. One edge remains open: a tile that worker F
  decoded and that the 48 MiB cache of `dem-bytes.ts` dropped still counts as held under DOM-10,
  but the altitude would request it.
- B16 was the largest change of the round (D77). Worker B makes the pictures of the overlay in the pauses of the running step, and the main thread only draws them. In Chromium on the VM, a drag was simulated as one new step per frame for 60 frames. In that drag the main thread's time per frame fell from 27, 92 and 166 ms to 0.0, 0.1 and 0.6 ms (400 × 850, 1280 × 720 and 1920 × 1080 pt). The worst gap between frames fell from 100, 217 and 333 ms to 17, 50 and 100 ms.
- B26 was fixed in the document, not in the code (D70).
- A findings check by a third fresh agent found two places where the fixes of review B departed
  from a rule (a pause of ABOUT-1's 5 s while focus held the card, and the date and time row
  unpinned below 96 pt against UI-18). Both were corrected (0ed4570).
- Left as it is: `core/horizon/height-bound.ts` has its own longitude wrap besides the shared
  `wrapLongitude`.

## 11 Mutation testing

Mutation testing (Stryker 10.1.1, the unit tests only) ran on the calculation folders of
`web/src/core/`, late and in the background, from 00:57 to 04:38 UTC on 11 December. It **did not
finish**. Six folders are complete, and `overlay` was stopped after 263 of its 1912 mutants were tested, so
that the rest of 9.6 could close. Its partial report holds 267 mutants: these 263 and 4 that Stryker
did not count (static mutants or compile errors). By choice, `text`, `search`, `settings` and `location` were not run.
The run mutated the core as it was at 10f9f96. Of the survivors, 26 lie in code that changed since
then and are not counted below. `docs/generation/web-mutation.md` has the details, with every
surviving mutant by file and line.

Score = (killed + timed out) / (killed + timed out + survived + no coverage):

| Folder | Mutants | Killed | Timed out | Survived | No coverage | Score |
| --- | --- | --- | --- | --- | --- | --- |
| sun | 436 | 280 | 14 | 127 | 7 | 68.7 % |
| time | 244 | 207 | 1 | 30 | 3 | 86.3 % |
| geo | 444 | 397 | 0 | 28 | 4 | 92.5 % |
| sunshine | 101 | 80 | 4 | 16 | 1 | 83.2 % |
| elevation | 629 | 452 | 28 | 130 | 14 | 76.9 % |
| horizon | 666 | 319 | 25 | 156 | 161 | 52.0 % |
| overlay (partial) | 267 of 1912 | 148 | 21 | 54 | 40 | 64.3 % |
| Total | 2787 | 1883 | 93 | 541 | 230 | 71.4 % |

The mutants that the tests did not catch (745 in code that still exists):

- The cases were not run under Stryker, because one case took longer than the case runner's fixed
  300 s on instrumented code. Mutants that only a case kills therefore count as survivors. This
  explains most of `horizon`: 161 mutants that no unit test reaches, 143 of them in `trace.ts`. It
  also explains the small series terms of `sun/noaa.ts`: all 20 of its arithmetic survivors lie
  below the unit tests' tolerance and within reach of the cases' tighter one.
- Probably a missing unit test: the ray and box geometry of `horizon/trace.ts`, the two-azimuth
  case and the percent formula of `overlay/agreement.ts`, the error texts and parent-index
  arithmetic of `elevation/elevation.ts`, the edges and the wrap of `elevation/tile-grid.ts` and
  `elevation/dem-heights.ts`, and the gap and repeat search of `time/zone.ts`.
- Probably equivalent: the ties of the extrema and the loop bounds of `sun/crossings.ts`, and the
  early-stop and re-trace branches of `horizon/horizon.ts`. These branches change only how often
  an azimuth is traced, not its result.
- These verdicts come from the mutators and sampled lines, not from a proof. No test was changed to
  kill a mutant. None of the survivors points to a gap in the spec.

## 12 B.9 smoke test and REF-60

- B.9 (`docs/generation/web-b9-smoke.md`, CI artifact `b9-smoke`): 180 of 180 azimuths pass and
  0 miss. The largest difference from the reference is +0.45°. The crosshair's profile holds the
  same value at every azimuth whose ray it traced to the end.
- REF-60 in the app's own headline: section 2.

## 13 Checks not run, and builds

- The 47 manual checks of `docs/manual-checks.md` (real devices, Safari, the reference laptop,
  real servers, screen readers) were not run. PERF-10 on real terrain is one of them.
- The review did not cover Safari, Firefox, phones, screen readers, real geolocation, the wake
  lock or real servers.
- The build of 9.4 exists as the CI artifact `sunshine-web-static`. No build was missing.

## 14 Deviations from the process

- An agent wrote the OpenSpec changes after the work, as a record of what each step had done.
  There are 8 changes. Six were archived during the run, and `web-overlay` and
  `web-review-and-docs` at the end. The agents worked from the plan in the progress record, not
  from proposed changes.
- 7 commits of one agent carry an attribution line and a session link, contrary to the run prompt
  (764c090, ce738db, 2683587, aa8b225, 798eb03, a264193, 826df50). The agent's brief forbade
  these lines. The commits were not rewritten, because a rewrite would change the hash of every
  later commit. The records cite those later commits, and the agents' branches were built on
  them. A squash merge removes the 7 commits. The product owner chose a squash merge.
- Mutation testing was lost at each of the three restarts, until it ran one folder per Stryker run.
- After the pull request opened, the product owner asked me to write draft 0.11 into
  `spec/SPEC.md` (0fb9b3f). PROJ-6 and the run prompt forbid an agent to change the spec. The
  product owner gave this instruction explicitly and approved the commit by merging pull request
  #40.
- The fixes of the 8 scenarios and STEPS.md 1.2 change scenarios and steps after code started,
  against 9.3 point 2. The product owner decided them.

## 15 What the product owner must still do

When the pull request opened, this list had seven items. The product owner has since decided the
contradictions and suggestions, the 8 scenarios, step 136, PERF-10 and the attribution commits
(section 17). What remains:

1. Run the 47 manual checks of `docs/manual-checks.md`.
2. Review the trust-critical files that this run changed (the pull request lists them in the job
   summary of `checks`) and squash-merge the pull request.
3. Delete the branch `spec-draft-0-11` of pull request #40, which GitHub kept after the merge.

## 16 Items not settled, and why

When the pull request opened, this section listed C-1, C-2, C-3, C-6, SRCH-20 against D28, and
P-1. Draft 0.11 settles all of them (section 17). SRCH-20 now saves only the results that SRCH-11
keeps, which is what D28 already did. These items remain:

- **The attribution button and keyboard focus.** If the attribution button has the keyboard focus
  when the window grows and the card gets room again, the button leaves and the focus is lost. The
  agent of the UI-50 change found this. It existed before draft 0.11, and no test covers it.
- **DOM-31's example `7 days`.** Only the settings scenarios show it. No DOM-31 scenario does.
- **D32's 17 pt** may rest on a stale reason (7.2).

## 17 After the pull request

### 17.1 The Copilot review

GitHub Copilot reviewed pull request #39 and made 5 findings. All 5 were real, and an agent fixed
them in the branch `web-review-copilot` (merged as ca9518a):

- LOC-15 (D34): a position taken at once now drops the position that waits, so the dot never
  moves back.
- SRCH-29 (D65, revised): when the places database opens too slowly, `Clear saved places` now
  fails instead of reporting the places as cleared.
- Worker jobs end once: a late cancel is ignored, and the jobs that run alongside fail when a
  worker fails (two findings).
- The development server's page allows the inline styles that the server injects (D78). The
  builds keep the policy as written.

The 5 review threads are answered and resolved. The agent's fresh clone passed all 17 steps of
`./scripts/verify-local.sh --no-browser`, with 663 of 663 unit tests.

### 17.2 The product owner's decisions

The product owner decided the open items in an interview after the pull request opened.

| Item | Decision | Where |
| --- | --- | --- |
| C-1, S-1 (TIME-8) | TIME-8 names its exceptions: a drag (TIME-10) and the time after the day's last step (TIME-11). | Draft 0.11 |
| C-2, S-2 (DOM-31) | DOM-31 gives the units of the spec's quantities. A text in backticks carries its own units, for example `7 days`. | Draft 0.11 |
| C-3, S-3 (UI-50) | The attribution button shows at once while the card or the first-run hint has no room. | Draft 0.11. App change 1b16916, D72 revised. |
| C-4, S-4 (UI-47) | Each platform names the text size up to which UI-47 applies. The website applies it up to 200 % (WEB-19). Beyond that the layout is best effort. The apps keep every system size (AND-13, IOS-12). The 14 `@web` scenarios at 200 % stay as they are. | Draft 0.11 |
| C-5, S-5 (OFF-8) | Within ±1 % or ±0.05 km, whichever is larger. | Draft 0.11 |
| C-6, S-6 (SHADE-6) | Only the cells whose state and point state read the same available elevation data count. | Draft 0.11 |
| S-7 (ABOUT-1) | The 5 s stay. The card does not pause while it has the keyboard focus. | No change |
| S-8 (NET-2) | NET-2 is marked "(website only)", and 0.2 defines that mark. | Draft 0.11. Rule check c056d95. |
| S-9, P-1 (LOC-15) | The app takes at most one position per second. The two scenarios let 1 s pass between the positions. | Draft 0.11, `follow-spec-0-11` |
| S-10 (SRCH-20) | The app saves only the Photon results that SRCH-11 keeps (as D28 did). | Draft 0.11 |
| S-11 (PERF-10) | The limit is 80 % of a fresh day, up from 70 %. | Draft 0.11 |
| P-2 (step 13) | The four scenarios answer every elevation tile normally again before step 13. | `follow-spec-0-11` |
| P-3 (step 75) | Step 75 allows as many drags as needed, each within the strip and without a fling. | STEPS.md 1.2 |
| Step 136 | The wording states the definition: the drawn colour of the text. | STEPS.md 1.2 |
| Attribution commits | Squash merge. | Section 14 |
| Mutation testing | Left as reported. | Section 11 |

### 17.3 How the changes came in

- **Draft 0.11.** At the product owner's request I wrote it on this branch (0fb9b3f). The lock of
  TEST-5 has no way to accept a spec change, so the same commit went to `main` as pull request #40
  (merged as f46d443). Then `main` was merged into this branch (b2a5d60). The lock passes since.
- **App and tools** (branch `web-spec-0-11`, merged as ff4ee20):
  - The UI-50 change. Its tests failed first on the old code (`web/test/unit/app/top-card.test.ts`,
    block "UI-50 (draft 0.11), D72").
  - The rule check reads "(website only)" and has no special case for NET-2 any more
    (`tools/test/rule-check.test.mjs`).
- **Requirements and scenarios** (change `follow-spec-0-11`, roadmap row 9, archived, merged as
  309ad52):
  - 14 capability specs take in draft 0.11 and the scenario fixes.
  - STEPS.md 1.2 rewords steps 75 and 136.
  - A new step definition for step 75 plans the drags (`web/test/bdd/support/tape-drags.ts`, with
    a unit test).
  - One new `@web` scenario pins UI-50 in a 640 × 300 pt window with an inset L of 48 pt. It
    failed on the old code.
  - The specs now hold 701 requirements and 1937 scenarios, 1545 of them automated for the web.
- **Decisions of the agents**, recorded in the change's design:
  - UI-47's requirement would exceed OpenSpec's 500 characters. It is split, and the second part
    is called "UI-47 Text size – level in scope and sizes that do not change".
  - OpenSpec 2.3.0 cannot rename a scenario inside a modified requirement. So PERF-10's
    requirement was removed and added again, and it now stands at the end of
    `openspec/specs/performance/spec.md`.

### 17.4 CI on the final code

| CI run | Event | Head | Web scenarios passed | Cases passed | Report check |
| --- | --- | --- | --- | --- | --- |
| 48741973255 | push | 309ad52 | 1545 of 1545 (4 shards of 382, and 17 timing) | 96 of 96 | 1641 of 1641 entries |
| 48741979479 | pull request | 309ad52 | 1545 of 1545 (4 shards of 382, and 17 timing) | 96 of 96 | 1641 of 1641 entries |

Every job of both runs passed: `specs`, `checks` (with the lock and the rule check), `web`, `cases`
(with B.9), the four scenario shards, `timing` and `report`. PERF-10 passed at its new limit of
80 % in both runs. The timing report keeps no measurement of a pass, so the margin is not known.
Later commits that change only documents run CI again on the pull request.
