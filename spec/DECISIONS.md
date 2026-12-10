# Decision record

The draft of the specification ended with 93 open questions. The product owner decided them on 2026-12-05: some in an interview, the rest by accepting the draft's proposals, and the user interface questions by ordering a complete overhaul of the interface (section 4). The specification (`spec/SPEC.md`) states every outcome; this record only keeps what was asked, what was decided and where the text said it. It is informative and not an input to a generation (section 9.2). "Proposal" means the draft's proposal was accepted; "Interview" means the product owner chose in the interview; "Overhaul" means section 4's redesign decided it.

Rule ids are those of draft 0.3. Draft 0.4 removed redundant text and retired some ids; D.5 lists them with their successors. Draft 0.5 removed the `Sun hours` heatmap; D.7 lists the ids it retired. Draft 0.6 took in what the preparation of the first test generation found; D.8 lists it. Draft 0.7 took in what the first website generation found; D.9 lists it. Draft 0.8 left more details to the generating agents and changed how a generation runs; D.10 lists it and the ids it retired. Draft 0.9 took in what the first spec probe found and changed when probes stop; D.11 lists it. Draft 0.10 took in what the second spec probe found; D.12 lists it.

### D.1 Decided in the interview

| Question | Decision | Where |
| --- | --- | --- |
| OQ-1 Night on the time tape's strip | A strip step is night when the sun's upper edge is at or below 0° apparent elevation. On a summit whose horizon is below 0°, the strip can show night while the headline shows sun; this is accepted. | DOM-23, TIME-14, PSUN-4 |
| OQ-54 Reference devices | Android: a mid-range phone with 8 cores released in the last 3 years. iOS: an iPhone of similar single-core speed. Web: a 4-core laptop with a current Chromium-based browser and Safari for compute budgets, and the Android reference phone's browser for responsiveness. | PERF-1, WEB-21 |
| OQ-57 Horizon budget | The original budgets stay MUST: ≤ 300 ms with every tile held, ≤ 2 s from stored tiles. The first implementation's 1.1–2.0 s stay a measured fact. The draft's options were rejected. | PERF-5 |
| OQ-58 Sun periods budget | Stays ≤ 50 ms, MUST. The proposed ≤ 200 ms on the device was rejected. | PERF-6, PSUN-13 |
| OQ-59 `Sun & shade` at map zoom 11 | ≤ 500 ms at map zoom 11 and 12 with `Normal`, MUST. The proposed ≤ 800 ms at zoom 11 was rejected. | PERF-7, SHADE-16 |
| OQ-60 Whole-day budgets | The whole `Sun & shade` day stays SHOULD ≤ 110 s, and the `Sun hours` budgets stay as written. Neither proposal was added. | PERF-9, PERF-12, SHADE-16, HEAT-13 |
| OQ-71 iOS versions and devices | iOS 18 and every newer version, iPhone and iPad, portrait and landscape; iPad uses the wide layout. | IOS-1 |
| OQ-72 and OQ-40 Licence | The code of all three implementations is licensed Apache-2.0 (SPDX `Apache-2.0`); the About section shows `Licence: Apache-2.0`. The repository was relicensed accordingly. | ABOUT-2, ABOUT-4, AND-2, IOS-2, WEB-2 |
| OQ-79 Supported browsers | The latest two major versions of Chrome, Edge, Firefox and Safari, on desktop, phones and tablets. | WEB-1, SET-7 |
| OQ-80 Identification of the website's requests | The website is for the product owner's personal use: not announced or listed, not indexed (`noindex, nofollow`, `robots.txt`). It identifies itself by `Referer` and `Origin` and limits its own request rates per page. | WEB-2, WEB-5, WEB-22, NET-5 |
| OQ-93 Pinned test data | All 1055 Mapterhorn tiles of Appendix B are pinned in the repository under `spec/testdata/`, with an attribution file. No tile set is optional. | B intro, B.11, 0.5 |
| Source of truth and build | `spec/SPEC.md` is the single source of truth. Code is generated with the OpenSpec workflow, unsupervised, with no drift from `spec/SPEC.md`. How the drift is prevented changed with D.4. | 0.1, PROJ-1, TEST-2; D.4 |
| Interface | A complete overhaul of the interface, its interaction and its palette, independent of the first design. | Section 4; D.3 |

### D.2 Proposals accepted

