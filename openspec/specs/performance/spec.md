# performance Specification

## Purpose

The performance budgets of the apps and the website and how each is checked: the reference setup,
the responsive map, the sun position, the altitude, the horizon, the sun periods, the overlay of one
time and of a whole day, the recall of computed days, the place search's local work, data volume
and memory. CI checks budgets of 20 ms and less on data in memory, ratios and data volumes; every
other budget is a manual check on the reference devices. Implements section 5.3 of spec/SPEC.md
(PERF-1 to PERF-19).

## Requirements

### Requirement: PERF-1 Reference setup
Every budget of section 5.3 MUST be met on the reference setup, unless the requirement names another
setup: a visible map area of 400 × 850 pt, portrait (340 000 pt²); map zoom 12.0, or 11.0 where
stated; the places Lauterbrunnen, 46.5935° N, 7.9091° E, and Interlaken, 46.6863° N, 7.8632° E;
the dates 2025-12-21 and 2025-06-21 in the zone Europe/Zurich; the shade resolution `Normal` unless
stated; elevation tiles held, stored or cold (DOM-10) as each budget states.

#### Scenario: The sun's position and events on the reference view at Lauterbrunnen in June are timed on CI
@android @ios @web
- GIVEN the timed view is 400 × 850 pt at map zoom 12 centred on Lauterbrunnen, at 2025-06-21 12:00
- WHEN the sun position, events and day length at the timed view's centre is measured as `june`
- THEN the measurement `june` is at most 5 ms

### Requirement: PERF-1 Reference setup – reference devices
The budgets MUST be met on these reference devices: Android: a mid-range Android phone with 8
cores, released in the last 3 years; iOS: an iPhone of similar single-core speed; Web: a laptop
with 4 cores running a current Chromium-based browser and Safari, and the Android reference phone's
browser, as WEB-21 assigns them.

#### Scenario: Manual check: the device budgets run on the platform's reference device
@android @ios @web
- GIVEN the device on which the product owner runs the device budgets of PERF-2 to PERF-19
- WHEN its model, its number of cores, its release date and, on the web, its browsers are recorded with the results
- THEN on Android it is a mid-range phone with 8 cores released in the last 3 years, on iOS an iPhone of similar single-core speed, and on the web a laptop with 4 cores in a current Chromium-based browser and in Safari, together with the Android reference phone's browser where WEB-21 assigns it

### Requirement: PERF-1 Reference setup – reference screen
A device whose visible map area is within ±15 % of 340 000 pt² (289 000 to 391 000 pt²) MUST count
as having the reference screen; on it, the budgets of work over the visible area (the overlay, its
day and their data volume) MUST be multiplied by the ratio of its area to 340 000 pt².

#### Scenario: Manual check: the overlay budget scales with a reference screen of 411 × 891 pt
@android @ios @web
- GIVEN a reference device of PERF-1 whose visible map area is w × h pt, from 289 000 to 391 000 pt², such as a phone of 411 × 891 pt (366 201 pt², ratio 1.077), the `Timings` debug switch on and the tiles of Lauterbrunnen held
- WHEN the user selects `Sun & shade` at map zoom 12 over Lauterbrunnen at `Normal`, then changes the time three times
- THEN the median of the three `Grid` timings plus their `image` timings is at most 500 ms × w × h / 340 000 pt², that is at most 538.5 ms on the phone of 411 × 891 pt

### Requirement: PERF-1 Reference setup – CI checks
A CI check MUST be an automated test on the CI machine, a build machine of at least 2 cores, that
checks only absolute budgets of 20 ms and less of pure computations on data already in memory, and
ratios measured on the same machine in the same run. The timing tests MUST run one after another in
a CI job of their own, and each MUST give the same verdict in every run.

