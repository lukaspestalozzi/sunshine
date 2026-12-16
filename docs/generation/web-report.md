# Generation report: the website (GEN-16)

The website of Sunshine, version `0.2.0`, generated from spec draft 0.12 by the change `web-app`.
Generation branch `claude/project-thread-peazud`, base `main` at `39c980c`, pull request
[45](https://github.com/lukaspestalozzi/sunshine/pull/45). This run also wrote the shared
requirements, scenarios and checks (GEN-13 points 1 and 2) for all three platforms; Android follows
on `claude/android-generation`.

Cells that hold only a comment for the orchestrator are for CI's results on the final commit,
which were not known when this report was written; the orchestrator fills them in.

**In short**

- Every web scenario and case passes locally, apart from the two that need Firefox and WebKit,
  which only CI has (four full runs on fresh clones: 894 of 896 scenarios, 25 of 25 timing,
  96 of 96 cases, the same every time). No test conflicts with the spec (QA-2).
- The built site, without the test harness, shows `Sunshine 10:09–14:51, 15:11–15:52` at
  Interlaken on 21 December 2025: the periods of `ref-60`.
- A fresh-context review found no rule broken in a way a user meets; it found a harness defect
  that made the WebKit scenario fail in CI, and three weak checks. R1, R3, R4, R6, R7 and R12 are
  fixed, R2 waits for CI's three runs, R5 cannot be fixed by the run, R8 stays as a note
  (section 6).
- For you: 13 contradictions and 14 everyday gaps to decide (section 4), 37 manual checks to run,
  the trust-critical files to review, the Pages setting, and the merge (section 8).

## 1 State against GEN-15

| Point of GEN-15 | What the local runs and the review showed | CI, three runs on one commit |
| --- | --- | --- |
| Every scenario and case passes, apart from conflicts (QA-2) | 894 of 896 scenarios, 25 of 25 timing scenarios, 96 of 96 cases with their 185 scenarios, in each of four full runs on fresh clones (section 7) and in the review's own run. The two left are `The website works in Firefox` and `… in WebKit`: the container has Chromium only (section 6). No conflict of QA-2. CI on `73d3e8b` (run 49615257215): 1105 of 1106 and 96 of 96; the WebKit scenario failed through a defect of the harness (R1), fixed in `4689daa`. | All three runs: 1106 of 1106 scenarios (896 behaviour, Firefox and WebKit included, 185 case scenarios, 25 timing) and 96 of 96 cases (run 49665560857 on `8a120c9`, attempts 1 to 3). |
| Strict validation, scenario check, rule check, report check, lock | `BASE_REF=origin/main ./scripts/verify-local.sh` passed 22 of 22 steps on a fresh clone of `e5624a3`, the report check with the note of design D9 gap 2 for the two engines. In CI on `73d3e8b` all passed; the report check said "complete, red" because of R1. | All pass in each of the three runs; the report check says complete and green. |
| The tests are shown stable in CI's configuration | Locally: four full runs, the same results by name (section 7). CI: one pull-request run before the review, too few (review finding R2). | Three runs on `8a120c9` (attempt 1 22:40–22:48, attempt 2 22:48–22:59, attempt 3 22:59–23:07 UTC): the same result, every test passed. One more green run on `1dfb7c2` before the last fix. |
| The app shows the two sun periods of `ref-60` at Interlaken on 21 December 2025, on the pinned tiles | The scenario `The headline shows the two sun periods of Interlaken on 21 December` passes (3.8 to 4.4 s). The reviewer opened the production build without the harness, with the pinned tiles served by a route of its own: `Sunshine 10:09–14:51, 15:11–15:52`. | Passes in all three runs. |
| A fresh-context review, each finding fixed or reported | Done on `73d3e8b` (Fable, 58 min): R1 to R12, each with its state in section 6. | — |
| CI has built the deliverable (the static files) | Artifact `web-dist` (639 KiB) of run 49615257215. | Artifact `web-dist` (639 KiB) of each run. |
| The documents match the implementation | The review's five points (R7) fixed in `1b331ee`; this report cites only what it checked against the repository. | — |
| The pull request is open, ready for review, CI green | Pull request 45 is open as a draft since 15 December 18:30, at `73d3e8b`. | Green on `8a120c9` three times; marked ready for review after this report. |
| The generation report is written | This file. | — |

## 2 Time and usage

Phase 2 ran from the go (14 December, 21:18 UTC) to the last merge of the review's fixes
(15 December, 21:02): 23 h 44 min, of which 5 h 49 min were a pause for the weekly usage limit, so
about 17 h 55 min of work. Times are UTC, from the commit and merge times of git; a helper's start
is not recorded, so a wave runs from the merge before it to its own last merge.

| Step | When | Wall clock | Helpers | Usage recorded (tokens, tool uses, minutes) |
| --- | --- | --- | --- | --- |
| Phase 1: checks, questions, go | 14 Dec 21:08–21:18 | 10 min | — | not recorded |
| Wave A: OpenSpec setup, spec tooling | 21:11–21:42 | 31 min | 2 | not recorded |
| Wave B: requirements and scenarios of every rule (GEN-13 point 1) | 21:42–22:11 | 29 min | 10 | not recorded; 5 writers cut off |
| Pause: weekly usage limit | 22:11–04:00 | 5 h 49 min | — | — |
| Wave C: 10 checkers; shared checks and harness proofs (point 2) | 15 Dec 04:03–04:53 | 50 min | 11 | not recorded |
| Website design (architect, Fable) | 04:53–05:41 | 48 min | 1 | not recorded |
| Wave 1: toolchain and seam | 05:41–06:19 | 38 min | 1 | not recorded |
| Wave 2: scenario harness, case runner, skeleton | 06:19–07:31 | 1 h 12 min | 3 | not recorded |
| Wave 3: 212 step definitions, calculations, network, look; gate fix | 07:31–08:53 | 1 h 22 min | 15 | not recorded |
| Wave 4: features on the base | 08:53–09:48 | 55 min | 7 | not recorded |
| Wave 5: sunshine on the map | 09:48–10:30 | 42 min | 4 | not recorded |
| First full run | 10:30–11:14 | 44 min | — | — |
| Wave 6: five closers by capability | 11:14–12:43 | 1 h 29 min | 5 | 1.16 M, 675, 37–81 min each |
| Second full run; fixes p36, p37 | 12:43–14:01 | 1 h 18 min | 2 | 208 k, 75, 11 and 33 min |
| Wave 7: release (p35), with a worker restart | 14:01–18:27 | 4 h 26 min | 1 | 184 k, 140, 221 min for the resumed run; the first run unknown |
| Draft pull request; fresh review (Fable) | 18:30–19:35 | 1 h 5 min | 1 | 380 k, 129, 58 min |
| Review fixes p38, p39; `3b1dcb3` | 19:35–21:02 | 1 h 27 min | 2 | 668 k, 335, 95 and 23 min |
| Final local check, this report, CI three times | from 21:03 | about 2 h 10 min (to 23:10) | 1 | not recorded |

Recorded: 2.6 M tokens and 1354 tool uses of 11 helper runs. Not recorded: the orchestrator's
own usage, the helpers of waves A to 5 (about 54 runs; the orchestrator's context of them was
summarised), the first run of package 35, CI minutes. Known CI durations: the fast jobs take about
1 min per push; the full pull-request run on `73d3e8b` took about 8 min wall clock, and the three runs on `8a120c9` 8 to 11 min (DX-3: at most 20 min). You asked on 15 December to measure this and to speed up the harness only above 20 min: no speed-up was needed. Shards 2 to 6 finish within about 1.5 min of each other (about 6 to 7 min each); shard 1 takes about 3 min longer because it also runs the self-test.
The session's worker process restarted four times; each time the work resumed from the worktrees
and `docs/generation/progress.md`.

## 3 The questions of phase 1

Asked on 14 December about 21:10, answered by Q at 21:17 ("all answers a)"), go at 21:18.

| # | Question | Answer |
| --- | --- | --- |
| 1 | How to run web and Android | Two runs one after the other in one thread, web first, orchestrated there; Android's helpers never read `web/`. |
| 2 | Pull requests | Two: the website on `claude/project-thread-peazud`, Android on `claude/android-generation`, stacked on the website's branch. |
| 3 | Budget | No cap; at the usage limit stop at a consistent state and resume from the progress record. |
| 4 | Models for helpers | Fable helpers, Sonnet for mechanical work. Changed by Q on 15 December 06:42: Opus 5.5 for helpers, Fable only for focused design work (the website's architect and the fresh review ran on Fable). |
| 5 | Attribution | No attribution lines in commits (GEN-5); the pull request's body only a hidden comment. See section 9 for the footer the tool adds. |
| 6 | Versions | Website `0.2.0`, Android `0.1.0`. |
| 7 | A further spec probe (GEN-14) | None: two test generations ran on 13 and 14 December. |

## 4 Contradictions, everyday gaps and conflicts

Only contradictions and gaps a user meets in normal use are here (GEN-6). The checkers and
helpers recorded about 200 smaller readings in `docs/generation/findings.md` and
`docs/generation/checks/c1.md` to `c10.md`; those a user could notice are decisions in
`docs/implementation-overview.md` (section 5). Defects of the harness or of the run's own files
are not gaps of the spec: they are in sections 6 and 7.

### 4.1 Contradictions

| # | Rules | Who meets it | Reading taken | Tests that pin it |
| --- | --- | --- | --- | --- |
| C1 | LOOK-2 against EARTH-5 | Every user of the degrees-minutes-seconds format. Atkinson Hyperlegible Next 5.3.1 has no glyph for `′` and `″`. | The bundled family is completed by a face of the same name with exactly these two characters from Noto Sans (OFL-1.1), so no device falls back to a font of its own (decision 12). | `The bundled typeface holds the marks of coordinates` (step 232 reads the font files' `cmap`) |
| C2 | PRIN-5, PRIVACY-2 against NETW-7, FIND-2 | Everyone who searches after centring on their position: the search sends the map centre rounded to 0.1°, which is then the position; tile requests name the tiles around it. | The rounded centre is not "the position"; no request may hold the position with 2 or more decimals. A contradiction if "never" is meant strictly. | `The user's position is in no request, also when the map is centred on it`; `The device's position is in no request, also after the map moved to it` |
| C3 | CFG-1 against VIEW-9 | Whoever opens `Start at`: the two rules list its choices in different orders. | CFG-1's order: `Last view`, `My location`, `Alps overview` (decision 27). | `Start at offers its three views, and Cancel changes nothing` |
| C4 | LOOK-4 against INFO-5 | Everyone who flings the time tape: "slows down like the platform's lists" takes longer than LOOK-4's 300 ms. | A fling belongs to the drag and ends within 500 ms; with reduced motion at once (decision 6). | Manual checks `a fling of the time tape slows down like the platform's lists` and LOOK-4's; `A fling to the left stops on a later step` |
| C5 | LOOK-4 against VIEW-13 | Everyone at launch: the attribution card collapses after 5 s with no input, but motion happens "only in answer to the user". | It changes at once, without a motion. | `The attribution card collapses 5 s after the launch` (the state, not the motion) |
| C6 | LOOK-5 against INFO-3 and VIEW-10 | Screen-reader users: LOOK-5's fixed names `Show details` and `Search places` belong to controls that show `Details` and the coordinates. | The visible text as INFO-3 and VIEW-10 say, the accessible name as LOOK-5 says, and the name does not change. | `The controls of the map screen have their accessible names`; `The names stay the same when the button's state and the coordinates change` |
| C7 | VIEW-10 against OVL-1 | Everyone: VIEW-10 writes the toggle as `Off \| Sun & shade` in backticks; OVL-1 has two segments. | `\|` is the border between the segments, not text. | `The toggle offers Off and Sun & shade and a launch starts with Off` |
| C8 | LIGHT-2 against SKY-4, INFO-8 | Users in the polar night: the periods are "unknown without a horizon", yet at night no terrain is read. | On a day without daylight no horizon is computed; the headline reads `Sunshine none this day` (decision 18). | `The headline reads none this day in the polar night`; `Past the limit the elevation is unknown, so the horizon towards the pole is incomplete` |
| C9 | BUDGET-1, BUDGET-5 against TERR-4 | Nobody sees it; it decides a test. At map zoom 11 at least 98 zoom-14 tiles lie under the reference view, so the 70-tile limit of the overlay "at 12 and 11 alike" cannot hold. | The 70 tiles hold at zoom 12; "12 and 11 alike" applies to the time budgets. | `The overlay at Interlaken in December reads at most 70 elevation tiles` and its three siblings (zoom 12) |
| C10 | BUDGET-4 against TERR-5 | Nobody sees it; it decides a test. "Horizon with tiles unavailable (offline)": offline with nothing stored there is no horizon at all. | The tiles are made unavailable by a failure, with the ground height known. | `The offline horizon at Interlaken takes at most 1.1 times the online one` (and Lauterbrunnen) |
| C11 | EARTH-2 with STEPS step 247 | Nobody sees it. The literal `85.0511287798` is 6.6e-12° below atan(sinh π), and step 247 compares exactly. | The camera clamps to the literal (design D9 gap 3). | `Drags towards the pole do not move the centre past the limit` |
| C12 | VIEW-9 against EARTH-2 | Rare: a stored view beyond the latitude limit is "invalid" (VIEW-9) or moves to the nearest valid latitude (EARTH-2). | It is clamped, not invalid; a zoom outside 5 to 17 or an unreadable value is invalid (decision 35). | `A stored view beyond the northern limit opens at the nearest valid latitude` (and southern) |
| C13 | VIEW-6 against NETW-8 | Users on a poor network: whether a map tile waiting for its retry "loads" (a stand-in allowed) or is "not available" (Fog). | It is not available: Fog, no stand-in from a lower zoom (decision 23). | `A map tile whose request fails stays blank in Fog, also where a tile of a lower zoom is loaded` |

### 4.2 Gaps a user meets in normal use

| # | Rules | Who meets it | Reading taken | Tests that pin it |
| --- | --- | --- | --- | --- |
| E1 | NETW-4 (web) against TERR-4, INFO-1, INFO-2 (review R9; checkers c4, c5; p30, p36) | An exploring user: a fresh area with the overlay on costs about 105 elevation requests, so the 2000 per hour are spent after about 20 areas; cache answers count too. A user in the far north: one full horizon needs 661 tiles at Tromsø and 1957 at Longyearbyen, which takes 40 s and nearly the hour's 2000. Then the altitude, headline and overlay wait under the slowed notice. | The limits as written. The state in the sun's direction is traced first, so the badge shows before the whole horizon; requests go in the order altitude, state, horizon, overlay (decisions 17, 21). The spec should say whether this waiting is accepted, or allow a horizon limited to the selected date's sun path. | `The website starts at most 400 elevation tile requests in any 10 s and computes the overlay when the rest arrive`; `… at most 2000 … in any 60 min, and the overlay waits for the rest`; `Tile requests stay within the limits while the answers are slow` |
| E2 | VIEW-11, ANDROID-1 | Everyone: "narrow portrait windows" has no threshold. | Compact when narrower than 600 pt and taller than wide; every landscape window has two columns (decision 2). | `A phone in landscape shows two columns, one on each side of the crosshair`; `A wide portrait window shows two columns, one on each side of the crosshair` |
| E3 | INFO-1 "fetched only when needed" | Everyone at the first launch, when the details (the only place the altitude shows) are collapsed. | The altitude's tile is fetched also with the details collapsed (decision 16). | `A failed elevation tile is requested again only at another location or when the network returns` |
| E4 | OVL-2 against OVL-6 | Whoever zooms out below 11 with the overlay on: OVL-6 keeps the previous overlay until the new one is ready. | Below zoom 11 the previous overlay goes at once (decision 30). | `Zooming out below map zoom 11 removes the overlay and zooming in brings it back` |
| E5 | INFO-6, INFO-7 with OVL-4 | Overlay users near a shadow edge: the strip under the needle shows the overlay cell, the badge the crosshair's own state; they may differ. | As written; OVL-4 makes the panel authoritative. | `With Sun & shade at zoom 11 the strip shows the overlay cell under the crosshair`; the difference itself is not pinned |
| E6 | NETW-9 on the web | Everyone when a server is overloaded: no server of SRC-1 is said to expose `Retry-After` across origins. | A readable `Retry-After` pauses its server; without one a 429 pauses 5 s and a 503 does not pause (decision 22). | `A 429 whose Retry-After the page cannot read pauses its server for 5 s`; `A 503 whose Retry-After the page cannot read starts no pause` |
| E7 | NETW-9 against NETW-6, NETW-8 | As E6: is the request that got the 429 sent again when the pause ends? | It failed: its tile is unknown, not the open sea, and is asked again only as NETW-8 says; a request first needed during the pause waits. | `An elevation tile answered with 429 is not taken as missing and is read once the server answers` |
| E8 | FIND-7 with EARTH-4 | Everyone who picks a result with an extent: whole or fractional zoom, fitted into what. | The largest fractional zoom at which the extent fits the whole map view, without padding (decision 34). | `An entry whose extent does not fit at zoom 13 gets the largest zoom at which it fits` |
| E9 | FIND-6 with EARTH-5 | Whoever pastes the search pill's own text: decimal input does not name the `°` that the app writes. | The app's own text is recognised (decision 34). | `Decimal degrees typed as the app writes them are recognised` |
| E10 | FIND-2, FIND-3 | Everyone who types: when `No places found` stands. | Not while a request runs, not online below 3 characters; an empty answer replaces the saved matches (decision 29). | `No places found does not stand online for a text too short for a request`; `Searching… shows while the request runs and No places found after an empty answer` |
| E11 | CFG-2 | Users of `Keep screen on`: "while the map screen is in front". | Not while a page replaces the map (decision 31). | `The screen is not kept on while a page replaces the map` |
| E12 | OVL-8 "kept by area" | Overlay users who pan away and back: when two areas are the same. | The same centre, zoom and size of the view. | `The kept day of the same area is shown again after Off without a new computation` |
| E13 | INFO-3 "fits on a typical phone" (review R11) | Users of a 320 × 568 pt phone: with a two-line headline, `Details` and the progress lie below the window's edge and the panel scrolls. | "A typical phone" is BUDGET-1's reference window, 400 × 850 pt, where it fits; no rule is broken. | No scenario at 320 × 568 asserts the fit; `No text of the map screen is cut off on a small phone` asserts no cut text |
| E14 | BUDGET-6 (review R10) | Long sessions on a phone: every store is bounded, but the bounds add up to about 770 MiB (raw tiles 128 MiB, 128 decoded tiles of 1 MiB in each of up to 3 workers, kept days 256 MiB). | The bounds stand (decision 24); whether a phone's browser keeps such a tab is BUDGET-6's manual check. | Manual check of BUDGET-6 |

### 4.3 Gaps of `openspec/STEPS.md` that shaped the tests

STEPS.md is yours (QA-1). These changed what a test can show:

- **Step 202 and 7.6:** a synthetic sun may stand where the real sun never stands, where TERR-4
  lets an implementation keep no horizon; five scenarios were corrected before any code (c2).
  Proposed: a sentence in 7.6 and a lint check.
- **7.6 has no entry for the website's request windows (NETW-4):** on synthetic terrain no
  horizon ends early, so web scenarios needed a stated horizon or a wait (c4, c5).
- **Rows that allowed weak checks:** 6.12 (steps 144, 145) did not say "on the screen", so the
  harness read the overlay canvas (R3); step 198 did not say who counts the tiles read, so the
  harness took the app's own report (R4); step 239 passes when no frame was drawn (R8); step 188
  asks only that the actions are named. The first two are fixed in the harness (section 6).
- **Step 247** compares the latitude limit exactly (C11). **Step 103:** whether `any text`
  matches an empty text. **Step 225:** "the last overlay" once the day's background steps ran.
  **6.16:** whether each measurement starts cold. **`{text-tolerance}`** cannot express
  LIGHT-3's periods shorter than 5 min. **4.1:** the default window is 400 pt wide on Android and
  the web, 402 pt on iOS, a zoom difference of 0.007 against step 142's ±0.01. **7.6** does not
  warn that two positions at one instant of S give one taken position (POS-5).

### 4.4 Apps only (for the Android and iOS reports)

VIEW-2 against FIND-1 and ANDROID-3 (Android's back first hides the keyboard; read as one back
leaves `Search`); REG-4 against TERR-4 (a region's elevation tiles are not defined exactly, so
REG-3's ±2 % cannot be checked for them); REG-5 and ANDROID-2 (when the permission to notify is
asked; STEPS 4.1 gives it no default); LOOK-1 and LOOK-5 (the destructive red as text or as
fill); APPLE-2 ("the session" of a one-time permission); APPLE-3 (whether the 500 MiB count
purgeable space); NETW-6 "a stored tile is used whatever its age" carries no platform mark but only
the apps store tiles. Details in `checks/c3.md`, `c7.md`, `c9.md`, `c10.md`.

### 4.5 Conflicts of QA-2, scenario corrections and added cases

- **No conflict of QA-2.** No scenario or case was found to disagree with the spec; every web
  test passes apart from the two engines that the container lacks.
- **No scenario corrected after code existed** (QA-1's exception): nothing under
  `openspec/specs/`, `openspec/STEPS.md` or `spec/` changed after the first commit of `web/`
  (`a3513bb`); the lock and the review confirm it. The checkers corrected 41 scenarios and added
  44 in wave C, before any code; each change is listed with its reason in `checks/c1.md` to
  `c10.md`.
- **No case added** in `spec/extra-cases/`, and no step added to STEPS.md.
- **Missing steps (STEPS 7.5):** 55 rows, some repeated, for all platforms: 19 from the writers
  (`findings.md`) and 36 from the checkers (`checks/c1.md` 8, `c2.md` 3, `c3.md` 1, `c4.md` 4,
  `c5.md` 1, `c6.md` 2, `c7.md` 7, `c8.md` 2, `c9.md` 5, `c10.md` 3), each with its pattern,
  meaning, platforms and rule. The run added no web-only step; the sentences they would cover are
  listed there as uncovered.

## 5 Decisions a user could notice

All 36 are in the table of `docs/implementation-overview.md`, "Decisions a user could notice".
The most visible:

- Layout: compact below 600 pt wide in portrait, otherwise two columns (2); margins 8 pt.
- The badge can show `Sun` or `Shade` before the headline's periods are ready (17); on a day
  without daylight no horizon is computed (18).
- Timing details: a position is fresh for 30 s (3), the search waits 300 ms (4), a camera move takes
  300 ms and a zoom step 200 ms (6), a double tap is two taps within 250 ms and 24 pt (7).
- Date and clock dialogs of the website's own, with a `Year` list from 2000 to 2100 (8).
- The marks `′` and `″` come from Noto Sans (12); texts the spec gives only by meaning (14).
- A failed map tile is Fog, not a stand-in (23); below zoom 11 the overlay goes at once (30).

**Binding decisions of earlier generations:** none exist. This is the first accepted generation
from draft 0.12; `main` held only the spec, the test data, the cases, STEPS.md, the licence and a
README (GEN-11), and no `implementation-overview.md`.

## 6 Checks not run, builds not made, tests thought wrong

**Checks the run could not make**

- **Firefox and WebKit locally.** The container has Chromium only, and the generation never
  installs browsers. The two scenarios fail locally with "browser not installed"; outside CI the
  local check tolerates exactly these two failures and says so (design D9 gap 2,
  `web/scripts/verify-report.mjs`, `e5624a3`). Their first evidence is CI's: Firefox passed on
  `73d3e8b`, WebKit failed through R1.
- **The manual checks:** 37 of the 50 in `docs/manual-checks.md` name the web: the device budgets
  of BUDGET-1 to BUDGET-7, the four browsers of SITE-1 (Safari and Edge were never run), native
  controls, motion, the tape's fling, the debug switches in the delivered build. How to run them:
  `web/README.md`, "The manual checks (QA-7)".
- **Live servers** (QA-6 keeps them out of tests): OpenTopoMap, Mapterhorn and Photon were never
  called; their real CORS headers and `Retry-After` exposure are taken from SRC-1, not observed.
- **GitHub Pages:** the job `web-pages` runs only on `main` and has never run.
- **Slow servers:** two weak spots are known and not reproduced: the state's trace and the whole
  horizon can hold both workers of a 2-worker pool while tiles are slow (p37); the far north
  waits long (E1). The review measured no frame gap over 100 ms while panning during a day's
  computation.
- **Builds CI could not make:** none for the website.

**The fresh review's findings and their state** (task 7.2)

| Id | Finding | State |
| --- | --- | --- |
| R1 | The WebKit scenario fails in CI: the harness seeded the page with a synchronous request that Playwright's WebKit does not route | Fixed in `4689daa` (the seed is written into the init script). CI result: the WebKit scenario passes in every CI run since `1dfb7c2`; task 6.5 ticked. |
| R2 | Stability in CI's configuration not shown | CI three times on one commit: three green runs on `8a120c9`, the same result each time (section 7). |
| R3 | Steps 144 and 145 read the overlay canvas, not the screen: with the canvas hidden under the map, 61 of 66 overlay scenarios still passed | Fixed in `fb99d3a`: they classify a screenshot; the same mutation now fails 40 of the 66 scenarios. The sun line's halo is now left out at its real width. |
| R4 | Step 198 counted the tiles that the app reported | Fixed in `482b23b`: the cold run's elevation requests in the harness's log must all be in the work's report. The reviewer's own count from the requests, before the fix, found the horizon within 53 tiles at Interlaken (45) and Lauterbrunnen (21). |
| R5 | The pull request's body carries attribution | Not fixable by the run: section 9. |
| R6 | No targeted run on CI (DX-2) | Fixed in `16e7814`: `workflow_dispatch` job `web-targeted`; `3b1dcb3` lets it take timing scenarios by name. |
| R7 | Documents: no how-to for the manual checks, three statements off | Fixed in `1b331ee`. |
| R8 | Weak spots no scenario exploits: step 239 passes with no frame drawn; step 188 checks only that the actions are named; the self-test runs without `--complete` in CI | Left. Step 239's one scenario draws frames; step 188 is design D8 10, and step 87 checks the keys; a step without a definition still fails every scenario that uses it. The first two are STEPS rows (4.3). |
| R9, R10, R11 | NETW-4 for exploring users, the memory bounds, a 320 × 568 phone | Notes for you: E1, E14, E13. |
| R12 | CI took any Node 22 | Fixed in `133e45b`: `.node-version` pins 22.23.5; `verify-local.sh` refuses another. |
| Automated PR review | A timer longer than 2^31 − 1 ms (the date chip's timer to the next new year) ran at once in browsers and never rearmed, so a tab kept open across the new year went on hiding the year | Fixed at the root in `8a120c9`: the system clock waits in parts (`web/src/platform/clock-system.ts`, unit test). No scenario covers it: the harness's simulated clock has no such limit. |

**Tests the run thinks weak or wrong** (none is wrong against the spec; all stay as written)

- Scenarios weaker than their rule (checkers): LOOK-4's 300 ms scenarios pass where a motion runs
  on real time, so the 300 ms rest on the manual check (c1); the headline cases `ref-60` to
  `ref-62` also pass with the sun's centre in place of its upper edge, which the SKY-2 scenarios
  with a 0.1° horizon then catch (c2); TERR-4's ±0.05° is checked on synthetic terrain only (c2);
  the ratio scenarios of 6.16 pass without measuring two different works where a harness keeps
  state between measurements (c8).
- The run's own unit tests that measure real time once: `web/src/engine/works.test.ts` (the
  altitude within 0.1 ms, BUDGET-4's bound, one measurement) and `web/src/data/places.test.ts`
  (20 000 places matched within 16 ms, best of 15). Each failed once while the load average was 16
  to 18 and passed alone. The timing job measures the same budgets as the median of 5 after 2
  uncounted runs and is steady. Not changed: a fix would be to measure them as the timing job does.
- The pool's unit test (wave 3 gate, `58e2f23`) now gives the pool a limit of 5 s instead of 0.4 s,
  because the limit counts the worker's start; it still shows a hanging task is stopped, and no
  earlier than its limit. This is the run's own test, not a value of the spec; listed so you can
  judge it.

## 7 Stability, timing, failures that came and went

**How stability was shown**

| Run | Commit | Scenarios | Timing | Cases (and their scenarios) |
| --- | --- | --- | --- | --- |
| Fresh clone A | `b059f39` | 894 of 896 | 25 of 25 | 96 of 96 (185) |
| Fresh clone B | `c322bc3` | 894 of 896 | 25 of 25 | 96 of 96 (185) |
| Fresh clone C, verify script | `7c7b84a` | 894 of 896 | 25 of 25 | 96 of 96 (185) |
| Fresh clone D, verify script, 22 of 22 | `e5624a3` | 894 of 896 | 25 of 25 | 96 of 96 (185) |
| The reviewer's own run | `73d3e8b` | 894 of 896, 40.3 min | 25 of 25 | 96 of 96 |
| CI, run 1 | `8a120c9` (attempt 1, 22:40–22:48 UTC) | 896 of 896 | 25 of 25 | 96 of 96 (185) |
| CI, run 2 | `8a120c9` (attempt 2, 22:48–22:59 UTC) | 896 of 896 | 25 of 25 | 96 of 96 (185) |
| CI, run 3 | `8a120c9` (attempt 3, 22:59–23:07 UTC) | 896 of 896 | 25 of 25 | 96 of 96 (185) |

The local runs were on 15 December between 14:46 and 18:25, with 2 workers; the scenarios took
about 40 to 45 min each (summed durations 4782 to 5162 s). The two failures were the same
scenarios by name each time: Firefox and WebKit. The four runs predate the review's changes to
the harness (the seed, steps 144, 145 and 198), so for the final commit the evidence is CI's
three runs.

**How the timing tests give the same verdict every run.** The 25 `@timing` scenarios run in their
own serial job: Chromium, one worker, the production build without a user interface, the app's own
services and workers (design D6.3). A measurement is the median of 5 runs after 2 that do not
count; a ratio compares two medians of the same page load; only budgets of 20 ms or less, ratios
and tile counts are checked (BUDGET-2), the rest are manual checks. Verdicts: 25 of 25 three times
in a row in package 32, in each of the four runs above, in the review's run and in CI on
`73d3e8b`. The only timing failure in the full runs was real: with its far tiles unavailable,
the horizon took 1.11 to 1.24 times the complete one (limit 1.1), because rays sampled 1.8
million unknown heights. `c6d8493` lets a ray pass over the rest of an unavailable tile once
nothing farther in it can raise the upper bound, with bounds identical to reading every sample
(unit test); the ratio is now 0.71 to 0.80. Measured under load as information: the overlay of
one time at `Normal`, zoom 12 took 444 to 596 ms against BUDGET-4's 500 ms, a manual check; on the
reference laptop it is for you to measure.

**Failures that came and went**

- **Wave 3, the self-test under load.** Chromium confirms a touch move or wheel event before the
  page runs it, so on a busy machine the harness read the tape too early or two moves fell on one
  instant of S. Fixed in `58e2f23`: every gesture waits until the page has taken the event. The
  self-test and the unit tests then gave the same results three times under load.
- **First full run** (`6c75fee`, 852 of 896, 43.5 min). Not flakes but defects, all fixed:

  | Cause | Failures | Fix |
  | --- | --- | --- |
  | Harness: the soft shadow of floating cards counted as blank map (6.12) | 7 | `e016fe2` |
  | Harness: step 143 read an SVG pattern's 45° transform as a rotated map | 3 | `c9854a6` |
  | Harness: step 74 dragged outside the window near the day's ends | 2 | `69445b7` |
  | Harness: the request log missed a percent-encoded `'` (LV95 search) | 1 | `b670fcd` |
  | Harness: the simulated HTTP cache did not answer fresh entries offline | 2 | `76d9044` |
  | Harness: step 101 left a style sheet that swallowed later taps | 1 | `fe1d9a3` |
  | App: the tape's hour label `0` cut by the tape's edge | 9 | `407a3b5` |
  | App: the panel at 200 % text (with step 132's exact clip box, `61d0b77`) | 3 | `33ae8c2` |
  | App: the debug box cut to one line that held no value yet | 5 | `323e9aa` |
  | App: the altitude not read with the details collapsed; old tiles still needed | 2 | `5409c9b`, `daf5b92`, `d92c19d` |
  | App: no state where the whole horizon exceeds NETW-4 (pole; slow answers) | 2 | `dd86938`, then `ae0fa2a` |
  | App: the selected step waited behind the day's background steps | 1 | `9d25dda` |
  | App: the map's focus ring under its canvas; an old position not replaced at once | 2 | `5782eef`, `112d149` |
  | App: no frame drawn when the map is shown again after a page | 2 | `de5565b` |
  | Environment: Firefox and WebKit not installed | 2 | run in CI |

- **Second full run** (`7930334`, 892 of 896): the pole scenario (`ae0fa2a`, p36) and a
  regression. The state's own trace of package 34 (`dd86938`) broke OVL-6's `The final step of a
  tape drag is shown while the steps passed on the way are not ready`: when the selected time
  became night, the trace started by day was never cancelled, and with unanswered tiles both
  workers stayed held. Found by bisecting, fixed in `d041ae7` (p37).
- **The local check on `7c7b84a`** failed at the scenario step on the two missing engines,
  although the report step tolerated them; `e5624a3` makes the step leave them to the report check
  outside CI only.
- **CI on `73d3e8b`:** the WebKit scenario failed through the harness's seed (R1), fixed in
  `4689daa`.
- **Unit tests under load:** the two real-time unit tests of section 6 failed once each in the
  orchestrator's final checks, at a load average of 16 to 18, and passed alone. No attempt at a
  fix yet (GEN-15 allows 2); reported here.
- Package 35's first stability run was lost to a restart of the session's worker, not to a test,
  and was repeated.

## 8 What you must still do

1. **Pages:** set **Settings > Pages > Build and deployment > Source** to **GitHub Actions**, or
   the job `web-pages` fails on the first push to `main` (`web/README.md`, "The published site").
   The earlier website was once published on Pages; whether it is still served was not checked.
2. **Review the trust-critical files** (QA-8): `docs/trust-critical-files.md` lists 23 globs, 363
   files; CI's `review-list` job lists those the pull request changes.
3. **Run the manual checks** of the web (37), as `web/README.md` says, before the merge; Safari
   and Edge are checked by nothing else.
4. **Decide the gaps** of section 4.1 and 4.2, revise the spec, and take the missing steps and the
   STEPS gaps (4.3, 4.5) into `openspec/STEPS.md`.
5. **The pull request's footer:** remove the visible `Generated by Claude Code` line at the merge
   if GEN-5 should hold (section 9).
6. **Merge** pull request 45 once CI is green; then Android follows on its stacked branch.
7. Before a public release, ask Mapterhorn's maintainers (SRC-1; `docs/roadmap.md`).

## 9 Where section 7 was not fully met

- **GEN-5:** the tool that edits pull requests appends the line
  `_Generated by [Claude Code](https://claude.ai/code)_` to the body on every edit; removing it
  by a PATCH did not hold, as the tool adds it again. The body's hidden comment is the one Q
  accepted in phase 1. The 308 commits since the base carry no attribution.
- **GEN-7:** the session's clone held a stale local `main` at `e38178f`, the commit of `v2-final`.
  The helper that built the lock ran it once against that ref before noticing; the output showed
  about 45 lines of the old `openspec/STEPS.md` and some old scenario and file names. The helper
  reports that it used none of it; the ref was then moved to `origin/main` (`39c980c`). The
  session's memory also holds notes from before this generation, among them a note on CI
  performance measured on 11 December; whether the orchestrator used it is not recorded (the
  report's writer did not read it).
- **GEN-12:** wave A (the OpenSpec setup and the spec tooling) started at 21:11 on the recommended
  answers, while the questions were open; the go came at 21:18 with the same answers.
- **GEN-9:** the local check cannot run Firefox and WebKit (section 6); it passes with a note.
- Task 2.5 of `web-app` (the self-test in Firefox and WebKit in CI) stays open: the self-test's project runs in Chromium only (`web/tests/harness/playwright.config.ts`); the two engines are shown by the scenarios `The website works in Firefox` and `… in WebKit`, which pass in CI.

## 10 Suggestions for the spec and the first prompt (GEN-20)

1. **The full local suite against DX-3.** GEN-9 asks the local check to pass before a pull
   request; with the web's 896 scenarios it took 49 to 53 min on the 4-core container (runs C
   and D), ten times the 5-min loop of 4.2, while CI does it in 8 min with 6 shards. Let the local
   check before a pull request be the fast checks plus targeted scenarios, with the full suite on
   CI, or set a budget for it.
2. **GEN-9's "same browser builds"** cannot hold in a container that has Chromium only. Say what a
   missing engine means locally (this run's reading: tolerated outside CI, never in CI), or require
   the environment to have all engines.
3. **NETW-4 on the web** (E1): decide whether the hourly 2000 elevation requests may stop an
   exploring user after about 20 areas, whether cache answers should count, and whether a horizon
   may cover only the sun paths of the selected date at high latitudes.
4. **STEPS rows that allow weak checks** (4.3): write "on the screen" into 6.12, "counted from the
   request log" into step 198, "at least one frame" into step 239; add 7.6 entries for synthetic
   suns and for the web's request windows; give step 247 a tolerance.
5. **GEN-5 and the tool's footer:** the agent cannot meet "no attribution in pull requests" with
   the pull-request tool of this environment. Either accept the tool's footer in GEN-5, or name in
   GEN-19 a way to open pull requests without it.
6. **Interruptions:** a usage limit cut off five writers before their delivery, and the worker
   restarted four times, losing one 45-min stability run. Add to the first prompt: helpers commit
   drafts to their branch as they go, long runs write their results to files that survive the
   session, and the progress record names every background job with its output path.
7. **Parallel closers:** two closers fixed the pole case in different ways (`d388ae2`, dropped, and
   `dd86938`), and the kept fix caused the OVL-6 regression. Assign failures to closers by cause
   or by module rather than by capability, and have a closer that changes a shared module run the
   scenarios of every capability that uses it.
8. **GEN-15 "stable in CI's configuration":** name the number of runs on one commit (this run used
   three, at the review's request).
9. **LOOK-2's typeface** lacks `′` and `″` (C1): name the fallback face in the spec, so the three
   platforms draw the same marks.
10. **Phase 1:** ask the product owner for hosting settings such as the Pages source there, so the
    publish job can be tried before the end.
