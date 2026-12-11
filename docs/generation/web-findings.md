# Web generation 2: findings log (PROJ-6)

Every finding is marked C (contradiction), G (everyday gap) or D (detail the agent decided, or a
rare gap). Findings are checked by an agent with a fresh context before the report (C.8).

## Scenario writers (step 2b)

### my-location (LOC)
- D LOC-5/8/9/10 platform scope: WEB-13 and IOS-4 change parts; approximate notice `@android @ios`; opening location settings from `Location is switched off.` is Android only; no iOS scenario for the refusal that asks again (IOS-4).
- D LOC-8: the notice's action is part of the notice element (`<text> Settings` on the apps, text alone on the web).
- D LOC-8/LOC-3: notices may cover the buttons in the compact layout (UI-22); scenarios that tap while a notice is up use a 1180 × 820 pt window or dismiss the notice.
- D LOC-3: after "ask", the button is idle while the dialog is open.
- D LOC-3 vs LOC-2: after a tap that found location off, a fresh position can still be known; the table of LOC-3 decides.
- D LOC-10/LOC-2: after a tap that found location off, the dot stays fresh until F (LOC-12).
- D LOC-12/LOC-11: on return from a page the apps show the last known position, old.
- D LOC-11/13/7 web: positions without a tap when access is already granted assume the browser reports the grant (WEB-13).
- D LOC-5/LOC-9: a dialog answered with approximate access shows the approximate notice.
- D LOC-5: no path found to the "centring when ready" branch; no scenario pins it.

### domain-sun-and-formats (DOM-20 to DOM-35)
- C DOM-31 vs SET-5/SET-15: DOM-31 gives durations in ms, s, min, h only; `Reuse searches for` options are `1 hour`, `1 day`, `7 days`, `30 days`, `365 days`. Reading: texts in backticks are shown as written; DOM-31 applies where the spec gives no text. No scenario pins it.
- D DOM-23 example: no instant given at which the upper edge is −0.5°; 08:11 on 2025-12-21 used, bounded by REF-4/REF-6/REF-7 values.
- D DOM-29: on the web the browser reports online without internet; split into an apps requirement and a `Web:` requirement.
- D DOM-30: split into "In the apps" and `Web:` requirements.
- D DOM-32: coordinate texts after a launch use ±0.0001 (MAP-5); "never -0" tested through `Altitude 0 m`.
- D DOM-33: only "down" and the wall-clock rule are tested here; exact ties for half-up/half-away are left to the sections that use them.
- D DOM-25: "between grid azimuths the larger bound counts" is not pinned at an exact grid azimuth.
- D DEBUG-3/6: before any day exists, `Cache` value unspecified; scenario accepts any text.

### place-search (SRCH)
- D SRCH-1: UI-37 fixes no symbol for the search icon; only presence and placement are tested.
- D SRCH-15: distances under 1 km depend on the crosshair to the metre; the camera is assumed to start exactly at the stored last view (MAP-5 allows ±0.0001°).
- D SRCH-24: the examples' ±0.000001° is checked only through REF-74/75 (±0.00002°) and the map centre (±0.0001°); the 2 600 000 / 1 200 000 example has no case (candidate for spec/extra-cases).
- D SRCH-28: fit arithmetic of the writer (z_fit 8.143 for a 402 pt window; 0.01° area keeps zoom 16; 40° area gives zoom 5).
- D SRCH-8: a crosshair that rounds to zero is sent as `0.0`.
- D SRCH-3: the attribution line ends the list only while it shows an entry.
- D SRCH-22: "searched as a name" tested only with out-of-range values.
- D SRCH-16/SRCH-20: entries without a name never merge; open whether dropped results or late answers are saved (no scenario depends on it).
- Not covered: "regions MUST be kept" of SRCH-29 (needs a full region download).

### settings, about, debug-info (SET, ABOUT, DEBUG)
- D SET-5: table split by section; apps-only Storage rows in an `@android @ios` requirement.
- D SET-2: apps-only parts (`Offline maps` entry, scroll position after the Offline page) in an `@android @ios` requirement; "across a rotation" read as rotating on the Custom resolution page.
- D SET-6: region names covered by OFF-17; SET-6 checks the search pill in the three formats and decimals outside the LV95 area.
- D SET-12: the recreation part is apps-only (UI-7).
- D DEBUG-1/DEBUG-7: "the check does not run while off" observed by zoom-14 elevation requests.
- D DEBUG-3: whether `Cache` and `Memory` show `–` before the first computation is left open.
- D DEBUG-7: the 49-of-50 example cannot be produced on purpose; the format is pinned by `(100 %)` and `Agreement 0 of 0 cells (0 %)`.
- D ABOUT-1: unspecified whether the card shows expanded when `Sun & shade` hides the first-run hint before any gesture within 5 s; no scenario depends on it.
- D ABOUT-4: scenarios check what the app states (licence line, link, credits).

### product, domain-space-and-time, data-sources (PROD-6, DOM-1 to DOM-19, DATA)
- D DOM-2/DOM-8 (ELEV-5): within half a pixel of the latitude limit, interpolation needs a row north of the world's first row; unspecified, rare, untested.
- D DOM-18: the −0:44:30 example names no zone; Africa/Monrovia on 1972-01-06 used. Other DOM-18 scenarios rely on 2025 transitions of London and St. John's.
- D DOM-17: "a 00:00 that the zone skips" has no example; America/Santiago 2025-09-07 used (23 h day, 276 steps).
- D DOM-12: "at rest at the latest 300 ms after its last move" with HOR-10 read as: the horizon's first zoom-14 request within 0.3 s after a drag ends.
- D DOM-7: scenarios forbid only finer tile zooms, never coarser stand-ins.
- D DATA-1: each attribution line carries the link Appendix A or ABOUT-2 gives it; only Mapterhorn's link is pinned.
- D DOM-1: the LV95 bounds are proven by case ref-76 only; screen scenarios avoid exact bounds (MAP-5 ±0.0001°).

### elevation, terrain-horizon, sunshine-at-a-point (ELEV, HOR, PSUN)
- D PSUN-9: no UI scenario expects exactly `Sunshine 10:09–14:51, 15:11–15:52` on pinned tiles (PSUN-8 allows an extra sliver under 5 min); values pinned by case ref-60, the format by synthetic scenarios.
- D HOR-10/PSUN-10: no time limit for recomputing when the network returns; scenarios allow 5 s (as ELEV-11, MAP-12).
- D ELEV-8: requests of the previous location must not hold the NET-5 slots the new altitude needs.
- D ELEV-11 with NET-9/NET-10: open whether the horizon may request again a tile the altitude just failed; at most 2 requests allowed.
- D ELEV-7 with DOM-33: exact rounding ties avoided (float noise of bilinear sums).
- D HOR-5: "exact wherever it can decide" read as within ±0.05°.
- D ELEV-6: "kept for later use" read as no new request for a loaded tile seconds later.
- Coverage: no case covers ELEV-4's bilinear fallback or PSUN-6's omission of periods under 1 min (candidates for spec/extra-cases). Two scenarios have tight margins from spec tolerances (19.82° horizon vs REF-1; Pacific/Auckland day cut).