#### Scenario: The altitude at Interlaken with its tiles held is timed on CI
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-ELE`
- AND the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-12-21 12:00
- WHEN the altitude at the timed view's centre is measured as `interlaken`
- THEN the measurement `interlaken` is less than 0.1 ms

### Requirement: PERF-1 Reference setup – device and data volume checks
A device budget MUST be checked by a manual check (TEST-8) on the reference device, read from the
debug box's timings (DEBUG-4) or from timing records of the same quantities, taking the median of 3
runs, at least once on each platform. Budgets of data volume MUST be checked by counting requests,
tiles read and bytes (PERF-18), not by timing.

#### Scenario: Manual check: a device budget is the median of three runs on each platform
@android @ios @web
- GIVEN the platform's reference device of PERF-1 at the reference setup, the `Timings` debug switch on
- WHEN the work of a device budget is run three times as its manual check describes
- THEN its value is the median of the three readings of the debug box's `Timings` line or of the timing records of the same quantity, and every device budget of PERF-2 to PERF-19 has been checked this way on Android, on iOS and on the web

#### Scenario: A data volume is checked by counting the tiles that a work reads
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-ELE`
- AND the timed view is 400 × 850 pt at map zoom 12 centred on Kleine Scheidegg, at 2025-12-21 12:00
- WHEN the altitude at the timed view's centre is measured as `pass`
- THEN the work measured as `pass` read at most 4 different elevation tiles of zoom 12

### Requirement: PERF-2 Responsive map
While any computation of section 5.3 runs, the map SHOULD follow pans, zooms and time-tape drags at
the display's frame rate, and the time tape SHOULD scroll, fling and snap without dropped frames.
While the user pans the map or drags or flings the time tape, the interval between two successive
frames MUST NOT exceed 100 ms. This MUST be checked on the reference device (PERF-1).

#### Scenario: Manual check: frames stay within 100 ms while the user pans and drags the time tape
@android @ios @web
- GIVEN the platform's reference device of PERF-1 (web: the Android reference phone's browser, WEB-21), a frame-timing record running, the tiles of Lauterbrunnen stored and `Sun & shade` selected at map zoom 12 over Lauterbrunnen while its day is computed in the background
- WHEN the user pans and zooms the map for 10 s, then drags and flings the time tape for 10 s, three times
- THEN no interval between two successive frames exceeds 100 ms in any run, and the map and the tape follow the finger at the display's frame rate without dropped frames as far as the record shows

### Requirement: PERF-2 Responsive map – interactive path
Storage and network access MUST NOT block the interactive path, and receiving and drawing positions
MUST NOT delay map gestures. At any time, a tap on the location button MUST show the button's new
state and, when it centres the map (LOC-13), start the map move, within one frame (16 ms).

#### Scenario: The map follows a drag and a zoom while every tile request hangs
@android @ios @web
- GIVEN every map tile is not answered
- AND every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user drags the map 100 pt left
- THEN the map centre is 46.6863° N, 7.8804° E (±0.0002°)
- WHEN the user performs the accessibility action `Zoom in` on `#map`
- THEN the map zoom is 13

#### Scenario: Manual check: a tap on the location button answers within one frame
@android @ios @web
- GIVEN the platform's reference device of PERF-1 (web: the Android reference phone's browser, WEB-21), a frame-timing record running, location access allowed, positions arriving every second and `Sun & shade` computing its day in the background
- WHEN the user taps the location button while it is idle, waiting and ready, three times each, and pans the map while positions arrive
- THEN each tap shows the button's new state, and a tap that centres the map starts the map move, in the next frame, within 16 ms, and the map follows the pans without delay while positions arrive

### Requirement: PERF-3 Sun position and events
Recomputing the sun's position, the day's events and day length for a new time or location MUST
take at most 5 ms. This MUST be checked on CI and on the reference device, with the same budget.

#### Scenario: The sun at Lauterbrunnen on 21 December is computed within 5 ms
@android @ios @web
- GIVEN the timed view is 400 × 850 pt at map zoom 12 centred on Lauterbrunnen, at 2025-12-21 12:00
- WHEN the sun position, events and day length at the timed view's centre is measured as `sun`
- THEN the measurement `sun` is at most 5 ms

#### Scenario: The sun at Interlaken on 21 June is computed within 5 ms
@android @ios @web
- GIVEN the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-06-21 12:00
- WHEN the sun position, events and day length at the timed view's centre is measured as `sun`
- THEN the measurement `sun` is at most 5 ms

#### Scenario: Manual check: the sun position and events are recomputed within 5 ms on the device
@android @ios @web
- GIVEN the platform's reference device of PERF-1 (web: the reference laptop in a current Chromium-based browser and in Safari, WEB-21) and a timing record of the sun position, events and day length
- WHEN the user moves the map over Lauterbrunnen three times and changes the time three times, and the same over Interlaken
- THEN the median of the three recomputations after each kind of change, at each place, is at most 5 ms

