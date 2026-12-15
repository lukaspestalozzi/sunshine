# Findings of the generation from spec 0.12

Raw material for the generation reports (GEN-16): gaps, readings, missing steps and uncovered
sentences, as the helpers delivered them. The orchestrator appends; the reports are written from it.

## OpenSpec 2.4.1 against STEPS.md 2.8

See `openspec-2.4.1-validation.md`. Nothing 2.8 states has changed. Not stated there: a character
outside the BMP counts two; a duplicate requirement name is an error without `--strict`; the purpose
length counts line breaks; steps without `- ` and with bold keywords pass OpenSpec (the lint rejects
them); SHALL or MUST only in the heading fails.

## STEPS.md ambiguities found by the spec tooling (reading taken in `tools/spec/`)

- Line 259: tolerance units lack `MiB` (step 178) and `km` (step 158): only `%` and `m` accepted.
- Line 261: "several items": one item accepted. Line 243: "whole" is stated only by steps 17 and 211.
- Line 258: colour case unstated: upper case only. Line 249: `24:00` and offsets with `−` rejected.
- Lines 100–104: `GIVEN` after `WHEN`/`THEN` is unstated: rejected.
- Lines 108–111: column order and zero data rows unstated: accepted.
- Lines 186–194: "first launch" read as steps 51/52; steps 211, 212, 216 after a launch rejected.
- Line 576: emulator steps beyond the list get no `@emulator`.
- Section 8 holds 16 complete scenarios, not eight.

## Writers: missing steps (STEPS.md 7.5), all platforms unless noted

| Rule | Proposed pattern | Meaning |
| --- | --- | --- |
| CFG-4 | `the debug box gives a duration for {text-list}` | the Timings group |
| CFG-4 | `the debug box gives the memory used` | Tiles group |
| CFG-4 | `the debug box gives {n} of {n} steps ready, the cell {n} pt, the step {duration}, the map zoom {zoom} and {count} kept day/days` (plus the share of reused cells) | Day state group |
| CFG-4 | `the debug box gives an agreement of at least {n} % over at least {n} cells` | Agreement check |
| CFG-3 | `the open-source licence notices are shown` | |
| BUDGET-3 | `the device's storage answers after {duration}` (apps) | storage never blocks |
| OVL-3, OVL-8, OVL-9 | `the overlay's cells are squares of at most {n} pt` | readable state of `#overlay-layer` |
| OVL-3 | `the shown overlay uses the sun of the map centre at an instant within {duration} of the selected time` | |
| OVL-6 | `{count} {computation} has/have been cancelled( between {instant} and {instant})` | |
| OVL-7 | `the Sun & shade steps of the day started nearer steps first` | |
| VIEW-8, INFO-11 | `{target} shows another text than the one noted as {label}` | follows every frame |
| VIEW-10 | `{target} lies beside {target}` | |
| VIEW-11, VIEW-13 | `the window's height shrinks until {target} is not shown` / `… until the content of {target} scrolls` (web, android) | order of giving way |
| POS-1 | `the map has drawn no frame with another camera since the last tap of {target}` | "at once" |
| ANDROID-1 | `the installed app is a release build signed with the debug key` (android) | |
| ANDROID-3 | `the app's data lies in the app's internal storage` (android) | |
| APPLE-3 | `the app's region download runs as a continued-processing task` (ios) | |
| APPLE-3 | `the date/clock dialog is presented as a sheet` (ios) | |
| APPLE-3 | `{target} is taller than the bounds noted as {label}` (ios; steps 132 and 138 are not on iOS) | Dynamic Type |

## Writers: gaps and readings

Settings and performance (CFG, BUDGET):
- CFG-1 (line 306) orders `Start at` as `Last view`, `My location`, `Alps overview`; VIEW-9 lists
  another order. Dialog scenarios use CFG-1's.