| Question | Decision | Where |
| --- | --- | --- |
| OQ-2 Meaning of "offline" | A working internet connection everywhere, also for resuming downloads. | DOM-29, MAP-12, OFF-16, SRCH-26 |
| OQ-4 Night count in the debug box | The `night` count counts overlay night steps. | DOM-23, DEBUG-4 |
| OQ-5 Latitude limit | ±85.0511287798° everywhere. | DOM-2, OFF-9, OFF-10 |
| OQ-6 Start view after recreation | The camera is restored; `Start at` is not followed. | UI-7, AND-10 |
| OQ-8 `Earlier` and `Later` | The previous and the next step, within the day. | TIME-12 |
| OQ-9 Selectable dates | Exactly 1900-01-01 to 2100-12-31. Changed by D.10: at least 2000-01-01 to 2100-12-31, and more may be offered. | TIME-5 |
| OQ-10 Repeated wall-clock time | The first occurrence, in the date change and in the clock dialog. Changed in part by D.10: confirming the clock dialog unchanged keeps the selected instant. | TIME-5, TIME-7 |
| OQ-11 Time after the last step | Shown at the last step's position. | TIME-11 |
| OQ-12 Refraction at or below 0° | The decided model stays on every platform. | DOM-21, SUN-2 |
| OQ-13 Two sunrises or two sunsets | The details show the first occurrence; the day length is the true total above the horizon. | SUN-4, SUN-5 |
| OQ-14 Altitude and eye height | Altitude from zoom 12, eye height from zoom 14, as written. | HOR-2, DOM-9 |
| OQ-15 Heights out of range | A pixel below −1000 m or above 15 383.5 m makes the tile undecodable; its results are unknown. | ELEV-2, SHADE-4 |
| OQ-16 Open sea | Rays over the sea stay incomplete, so results near coasts can be unknown. To be revisited before the product targets the Maritime Alps. | ELEV-4, C.1 |
| OQ-18 Sun model of the reference | The reference result uses the specification's own sun model; only the data resolution differs. | PSUN-8, B intro |
| OQ-19 Periods against the reference | A period, or a gap of shade, shorter than 5 min in either result may be absent from the other. The gap case was added when the decisions were applied. | PSUN-8, REF-60 to REF-62 |
| OQ-21 Kept days | At least 4 on every platform. | PERF-11, SHADE-13 |
| OQ-22 Cell orientation | Any orientation. | SHADE-1 |
| OQ-23 Agreement at map zoom 11 to 12 | At least 99 % at zoom 11 to 12 (12 excluded), 99.5 % from 12. The 99 % figure was never measured on the first implementation. | SHADE-6 |
| OQ-26 Heatmap sample point | May differ per step; should be the cell's centre. | HEAT-2 |
| OQ-28 Size limit and free-space check | Neither, apart from the region limit. | OFF-12 |
| OQ-30 `Map tiles` after removals | The number reflects removals within 10 s (±1 MiB). | OFF-22, OFF-26 |
| OQ-31 Notification permission | Asked at every download start while not granted (not on iOS, see OQ-75). | OFF-14 |
| OQ-32 Stored tiles claimed | Whatever their age. | OFF-12 |
| OQ-34 Return from the background | Old at the latest 30 s after the return. | LOC-12 |
| OQ-35 Photon's time limit | 10 s and `Searching…`; the device check records how often requests reach it. | SRCH-10, SRCH-31 |
| OQ-36 Smart punctuation in DMS | `’` and `‘` accepted for minutes, `”` and `“` for seconds, on every platform. | SRCH-22, DOM-34, IOS-13 |
| OQ-37 Letters that are not accented forms | The rule as stated; `grosser` does not match `Großer Mythen`. Changed by D.10: `ß`, `æ` and `ø` fold to `ss`, `ae` and `o`, so `grosser` matches. | SRCH-18 |
| OQ-38 Search areas across 180° | Zoom 5. Changed by D.10: the example across 180° is dropped; the rule's floor of zoom 5 stays. | SRCH-28 |
| OQ-55 Other hosts | No requests to any other server than the three data servers and the website's own origin, apart from links the user opens. | NET-3, WEB-6 |
| OQ-56 Reference screen | 400 × 850 pt; a device within ±15 % of its area counts, with the visible-area budgets scaled by the area ratio. | PERF-1 |
| OQ-61 Responsiveness | Frame rate as the goal; no frame interval longer than 100 ms while panning or dragging the tape during a computation, as the pass/fail rule. | PERF-2, TIME-18, SHADE-16 |
| OQ-62 Timing checks | CI asserts pure computations of 20 ms or less and same-run ratios; device budgets are a manual checklist, median of 3 runs. | PERF-1 |
| OQ-63 Budgets never measured | Stay MUST; each is checked at least once per platform. Reversed by D.10: only budgets a user notices bind; the others are targets in Appendix C.4. | PERF-1, OFF-26, SRCH-31 |
| OQ-64 Data-volume budgets | SHOULD for the horizon and the overlay, MUST for the 4 tiles of an altitude. | PERF-18 |
| OQ-65 `Retry-After` | MUST for every request: after a 429, or a 503 with `Retry-After`, nothing more to that server until then (5 s without the header). A request needed meanwhile waits. | NET-11, ELEV-10, OFF-13 |
| OQ-66 Retry schedule for region tiles | 5 s doubling to 5 min for map and elevation tiles. | NET-10 |
| OQ-67 Browsing concurrency | The caps are maximums on every platform. | NET-5 |
| OQ-68 Storage full while browsing | The tile is used without being kept; nothing fails, no notice. | STORE-7, ELEV-9, OFF-1 |
| OQ-69 Release and distribution | Release signing, launcher icon, version 1.0.0 and the channel are decided before the first public release; until then the builds of CI are the deliverable. | AND-2, IOS-2 |
| OQ-70 Daily data-sync limit | The download continues as ordinary background work without the notification. | AND-7, 3.9 notes |
| OQ-73 Request identification on iOS | `Sunshine/<version> (iOS; <bundle identifier>)`, identifier `com.sunshine.app` where free. | NET-1, IOS-2, IOS-3 |
| OQ-75 Region downloads on iOS | Background transfers where allowed, else resumed in the foreground; progress only on the Offline page; no notification. | IOS-5, OFF-14, OFF-16 |
| OQ-76 Background computation on iOS and the web | Compute as far as the platform allows, keep the computed steps, resume on return. | SHADE-12, IOS-7, WEB-8 |
| OQ-77 Low storage on iOS | A tile cannot be written for lack of space, or less than 500 MiB are free. | IOS-6 |
| OQ-83 Web budgets | PERF-5 to PERF-12 on the web reference laptop, twice their time in the phone's browser; the browser cache counts as stored. | WEB-21, PERF-1 |
| OQ-84 Navigation and addresses | Pages have no addresses; browser back acts as the back arrow; a reload or a new tab starts at the map screen. | WEB-9 |
| OQ-86 Browser storage unavailable | The site keeps working without saving. | WEB-10, SET-17, 3.11 notes |
| OQ-87 Debug tile sources on the web | Line formats kept; undetectable cache answers count as `network`. | WEB-20, 3.12 notes |
| OQ-88 Provenance of the sun-period oracles | Confirmed on a device; recomputed on the pinned tiles with the specification's sun model before the test scenarios are written; ±5 min kept. | REF-60 to REF-62 |
| OQ-89 Heatmap value at Interlaken | Kept as derived from REF-60, ±40 min with `Normal`, ±60 min with `Fast`; unverified. | REF-66, HEAT-4 |
| OQ-90 Elevation tolerance by slope | ±1 m below 10°, ±2 m for 10–30°, ±3 m for 30–45°, ±10 m from 45°. The three villages' slopes are still to be measured. | B.5, REF-35 to REF-41 |
| OQ-91 Plausibility horizons | A smoke test, not a gate: ±1.0° where the reference is 3° or more, below that at most 1.0° under it. | B.9 |
| OQ-92 Sunless seasons | Viganella dates 3 weeks or more outside the season added; Rjukan kept as the high-latitude case. | REF-81, REF-82 |