### Requirement: PERF-4 Altitude at a location
When the tiles of a location are held, its altitude MUST be ready in under 0.1 ms. This MUST be
checked on CI.

#### Scenario: The altitude at a four-tile corner is ready in under 0.1 ms with its tiles held
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-ELE`
- AND the timed view is 400 × 850 pt at map zoom 12 centred on 46.55886° N, 7.91016° E, at 2025-12-21 12:00
- WHEN the altitude at the timed view's centre is measured as `corner`
- THEN the measurement `corner` is less than 0.1 ms
- AND the work measured as `corner` read at most 4 different elevation tiles of zoom 12

### Requirement: PERF-5 Horizon of a location
Measured from the moment the camera is at rest (DOM-12), at the reference places, the horizon of a
location MUST be ready within 300 ms with all tiles held, and within 2 s with the tiles stored, for
up to 53 tiles; cold, its time is not budgeted and its data volume is as PERF-18. The time budgets
MUST be checked on the reference device.

#### Scenario: Manual check: the horizon with its tiles held is ready within 300 ms
@android @ios @web
- GIVEN the platform's reference device of PERF-1 (web: the reference laptop in a current Chromium-based browser and in Safari, and the Android reference phone's browser, WEB-21), the `Timings` debug switch on, and the horizon of Lauterbrunnen computed once so that its tiles are held
- WHEN the user moves the crosshair a few metres at Lauterbrunnen and lets the camera come to rest, three times, and the same at Interlaken
- THEN the median of the three `Horizon` timings at each place is at most 300 ms (web: also at most 600 ms in the Android reference phone's browser)

#### Scenario: Manual check: the horizon with its tiles stored is ready within 2 s
@android @ios @web
- GIVEN the platform's reference device of PERF-1 (web: the reference laptop in a current Chromium-based browser and in Safari, and the Android reference phone's browser, WEB-21), the `Timings` debug switch on, and the tiles of Lauterbrunnen's horizon stored (web: in the browser's cache) but not held
- WHEN the app is launched showing Lauterbrunnen at map zoom 12, three times, and the same at Interlaken
- THEN for a horizon whose `Horizon tiles` line counts at most 53 tiles, the median of the three `Horizon` timings at each place, its tile loading included, is at most 2 s (web: also at most 4 s in the Android reference phone's browser)

### Requirement: PERF-5 Horizon of a location – unavailable tiles
A horizon computed with some tiles unavailable (offline) MUST NOT wait for them: it MUST take no
longer than the same horizon computed with all tiles, within measurement noise. On CI the
offline-versus-online ratio MUST be at most 1.1, the allowance for that noise.

#### Scenario: A horizon with unavailable tiles takes no longer than with all tiles
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-LAU`
- AND the timed view is 400 × 850 pt at map zoom 12 centred on Lauterbrunnen, at 2025-12-21 12:00
- WHEN the horizon at the timed view's centre is measured as `online`
- AND every elevation tile of zoom 10 fails with a network error
- AND the horizon at the timed view's centre is measured as `offline`
- THEN the measurement `offline` is at most 1.1 times the measurement `online`

### Requirement: PERF-6 Sun periods
From a computed horizon, the sun periods of a day MUST be ready within 50 ms, also for a new date at
the same location (HOR-10). This MUST be checked on the reference device.