- CFG-1 values without backticks are taken as `30 days`, `512 MiB`, `60 %`.
- CFG-3: each About attribution line is one link. CFG-2: the screen is not kept on while a page is open.
- Step 225 "the last overlay" is unclear once the day's background steps have run.
- BUDGET-7 against BUDGET-3: the `@web` manual checks of BUDGET-3 run in the phone's browser.
- "Tiles in storage" on the web is read as the browser's cache. BUDGET-3's 16 ms tap is a manual check.
- CFG-4 "every build, releases included" is a manual check.
- Uncovered: the content of `Timings`, `Day state`, `Agreement check`; the notices behind
  `Open-source licences`; BUDGET-5's "about 7 MB / 10 MB" and the overlay volume at zoom 11 (no
  pinned set); BUDGET-3 storage never blocks.

Overlay (OVL):
- OVL-2 against OVL-6: below zoom 11 the previous overlay is removed at once.
- OVL-6/OVL-8 against NETW-8: "computed again when shown while online" is observable only after a
  network return; scenarios wait 5 s after it.
- OVL-7 "once the selected time is shown" read strictly: no other step starts earlier.
- Unknown-cell scenarios fail only zoom-14 tiles (NETW-4's 400 per 10 s on the web).
- Held-tile scenarios remove the rule (step 14) before step 13.
- Layout assumptions: pixel points within 60 pt of the crosshair; the docked panel covers the bottom
  33 pt and is under about 325 pt tall.
- Uncovered: cell geometry, the sun's one instant (cases only), OVL-4 above zoom 12 and from 11 to 12
  (no approved case), cancellation, "nearer steps first", "never dropped".

Screens and map (VIEW):
- VIEW-2 back on the map on iOS: step 81 says leave out `@ios`, 2.4 wants an iOS scenario: an iOS
  manual check was written.
- VIEW-6 "tilt gestures do nothing" read literally: a two-finger vertical drag must not pan.
- VIEW-8: rest also under a still finger. VIEW-9: a stored zoom of 25 is invalid (Alps overview).
- VIEW-11: "narrow" has no threshold; 400 pt wide is compact, 820 × 1180 wide.
- VIEW-13: taps on other controls do not collapse the card; a tap on the card does not restart the 5 s.
- VIEW-4: a date picked in an open, unconfirmed dialog survives rotation.
- The web slowed-notice scenario uses a 4000 × 3000 pt window.
- Uncovered: the order of giving way (VIEW-11), "hidden for lack of room" (VIEW-13), sun line follows
  every frame (VIEW-8), following during a drag on iOS (manual check).

Location and search (POS, FIND):
- POS-1: a position arriving while the button waits makes it ready but does not move the map.
- POS-2: "withdrawn access … without a notice" against "refused for good … shows the notice"; tested
  only with withdrawal to `not decided`.
- STEPS 10.2 (1504–1505): unclear whether `#location-notice`'s visible text includes its action.
- POS-4: a last known position from before launch shows no dot. POS-5: three positions in 0.9 s give 1.
- FIND-2/FIND-3: empty text offline "shows nothing" against the offline notice line: not asserted.
- FIND-3: `No places found` is not shown while a request runs, nor online under 3 characters.
- FIND-4: an empty answer replaces saved matches; the street/house-number separator is not given.
- FIND-5: a saved answer is reused for text that NETW-7 sends identically.
- FIND-6: with letters, longitude may come first; `°` in decimal input is not stated.
- FIND-7: "fits" read as the whole map view without padding.

Platforms (ANDROID, APPLE, SITE):
- Step 184 wants exact permission names: nine `android.permission.*`, with `FOREGROUND_SERVICE` and
  `FOREGROUND_SERVICE_DATA_SYNC` for the data-sync job.
- Step 123 forces wording for `robots.txt` (`User-agent: *`, `Disallow: /`).
- APPLE-1: the scenario expects `com.sunshine.app`.
- Text sizes (step 46) from platform knowledge: Android 85 % and 200 %, iOS 80 % and 310 %.
- SITE-6 "zoom" modelled as a 720 × 450 pt window at 2 pixels per pt.
- SITE-4: a quarter of the view is of the whole window; wheel "at most one level" is `12.51 (±0.5)`.
- Android notification scenarios pin Android 12 and 13.
- Uncovered: the APK's signing and build type, internal against external storage, "served over
  HTTPS", the continued-processing task, pickers as sheets.

## Writers interrupted by the usage limit (2026-12-14 22:11 UTC)

w1 (PRIN, STATE, LOOK), w2 (EARTH, TERR, SKY, LIGHT, CLOCK), w4 (INFO), w7 (REG, KEEP, PRIVACY) and
w9 (SRC, NETW) were stopped before their delivery. Their drafts passed the lint, the strict
validation and the rule check (one lint finding in NETW-9, `2 min` written for an instant, corrected
to `120 s`). Their gaps, missing steps and uncovered sentences are collected by the checkers.

## Checkers (wave C, 2026-12-15)

Each checker's full findings are in `docs/generation/checks/c<n>.md`: its changes, doubtful
scenarios, uncovered sentences, missing steps and gaps with line numbers. After the checks the specs
hold 340 requirements and 1399 scenarios. The points that most affect a build or the spec:

- BUDGET-4 offline horizon ratio proves nothing with nothing stored (TERR-5: no horizon); a scenario
  with HTTP 500 and known ground was added (c8).
- BUDGET-1/BUDGET-5 against TERR-4: at zoom 11 at least 98 zoom-14 tiles lie under the reference
  view; the 70-tile limit is read as holding at zoom 12 only (c8).
- NETW-4's website limit of 400 elevation requests per 10 s against horizons on synthetic terrain
  (207 tiles at Interlaken by the box rule of SETS.md): scenarios got a stated horizon or a wait (c4).
- Two positions at the same instant of S give one taken position (POS-5); STEPS 7.6 does not warn (c3).
- VIEW-2 on Android: one system back leaves `Search` although the keyboard is shown (c3).
- VIEW-6 against NETW-8: a failed map tile waiting for its retry is Fog, no stand-in (c3).
- FIND-7: "largest zoom at which it fits" is read as a fractional zoom without padding (c6).
- FIND-6: the `°` of the app's own `Decimal` text is recognised (c6).
- PRIN-5/PRIVACY-2: the rounded search bias after centring on the position is not "the position" (c1, c7).
- LOOK-1/LOOK-5: destructive red as text or fill, which text is Slate, which control is primary: open (c1).
- LOOK-4's 300 ms against INFO-5's tape fling (c1).
- REG-4 does not define a region's elevation tiles exactly; REG-3's ±2 % cannot be checked for them (c7).
- Android's notification permission has no default and no Given step (STEPS 4.1, step 257) (c7, c10).
- Synthetic suns where the real sun never stands could fail a correct implementation (TERR-4 allows
  a method that keeps no horizon there); five scenarios corrected; STEPS step 202 does not state it (c2).
- EARTH-2's limit literal sits 6.6e-12° below atan(sinh π) while step 247 compares exactly (c2).
- A tile request answered 429 has failed and is not resent when the pause ends (reading, c9).
- LIGHT-2 against SKY-4 for the polar-night headline; `T-INT` headline scenarios cannot allow
  LIGHT-3's short periods (c4).

## Shared checks (`tools/checks/`)

- QA-5 is silent on other files under `spec/`: the lock fails on them, on loose files in
  `spec/extra-cases/` and on a new extra case with an approved name.
- A moved STEPS.md line counts as changed: the base's lines must be a subsequence of HEAD's.
- QA-3: a retried test fails the report check; the report must be of HEAD.
- QA-8 "agents' settings": `.claude/**` without the generated skills; `CLAUDE.md` is not listed.
- Defect of `tools/spec`, open: `caseNames` lets an extra case replace an approved one of the same
  name (the lock refuses such a case).

## GEN-7 incident

The session's clone held a stale local `main` at `e38178f` (the commit of `v2-final`). The helper
that built the lock ran it once against that ref before noticing; the run printed about 45 lines of
the old `openspec/STEPS.md` and some old scenario and file names. The helper reports that it used
none of it. The local ref was then moved to `origin/main` (`39c980c`). To report to the product
owner (GEN-7).