### D.3 Decided by the interface overhaul

| Question | Decision | Where |
| --- | --- | --- |
| OQ-3 Units in visible texts | `pt` on every platform (`2 pt`, `Area 400×850 pt`). | DOM-31, SET-11, DEBUG-6 |
| OQ-7 Double-tap zoom | One zoom level in about the tapped point, animated; no animation under reduced motion. | MAP-1, MAP-8 |
| OQ-17 Sunshine all day | `Sunshine all day`. | PSUN-9 |
| OQ-20 Untinted parts after a pan | The overlay notice is shown while any part of the visible area lacks the overlay of the selected time, so that untinted map never reads as sun. | SHADE-11 |
| OQ-24 Legend after a date change | Kept: the legend follows the selected date. | HEAT-8 |
| OQ-25 Legend labels on long days | A label every 4 h where 2-hour labels would touch. | HEAT-8 |
| OQ-27 Repeated taps on `Download visible area` | The button is disabled after a tap until the page is opened again, with `Added to the list below.` | OFF-12, UI-30 |
| OQ-29 Region waiting for storage | `Incomplete (0 %) · waiting for storage`. | OFF-18 |
| OQ-33 Position dot colours | A red dot (#D42A20) with a white ring and a red accuracy circle; grey (#8A949E) when the fix is old. Red, so that the dot is never mistaken for the blue shade tint. | LOC-11, UI-34 |
| OQ-39 Map attribution prefix | `Map data: ` before the map attribution. | ABOUT-2, UI-50 |
| OQ-41 `Clear saved places` fails | `Saved places could not be cleared. Try again.` | SRCH-29 |
| OQ-42 Button state at page open | Disabled without the note until the regions' state is known. | OFF-25 |
| OQ-43 Interface colours | A new light palette built from sun and shade: Ink text on white surfaces, sun yellow for selection, a blue for shade, a deep blue for night. | UI-33, UI-34 |
| OQ-44 Coordinates on 360 pt screens | Resolved by the search pill, which has the row's full width and wraps after the comma. | MAP-9, UI-14 |
| OQ-45 Short windows | The panel never covers the crosshair; its content scrolls with the date and time row pinned; the sun line shortens before floating elements. | UI-14, UI-16, UI-17, UI-24 |
| OQ-46 Pages on wide windows | Content at most 600 pt wide, centred, on windows wider than 632 pt. | UI-26, IOS-1, WEB-19 |
| OQ-47 Touch targets | 48 pt everywhere, except links inside text (24 pt). | UI-45, SET-2 |
| OQ-48 Transient state across rotation | Proposal accepted. | UI-6, SET-12, OFF-24 |
| OQ-49 System bar icons | Always dark. | UI-32 |
| OQ-50 Large text sizes | Proposal accepted, adapted to the new layout. | UI-47 |
| OQ-51 Language of platform dialogs | Proposal accepted. | UI-48, AND-14 |
| OQ-52 How tests read drawn states | Proposal accepted, with the state badge's state added. | UI-54 |
| OQ-53 Hatching formula | SHADE-8's form, one pixel per pt. | SHADE-8, UI-35 |
| OQ-74 Location purpose text (iOS) | `Sunshine shows where you are on the map and can move the map there.` | IOS-4 |
| OQ-78 Icons | Material Symbols Rounded on every platform. | UI-37, IOS-14, ABOUT-3 |
| OQ-81 Attributions | On the map on every platform: shown at each launch until the first interaction or 5 s, then an (i) button. This follows the OpenStreetMap Foundation's attribution guidelines; the first design showed no attribution on the map. | UI-50, ABOUT-1, WEB-16 |
| OQ-82 Location notices on the website | Proposal accepted. | WEB-13 |
| OQ-85 Keyboard use on the website | Proposal accepted, with a visible 2 pt focus ring. | WEB-11, UI-38 |

### D.4 Decided by adopting the Weyerguet method

On 2026-12-05 the product owner asked for this spec to follow the method of the Weyerguet energy pipeline, a project of the product owner's that was generated the same way. The product owner decided the rows below on 2026-12-06.

| Topic | Decision | Where |
| --- | --- | --- |
| The method | This spec and the approved cases go in; one unattended generation per platform follows one round of questions; the scenarios are written from the spec alone before any code; the product owner reviews the scenarios, the cases and the trust-critical files; a generation report closes each run. | 0.3, 0.4, 9 |
| OpenSpec requirements | Written by the agent that writes the scenarios, not copied by a script. Each name starts with the rule's id, and a check fails when a rule has none. A script cannot copy the rules: 13 of the 409 rules have no MUST or SHALL, so OpenSpec's strict validation refuses them, and 263 are longer than 500 characters, the length above which OpenSpec 1.13.2 advises splitting a requirement. Where a requirement differs from the rule, the rule applies. | TEST-2, PROJ-2 |
| Appendix C | Stays informative, as before; the Weyerguet method's binding recommendations were rejected. | 0.1, Appendix C |
| Gaps | Recorded in the generation report, instead of a `SPEC-GAPS.md` next to each implementation. | PROJ-6, 9.5 |
| Reference values | Each becomes an approved case in `spec/cases/`, locked by CI. | TEST-4, TEST-5 |
| Platforms | One platform per generation, which does not read another platform's code. The website comes first and also tests the spec. | PROJ-7, 9.1 |
| First implementation | Not an input. It stays in git's history under the tag `v1-final`, and `main` holds only `spec/` before the first generation. A new repository and keeping `app/` and `core/` until the generated Android app passes were rejected. | 9.2 |
| Attribution | Commits and pull requests of a generation carry no attribution line and no link to a session. | 9.9 |

### D.5 Rule ids retired in draft 0.4

A retired id is never reused. Its content now stands in the successor.

| Retired id | Now in |
| --- | --- |
| ABOUT-3 | UI-37 (icons) and UI-36 (fonts) |
| AND-3 | NET-1 |
| AND-11 | SET-7 |
| DEBUG-8 | PERF-20 |
| ELEV-9 | OFF-1 |
| ELEV-10 | NET-9 |
| ELEV-12 | NET-1 |
| ELEV-13 | PERF-4 |
| HEAT-5 | SHADE-7 |
| HEAT-10 | SHADE-14 |
| HEAT-12 | MAP-13 |
| HEAT-13 | PERF-12, PERF-11 |
| HOR-11 | HOR-10 |
| IOS-3 | NET-1 |
| IOS-10 | SET-7 |
| IOS-14 | UI-37, ABOUT-3 |
| LOC-16 | PERF-2 |
| MAP-2 | DOM-5 |
| MAP-3 | NET-1 |
| MAP-7 | DOM-11 |
| MAP-15 | UI-12 |
| OFF-2 | STORE-2 |
| OFF-3 | STORE-2 |
| OFF-13 | NET-5 (pacing, browsing not delayed) and NET-11 (pause on 429/503 Retry-After) |
| OFF-26 | PERF-16 (with PERF-2 and PERF-4) |
| PERF-15 | NET-5, NET-6 |
| PROD-1 | UI-41 (bounds: DOM-25, DOM-26; DOM-27) |
| PROD-2 | OFF-23 (apps), SRCH-26 (saved places offline), WEB-3 and WEB-4 (website online only, browser cache, no offline guarantee) |
| PROD-3 | UI-39 (never blocked); SHADE-7 and HEAT-5 (whole visible area, no limit on cells) |
| PROD-4 | UI-40 |
| PROD-5 | NET-1, NET-2/WEB-5, NET-5, NET-7, NET-11 (5.1); WEB-22 |
| PSUN-1 | DOM-22 |
| PSUN-4 | DOM-23 |
| PSUN-12 | SHADE-4 |
| PSUN-13 | PERF-6 |
| SHADE-16 | PERF-2, PERF-7 to PERF-11, PERF-17 (5.3); platform notes in AND-8, AND-10, IOS-7, WEB-8, WEB-9, WEB-21, WEB-22, DOM-29 |
| SRCH-2 | UI-14, UI-17 |
| SRCH-7 | SRCH-5 |
| SRCH-9 | NET-1, NET-2 |
| SRCH-10 | SRCH-6 |
| SRCH-26 | SRCH-5 |
| SRCH-30 | SRCH-3 |
| SRCH-31 | PERF-14 |
| SUN-2 | DOM-21 |
| SUN-3 | DOM-23 |
| TIME-1 | DOM-15 |
| TIME-18 | PERF-2 |
| UI-5 | SRCH-27 |
| WEB-4 | STORE-6 |
| WEB-5 | NET-2 |
| WEB-12 | DOM-15 |
| WEB-15 | SET-7 |
| WEB-17 | DOM-5, DOM-7 |

### D.6 Contradictions resolved in draft 0.4

The consolidation found these contradictions in draft 0.3. On 2026-12-06 the product owner took the recommended resolution of each.

| Contradiction | Decision | Where |
| --- | --- | --- |
| Map credit with or without `Map data: ` | With the prefix everywhere | Appendix A, ABOUT-1 |
| DEBUG-7's example checked 200 cells, the rule 50 | The example checks 50 cells | DEBUG-7 |
| ABOUT-1's example: the card or the button is always visible | Except while the first-run hint holds the two lines | ABOUT-1 |
| Photon link with or without a trailing slash | `https://photon.komoot.io/` everywhere | SRCH-3 |
| Heatmap day: SHOULD (HEAT-13) or MUST (PERF-12) | SHOULD; the values are estimates | PERF-12 |
| Stored-tile horizon budget for the apps only (HOR-12) or also for the website (PERF-5, WEB-21) | Also for the website, with the browser's cache as stored | HOR-12 |
| Headline line breaks of PSUN-11 or of UI-18 | UI-18's rules | PSUN-11 |
| REF-26's tolerance: ±1e-9 m (ELEV-5) or ±0.01 m (Appendix B) | ±0.01 m, as Appendix B gives | ELEV-5 |
| Horizon computed again at every new location (HOR-10) or reused for the 4 most recent (PERF-6) | Reused for the 4 most recent (SHOULD) | HOR-10 |
| Values at every displayed frame (DOM-12) or intermediate inputs skipped (SUN-10) | Skipping allowed; a frame shows the latest computed values | DOM-12 |
| Centring on the position animated (LOC-13) or not a listed motion (UI-52) | No animation | LOC-13, UI-52 |
| Idle means no fresh position (LOC-2), but LOC-3 turns a ready button idle | LOC-3's table | LOC-2 |
| Empty search field while offline: notice (SRCH-6) or nothing (UI-42) | The notice; UI-42 holds only while online | UI-42 |
| Approved scenarios never changed (TEST-3) or updated for changed rules (9.9, PROJ-9) | Updated first, then approved again | TEST-3 |
| CI only on pull requests and `main` (PROJ-11) or a job started by hand (9.6) | Jobs started by hand too | PROJ-11 |

### D.7 The `Sun hours` heatmap removed in draft 0.5

On 2026-12-06 the product owner removed the `Sun hours` heatmap from the specification. Using the first implementation showed that the map of sun and shade is useful and the heatmap of sun hours is not. The overlay keeps one mode, `Sun & shade`, and its toggle has two segments, `Off` and `Sun & shade`. The greyscale base map, the `Sun hours` line of the information panel and the two `Sun hours` values of the shade resolution went with it. Sections 3.9 to 3.12 became 3.8 to 3.11. Earlier rows keep the ids and section numbers of their draft. Of the rows of D.1 to D.6, those about the heatmap no longer apply: OQ-24 to OQ-26, OQ-89, the `Sun hours` part of OQ-60 and D.6's PERF-12 row. In D.5, HEAT-12 and HEAT-13 moved into MAP-13 and PERF-12, which are now retired too, and HEAT-5 and HEAT-10 into SHADE-7 and SHADE-14, which lost their heatmap parts.

These ids are retired and not reused:

| Retired id | Was |
| --- | --- |
| HEAT-1 | The `Sun hours` mode |
| HEAT-2 | Heatmap cells |
| HEAT-3 | Sun hours of a cell |
| HEAT-4 | Accuracy of the sun hours |
| HEAT-6 | Colour scale |
| HEAT-7 | Unknown time in the heatmap |
| HEAT-8 | Heatmap legend |
| HEAT-9 | Heatmap updates |
| HEAT-11 | Sun hours in the information panel |
| MAP-13 | Map colours under the heatmap |
| PERF-12 | Sun hours budgets |
| WEB-18 | Greyscale base map on the website |
| REF-23 | Sun hours of a cell that is sun at every step |
| REF-24 | Heatmap scale |
| REF-66 | Sun hours of the centre cell at Interlaken |

### D.8 Preparing the first test generation, draft 0.6

On 2026-12-08 the product owner prepared a test generation of the website, whose purpose is to find the spec's remaining gaps. The decisions:

| Question | Decided |
| --- | --- |
| Scope of the test generation | The website, all steps of 9.3 |
| Base | Branched off the pull request that reduces the repository to the spec; `main` stays as it is |
| Cases | Written as TEST-4 says, by an agent that takes no part in a generation, and checked by a second agent; reviewed by the product owner in that pull request |
| Oracles of REF-60 to REF-62 | Recomputed on the reference data of PSUN-8, not on the pinned tiles that B.7 named |
| A fresh-context review of the spec first | No; the test generation reports the gaps |
| A test that asks for a tile outside its sets | Fails (B.11) |

Pinning the tiles of B.11 (1057 of them, all 200, on 2026-12-08) corrected B.11's union (1055), sizes and mean tile sizes, and showed that the zoom-12 data had not changed since September: the 16 pixels of REF-42 are equal and all 14 values of B.5 hold. The slopes of REF-35 to REF-37 were left unmeasured, since a steeper class would only widen a tolerance that already holds. The recomputation confirmed REF-60 and REF-62 to the displayed minute and moved REF-61's start from 11:47 to 11:46.

The oracle, the case writer and the case checker found 27 further issues; the product owner accepted every proposed fix, including full inputs for the synthetic terrain of B.6 written into the spec rather than only into the cases, and, for REF-65, a runner that may trace only the two grid azimuths of PSUN-3 for each cell. They touch B.2 (REF-15 to REF-18, REF-20, REF-21), B.4 and B.5 (REF-27, REF-42, the bracketed oracle values), B.6 (inputs; REF-43, REF-45, REF-53 and REF-56 test only where the sun reaches, as HOR-5 allows a profile to stop early elsewhere), B.7 (the view of REF-58, REF-59 and REF-64; REF-65), B.8 (zones and exactness), REF-57, DOM-3, the rounding of times (DOM-33), ELEV-3, ELEV-4, PSUN-8 (the exact sun model and sampling of the reference), SHADE-5 (its tiles, and its night rule limited to where H is 4810 m), TEST-4 (what a runner may replace; empty caches), B.11 (the box rule) and Appendix C (the headers Mapterhorn sends). No id was retired.

### D.9 After the first website generation, draft 0.7

On 2026-12-09 the first test generation of the website (web generation 1, pull request #38) finished and reported its gaps. An agent sorted the 109 findings into four classes: 14 change what a user sees, 68 concern the scenarios, the test harness or the generation process, 11 concern only the apps, and 16 are wording. The product owner decided:

| Question | Decided |
| --- | --- |
| The 14 gaps that change what a user sees | All fixed; the wording of some fixes was adjusted to fit the rules around them. Four of them were product choices: one wheel notch zooms by at most one level, about the pointer (WEB-11); withdrawn location access returns the button to idle and removes the dot (LOC-3); an offset with seconds is rounded to the minute, halves away from zero (DOM-18); a blur radius means what it means in CSS, on every platform (UI-12) |
| Process and test rules | All fixed: worktrees start from the generation branch (9.9, 9.10); STEPS.md defines the clock while a request limit holds a request, and a scenario may replace the horizon profile (TEST-6); CI timing tests run alone (PERF-1); PERF-10 is measured on simulated flat terrain; layout examples hold within stated tolerances (DOM-35); an agent cannot grant its own permissions and the tests use the browser build that the test tool pins (9.10) |
| Android against itself | AND-4 allows the boot-completed and wake-lock permissions that AND-7's resumed downloads need |
| Backups | The apps keep saved data out of the platforms' backups and device transfers (PRIV-3) |
| Wording | All six fixes |
| Permissions of generation agents | A draft allow-list in `.claude/settings.json` for the product owner to review; 9.2 and 9.10 allow it on `main` |
| How the second round runs (9.1 says "from the start", 9.8 keeps the approved scenarios) | Open; decided in D.10 |

Thirteen tests failed in web generation 1. In every one the scenario contradicted a clear rule, and the rule stays. Only UI-17's example invited the error: it assumed the first-run hint was dismissed, and it now gives both launches. Web generation 1 also had a bug in HOR-5's early stop where tiles are missing, and every case passed; the new reference value REF-83 in B.6, with its case, catches it. The examples of SUN-5 and PSUN-9 now use real places and dates, since the scenario author had to search for days that fit the synthetic ones. One finding, the meaning of the `was cancelled` step (G40), has no place in the spec and stays with STEPS.md.

### D.10 More agency for the generating agents, draft 0.8

On 2026-12-09, after web generation 1, two reviews looked back at the specification. The first collected details that a generating agent could decide better on its own: layout arithmetic, styling, internal algorithms, small budgets and the order of work. The second analysed how web generation 1 ran. Two of its findings shaped the process decisions below. Phase 1 and the writing and checking of the scenarios, about 1.3 of its 23 hours, found 66 of its 109 findings. The rule that every test pass five times in a row took about 10 hours. The product owner decided:

| Question | Decided |
| --- | --- |
| How much the specification prescribes | Two new principles: outcomes, not means (PROJ-13), and details left to the agent are its decisions, not gaps (PROJ-14). Section 0.1's test for what belongs in Appendix C applies to every section. |
| Layout of the screens | Section 4 states properties: the elements, their order and conditions, what gives way first, margins from the safe area and from each other, the crosshair kept clear, no text cut off (UI-10, UI-23). Draft 0.7's coordinates, breakpoints and arithmetic stay in C.7 as a reference layout; C.7 notes where it falls short of them. |
| Visual details | The agent's design within bounds. Pinned: the palette, the colours that carry meaning, contrast minimums, touch targets of at least 48 pt, and inline links of at least 24 pt (OQ-47). Drawn output in examples holds within ±0.5 pt and ±8 per channel unless a tolerance is stated (DOM-35). |
| Controls, pickers, dialogs and notices | They follow the platform's conventions. The specification fixes their texts, options and order, what confirming and dismissing do, and the accessibility minimums. |
| Internals of sections 2 and 3 | Each becomes the outcome it serves; draft 0.7's means are kept in Appendix C. |
| Ties | An exact tie on a continuous value may go either way unless a rule names the direction (DOM-33). No example depends on an unnamed tie. |
| Performance budgets | Only budgets a user notices bind. Internal and never-measured budgets are targets in C.4, which reverses OQ-63. PERF-8's ratio is dropped. A timing test in CI gives the same verdict in every run. |
| Section 9 | Binds only its invariants: phase 1, scenarios before code, the harness's self-tests, the done criteria, the product owner's control points and the safety rules of an unattended run. The step table and the advice on how to work moved to C.8. |
| Facts said twice | Each fact is said once. Rules that only pointed elsewhere are retired. The product owner's checklist moved to `spec/CHECKLIST.md`, the tables of B.9 and B.11 to `spec/testdata/SETS.md`, and where each oracle comes from into its case's `NOTES.md`. Appendix B's regression values and the sources not usable as oracles moved to Appendix C (C.2, C.4, C.5). |
| OQ-10 | Changed in part: confirming the clock dialog unchanged keeps the selected instant. A changed time that occurs twice still becomes its first occurrence (TIME-7). |
| How the second round runs (open in D.9) | A spec probe: phase 1, the scenarios and their checkers, the harness and its self-tests, the calculations with the cases, and step definitions against a stub, then stop and report (9.1, 9.3). Probes repeat until none finds a gap that changes what a user sees. Then a full first generation runs, and after an accepted generation only rebuilds (9.8). Changed by D.11: probes repeat until one finds no contradiction and no everyday gap. |
| Done criteria | A test must be shown stable in CI's configuration, no longer five times in a row; timing tests run in their own serial job. An intermittent failure gets at most two attempts at a fix and is then reported (9.6). Mutation testing runs late and in the background. |
| How agents work | Each agent reads section 0, the rules of its task and STEPS.md, runs its own scenarios and works in its own worktree and branch; the orchestrator merges. Phase 1 checks that the run can finish unattended (9.9, 9.10). |
| The base branch during a generation | Stays unchanged (9.2): in web generation 1 a change to it stopped the pull request's CI. |
| Further process rules (decided after the first check of draft 0.8) | CI runs at least on every pull request and on `main`; further triggers are the agent's, within the CI minutes of the run's budget (PROJ-11). The scenarios that run are exactly those in `openspec/specs/`, whatever makes them runnable (TEST-1). The case format is said once, in `spec/cases/README.md` (TEST-4). The agent chooses its own folders and files: where the checks and the progress record live, and the documents beyond the three that rules name (0.5, PROJ-12, 9.9). OpenSpec tasks no longer cite requirement ids (PROJ-9). The list of manual checks is checked against the specs (TEST-8). The agent names in phase 1 the permissions and tools its run needs (9.9, 9.10). The report has a core; the rest is the agent's (9.5). |
| Edge cases reconsidered | The date dialog offers at least the dates from 2000 to 2100 (OQ-9, TIME-5). The 180° meridian lies outside the product's area: SRCH-28 drops its example across it (OQ-38), and OFF-7 keeps its refusal but leaves the crossing test to the agent. `ß`, `æ` and `ø` are folded in name matching (OQ-37, SRCH-18). |
| Kept on purpose | UI-28's `Cancel` button; OFF-25 unchanged (OQ-42). |

These ids are retired and not reused:

| Retired id | Was | Now in |
| --- | --- | --- |
| PSUN-3 | Horizon between grid azimuths | DOM-25 |
| HOR-12 | Horizon performance | PERF-5, WEB-21, DOM-10 |
| PSUN-11 | Headline layout | UI-18 |
| SET-10 | Shade resolution | SHADE-15 and the table of SET-5 |
| SET-14 | Clear browsed tiles | OFF-24, OFF-25 |
| SET-16 | Clear saved places | SRCH-29 |
| DOM-27 | Where states are decided and shown | DOM-26 |
| PERF-13 | Time-tape strip budget | PERF-8; targets in C.4 |
| PERF-16 | Offline page and storage budgets | OFF-19, OFF-22, STORE-2; targets in C.4 |
| PERF-17 | Settings budgets | SET-17, SET-9, SHADE-8; targets in C.4 |
| PERF-20 | Debug instrumentation budget | DEBUG-3, DEBUG-7; target in C.4 |
| DATA-2 | Elevation sources | The note under Appendix A's table |
| DATA-3 | Use of the servers | NET-3, NET-4 and 5.1 |

### D.11 The first spec probe, draft 0.9

On 2026-12-09 the first spec probe of the website (web probe 1) ran on draft 0.8 and stopped after its step definitions against a stub (9.3). It took 2 h 11 min after the go and cost $166. It reported 32 gaps that change what a user sees, 22 gaps that do not, 32 findings that are not gaps and 14 defects of the process or the test vocabulary. Its eight checkers fixed 85 scenario defects.

All but one of the 32 gaps that change what a user sees cite wording that was already in draft 0.7; two of them (G-20, G-21) were answered in draft 0.7 by text that draft 0.8 removed. Two of the 32 were more than gaps: G-5 is a contradiction between rules, and G-4 had conflicting readings. The probe could not read CI, so it reported as passing some self-tests that failed on CI now and then. A `.gitignore` line hid a test fixture that existed only on one agent's disk. The product owner decided:

| Question | Decided |
| --- | --- |
| G-1 Enlarged tiles of a lower zoom | Allowed in place of a map tile while it loads; once it has failed, or is neither stored nor loadable, its area is blank (MAP-11, DOM-7, UI-40) |
| G-2 Retrying a failed map tile | By itself while the tile is still needed, after a back-off of at least 1 s that grows and never shrinks, within NET-5 and WEB-22; also when the map moves or the network returns (NET-10) |
| G-3 The strip's progress | The share of the day's steps ready to be shown; the step of the selected time and the night steps count (TIME-17, SHADE-12, DEBUG-6) |
| G-4 The dot without a tap on the website | As in the apps: after a grant from an earlier visit that the browser reports, position updates start when the map is shown; where the browser cannot tell, at the first tap (WEB-13) |
| G-5 The start move and a tap that only starts waiting | MAP-5's move wins: the first fresh position moves the map once, and the waiting button shows ready (MAP-5, LOC-14) |
| G-6 to G-16, G-20, G-21, G-26 to G-32 | The probe's readings became spec text in the rules concerned. Open parts decided: the map's centre stays within the latitude limit, a stored view beyond it moves within it, and the view's edges may pass it (G-9, G-32, DOM-2); a rotation neither repeats nor prevents the start move (G-10, MAP-5); after a failed write, iOS counts the storage as low until 500 MiB are free (G-16, IOS-6). G-7's reading was narrowed: the tiles missing when the network returns are requested again within 5 s, not loaded, unless a request limit or a server's pause holds them back (MAP-12) |
| G-17 to G-19, G-22 to G-25 | Left to the agent: how screen readers word and group what they read beyond UI-46's texts follows the platform's conventions, without spec text; the forms that SRCH-22 lists must be recognised as coordinates, other spellings may be (SRCH-22, SRCH-23) |
| G-33 to G-54 | Changed only where the spec was wrong: MAP-10's example cited the wrong reference value, NET-4's example ignored map tiles, UI-49 could be read to give the website's location notice no id, and REF-76 left the second coordinate of four points implicit. The rest is the agent's |
| P-1 and P-2, test exposures | UI-54 exposes the symbol of each fixed icon and whether the location button's icon pulses, is steady or dimmed; UI-49 adds ids for the coordinates text, the legend's swatches and the website's date and time fields |
| P-7 and P-8, simulated time and terrain | A scenario's terrain reaches the app as elevation tiles; the simulated clock drives every wait, age, window and timeout, while the durations of the app's own work are real (TEST-6) |
| P-10, Appendix A without an id | Its sentence on the fixed sources is now DATA-4 |
| P-3 to P-6, P-9, P-11 to P-14 | They concern `openspec/STEPS.md`, which a generation writes: no change of the spec |
| When probes stop | When a probe finds no contradiction and no everyday gap, one that a user in the product's area meets in normal use (9.1, PROJ-6) |
| Silence and rare gaps | The agent decides them itself, within the spec and in the spirit of the app, and records the decision; only contradictions and everyday gaps go to the product owner (PROJ-6). Such a decision is a detail left to the agent: tests check it only through the rule's bounds (PROJ-14), until the product owner puts it into the spec |
| The report | Its core lists the agent's decisions that a user could notice, with a reason, each contradiction and everyday gap, what CI showed, and the time and usage of each step (9.5) |
| Consistency across platforms | Decisions that a user could notice, recorded by an earlier generation, bind the other platforms unless the spec says otherwise; a generation may read another platform's documents, not its code (PROJ-7, 9.2) |
| CI and clean checkouts | Phase 1 checks that the agent can read CI's results (9.9, 9.10); every agent runs its checks on a fresh checkout of its branch before it delivers (9.9); the harness's self-tests are shown stable like every other test (9.6) |
| Lessons | OpenSpec's limit of 500 characters per requirement, the probe's time per step and the value of the checkers went to C.8 |

One id is new: DATA-4. No id was retired.

### D.12 The second spec probe, draft 0.10

On 2026-12-09 the second spec probe of the website (web probe 2) ran on draft 0.9. It took about 4 h 50 min after the go and cost $125. About 1 h went to the spec work. About 3 h went to runs of the whole suite against the stub of 9.3, 85 min locally and 1 h 36 min in CI, in which 922 of 1238 scenarios failed, as they must against a stub. The probe wrote 440 requirements and 1594 scenarios, and its checkers found 105 defects, about 55 of them in scenarios that a correct app would fail.

The probe marked 7 of its findings as contradictions and 14 as gaps. An agent with a fresh context checked all 46 findings of its report against the spec: 1 contradiction held, and no everyday gap. WEB-22 said that the slowed notice shows once a request has been held back for more than 2 s, while its example shows it at exactly 2 s; no user can see the difference, but a test with a simulated clock can. 28 items were rare gaps or silences, which the agent decides (PROJ-6), and 17 were no defect of the spec: the spec already answered them, or they concerned the harness or the agent's own files.

The probe's numbers showed a flaw that it did not report as one. At 46.7° N a horizon (HOR-4) needs about 160 Mapterhorn tiles, more than the 150 that WEB-22 allowed in 10 s. Every launch would have shown the slowed notice, with the horizon about 10 s late, and at Longyearbyen about 100 s late. Mapterhorn publishes no usage policy. The product owner decided:

| Question | Decided |
| --- | --- |
| Mapterhorn's limit and the horizon | 400 requests in any 10 s; the limit of 2000 in any 60 min stays (WEB-22) |
| The slowed notice at 2 s | Shown once a request has been held back for 2 s or longer (WEB-22, MAP-12) |
| An upper bound on NET-10's back-off | None: the agent chooses it within the rule's bounds (NET-10) |
| A third probe | None. Draft 0.10 goes to `main`, and the website's full first generation follows; the product owner may end the probes when what a probe found needs no further probe (9.1) |
| Permissions | The session may use every tool without asking: `.claude/settings.json` grants them all, and phase 1 no longer lists permissions (9.9, 9.10) |
| How a probe runs | It runs each step definition once against the stub, locally, and no whole suite (9.3) |
| The report | Each contradiction and everyday gap says who meets it and how often; defects of the harness and of the agent's own files go elsewhere in the report (9.5) |
| Jobs started by hand | GitHub starts one only from a workflow on the default branch, which a first generation's `main` lacks; 9.6 no longer names such a job, and PROJ-11 names pushes to the agent's branches as a further trigger (PROJ-11, 9.6) |
| Wording | DOM-19's aside names the day lengths it covers. The cases REF-77 and REF-83 name DOM-34 and DOM-25 among their rules |
| Lessons | The probe's time and cost, the checkers' yield, the probe's overcount of contradictions and gaps, and that Web Workers do not see the simulated clock went to C.8 |

No id is new, and none was retired.