#### Scenario: Manual check: the sun periods are ready within 50 ms of a computed horizon
@android @ios @web
- GIVEN the platform's reference device of PERF-1 (web: the reference laptop in a current Chromium-based browser and in Safari, and the Android reference phone's browser, WEB-21), the `Timings` debug switch on, and the horizon of Lauterbrunnen computed
- WHEN the user selects the dates 2025-12-21, 2025-06-21 and 2025-03-20 one after another, and the same at Interlaken
- THEN the median of the three `Sun periods` timings at each place is at most 50 ms (web: also at most 100 ms in the Android reference phone's browser)

### Requirement: PERF-7 Sun and shade of the selected time
With the visible area's tiles held, the `Sun & shade` overlay of one time MUST be computed on the
reference device within `Fast` 250 ms, `Normal` 500 ms and `Detailed` 1 s, at zoom 12 and at zoom
11 alike.

#### Scenario: Manual check: the overlay of one time within 500 ms at Normal
@android @ios @web
- GIVEN the platform's reference device of PERF-1 (web: the reference laptop in a current Chromium-based browser and in Safari, and the Android reference phone's browser, WEB-21), the `Timings` debug switch on, the tiles of Lauterbrunnen held
- WHEN the user selects `Sun & shade` at map zoom 12 over Lauterbrunnen, then changes the time three times
- THEN the median of the three `Grid` timings plus their `image` timings is at most 500 ms (web: also at most 1 s in the Android reference phone's browser)

#### Scenario: Manual check: the overlay of one time within its budget at each preset and at zoom 11
@android @ios @web
- GIVEN the platform's reference device of PERF-1 (web: the reference laptop in a current Chromium-based browser and in Safari, and the Android reference phone's browser, WEB-21), the `Timings` debug switch on, the tiles of the visible area held
- WHEN the user selects `Sun & shade` over Lauterbrunnen and over Interlaken at `Fast`, `Normal` and `Detailed`, at map zoom 12 and at map zoom 11, and changes the time three times each
- THEN the median of the three `Grid` timings plus their `image` timings is at most 250 ms at `Fast`, 500 ms at `Normal` and 1 s at `Detailed`, at both zooms (web: also at most twice these values in the Android reference phone's browser)

### Requirement: PERF-7 Sun and shade of the selected time – stored and cold tiles
With the tiles stored (about 70 tiles), the overlay of one time MUST be ready within 3 s; cold, its
data volume is as PERF-18. This MUST be checked on the reference device.

#### Scenario: Manual check: the overlay of one time with stored tiles within 3 s
@android @ios @web
- GIVEN the platform's reference device of PERF-1 (web: the reference laptop in a current Chromium-based browser and in Safari, and the Android reference phone's browser, WEB-21), the `Timings` debug switch on, the tiles of the visible area over Lauterbrunnen stored (web: in the browser's cache) but not held
- WHEN the app is launched showing Lauterbrunnen at map zoom 12 and the user selects `Sun & shade`, three times
- THEN the median of the three times from the selection to the overlay drawn, read from the timing records, is at most 3 s (web: also at most 6 s in the Android reference phone's browser)

### Requirement: PERF-7 Sun and shade of the selected time – night
A night position (SHADE-5) MUST take at most 20 ms. This MUST be checked on the reference device
and on CI, with the same budget.

#### Scenario: The overlay of a night position takes at most 20 ms
@android @ios @web
- GIVEN the timed view is 400 × 850 pt at map zoom 12 centred on Lauterbrunnen, at 2025-12-21 02:00
- WHEN the overlay of the timed view is measured as `night`
- THEN the measurement `night` is at most 20 ms

#### Scenario: Manual check: the overlay of a night position within 20 ms on the device
@android @ios @web
- GIVEN the platform's reference device of PERF-1 (web: the reference laptop in a current Chromium-based browser and in Safari, and the Android reference phone's browser, WEB-21), the `Timings` debug switch on, the tiles of Lauterbrunnen held, the date 2025-12-21
- WHEN the user selects `Sun & shade` at map zoom 12 over Lauterbrunnen and selects the times 01:00, 02:00 and 03:00
- THEN the median of the three `Grid` timings is at most 20 ms (web: also at most 40 ms in the Android reference phone's browser)

### Requirement: PERF-8 Showing a computed time
When the overlay of the selected time is already computed, the time from the change of time, date,
overlay switch or app return to the overlay drawn on the map MUST be at most 100 ms, also for a step
combined from an earlier day's cells and new cells after a pan (SHADE-14), and for an earlier day's
step that the app shows on its own area while the visible area is computed again (SHADE-11). This
MUST be checked on the reference device.

#### Scenario: Manual check: a computed time is drawn within 100 ms
@android @ios @web
- GIVEN the platform's reference device of PERF-1 (web: the reference laptop in a current Chromium-based browser and in Safari, and the Android reference phone's browser, WEB-21), a timing record from a change to the overlay drawn, and the `Sun & shade` day over Lauterbrunnen at map zoom 12 complete
- WHEN the user moves the time tape to a computed step, selects a computed date again, switches the overlay off and on, leaves the app and returns, pans by half a screen and moves the tape to a step combined from the earlier and the new cells, three times each
- THEN the median time from each change to the overlay drawn is at most 100 ms (web: also at most 200 ms in the Android reference phone's browser)

### Requirement: PERF-8 Showing a computed time – strip colours
Each time-tape step MUST take its colour within 100 ms of its state becoming known. This MUST be
checked on the reference device.

#### Scenario: Manual check: each strip step takes its colour within 100 ms
@android @ios @web
- GIVEN the platform's reference device of PERF-1 (web: the reference laptop in a current Chromium-based browser and in Safari, and the Android reference phone's browser, WEB-21) and a timing record from a step's state becoming known to its colour drawn
- WHEN the user selects `Sun & shade` at map zoom 12 over Lauterbrunnen and the day is computed in the background, three times
- THEN in the median of the three runs, no step takes its colour later than 100 ms after its state became known (web: also not later than 200 ms in the Android reference phone's browser)

### Requirement: PERF-9 Whole day of sun and shade
At the reference setup, with the elevation tiles stored, a fresh `Sun & shade` day, computed in the
background as SHADE-12 specifies, SHOULD be complete within 110 s. It MUST be checked on the
reference device (PERF-1).

#### Scenario: Manual check: a fresh day with stored tiles is complete within 110 s
@android @ios @web
- GIVEN the platform's reference device of PERF-1 (web: the reference laptop in a current Chromium-based browser and in Safari, and the Android reference phone's browser, WEB-21), the `Timings` debug switch on, the elevation tiles of the visible area over Lauterbrunnen and over Interlaken stored (web: in the browser's cache), on 2025-12-21 and on 2025-06-21
- WHEN the app is launched at map zoom 12 over each place and the user selects `Sun & shade` at `Normal`, three times for each place and date
- THEN the median of the three `Day` timings is at most 110 s for each place and date (web: also at most 220 s in the Android reference phone's browser)

### Requirement: PERF-11 Recall of computed days
A computed day MUST be shown within 100 ms, without being computed again, when its date is selected
again, the overlay is switched off and on, the user returns to the app, or the shade resolution
returns to a preset whose day is computed. At least the 4 most recently used days MUST be
recallable, on every platform; more MAY be kept (SHADE-13). This MUST be checked on the reference
device.

#### Scenario: Manual check: the four most recently used days are shown again within 100 ms
@android @ios @web
- GIVEN the platform's reference device of PERF-1 (web: the reference laptop in a current Chromium-based browser and in Safari, and the Android reference phone's browser, WEB-21), the `Timings` and `Day state` debug switches on, and the `Sun & shade` days over Lauterbrunnen at map zoom 12 computed for three dates at `Normal` and for the last of them also at `Fast`, four days in all
- WHEN the user selects `Normal` again, selects each of the first two dates again, switches the overlay off and on, and leaves the app and returns, three times each
- THEN each computed day is shown complete within 100 ms (web: also within 200 ms in the Android reference phone's browser), without `Computing sun and shade …` and without a new `Day` timing

### Requirement: PERF-14 Place search, local work
On the reference device, the saved matches for a changed text, with 20,000 saved places, MUST be
listed within 50 ms, and an answer of 10 results MUST be parsed, saved and listed within 50 ms of
its arrival. Network time is not budgeted. The device check MUST also record how often a Photon
request reaches its 10 s limit (NET-6).

#### Scenario: Manual check: the search lists saved matches and an answer within 50 ms
@android @ios @web
- GIVEN the platform's reference device of PERF-1 (web: the reference laptop in a current Chromium-based browser and in Safari, WEB-21), 20,000 saved places in the app's storage and a timing record of the search page's local work
- WHEN the user types a changed text three times, and three answers of 10 results each arrive from Photon
- THEN the median time from a change of the text to its saved matches listed is at most 50 ms, the median time from an answer's arrival to its entries parsed, saved and listed is at most 50 ms, and the record states how many of the Photon requests reached the 10 s limit of NET-6

### Requirement: PERF-18 Data volume
In the Alps at the reference setup, cold: a location's horizon SHOULD need at most 53 elevation tiles
(about 7 MB), counting every tile it reads, those it shares with the altitude included; a new
screen's overlay SHOULD need at most 70 elevation tiles (about 10 MB); an altitude MUST need at most
4 tiles of zoom 12 (about 140 KiB each). The CI check MUST count the tiles read from the pinned
point and overlay sets of B.11 and fail a count above its limit, also where the limit is a SHOULD.

#### Scenario: The horizon at Interlaken reads at most 53 elevation tiles
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-INT`
- AND the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-12-21 12:00
- WHEN the horizon at the timed view's centre is measured as `horizon`
- THEN the work measured as `horizon` read at most 53 different elevation tiles

#### Scenario: The horizon at Lauterbrunnen reads at most 53 elevation tiles
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-LAU`
- AND the timed view is 400 × 850 pt at map zoom 12 centred on Lauterbrunnen, at 2025-12-21 12:00
- WHEN the horizon at the timed view's centre is measured as `horizon`
- THEN the work measured as `horizon` read at most 53 different elevation tiles

#### Scenario: A new screen's overlay over Lauterbrunnen reads at most 70 elevation tiles
@android @ios @web
- GIVEN the terrain is the pinned tile sets `T-LAU` and `T-LAU-O`
- AND the timed view is 400 × 850 pt at map zoom 12 centred on Lauterbrunnen, at 2025-12-21 12:00
- WHEN the overlay of the timed view is measured as `overlay`
- THEN the work measured as `overlay` read at most 70 different elevation tiles

#### Scenario: A new screen's overlay over Interlaken in June reads at most 70 elevation tiles
@android @ios @web
- GIVEN the terrain is the pinned tile sets `T-INT` and `T-INT-O`
- AND the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-06-21 12:00
- WHEN the overlay of the timed view is measured as `overlay`
- THEN the work measured as `overlay` read at most 70 different elevation tiles

#### Scenario: The altitude at Interlaken reads at most 4 tiles of zoom 12
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-ELE`
- AND the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-12-21 12:00
- WHEN the altitude at the timed view's centre is measured as `altitude`
- THEN the work measured as `altitude` read at most 4 different elevation tiles of zoom 12
- AND the work measured as `altitude` read at most 4 different elevation tiles

### Requirement: PERF-19 Memory
At the reference setup, the reference device MUST NOT stop the app for lack of memory while it
computes a horizon, an overlay of one time or a whole day. It MUST keep the recall of PERF-11. This
MUST be checked on the reference device.

#### Scenario: Manual check: the app is not stopped for lack of memory and keeps its recall
@android @ios @web
- GIVEN the platform's reference device of PERF-1 (web: the reference laptop in a current Chromium-based browser and in Safari, WEB-21) and the reference setup over Lauterbrunnen and over Interlaken
- WHEN the app computes the horizon, the overlay of one time and the whole `Sun & shade` day over Lauterbrunnen for four dates one after another, then the same over Interlaken, and the user then selects each of the four dates at Interlaken again
- THEN the platform never stops the app or the page for lack of memory, and each of the four days at Interlaken is shown again without being computed again

### Requirement: PERF-10 Day after a pan
After a pan by half a screen at zoom 12, with the earlier area's day complete and kept (SHADE-13),
computing the new area's day MUST take at most 80 % of the time of a fresh day of the same area and
date, on the same device. This MUST be checked on the reference device, and on CI as a ratio on
simulated flat terrain (TEST-6), timing only the app's own work, not the waits for tiles.

#### Scenario: The day after a pan takes at most 80 % of a fresh day on flat terrain
@android @ios @web
- GIVEN the timed view is 400 × 850 pt at map zoom 12 centred on Lauterbrunnen, at 2025-12-21 12:00
- WHEN a fresh day of the timed view after a pan by half its width to the east is measured as `fresh`
- AND the day of the timed view after a pan by half its width to the east is measured as `reused`
- THEN the measurement `reused` is at most 0.8 times the measurement `fresh`

#### Scenario: Manual check: the day after a pan takes at most 80 % of a fresh day on the device
@android @ios @web
- GIVEN the platform's reference device of PERF-1 (web: the reference laptop in a current Chromium-based browser and in Safari, and the Android reference phone's browser, WEB-21), the `Timings` debug switch on, the tiles over Lauterbrunnen stored and the day of the reference view at map zoom 12 complete
- WHEN the user pans by half a screen to the east and the new area's day is computed, and then, after a restart without kept days, the same new area's fresh day is computed, three times each
- THEN the median `Day` timing after the pan is at most 80 % of the median `Day` timing of the fresh day