### Architecture (docs/web-architecture.md, section 11)
- G MAP-12/WEB-22: "its own request limits" could include NET-5's in-progress limit; then a slow server alone would show the slowed notice during most cold overlays. Reading: only WEB-22's start windows count. (To be checked before the report.)
- D TIME-7/UI-38/WEB-11: `<input type="time">` shows 12-hour in en-US; the clock dialog is a native `<dialog>` with a 24-hour `HH:MM` field.
- D UI-36: ′ and ″ drawn by the browser's fallback font.
- D ELEV-2: decoded heights stored exactly (C.2's 0.25 m would be inexact at zoom 14).
- D WEB-7: WASM decoding (canvas readback may be noised by fingerprinting protection).
- D STORE-6/DOM-10: tile bytes in memory count as "held".
- D MAP-8: a single tap centres after 250 ms of S without a second tap.
- D DOM-12: after a wheel zoom the camera rests 150 ms after the last wheel event.
- D WEB-11/UI-52: one wheel notch = 1 zoom level; keyboard pans and zooms are instant.
- D NET-3/PRIV-1: a Content-Security-Policy meta tag limits connections to the three servers.
- D LOC-12: F = 30 s on S.
- D PERF-4: sub-millisecond works timed in batches of 1000.

### map, time-selection, sun-position (MAP, TIME, SUN)
- C TIME-8 vs TIME-10/TIME-11: TIME-8 says the selected time is the time under the needle; TIME-10 (nearest step during a drag) and TIME-11 (after the last step, shown at the last step) let them differ. Reading: the specific rules apply. Pinned by "A time after the day's last step is shown at the last step's place" and "During a drag the selected time is the step nearest to the needle".
- D TIME-6/TIME-7: "while `Sun & shade` is shown" read as selected, at any zoom (TIME-13).
- D TIME-6: `Now` under Sun & shade truncates to the minute, then rounds (12:07:31 → `12:00` with 15-min steps).
- D SUN-6/SUN-9: the −3.5° threshold read at the crosshair's upper edge; scenarios stay far from −3.5°.
- D MAP-14 with ABOUT-1: Sun & shade within 5 s of a first launch before any gesture: the 5 s count from the launch; not pinned.
- D TIME-17: whether night steps count as ready while tiles load is not pinned.

### offline-regions (OFF, apps only)
- D OFF-8 to OFF-10: expected counts derived by the writer from DOM-13's example and the rules (400 × 850 pt: `10.5 × 22.3 km, 7406 map tiles and 413 elevation tiles`, matching C.4); `<t>` checked as `25.5 (±2 %)`.
- D OFF-8: one decimal cannot meet ±1 % for areas under about 5 km; ±1 % read as applying before rounding.
- D OFF-14: a region waiting for the network is not downloading (no notification).
- D OFF-20: the browsed-limit trim happens at the deletion, shown within OFF-22's 10 s.
- D OFF-16 (iOS): whether an app already in the foreground resumes at once is not stated; scenarios go to the background and back.
- D OFF-24: going back to the map screen leaves the Settings page; sub-pages not pinned.
- D OFF-18: which line shows when offline and low on storage at once is not stated (rare).
- D OFF-5: the order of the two storage lines is not stated.

### android, ios, web (AND, IOS, WEB)
- G AND-9/UI-2: the Search page opens with the keyboard shown (SRCH-4); Android's back by default only hides the keyboard. Every Android user leaving a search with back meets it. Reading: back does what the back arrow does (one back leaves the page). Pinned by "Back on the Search page returns to the map screen with the keyboard open".
- D AND-4: permissions mapped to Android names (INTERNET, ACCESS_NETWORK_STATE, ACCESS_FINE/COARSE_LOCATION, POST_NOTIFICATIONS, FOREGROUND_SERVICE, FOREGROUND_SERVICE_DATA_SYNC, RECEIVE_BOOT_COMPLETED, WAKE_LOCK).
- D AND-5/UI-6: the grey dot after a rotation is a drawing allowance; not pinned.
- D AND-7/IOS-5: no minimum download rate; scenarios check ≥ 1 elevation request within 2 min and completion within 10 min of a zoom-17 region.
- D AND-8/IOS-7/WEB-8: background day observed with a night time and delayed zoom 10–11 tiles.
- D AND-13/WEB-19: text size checked on `#about-version` (≥ 24 pt at 200 % on Android, ≥ 32 pt on the web).
- D IOS-2: scenarios use `<bundle identifier>`.
- D IOS-12: Dynamic Type checked through the date/time row.
- D WEB-11: one wheel notch checked as zoom 12.505 (±0.495); Up/Down arrow positions (46.7113°, 46.6613°) are the writer's own Web Mercator arithmetic.
- D WEB-22: example 1 adapted (a 4000 × 3000 window hits the 150 limit at launch); example 2 pinned as sent 1.05 s (±0.05 s) after `eig`.
- D WEB-2: HTTPS from a static host is a manual check.

### sun-and-shade-overlay (SHADE)
- D SHADE-6/TIME-15: "the panel" means the point results (badge, headline); the strip follows TIME-15.
- D SHADE-11: a shown overlay is replaced only as a whole when the selected time's overlay of the whole visible area is ready.
- D SHADE-12/SHADE-5: night steps are ready once their sample-point ground tiles are loaded.
- D SHADE-13/NET-10: a date change or re-selecting a kept day is no new need for failed tiles.
- D SHADE-11/SHADE-13: no time bound for recomputing when the network returns; scenarios allow 5 s.
- D scenario design: missing/held tiles placed at REF-30's four-tile corner; expected values from REF-1/5/9 with margins of several degrees.

### visual-style, common-states, accessibility-and-language, test-ids (UI-32 to UI-54)
- D UI-30/UI-38/UI-53: `Delete` colour is Here wherever the app sets it; a native iOS alert keeps the system red. Not checked.
- D UI-36: Atkinson and the 16 pt floor apply to the app's own dialogs; native dialogs keep the platform's font.
- D UI-46: the results-count announcement has no text or id in the spec; wording is the agent's, untested.
- D UI-46: `Search places` description on the icon; sliders: accessible name = label, value = shown value.
- D UI-53: Paper on Shade computes to 6.098:1 (spec: 6.10); checks use ≥ 6:1 and ≥ 6.4:1.
- D UI-54/UI-16: sun line length checked as 120.6 pt (±20.1 pt) = 25–35 % of a 402 pt side.
- Not tested: UI-40 "`Clear browsed tiles` disabled until the regions' state is known" (too brief to observe).

### network-etiquette, storage, performance, privacy (NET, STORE, PERF, PRIV)
- D NET-2: no platform mark but only about the website; scoped `@web` with a `Web:` text.
- D STORE-3: the website shows no sizes (WEB-3); scoped to the apps.
- D NET-10: no upper bound on the first automatic map-tile retry; read as within 300 s.
- D NET-6: the 10 s timeouts have no tolerance; checked at 9.9 s and 10.1 s.
- D NET-5: "any 1-second window" read as half-open.
- D NET-11 with SRCH-6: the notice while a search waits for a server's pause is not stated; only timing and the final `No places found` are checked.
- D NET-9: "stored map tile used whatever its age" has no scenario (step 37 defines no tile content).
- D STORE-7: whether full storage counts as low on Android is not said; not tested.
- D PRIV-3: backups are manual checks.
- D NET-4: example done with a tap to centre at zoom 17.

### screens-and-navigation, map-screen-layout, pages (UI-1 to UI-31, UI-50, UI-51)
- C ABOUT-1 example vs UI-14/UI-50: the example says the card or the attribution button is always visible, but UI-14 lets the top card be not shown for lack of room and UI-50 shows the button only while the card is collapsed; in a very low compact window neither is visible during the first 5 s. Rare. Reading: UI-14 and UI-50 as written. Pinned: "An attribution card hidden for lack of room still collapses after its 5 s".
- D UI-2: on a new map screen with nothing behind it (iOS, a new browser tab) the app stays on the map screen.
- D UI-9: the website's "mid-range phone" is the Android reference phone's browser.
- D MAP-14/ABOUT-1/UI-50: the 5 s count from the launch; not pinned.
- D UI-14/UI-23: compact windows lower than about 340 pt may not fit every element 8 pt apart; only row 1, row 2 and the offline notice are asserted.
- D UI-23/UI-24: 360 × 800 with insets only on the website; the apps use 440 × 956; iOS line fit by manual checks.
- D UI-6: "offset" is the scroll offset in pt.
- D UI-18: "The collapsed panel fits the default window" also runs on Android.
- D UI-16: 25–35 % length written as a tolerance range; azimuths from REF-1 and REF-5.

### Rule check (orchestrator)
- C NET-2 vs 0.2: NET-2 "Website identification" concerns the website only ("the website MUST …") but carries no `Web:` mark, so by 0.2 its scope would be all three platforms, and the apps have nothing to satisfy. Reading: scope is the website; `tools/lib/specs.mjs` names it in `SCOPE_BY_CONTENT` until the spec adds the mark.
- D STORE-6: a rule whose whole text is a `Web:` sentence has the website's scope (0.2); the rule check reads it so.

## Scenario checkers (step 2c)

### domain (checker)
- 16 defects fixed: 13 where a correct app would fail (DOM-1 ×4, DOM-2, DOM-4, DOM-5, DOM-11 ×3, DOM-26, DOM-28, DOM-34), 3 where a wrong app would pass (DOM-9, DOM-23, DATA-4).
- Writer's C DOM-31 vs SET-5/SET-15 kept as C (section 2's opening calls such a difference a contradiction); reading: texts in backticks shown as written.
- Agrees with D SUN-6/SUN-9 (no computed area while `Off`: crosshair's upper edge used).
- Cross-cutting: MAP-5 lets a launch restore the camera within ±0.0001°, but injected horizons (STEPS 4.3) apply within 0.00001° and several files check exact coordinate texts after a launch. Sent to the completion agent (STEPS) and to the checkers of map, settings, storage, offline-regions.

### map, time-selection, sun-position, my-location (checker)
- Defects fixed: map 29 (26 a correct app would fail, 2 a wrong app would pass, 1 coverage); my-location 17 (3 correct-app-fails, 6 coverage, 8 tags); time-selection and sun-position none.
- Main fixes: stacked tolerances after launch + gesture (±0.0002°/±0.0003°, ±0.02 zoom); coordinate texts after a launch with MAP-5's tolerance; MAP-10 edge cases moved to the coordinates entry title; MAP-11 substitute imagery made discriminating; location notices split by platform with `iOS:`/`Web:` requirements.
- Writer's C TIME-8 vs TIME-10/TIME-11 reclassified D: TIME-10 and TIME-11 say exactly what holds; nothing is left open.
- Architect's G MAP-12/WEB-22 reclassified D: WEB-22's limits apply "on top of NET-5" and its bullet speaks of its own limits; only WEB-22's start windows count.
- New D: MAP-5/MAP-10 format edge cases pinned via SRCH-25; LOC-5's re-ask branch cannot happen on iOS (IOS-4); LOC-6/SET-8 `My location` after launch does not move the map; MAP-11 stored map tile assumed white.

### visual-style, common-states, accessibility-and-language, test-ids, offline-regions (checker)
- Defects fixed: 41 where a correct app would fail (most from MAP-5's restore tolerance on texts and centres; progress percentages under stand-in tiles; the 48 pt check on `#about-version`), 2 where a wrong app would pass (OFF-17 centre vs middle), 1 coverage (UI-53 `Delete` contrast on Android).
- No writer C/G findings in these files; D entries accepted.
- New D: UI-45/ABOUT-2 only the 4 About lines that react to a tap are tap targets; UI-46/SUN-7 the toggle's name contains its visible label; UI-47 search field wrapping not pinned; STORE-2/OFF-20 downloaded tiles have no defined last use; ELEV-7 whether the altitude is computed while details are collapsed is not stated; OFF-16 (Android) no time bound to resume (1 or 10 min allowed); MAP-5 vs OFF-17 centre and middle differ by less than the restore tolerance in iOS simulator windows.

### screens-and-navigation, map-screen-layout, pages (checker)
- 23 defects fixed: 7 a correct app would fail (exact wraps at 200 % text, the order of storage lines, `Delete` colour on iOS, a "no scroll" check), 4 a wrong app would pass (attribution lines now exact; UI-3 `Start at`), coverage, texts, tags.
- Writer's C ABOUT-1 example vs UI-14/UI-50 kept as C.
- G AND-9/UI-2 (Android back on the Search page) reclassified D: UI-2 says back and the back arrow do the same on every page.
- New D: UI-50/MAP-14/ABOUT-1 card after `Sun & shade` hides an undismissed hint before any gesture (not pinned); UI-14/UI-18/UI-47 text breaks depend on chosen type sizes (only whole, uncut text checked); UI-30/OFF-22 order of storage lines not stated.
- Residual risks: crosshair centre pixel at device pixel ratio 1; UI-17 short-right-column and UI-4 distance scenarios discriminate weakly.

### elevation, terrain-horizon, sunshine-at-a-point, sun-and-shade-overlay (checker)
- 6 defects fixed: 3 a correct app would fail (PSUN-7 unknown row now 309.75°–310.25° for DOM-20's ±0.2°; SHADE-11 reselected time 08:20; SHADE-6 hatch square moved clear of crosshair and sun line), 3 a wrong app would pass (new SHADE-12 stop scenario; new ELEV-4 coarser-tile scenario; ELEV-8 at most 9 zoom-12 tiles at launch).
- No writer C/G in these files; the two "tight" margins verified safe.
- D MAP-5/STEPS 4.3: several terrain scenarios presume the crosshair lands exactly on the stored position (ELEV-6 at 0.02 px from a tile border, B.6's 5 m ground disc); kept on the reading that an app restores the stored view exactly (the web implementation stores and restores the exact camera). Injected horizons: STEPS widened (completion agent).
- D SHADE-11: whether a partly computed overlay of the selected time may be shown is not stated; scenarios no longer depend on it.
- Untested: PSUN-6 omission of periods under 1 min (needs an extra case); SHADE-14 continuity across the seam of reused and new cells.

### place-search, settings, about, debug-info (checker)
- 36 defects fixed: 29 a correct app would fail (DEBUG-7 held zoom-14 tiles filled NET-5's slots; SET-13 limit with too-small tiles; MAP-5 tolerances; SRCH-20 WEB-22 spacing; DEBUG-2 long boxes cut off), 4 a wrong app would pass, 2 coverage (SRCH-28 zoom below fit; SRCH-29 regions kept), 1 requirement text.
- Writer's C DOM-31 vs SET-5/SET-15: this checker reclassifies D (only one reading, nothing a user meets); the domain checker kept C. To settle in the final findings check.
- Writer's C ABOUT-1 example vs UI-14/UI-50: kept as C.
- New D: SRCH-15/MAP-5 the sub-kilometre distance scenario relies on exact start placement; SRCH-20/SRCH-11/SRCH-19 every returned result is saved, including results left out, which could become a saved match; SHADE-4 vs SHADE-6 (DEBUG-7) with only the z_v tiles unavailable, 99 % agreement cannot hold (artificial).
- Coverage gaps: DEBUG-7's 49-of-50 example needs a seam fixing the checked cells; SRCH-15 tens of metres would suit a case kind for distance texts.

### network-etiquette, storage, performance, privacy, android, ios, web (checker)
- 30 defects fixed: 22 a correct app would fail (WEB-7 altitudes near rounding ties replaced by a 500.75 m plain and REF-28; MAP-5 tolerances; resumption bounds), 4 a wrong app would pass (AND-8 background day; STORE-1 tiles kept in a cache directory), 2 coverage (STORE-3 on the web: debug `Memory <m> MiB`; WEB-22 example 1 exactly, 3584 × 2410 pt window).
- Writer/architect findings reclassified: C NET-2 vs 0.2 → D (an unmarked rule whose every sentence says "the website MUST" applies to the website by its own words); G AND-9/UI-2 → D; G MAP-12/WEB-22 → D.
- New D: DEBUG-5/WEB-20 `Tiles` lines have no fixed format beyond their labels; MAP-1's example assumes an exact start (MAP-5 ±0.0001°); WEB-22/SRCH-6 `Searching…` while a request waits is not observable for every allowed pause; WEB-22 example 1 implies half-open windows; OFF-16/AND-7/IOS-6 no time bound for resuming; DOM-7/NET-3 map tile zooms 0–5 forbidden at map zoom 5.
- Untested (step gaps): IOS-6's second rule (write fails while ≥ 500 MiB free); NET-7 "then without `If-Modified-Since`"; NET-9 stored map tile of any age.

## STEPS.md 1.1 (completion agent)
- 49 steps added (202–250), 79 scenarios added; clarifications: placeholder as visible text, inline links joined as drawn, URL-standard address comparison, steps 61/218/219 arm the next write, scroll only when needed, `an adjustable control` = ARIA `slider` on the web, step 103 bounds, sub-pt drags, stated horizons within 0.00015°, step 37's stored tile content, step 130's UI-10 exception, a `{clock}` type for skipped/repeated wall-clock times.
- Not done: UI-18 wrapped-headline rows (line breaks depend on chosen font sizes); SHADE-12 stop variants for another date, resolution or area (the counter cannot tell days apart).

### STEPS.md 1.1 and the 79 added scenarios (final checker)
- 16 defects fixed: steps 230 (hatching with smoothed edges on the strip and swatch) and 233 (icons as inline SVG) would have failed a correct site; DOM-2 upper bound 85.0512°; DOM-7 tile widths within ±1 %; OFF-14 percent now `0 %`; STORE-1, WEB-1, AND-7, UI-19 fixes; UI-21 now overflows; tags of MAP-4, UI-38, TIME-5.
- New D: UI-35/SHADE-8 smoothing of stripe edges is ruled only on the overlay; UI-37 an icon may be a font glyph or the symbol's vector image.
- Gap: SHADE-12 "stop" on another date, resolution or area (step 241 cannot tell days apart); `the app's notification permission is granted` would merge Android/iOS twins.

## Implementers

### web-calc-sun (sun, time, coordinates; 34 of 34 cases of its kinds pass; PERF-3 0.13 ms)
- D DOM-16/17, TIME-5: a date the zone skips entirely (Pacific/Apia 2011-12-30) has an empty day and can never become the selected date.
- D SUN-4: an event is the first whole millisecond past its threshold; grazing events are found.
- D MAP-10/SRCH-24: swisstopo's approximate formulas are not exact inverses (round trip up to 4.4 m at the north-west corner of LV95's area, under 1 m near Interlaken).
- D SRCH-22: only the listed spellings are recognised.

### web-step-definitions (217 definitions of STEPS.md 1.1; bddgen 0 missing, 0 ambiguous)
- D step 27 "without an accuracy": STEPS lists it for all platforms, but a browser always reports an accuracy (WEB-13). The only scenario using it (LOC-11) is tagged `@android @ios`, so no web scenario needs it; on the web the definition fails as "not available" (the step definitions agent logged it as C; reclassified D by the orchestrator: no web scenario meets it).
- G step 51 while the app runs: STEPS does not say what happens to the running tab; the definition hides it and freezes its clock (the new launch is the only tab that runs).
- G step 239: frames drawn before a relaunch are gone after it; only the current launch's frames are checked.
- D one idle limit of 600 s for every step; step 175 half-open windows, time tolerances wrap at midnight; step 101 hit testing (covers with `pointer-events: none` not seen); step 230 stripe direction by agreement of neighbouring pixels, edge noise ±8; step 136 background exact, foreground ±8; step 140 focus ring checked within ±8 after blur and refocus; step 193 Tab round the whole order; step 250 scrollability read from CSS; step 243 GET of built files only, no query string; step 176 flags a coordinate cut or rounded to 2 decimals.
- App defect found (for the features): `Icon.tsx` exposed the old `data-icon-font/style` attributes, not the contract's `data-icon-set/name/weight/fill/grade/opsz`; bounds markers (`data-touch-target`, `data-visible-bounds`) missing.

### web-calc-terrain (elevation, horizon, sunshine at a point, overlay core; 62 of 62 cases of its kinds pass)
- D19 PSUN-6/7 (9aaf004, replaces a scan every 20 s with each change bisected to 0.5 s, which could miss a shade or unknown interval shorter than 20 s): every change of the sunshine state is found, however short. Between two grid azimuths the horizon is fixed, so the state changes only where the sun's azimuth crosses a grid azimuth or where e − lower, e − U or e changes sign; these are solved by false position (Illinois) to about 1 ms. Checked against a brute force every 50 ms on 78 random rugged profiles. PERF-6 after the change: 1.7–7.7 ms.
- D SHADE-3: each overlay cell gets its own terrain point at exactly 5 m above the ground; without it, steep ground at the sample point disagreed with the point state.
- D B.7: the agreement figure is computed on pinned tiles only; no case asks for it on B.6 terrain, where it would take minutes per case.
- The agent read PERF-18 as counting the reference places only (G). Not a gap (orchestrator): PERF-18's check counts "the tiles read from the pinned tiles of the point and overlay sets of B.11", and B.11 says the point sets serve its counts, so every point set in the Alps counts. Rattenberg (T-RAT) read 57 tiles, over 53: an implementation defect, sent back for a fix (C.2: the first implementation read 53 there, web generation 1 read 50). Fixed (7dada55): the extra tiles came from rays along the Inn valley (1–2° horizons out to 85–150 km) and to the north-west, which any exact tracer reads.
- D22 HOR-5, PERF-18: the crosshair horizon stops a ray once the sun can never be above it there, or nothing further along it could reach the sun (the sun's highest and lowest upper edge per 0.25° bin over all dates); a bin whose stopped value some sun position could tell apart from its neighbour's is traced again to its exact end. Every sunshine state of the real sun equals the full profile's (184 000 sun positions per point set); off while a test sun override is active. Cold counts with altitude: Rattenberg 45, Interlaken 39, Lauterbrunnen 11, Kleine Scheidegg 36, Rjukan 40 (not in the Alps). CI check `web/test/unit/terrain/perf18.test.ts`: every point set (53 in the Alps), REF-30's altitude (4 zoom-12 tiles), the overlays of T-INT-O and T-LAU-O at 13 instants of both reference days (70; measured 34–65).

### web-map (renderer, camera, gestures, map tiles, floating layout, attribution card; 140 of 190 map and map-screen-layout scenarios on its branch)
- D8 WEB-11: one wheel notch (100 px) zooms half a level, animated within 150 ms.
- D18 MAP-14, ABOUT-1 (replaces the infra agent's D18): the attribution card is expanded at every launch and collapses by ABOUT-1's rule also while the first-run hint holds its lines; while `Sun & shade` hides the hint, the card shows if still expanded, else the button (MAP-14's example: a pan, then `Sun & shade`, shows the button).
- D23 MAP-6: the last view is stored at every rest after a move (and when a page opens or the page turns hidden).
- D24 MAP-1, MAP-8: gesture thresholds (tap ≤ 6 pt; fling ≥ 300 pt/s over the last 80 ms; two-pointer gestures do not fling; only the primary mouse button drags).
- D25 NET-10, MAP-11, MAP-12: a failed map tile needed again, or needed when the network returns, is requested at once; a 404 map tile is not requested again in the page load.
- D26 UI-15, C.7: the crosshair's Ink stroke is 3 pt (C.7: 2 pt), so the window's centre pixel is Ink also on a pixel boundary.
- D27 UI-14, UI-17: "one line of its content" of a card that gives way is its first text line with the card's bottom padding; the panel's minimum is its pinned first row plus 24 pt.
- Defects of the step definitions (ours, not of the scenarios), sent to `web-bdd-fixes`: step 66's pinch put a finger on `#first-run-hint` or `#sun-panel` (UI-11: floating elements take touches); step 240 rejected `(±1 %)`, which STEPS.md's `{tolerance}` allows; the bounds-marker lookup took a marked child's bounds for a marked container.
- Fix round (411236e): the `#map` focus ring (WEB-11, UI-38) was drawn inside the map's bottom edge, which the docked compact panel covers; it now runs along the top of the panel (`--map-covered-bottom`), so it shows on all four sides (0 of 10 before, 10 of 10 after). MAP-9: during a finger drag the coordinates were one move behind (7.8797 for 7.8804), because without a cancelable `touchmove` listener Chromium acknowledges a CDP touch move before the page sees it and hands it over with the next frame; a non-passive listener fixes it (lag in 8 of 10 runs of a probe before, 0 of 10 after; the map already has `touch-action: none`).

### web-search-settings (Search, Settings, Custom resolution, About, debug box; 371 of 499 scenarios of its capabilities on its branch, the rest wait for other parts or for definition fixes)
- D28 SRCH-11/19/20: results within 250 m of each other merge; results left out of the list are not saved.
- D29 DEBUG-2 to DEBUG-7: the debug lines' formats beyond their labels.
- D30 SET-8: no note while the permission state is `unknown`.
- D31 the choice dialog's keys.
- D32 UI-36, UI-53: text roles: body 18 pt, secondary 17 pt Slate, 24 pt lines.
- D33 UI-38, WEB-11: the switch is the native checkbox, drawn by itself; pages' controls get `scroll-margin: 24px`, so a control focused at the window's edge keeps its focus ring in view.
- Defects of the step definitions, sent to `web-bdd-fixes`: step 186 read Chromium's AX `valuetext`, which holds the numeric value, not `aria-valuetext`; step 132 counted text below the fold of a page's inner scroller as cut off (UI-47: content that does not fit scrolls); steps 136/137 read an element below the fold without scrolling it into view.

### web-location (My location; 143 of 163 location scenarios on its branch)
- Conflict of scenarios with the spec (PROJ-2), not a contradiction of the spec: LOC-15 "MUST receive position updates … at most one per second", pinned by its scenario "The app takes at most one position per second" (three positions at one instant of S, at most one taken). LOC-11's "The dot and its accuracy circle show the latest position" and LOC-3's "A fresh position turns a waiting button ready and keeps a ready button ready" report a second position at the same instant of S and expect it drawn at once. LOC-11's "latest position" is the latest the app received, so the spec agrees with itself; the app follows LOC-15 and draws the second position 1 s later (computed at that instant: the dot at 46.6900° N, 7.8700° E; expected 46.6830° N, 7.8580° E). The agent logged it as C1 in docs/web-architecture.md; reclassified by the orchestrator as a PROJ-2 conflict of 2 scenarios.
- D10 LOC-12 refined: F = 30 s, no time counted while the page is hidden; time on a page over the map counts.
- D34 LOC-15: positions held back by the rate wait; the latest is taken 1 s after the last taken one.
- D35 LOC-10: a tap finds location switched off when the browser reports it unavailable within 500 ms of S; a tap after an earlier "unavailable" asks again and waits up to 500 ms.
- D36 LOC-8: notices stay 10 s of S.
- D37 LOC-11, UI-34: the dot is 20 pt (a 14 pt disc in a 3 pt Paper ring); the accuracy circle has a 1 pt outline.
- D38 LOC-12: the browser's last known position is drawn old and never replaces a fresh one.
- D39 LOC-7: access changes the browser reports are applied when they come.
- D40 WEB-13: without the Permissions API, the first tap asks.
- D41 MAP-5, SET-5: the start view follows the `Start at` value read at launch.
- Defect of the step definitions, sent to `web-bdd-fixes`: step 27 screenshots the dot's area also when the dot lies outside the window and throws (11 scenarios).

### Scenario conflicts with the spec found in CI (PROJ-2; orchestrator)
- STEPS 6.2 and NET-5 against 4 scenarios: test-ids "The badge exposes the state that its text shows", map-screen-layout "The headline stays beside the badge while the state changes from computing to sun" and "The badge keeps its bounds while the state changes from computing to sun", accessibility-and-language "The strip's progress and the state badge are not announced when they change". Each holds every elevation tile (step 10), answers the held requests once (step 13) and expects `Sun`. STEPS 6.2: an answer rule "applies … to the requests sent from then on", so requests sent after step 13 are held again; NET-5 allows 5 elevation requests in progress, and a horizon reads 11–45 tiles (PERF-18), loaded as its rays reach them. No correct app can finish the horizon after one step 13: the badge stays `…` (computed: `…`; expected: `Sun`). Found by web-time-panel, checked by the orchestrator.

### web-time-panel (time selection, sun panel, altitude, horizon and sun periods wiring, headline, sun line, engine worker, DEM bytes; 457 of 467 scenarios of its tags on its branch, the rest the overlay's, web-map's `#map` ring and the step-13 conflict)
- G3 STEPS 4.3, HOR-8, TIME-15: an injected horizon "reads no terrain", yet "With the ground height unknown every step that is not night is unknown" injects one and expects unknown when every tile fails. Reading: the injected profile replaces the tracing; its ground is the altitude's (zoom 12), so HOR-8 still applies and no tile is read for that horizon.
- D42 TIME-9, UI-47: the tape (strip, ticks, hour labels) is drawn on one canvas.
- D43 TIME-10: a tap is a touch within 10 pt and 500 ms of real time; fling thresholds.
- D44 PSUN-10, SUN-6, SUN-9: while any gesture, fling or animation moves the camera, the location's values wait for its rest.
- D45 UI-18, UI-46: each detail cell is one element for assistive technology.
- D46 TIME-5: the date field offers 1900-01-01 to 2199-12-31 (TIME-5: at least 2000–2100).
- D47 TIME-12, UI-46: the tape's control is a read-only text field with the role `slider`.
- D48 UI-51: a badge without an outline paints its fill 1 pt beyond its box.
- D49 DEBUG-4, DEBUG-5, WEB-20: `Horizon` is the worker's real time of the job, `tiles` its time waiting for tiles.
- D50 UI-38, C.7: `Now` has 10 pt corners (C.7), not a pill's: Chromium drew the pill's arc one pixel differently between two focusings.
- Fixed after the first full CI run: a zoom about the centre no longer starts a horizon (locations compared within 1e-9°, the projection's rounding); a reader no longer joins an abandoned elevation load (the altitude stayed `…`); the tape's focus ring is no longer clipped by the panel.
- Open: the `#map` focus ring is drawn inside the map's bottom edge, under the docked panel (WEB-11 scenario); the debug `Memory` line counted only held compressed bytes (0 MiB after 89 tiles), sent back to include the workers' decoded tiles.

### web-acceptance (spec 9.6 REF-60 in the app's headline; B.9 smoke test)
- The app showed `Sunshine 10:09–14:51, 15:11–15:52` at 46.6863° N, 7.8632° E on 2025-12-21 (Europe/Zurich) on the pinned T-INT tiles: REF-60 exactly. Check `npm run test:ref60` (CI job `timing`, artifact `ref60-headline` with the screenshot).
- B.9: 180 of 180 azimuths pass over T-INT, T-LAU, T-GRI, T-MUE, T-KS; largest difference +0.45° (Grindelwald, 280°). `docs/generation/web-b9-smoke.md`, `npm run test:b9` (CI job `cases`).
- D (acceptance) the headline check requires exactly the case's two periods (9.6: "the two sun periods"); PSUN-8's sliver rule, which the case runner applies, is not used there.
- D (acceptance) B.9 is judged on rays traced to their end (the options the app uses while a test sun is active); the app's own-sun crosshair profile stops early where the sun never reaches (D22, HOR-5), and it is listed in its own column: it matches wherever it traced to the end. The app never draws the profile itself.
- UI-19 and STEPS step 75 against 2 scenarios: sun-and-shade-overlay "After a drag of the time tape the overlay is that of its final position" (SHADE-11) and "A night step is ready while daytime steps wait for terrain" (SHADE-12). UI-19 fixes the tape's scale at 70 pt per hour (±1 pt); step 75 is "one drag that ends with that time … exactly under the needle". From the launch time to 02:00 is 700 pt, to 22:00 1400 pt; the strip is 368 pt wide in the 400 pt window, so no drag can do it (computed: the step cannot run, "a drag of 700 pt does not fit on the strip (368 pt wide)"). No correct app passes them. Found by web-calc-terrain, checked by the orchestrator.

### Harness and own tests
- `web/test/unit/geo/geo.test.ts` "distance is symmetric and obeys the triangle inequality" failed on one random draw (a 0.13 m from c's antipode, b 0.07 m from c; excess 0.123 m over the 0.1 m margin). The margin was wrong by the test's own analysis: haversine (DOM-3) loses up to R·√ε ≈ 0.095 m near antipodes in each of the three distances. Fixed to 3·R·√ε (≈ 0.28 m) with the draw pinned as an example. An own unit test, not a spec expectation.
- Defects of the step definitions fixed by `web-bdd-fixes` and not logged before (found by the findings check): the counted overlay pixels left out the crosshair's whole box, not only its strokes "within 2 pt" (STEPS 6.12), so a wrong overlay could pass there (aa8b225); step 136 took the most common antialiasing fringe colour as a text's foreground (CI read `#FFF9E2` for Slate) and now reads the drawn colour (798eb03; STEPS.md's wording "the colour of most of its other pixels" differs from it, a TEST-7 question for the product owner); a failed Chromium capture is drawn again (a264193).
- Defect of the step definitions (found by web-calc-terrain, sent to `web-bdd-fixes`): in Chromium `page.setViewportSize` resolves before the page receives the resize (the resize event and ResizeObserver run at the next frame; 37 of 60 changes had delivered neither after two evaluate round trips, WebKit 3 of 60, Firefox 0 of 60). Steps 44 and 45 could then let σ pass before the app had seen the new window, against STEPS 5.3. This made "After a rotation the overlay covers the new map size" and "Side insets decide the layout of a low landscape window" come and go in CI. Fixed (826df50): `applyWindow` waits until the page has delivered the change (a frame, then a message) after the size and after the insets, before σ; a Chromium unit test checks 25 flips. The two scenarios passed 20 of 20 locally both before and after, so only CI can show the effect.

### web-calc-terrain Part B (the overlay; 128 of 130 overlay and debug-info scenarios on its branch, the 2 others the tape-drag conflict)
- D51 SHADE-12, SHADE-5: the background day computes its night steps first (nearest the selected time first), then the others nearest first.
- D52 SHADE-14: a new day reuses, per step, every kept day of the same date, zone, cell and step whose area overlaps and whose map zoom is the same or higher; the new step computes the cells not wholly inside a reused area.
- D53 DEBUG-4, DEBUG-6: `Grid` is the selected step's own work without waits for tile batches (overlapping waits count once), `image` its picture; `Day` the real time some step was computed; `Reused` the mean share covered by reused layers.
- D54 DEBUG-7: the agreement check compares 64 random cells of the shown step (the draw fixed by the step's instant); cells without ground height are skipped.
- D55 SHADE-12, PERF-7: every `Sun & shade` job runs on worker B, the selected time's step first, so a night step is ready at once while the crosshair's horizon waits for tiles on worker F.
- D56 SHADE-4, C.3, PERF-9, PERF-10: three exact speed-ups of the sweep (galloping tangent search; segments that cannot reach the upper edge are skipped; a line stops once every cell is shade). A `Normal` day on flat terrain went from 47 s to 4.4–5.0 s; PERF-10's day after a pan 0.61 of a fresh day in the browser (CI before D56: 0.82).
- Fixed: the night step's `Grid` showed `0.0 ms` because overlapping waits for tile batches were summed; a defect of `services/workers/host.ts` (a queued job held its work token, so the app was never idle while a horizon waited for tiles).
- Open: far-field bundling (C.3) is not built; PERF-10 on real terrain (manual check) not measured after D56. Overlay pictures are made on worker B since D77.
- Fixed (ae86f0d): `test/unit/terrain/horizon.test.ts` "stops rays exactly" failed on one random draw (seed -789134276): the early-stopping trace and the full trace differed by 1 ulp (0.15470670703213849 against 0.1547067070321385), far inside HOR-5's ±0.05° but against D22's promise of identical results. Root cause: the reach of the height bound was computed by other arithmetic than a traced point; it is now computed as (a − c·d²)/d, as the tracer computes a point, and a test checks the exact stop within the bound. Also fixed (9532ecc): DOM-25's height bound now wraps the longitude first.
- D57 UI-35, step 230 (5fca20d): the legend's swatches have square corners. The browser snaps a box to device pixels, so on a card at a fractional place a rounded corner's pixel was the card's Paper where step 230 expected Hatch or Fog (the legend scenario that failed in CI 48676231521).
- D77 PERF-2, PERF-8, SHADE-8 (review B16): the pictures of shown steps are made on worker B, in the pauses of its running job, and the main thread only draws them. In a drag simulated as one new step per frame (Chromium, load 24), the main thread's time per frame went from 27 / 92 / 166 ms to 0.0 / 0.1 / 0.6 ms for 400 × 850, 1280 × 720 and 1920 × 1080 pt, and the worst frame gap from 100 / 217 / 333 ms to 17 / 50 / 100 ms. The strip's crosshair lookups lay a step out in one pass over the outline: 144 lookups take 7.6 ms instead of 81 ms.
- PERF-10 comes and goes on the same timed code (9.6; C3 in web-architecture.md §11, classified C: PERF-10's figure rests on a method that SHADE-3 with DOM-13 exclude).
  - CI series: 88aa9dc passed on a runner about 1.4× slower; 83d240b failed at 0.72 with a docs-only change against it; 26c257b 0.71; 72e4f0d 0.72; 0c4e3c7 passed. 72e4f0d and 0c4e3c7 time the same code: works mode starts no app, so the layout observer and D64 are not in the path.
  - Local, serial: Node 0.68–0.76 both before and after 5fca20d; Chromium 0.61–0.68.
  - Why: a reused step does about 0.70 of a fresh step's work on the timed view (400 × 850 pt, 21 Dec). Its cells are 0.50 of a fresh step's, but 0.78 of its lines and 0.70 of their zoom-14 samples remain, since the afternoon's lines cross the covered half at z_v. The far bands are about 0.9, the per-step work around the cells about 1, and the 177 night steps of 288 are 0.71. Per azimuth: noon 0.5–0.6, morning 0.6–0.7, afternoon 0.75–0.9.
  - One fix attempt, reverted: plan and skip groups of 8 segments within one tile. Results were identical, including PERF-18's counts. Both days ran 24 % faster on flat terrain, but the ratio stayed (0.69–0.74 against 0.68–0.72, interleaved), and real terrain gained nothing. Bounds: without the far bands, 0.66; with every per-step cost proportional, about 0.63.
  - For the product owner: C.3's pan spike (43–63 %) computed the uncovered part as an area of its own, with z_v only within it and 1.5 km beyond. DOM-13 with SHADE-3 do not allow that for new cells, as I read them. So PERF-10's 0.70 rests on a method the rules exclude. Either allow that method for a reused day's new cells, or set PERF-10's ratio or its CI view by what the rules allow. The test is unchanged (TEST-7).

## Fresh-context review (9.6) and its fix round

Two reviewers that wrote none of the code read the spec and the implementation: review A (sections
1–3, 15 items) and review B (sections 4–5, WEB and code quality, B1–B28). Each finding was fixed by
an agent that confirmed it first with a test that failed on the old code, or is listed here as not
fixed.

### web-fixes-a (review A 1–15; B1, B2, B7, B15, B19, B21, B22, B23 in part, B27, B28)
- Fixed with a failing test first: A1 and A7 the strip shows the states of the last rest while the camera moves, and only when day and step match (D58); A2 an incomplete or groundless result is computed again after it ends, at rest or on reconnect; A3 a search request sent `lon=181.2` (now wrapped); A4 one `wrapLongitude` in `core/geo/sphere.ts`; A5 the DMS title from the typed parts in exact tenths of a second; A8 and B7 `OK` of the clock dialog compares the parsed time with the opened one, and a bad time shows an inline error (D59); A11 and B27 a forward move in the history to a page is undone (D60); A12 and B15 Up and Page Up are Later, Down and Page Down Earlier on the tape (D62); A14 the version name is `<web package version>+<commit>` (D63); A15 the accuracy circle is an SVG circle clipped to the map (a 10 km circle at zoom 17 was a 48 840 px box; D37); B1 a page that opens takes the focus (D61); B2 the dialogs close before they unmount; B23 one helper for "click outside closes the dialog".
- A9: `here` keeps its result while its point equals the camera's centre. D44 is rewritten and its earlier reading withdrawn; the own unit test `test/unit/app/point.test.ts` that pinned the old D44 was changed with it (an own test of an agent's decision, not a spec expectation).
- A10 not reproduced: `test/unit/app/altitude-held.test.ts` with the real pinned tile shows that a held file's altitude resolves before the next frame. Left open: a zoom-12 file that worker F decoded but that dem-bytes' 48 MiB cache dropped still counts as held under DOM-10, yet the altitude would request it.
- B21 CSP `style-src 'self'` (no `'unsafe-inline'`): no violation in a scan of the built scripts and in 270 targeted scenarios on a build that turned every violation into a page error; the full CI run is the remaining check.
- A13, B22, B28: docs/web-guide.md requires the host's root or a copy of robots.txt at the root, says `frame-ancestors` must be a header, and lists Lockdown Mode under known limitations.
- Left: `core/horizon/height-bound.ts` (9532ecc) has its own longitude wrap besides `wrapLongitude`. B1, B2, B7 and B15 have unit tests but no scenario.

### web-fixes-b (review B3–B6, B8–B14, B17, B18, B20, B23–B26)
- Fixed, each reproduced first by a probe or a failing test (B5 by reading the code: no test hears an announcement): B3 focus moves to the attribution button when the card or hint leaves while holding it, and the 5 s count pauses while focus or a pointer is on the card (G4); B4 the toggle's focus ring is drawn inside the segment; B5 empty live regions stay on the page; B6 at 400 % zoom the date and time row scrolls with the panel when less than 96 pt remain (G5); B8 a failed load of the WebP decoder is not kept, B12 an undecodable held file is dropped (D66); B9 `.nobreak` can wrap anywhere; B10 a monotonic clock for windows, pauses, back-offs and ages, the e2e clock S untouched (D64); B11 a places database that has not opened within 3 s counts as refused (D65); B13 a hint hidden for lack of room counts as not shown, so the attribution button appears (G6); B14 the overlay toggle is a radio group, one Tab stop (D69); B17 the layout observer reacts only to class and `hidden` changes (1143 against 459 layout reads in a pan); B18 the panel's end keeps a focus ring in view; B20 the build writes `third-party-licenses.txt` and check-build requires it; B23 the unused heading listener removed, one source for the ABOUT-1 text; B24 bounded failure memories and 404 records (D67); B25 the wake lock is re-requested at most once per wanted period (D68).
- B26: the document is corrected, not the code (D70): `navigator.deviceMemory` exists in Chromium only, and halved caches would decode tiles again within one horizon and break PERF-11.
- Corrected after the findings check (0ed4570): the 5 s pause while focus or a pointer held the card departed from ABOUT-1 ("MUST collapse … 5 s after it was shown") and is removed; moving the focus to the attribution button stays (D71, with WCAG 2.2.1 as a suggestion for the product owner). The date and time row unpinned below 96 pt, also where it still fit, against UI-18; it now scrolls with the panel only when the room is less than its own height (C2: UI-18 against UI-14 and UI-47). G6 and G1 are decisions (D72, D73); the interface texts the spec does not give are D74–D76.
- Left: at 320 × 200 the panel's room is still too small to use well (C2). "The hint's attribution lines carry their links" (MAP-14) failed once under load (the new tab was not recorded in time) and passed 4 of 4 after; watched in CI as a possible step-definition timing defect.

### Copilot review of pull request #39
- Five findings, all confirmed, each by a unit test that failed on the old code first; fixed at the root.
- LOC-15: a position that came after the second had passed, but before the timer of a waiting one ran, was taken, then the older waiting one too: the dot moved back, two positions in one instant. A position taken at once now drops the waiting one. `test/unit/location/controller.test.ts` "a position taken at once drops the one that waited, so the dot never moves back".
- SRCH-29, WEB-10: after D65's 3 s, a slow open of the places database counted as refused storage, so `Clear saved places` showed `Saved places cleared` while the places stayed, and a later open showed them again. A slow open is no refusal: the removal now fails (`Saved places could not be cleared. Try again.`), the search still goes on without saved places, and a refusal by an error still reads as cleared (D65 revised). The own test that pinned the old D65 changed with it (`cleared` to `failed` after the timeout: an agent's decision, not a spec expectation); new tests for the late open and for an outright refusal (`test/unit/search/places-open-timeout.test.ts`).
- Worker host: a cancel of an ended job took a work token that nothing released (the app never idle again), and a queued job cancelled twice (its handle, then its signal) removed the last queued job, which never ended. A cancel of a job no longer queued or running does nothing. An uncaught worker error ended only the running job; the jobs alongside (D77's pictures) never ended and kept their tokens; it now fails them too. `test/unit/workers/host.test.ts`, three tests.
- D9 against the dev server: `style-src 'self'` blocked the 12 `<style>` elements that Vite's dev server injects, so `npx vite`, which the guide names, ran the app unstyled (probe in Chromium 159). A dev-server-only plugin of `vite.config.ts` (trust-critical) allows inline styles there; the built policy is unchanged, byte for byte (D78, `test/unit/build/dev-server-csp.test.ts`).

### Spec draft 0.11 (product owner's decisions after the generation)
- UI-50 (settles C-3 of the generation report; D72, once G6): while the first-run hint or the attribution card is not shown for lack of room (UI-14, UI-17), the attribution button now shows at once, not after the hidden card's 5 s. The hidden card keeps its state and its 5 s. Failed on the old code first: `web/test/unit/app/top-card.test.ts`, block "UI-50 (draft 0.11), D72" (three examples and a property test: exactly one of the hint, the card and the button is visible). The own test of the old D72 is replaced (an agent's decision, not a spec expectation).
- NET-2 (settles C NET-2 vs 0.2 and S-8 of the report): the rule check reads "(website only)" as it reads "(apps only)", in a rule's title or its subsection's heading, and gives the rule `@web` alone; the special case `SCOPE_BY_CONTENT` of `tools/lib/specs.mjs` is removed. Self-tests in `tools/test/rule-check.test.mjs`. The mark is part of the title, so the requirement is `NET-2 Website identification (website only)` (STEPS.md 2.2); the rule check fails on the old name until the requirements of draft 0.11 are updated.
