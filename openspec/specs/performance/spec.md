# performance Specification

## Purpose

The performance guardrails of the app: the reference setup, which budgets CI checks and which are manual checks on the reference device, responsiveness, the time budget of each work, the data volumes, memory, and the website's budgets: section 4.1 of `spec/SPEC.md` (BUDGET-1 to BUDGET-7).

## Requirements

### Requirement: BUDGET-1 Reference setup
The budgets MUST hold on this setup unless a budget says otherwise: a map view of 400 × 850 pt, portrait (340 000 pt²); map zoom 12, and for the overlay of one time 12 and 11 alike; the places Lauterbrunnen, 46.5935° N, 7.9091° E, and Interlaken, 46.6863° N, 7.8632° E; the dates 2025-12-21 and 2025-06-21, zone Europe/Zurich; the resolution `Normal`; on CI, a build machine with at least 2 cores.

#### Scenario: The night overlay keeps its budget at map zoom 11 at Lauterbrunnen in December
@android @ios @web
- GIVEN the timed view is 400 × 850 pt at map zoom 11 centred on Lauterbrunnen, at 2025-12-21 02:00
- WHEN the overlay of the timed view is measured as `night`
- THEN the measurement `night` is at most 20 ms

#### Scenario: The night overlay keeps its budget at map zoom 11 at Interlaken in June
@android @ios @web
- GIVEN the timed view is 400 × 850 pt at map zoom 11 centred on Interlaken, at 2025-06-21 02:00
- WHEN the overlay of the timed view is measured as `night`
- THEN the measurement `night` is at most 20 ms

### Requirement: BUDGET-1 Reference setup – other view sizes
On a device whose map view is within ±15 % of 340 000 pt², the budgets of work over the view (the overlay, its day, their data) MUST scale with the ratio of its area to 340 000 pt².

#### Scenario: The overlay's tile limit scales to 72 tiles for a view of 402 × 874 pt
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-INT-O`
- AND the timed view is 402 × 874 pt at map zoom 12 centred on Interlaken, at 2025-12-21 12:00
- WHEN the overlay of the timed view is measured as `overlay`
- THEN the work measured as `overlay` read at most 72 different elevation tiles

### Requirement: BUDGET-1 Reference setup – Android device
Android: the reference device MUST be a mid-range Android phone with 8 cores, released in the last 3 years.

#### Scenario: Manual check: the Android budgets are measured on the reference phone
@android
- GIVEN the Android phone on which the manual checks of the budgets are run
- WHEN its model, its number of cores and its release date are looked up
- THEN it is a mid-range Android phone with 8 cores, released in the last 3 years

### Requirement: BUDGET-1 Reference setup – iOS device
iOS: the reference device MUST be an iPhone of similar single-core speed.

#### Scenario: Manual check: the iOS budgets are measured on an iPhone of similar single-core speed
@ios
- GIVEN the iPhone on which the manual checks of the budgets are run, and the Android reference phone of BUDGET-1
- WHEN the single-core speed of both is looked up in the same published benchmark
- THEN the iPhone's single-core speed is similar to the Android reference phone's

### Requirement: BUDGET-1 Reference setup – web device
Web: the reference device MUST be a laptop with 4 cores, in a current Chromium-based browser and in Safari.

#### Scenario: Manual check: the website's budgets are measured on the reference laptop in both browsers
@web
- GIVEN the laptop on which the manual checks of the website's budgets are run
- WHEN its number of cores and the browsers used for the checks are looked up
- THEN it is a laptop with 4 cores, and each check is run in a current Chromium-based browser and in Safari

### Requirement: BUDGET-2 Checks
CI MUST check only budgets of 20 ms or less for computations on data already in memory, and ratios measured in the same run; these timing tests MUST run one after another in a job of their own and give the same verdict in every run.
Data volumes MUST be checked on CI by counting the tiles read.

#### Scenario: A timing test measured twice in one run gives the same verdict
@android @ios @web
- GIVEN the timed view is 400 × 850 pt at map zoom 12 centred on Lauterbrunnen, at 2025-12-21 12:00
- WHEN the sun position, events and day length at the timed view's centre is measured as `first`
- AND the sun position, events and day length at the timed view's centre is measured as `second`
- THEN the measurement `first` is at most 5 ms
- AND the measurement `second` is at most 5 ms

### Requirement: BUDGET-2 Checks – device checks
Every other time budget MUST be a manual check on the reference device, read from the debug timings or from timing records of the same quantities, as the median of 3 runs, at least once per platform.

#### Scenario: Manual check: the debug timings and the timing records give the quantities of the device budgets
@android @ios @web
- GIVEN the reference device of BUDGET-1 (web: the reference laptop, in a current Chromium-based browser and in Safari), online, with the `Timings` debug switch on and the resolution `Normal`
- WHEN the user centres the map on Lauterbrunnen at map zoom 12, selects `Sun & shade`, waits until the progress reads `100 %` and opens the timing records that the documents name
- THEN the debug box gives a duration for the last horizon with the part spent on tiles, for the sun periods, for the overlay and for the whole day, and the timing records give the durations of the device budgets of BUDGET-3 and BUDGET-4 that the debug box does not give

### Requirement: BUDGET-3 Responsive
While the user pans the map or drags or flings the time tape, two frames MUST never be more than 100 ms apart, whatever runs in the background; the map SHOULD follow at the display's frame rate.
Storage and network MUST never block the interaction.

#### Scenario: The map and the time tape follow the user while every tile request is pending
@android @ios @web
- GIVEN every map tile is not answered
- AND every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user pans the map to 46.6863° N, 7.8900° E
- THEN the map centre is 46.6863° N, 7.8900° E
- AND `#sunshine-headline` shows `Sunshine …`
- WHEN the user drags the time tape until the needle is at 13:00
- THEN `#selected-time` shows `13:00`

#### Scenario: Manual check: panning keeps frames within 100 ms while a whole day computes
@android @ios @web
- GIVEN the reference device of BUDGET-1 (web: the website in the Android reference phone's browser, BUDGET-7), online, at Lauterbrunnen at map zoom 12 with the resolution `Normal`, and a recording of the frame times running
- WHEN the user selects `Sun & shade` and, while the day computes, pans the map for 10 s over areas not shown before, so that tiles are fetched and kept
- THEN no two frames of the recording are more than 100 ms apart, and the frame rate reached is noted against the display's frame rate, which the map SHOULD follow

#### Scenario: Manual check: dragging and flinging the time tape keeps frames within 100 ms
@android @ios @web
- GIVEN the reference device of BUDGET-1 (web: the website in the Android reference phone's browser, BUDGET-7), online, at Lauterbrunnen at map zoom 12 with the resolution `Normal`, and a recording of the frame times running
- WHEN the user selects `Sun & shade` and, while the day computes, drags the time tape back and forth for 10 s and then flings it three times
- THEN no two frames of the recording are more than 100 ms apart

### Requirement: BUDGET-3 Responsive – location button
A tap on the location button MUST show its new state, and start the map's move, within one frame (16 ms).

#### Scenario: Manual check: the location button answers a tap within one frame
@android @ios @web
- GIVEN the reference device of BUDGET-1 (web: the website in the Android reference phone's browser, BUDGET-7), with location access allowed, the map screen shown and a recording of the frame times and of the taps running
- WHEN the user taps the location button while it is idle, and again while it is ready with the map moved away from the user's position, three times each
- THEN the median of the three times from the tap to the frame that shows the button's new state is at most 16 ms, and so is the median of the three times from the tap on the ready button to the first frame of the map's move

### Requirement: BUDGET-3 Responsive – pages
Opening or leaving a page SHOULD take at most 100 ms; this MUST be checked on the reference device (BUDGET-2).

#### Scenario: Manual check: a page opens and closes within 100 ms
@android @ios @web
- GIVEN the reference device of BUDGET-1 (web: the website in the Android reference phone's browser, BUDGET-7), with the map screen shown and a recording of the frame times and of the taps running
- WHEN the user opens and leaves `Settings`, `Search` and `Custom resolution`, and in the apps `Offline maps`, three times each
- THEN for each page the median of the three times from the tap to the page shown, and from back to the map or the page below shown, is noted, and SHOULD be at most 100 ms

### Requirement: BUDGET-4 Work
Each budget MUST run from the moment the work can start (for terrain work, the camera at rest).
The sun position, events and day length for a new time or location MUST be ready within 5 ms, checked on CI and on the reference device.

#### Scenario: The sun position, events and day length at Interlaken in December take at most 5 ms
@android @ios @web
- GIVEN the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-12-21 12:00
- WHEN the sun position, events and day length at the timed view's centre is measured as `sun`
- THEN the measurement `sun` is at most 5 ms

#### Scenario: The sun position, events and day length at Lauterbrunnen in June take at most 5 ms
@android @ios @web
- GIVEN the timed view is 400 × 850 pt at map zoom 12 centred on Lauterbrunnen, at 2025-06-21 12:00
- WHEN the sun position, events and day length at the timed view's centre is measured as `sun`
- THEN the measurement `sun` is at most 5 ms

#### Scenario: Manual check: the sun position, events and day length within 5 ms
@android @ios @web
- GIVEN the reference device of BUDGET-1 (web: the reference laptop, in a current Chromium-based browser and in Safari), with the map at Lauterbrunnen at map zoom 12, the date 2025-12-21 and the timing records on
- WHEN the user changes the selected time three times, then moves the map three times, the last time to Interlaken, and selects 2025-06-21, and reads from the timing records each duration of the sun position, events and day length
- THEN the median of the three durations for a new time is at most 5 ms, and so is the median of the three for a new location

### Requirement: BUDGET-4 Work – altitude
The altitude, with its tiles in memory, MUST be ready in less than 0.1 ms, checked on CI.

#### Scenario: The altitude at a four-tile corner is ready in under 0.1 ms with its tiles held
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-ELE`
- AND the timed view is 400 × 850 pt at map zoom 12 centred on 46.55886° N, 7.91016° E, at 2025-12-21 12:00
- WHEN the altitude at the timed view's centre is measured as `corner`
- THEN the measurement `corner` is less than 0.1 ms
- AND the work measured as `corner` read at most 4 different elevation tiles of zoom 12

#### Scenario: The altitude at Interlaken is ready in under 0.1 ms with its tiles held
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-INT`
- AND the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-12-21 12:00
- WHEN the altitude at the timed view's centre is measured as `altitude`
- THEN the measurement `altitude` is less than 0.1 ms

#### Scenario: The altitude at Lauterbrunnen is ready in under 0.1 ms with its tiles held
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-LAU`
- AND the timed view is 400 × 850 pt at map zoom 12 centred on Lauterbrunnen, at 2025-06-21 12:00
- WHEN the altitude at the timed view's centre is measured as `altitude`
- THEN the measurement `altitude` is less than 0.1 ms

### Requirement: BUDGET-4 Work – horizon
The horizon MUST be ready within 300 ms with its tiles in memory, and within 2 s with its tiles in storage (up to 53), each from the camera at rest and checked on the reference device.

#### Scenario: Manual check: the horizon within 300 ms with its tiles in memory
@android @ios @web
- GIVEN the reference device of BUDGET-1 (web: the reference laptop, in a current Chromium-based browser and in Safari), with the `Timings` debug switch on, the resolution `Normal`, the date 2025-12-21, and the map at Lauterbrunnen at map zoom 12 until its horizon is shown, so that the elevation tiles around it are in memory
- WHEN the user moves the crosshair by a few points to a new location and lets the camera rest, three times, reading the horizon's duration in the debug box each time, and repeats this at Interlaken and on 2025-06-21
- THEN at each place and date the median of the three horizon durations, from the camera at rest, is at most 300 ms

#### Scenario: Manual check: the horizon within 2 s with its tiles in storage
@android @ios @web
- GIVEN the reference device of BUDGET-1 (web: the reference laptop, in a current Chromium-based browser and in Safari), with the `Timings` debug switch on, and the elevation tiles around Lauterbrunnen and Interlaken in storage and not in memory: each place was shown online at map zoom 12 until its horizon was ready, and the app was then closed (web: the tiles are in the browser's cache and the tab was closed)
- WHEN the user starts the app at Lauterbrunnen and reads the horizon's duration in the debug box, three times, closing the app in between, and does the same at Interlaken
- THEN at each place the median of the three horizon durations, from the camera at rest, is at most 2 s

### Requirement: BUDGET-4 Work – horizon with tiles unavailable
The horizon with tiles unavailable (offline) MUST take at most 1.1 times the same horizon online, checked on CI.

#### Scenario: The offline horizon at Interlaken takes at most 1.1 times the online one
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-INT`
- AND the device is offline
- AND the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-12-21 12:00
- WHEN the horizon at the timed view's centre is measured as `offline`
- AND the device goes online
- AND the horizon at the timed view's centre is measured as `online`
- THEN the measurement `offline` is at most 1.1 times the measurement `online`

#### Scenario: The offline horizon at Lauterbrunnen takes at most 1.1 times the online one
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-LAU`
- AND the device is offline
- AND the timed view is 400 × 850 pt at map zoom 12 centred on Lauterbrunnen, at 2025-06-21 12:00
- WHEN the horizon at the timed view's centre is measured as `offline`
- AND the device goes online
- AND the horizon at the timed view's centre is measured as `online`
- THEN the measurement `offline` is at most 1.1 times the measurement `online`

#### Scenario: The horizon at Interlaken with its far tiles unavailable takes at most 1.1 times the complete one
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-INT`
- AND every elevation tile of zoom 10 and 11 is answered with HTTP 500
- AND the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-12-21 12:00
- WHEN the horizon at the timed view's centre is measured as `partial`
- AND every elevation tile of zoom 10 and 11 is answered normally again
- AND the horizon at the timed view's centre is measured as `complete`
- THEN the measurement `partial` is at most 1.1 times the measurement `complete`

### Requirement: BUDGET-4 Work – sun periods
The sun periods of a day, from a computed horizon, MUST be ready within 50 ms, checked on the reference device.

#### Scenario: Manual check: the sun periods of a day within 50 ms
@android @ios @web
- GIVEN the reference device of BUDGET-1 (web: the reference laptop, in a current Chromium-based browser and in Safari), with the `Timings` debug switch on and the map at Lauterbrunnen at map zoom 12 with its horizon computed
- WHEN the user selects 2025-12-21, 2025-06-21 and a third date in turn, reading the sun periods' duration in the debug box each time, and does the same at Interlaken
- THEN at each place the median of the three sun period durations is at most 50 ms

### Requirement: BUDGET-4 Work – overlay of one time
The overlay of one time, with its tiles in memory, at zoom 12 and 11, MUST be ready within 250 ms at `Fast`, 500 ms at `Normal` and 1 s at `Detailed`; with its tiles in storage (about 70), within 3 s.
Each MUST be checked on the reference device.

#### Scenario: Manual check: the overlay of one time within 250 ms at Fast
@android @ios @web
- GIVEN the reference device of BUDGET-1 (web: the reference laptop, in a current Chromium-based browser and in Safari), with the `Timings` debug switch on, the resolution `Fast`, `Sun & shade` selected at a time of daylight, and the map at Lauterbrunnen at map zoom 12 until the day of 2025-12-21 is computed, so that the view's elevation tiles are in memory
- WHEN the user selects a date not yet computed, three times, among them 2025-06-21, reading the overlay's duration in the debug box each time, and repeats this at map zoom 11 and at Interlaken
- THEN in each setting the median of the three overlay durations is at most 250 ms, scaled with the ratio of the map view's area to 340 000 pt² where the view is within ±15 % of it

#### Scenario: Manual check: the overlay of one time within 500 ms at Normal
@android @ios @web
- GIVEN the reference device of BUDGET-1 (web: the reference laptop, in a current Chromium-based browser and in Safari), with the `Timings` debug switch on, the resolution `Normal`, `Sun & shade` selected at a time of daylight, and the map at Lauterbrunnen at map zoom 12 until the day of 2025-12-21 is computed, so that the view's elevation tiles are in memory
- WHEN the user selects a date not yet computed, three times, among them 2025-06-21, reading the overlay's duration in the debug box each time, and repeats this at map zoom 11 and at Interlaken
- THEN in each setting the median of the three overlay durations is at most 500 ms, scaled with the ratio of the map view's area to 340 000 pt² where the view is within ±15 % of it

#### Scenario: Manual check: the overlay of one time within 1 s at Detailed
@android @ios @web
- GIVEN the reference device of BUDGET-1 (web: the reference laptop, in a current Chromium-based browser and in Safari), with the `Timings` debug switch on, the resolution `Detailed`, `Sun & shade` selected at a time of daylight, and the map at Lauterbrunnen at map zoom 12 until the day of 2025-12-21 is computed, so that the view's elevation tiles are in memory
- WHEN the user selects a date not yet computed, three times, among them 2025-06-21, reading the overlay's duration in the debug box each time, and repeats this at map zoom 11 and at Interlaken
- THEN in each setting the median of the three overlay durations is at most 1 s, scaled with the ratio of the map view's area to 340 000 pt² where the view is within ±15 % of it

#### Scenario: Manual check: the overlay of one time within 3 s with its tiles in storage
@android @ios @web
- GIVEN the reference device of BUDGET-1 (web: the reference laptop, in a current Chromium-based browser and in Safari), with the `Timings` debug switch on, the resolution `Normal`, and the elevation tiles of the views at Lauterbrunnen and at Interlaken at map zoom 12 in storage and not in memory: each view was shown online with `Sun & shade` until its day was computed, and the app was then closed (web: the tiles are in the browser's cache and the tab was closed)
- WHEN the user starts the app at Lauterbrunnen at a time of daylight, selects `Sun & shade` and reads the overlay's duration in the debug box, three times, closing the app in between, and does the same at Interlaken
- THEN at each place the median of the three overlay durations is at most 3 s, scaled with the ratio of the map view's area to 340 000 pt² where the view is within ±15 % of it

### Requirement: BUDGET-4 Work – overlay at night
The overlay of one time at night (SKY-4) MUST be ready within 20 ms, checked on CI and on the reference device.

#### Scenario: The night overlay at Interlaken in December takes at most 20 ms and reads no tile
@android @ios @web
- GIVEN the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-12-21 02:00
- WHEN the overlay of the timed view is measured as `night`
- THEN the measurement `night` is at most 20 ms
- AND the work measured as `night` read no different elevation tiles

#### Scenario: The night overlay at Lauterbrunnen in June takes at most 20 ms and reads no tile
@android @ios @web
- GIVEN the timed view is 400 × 850 pt at map zoom 12 centred on Lauterbrunnen, at 2025-06-21 02:00
- WHEN the overlay of the timed view is measured as `night`
- THEN the measurement `night` is at most 20 ms
- AND the work measured as `night` read no different elevation tiles

#### Scenario: Manual check: the overlay of one time at night within 20 ms
@android @ios @web
- GIVEN the reference device of BUDGET-1 (web: the reference laptop, in a current Chromium-based browser and in Safari), with the `Timings` debug switch on, the resolution `Normal`, the selected time 02:00, and the map at Lauterbrunnen at map zoom 12 with `Sun & shade` selected
- WHEN the user selects a date not yet computed, three times, among them 2025-12-21 and 2025-06-21, reading the overlay's duration in the debug box each time, and repeats this at map zoom 11
- THEN at each zoom the median of the three overlay durations is at most 20 ms, scaled with the ratio of the map view's area to 340 000 pt² where the view is within ±15 % of it

### Requirement: BUDGET-4 Work – showing what is computed
Showing an overlay step already computed, after a change of time, date, toggle or return to the app, MUST take at most 100 ms.
A tape step's colour MUST show at most 100 ms after its state is known.
Showing a kept day again MUST take at most 100 ms, for each of the 4 most recently used days.
Each MUST be checked on the reference device.

#### Scenario: Manual check: an overlay step already computed shows within 100 ms
@android @ios @web
- GIVEN the reference device of BUDGET-1 (web: the reference laptop, in a current Chromium-based browser and in Safari), with the timing records on, the resolution `Normal`, and `Sun & shade` at Lauterbrunnen at map zoom 12 with the days of 2025-12-21 and of 2025-06-21 computed
- WHEN the user drags the time tape to another step, selects the other date, switches the overlay to `Off` and back to `Sun & shade`, and leaves the app and returns to it, three times each
- THEN for each of the four changes the median of the three times from the change to the shown overlay, read from the timing records, is at most 100 ms

#### Scenario: Manual check: a tape step shows its colour within 100 ms of its state
@android @ios @web
- GIVEN the reference device of BUDGET-1 (web: the reference laptop, in a current Chromium-based browser and in Safari), with the timing records on and the map at Lauterbrunnen at map zoom 12 on 2025-12-21
- WHEN the user moves the crosshair to a new location and lets the camera rest, three times, while the timing records note for every tape step when its state is known and when its colour is shown
- THEN the median over the three runs of the longest time from a step's known state to its shown colour is at most 100 ms

#### Scenario: Manual check: each of the 4 most recently used days shows again within 100 ms
@android @ios @web
- GIVEN the reference device of BUDGET-1 (web: the reference laptop, in a current Chromium-based browser and in Safari), with the timing records on, the resolution `Normal`, and `Sun & shade` at Lauterbrunnen at map zoom 12 with the days of four dates computed one after another, among them 2025-12-21 and 2025-06-21
- WHEN the user selects each of the four dates again, three times, reading from the timing records the time until the day's overlay is shown
- THEN for each of the four days the median of the three times is at most 100 ms

### Requirement: BUDGET-4 Work – whole day
The whole day of the overlay, with its tiles in storage, SHOULD be ready within 110 s; this MUST be checked on the reference device (BUDGET-2).

#### Scenario: Manual check: the whole day of the overlay within 110 s with its tiles in storage
@android @ios @web
- GIVEN the reference device of BUDGET-1 (web: the reference laptop, in a current Chromium-based browser and in Safari), with the `Timings` debug switch on, the resolution `Normal`, and the elevation tiles of the view at Lauterbrunnen at map zoom 12 in storage and not in memory: the view was shown online with `Sun & shade` until its day was computed, and the app was then closed (web: the tiles are in the browser's cache and the tab was closed)
- WHEN the user starts the app at that view on 2025-12-21, selects `Sun & shade`, waits until the progress reads `100 %` and reads the whole day's duration in the debug box, three times, closing the app in between, and does the same on 2025-06-21 and at Interlaken
- THEN in each setting the median of the three whole-day durations is noted, and SHOULD be at most 110 s, scaled with the ratio of the map view's area to 340 000 pt² where the view is within ±15 % of it

### Requirement: BUDGET-4 Work – day after a pan
The day after a pan of half a screen, with the earlier day kept, MUST take at most 80 % of a fresh day, checked on the reference device and, as a ratio on flat terrain, on CI.

#### Scenario: On flat terrain the day after a pan by half a screen takes at most 80 % of a fresh day
@android @ios @web
- GIVEN the terrain is a plain at 500 m
- AND the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-12-21 12:00
- WHEN the day of the timed view after a pan by half its width to the east is measured as `panned`
- AND a fresh day of the timed view after a pan by half its width to the east is measured as `fresh`
- THEN the measurement `panned` is at most 0.8 times the measurement `fresh`

#### Scenario: Manual check: the day after a pan of half a screen within 80 % of a fresh day
@android @ios @web
- GIVEN the reference device of BUDGET-1 (web: the reference laptop, in a current Chromium-based browser and in Safari), with the `Timings` debug switch on, the resolution `Normal`, and `Sun & shade` at Lauterbrunnen at map zoom 12 on 2025-12-21 with the whole day computed
- WHEN the user pans the map by half a screen, waits until the progress reads `100 %` and reads the whole day's duration in the debug box, then closes the app, starts it at the panned view, selects `Sun & shade` and reads the whole day's duration of that fresh day, three times, each time from a day computed before the pan
- THEN the median of the three durations after the pan is at most 80 % of the median of the three durations of the fresh day

### Requirement: BUDGET-4 Work – place search
Matching the saved places to a changed text, with 20 000 saved places, MUST take at most 50 ms.
An answer of 10 results MUST be parsed, saved and listed within 50 ms.
Each MUST be checked on the reference device.

#### Scenario: Manual check: saved places match a changed text within 50 ms
@android @ios @web
- GIVEN the reference device of BUDGET-1 (web: the reference laptop, in a current Chromium-based browser and in Safari), with 20 000 saved places in the app, filled as the documents describe, the timing records on and the `Search` page open
- WHEN the user types a text of three letters that starts a word of some saved places, and changes it by one letter, three times
- THEN the median of the three times from the change of the text to the listed saved places, read from the timing records, is at most 50 ms

#### Scenario: Manual check: an answer of 10 results is parsed, saved and listed within 50 ms
@android @ios @web
- GIVEN the reference device of BUDGET-1 (web: the reference laptop, in a current Chromium-based browser and in Safari), online, with the timing records on and the `Search` page open
- WHEN the user searches, three times, for a text that it has not searched before and whose answer holds 10 results
- THEN the median of the three times from the answer's arrival until its results are parsed, saved and listed, read from the timing records, is at most 50 ms

### Requirement: BUDGET-5 Data volume
In the Alps, at the reference setup, with nothing stored, an altitude MUST read at most 4 elevation tiles of zoom 12.
CI MUST count the tiles read from the pinned tile sets of `spec/testdata/`; a count above its limit MUST fail.

#### Scenario: The altitude at Interlaken reads at most 4 elevation tiles of zoom 12
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-INT`
- AND the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-12-21 12:00
- WHEN the altitude at the timed view's centre is measured as `altitude`
- THEN the work measured as `altitude` read at most 4 different elevation tiles of zoom 12

#### Scenario: The altitude at Lauterbrunnen reads at most 4 elevation tiles of zoom 12
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-LAU`
- AND the timed view is 400 × 850 pt at map zoom 12 centred on Lauterbrunnen, at 2025-06-21 12:00
- WHEN the altitude at the timed view's centre is measured as `altitude`
- THEN the work measured as `altitude` read at most 4 different elevation tiles of zoom 12

### Requirement: BUDGET-5 Data volume – horizon
In the Alps, at the reference setup, with nothing stored, a horizon SHOULD read at most 53 elevation tiles (about 7 MB).
CI MUST count the tiles read from the pinned tile sets of `spec/testdata/`; a count above 53 MUST fail, although the limit is a SHOULD.

#### Scenario: The horizon at Interlaken in December reads at most 53 elevation tiles
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-INT`
- AND the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-12-21 12:00
- WHEN the horizon at the timed view's centre is measured as `horizon`
- THEN the work measured as `horizon` read at most 53 different elevation tiles

#### Scenario: The horizon at Interlaken in June reads at most 53 elevation tiles
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-INT`
- AND the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-06-21 12:00
- WHEN the horizon at the timed view's centre is measured as `horizon`
- THEN the work measured as `horizon` read at most 53 different elevation tiles

#### Scenario: The horizon at Lauterbrunnen in December reads at most 53 elevation tiles
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-LAU`
- AND the timed view is 400 × 850 pt at map zoom 12 centred on Lauterbrunnen, at 2025-12-21 12:00
- WHEN the horizon at the timed view's centre is measured as `horizon`
- THEN the work measured as `horizon` read at most 53 different elevation tiles

#### Scenario: The horizon at Lauterbrunnen in June reads at most 53 elevation tiles
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-LAU`
- AND the timed view is 400 × 850 pt at map zoom 12 centred on Lauterbrunnen, at 2025-06-21 12:00
- WHEN the horizon at the timed view's centre is measured as `horizon`
- THEN the work measured as `horizon` read at most 53 different elevation tiles

### Requirement: BUDGET-5 Data volume – overlay
In the Alps, at the reference setup, with nothing stored, a new screen's overlay SHOULD read at most 70 elevation tiles (about 10 MB).
CI MUST count the tiles read from the pinned tile sets of `spec/testdata/`; a count above 70 MUST fail, although the limit is a SHOULD.

#### Scenario: The overlay at Interlaken in December reads at most 70 elevation tiles
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-INT-O`
- AND the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-12-21 12:00
- WHEN the overlay of the timed view is measured as `overlay`
- THEN the work measured as `overlay` read at most 70 different elevation tiles

#### Scenario: The overlay at Interlaken in June reads at most 70 elevation tiles
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-INT-O`
- AND the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-06-21 12:00
- WHEN the overlay of the timed view is measured as `overlay`
- THEN the work measured as `overlay` read at most 70 different elevation tiles

#### Scenario: The overlay at Lauterbrunnen in December reads at most 70 elevation tiles
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-LAU-O`
- AND the timed view is 400 × 850 pt at map zoom 12 centred on Lauterbrunnen, at 2025-12-21 12:00
- WHEN the overlay of the timed view is measured as `overlay`
- THEN the work measured as `overlay` read at most 70 different elevation tiles

#### Scenario: The overlay at Lauterbrunnen in June reads at most 70 elevation tiles
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-LAU-O`
- AND the timed view is 400 × 850 pt at map zoom 12 centred on Lauterbrunnen, at 2025-06-21 12:00
- WHEN the overlay of the timed view is measured as `overlay`
- THEN the work measured as `overlay` read at most 70 different elevation tiles

### Requirement: BUDGET-6 Memory
On the reference device the app MUST never be stopped for lack of memory while it computes a horizon, an overlay or a whole day, and it MUST keep the recall of BUDGET-4.

#### Scenario: Manual check: the app is never stopped for lack of memory and keeps its recall
@android @ios @web
- GIVEN the reference device of BUDGET-1 (web: the reference laptop, in a current Chromium-based browser and in Safari), online, with the timing records on, the resolution `Normal` and the map at map zoom 12
- WHEN the user computes the whole `Sun & shade` day at Lauterbrunnen on 2025-12-21 and on 2025-06-21 and at Interlaken on both dates, one after another, each until the progress reads `100 %`, and then selects again each of the 4 most recently used days
- THEN the system never stopped the app (web: the tab never crashed or reloaded), and each of the 4 days shows again within 100 ms

### Requirement: BUDGET-7 Web
Web: the website MUST meet the responsiveness of BUDGET-3 in the Android reference phone's browser, and every other budget on the web reference laptop.
In the phone's browser it MUST also meet the time budgets of BUDGET-4 from the horizon down to the showing of kept days at twice their value; ratios and data volumes MUST stay as they are.

#### Scenario: Manual check: the website's horizon and sun periods at twice their budgets in the phone's browser
@web
- GIVEN the website in the Android reference phone's browser, with the `Timings` debug switch on, the resolution `Normal`, and the map at Lauterbrunnen at map zoom 12 on 2025-12-21
- WHEN the user reads the horizon's duration in the debug box after moving the crosshair by a few points with the elevation tiles in memory, and after loading the page again with the tiles in the browser's cache, and the sun periods' duration after selecting another date, three times each
- THEN the median of the three horizon durations is at most 600 ms with the tiles in memory and at most 4 s with the tiles in the browser's cache, and the median of the three sun period durations is at most 100 ms

#### Scenario: Manual check: the website's overlay of one time at twice its budgets in the phone's browser
@web
- GIVEN the website in the Android reference phone's browser, with the `Timings` debug switch on, and `Sun & shade` selected at Lauterbrunnen at map zoom 12
- WHEN the user reads the overlay's duration in the debug box after selecting a date not yet computed, three times each: at `Fast`, `Normal` and `Detailed` with the elevation tiles in memory, at map zoom 12 and 11, at a time of daylight; at `Normal` at 02:00; and at `Normal` after loading the page again with the tiles in the browser's cache
- THEN the median of the three overlay durations is at most 500 ms at `Fast`, 1 s at `Normal` and 2 s at `Detailed`, 40 ms at night and 6 s with the tiles in the browser's cache, each scaled with the ratio of the map view's area to 340 000 pt² where the view is within ±15 % of it

#### Scenario: Manual check: the website shows what is computed at twice its budgets in the phone's browser
@web
- GIVEN the website in the Android reference phone's browser, with the timing records on, the resolution `Normal`, and `Sun & shade` at Lauterbrunnen at map zoom 12 with the days of four dates computed one after another
- WHEN the user drags the time tape to another step, selects another of the four dates, switches the overlay to `Off` and back, leaves the page and returns to it, and moves the crosshair to a new location, three times each
- THEN the median of the three times is at most 200 ms from each change to the shown overlay step, from the selection of each of the 4 kept days to its shown overlay, and from a tape step's known state to its shown colour

#### Scenario: Manual check: the website's whole day at twice its budget in the phone's browser
@web
- GIVEN the website in the Android reference phone's browser, with the `Timings` debug switch on, the resolution `Normal`, and the elevation tiles of the view at Lauterbrunnen at map zoom 12 in the browser's cache
- WHEN the user loads the page at that view, selects `Sun & shade`, waits until the progress reads `100 %` and reads the whole day's duration in the debug box, three times, on 2025-12-21 and on 2025-06-21
- THEN the median of the three whole-day durations is noted, and SHOULD be at most 220 s, scaled with the ratio of the map view's area to 340 000 pt² where the view is within ±15 % of it

#### Scenario: Manual check: the website's day after a pan keeps its ratio in the phone's browser
@web
- GIVEN the website in the Android reference phone's browser, with the `Timings` debug switch on, the resolution `Normal`, and `Sun & shade` at Lauterbrunnen at map zoom 12 on 2025-12-21 with the whole day computed
- WHEN the user pans the map by half a screen, waits until the progress reads `100 %` and reads the whole day's duration in the debug box, then loads the page again at the panned view, selects `Sun & shade` and reads the whole day's duration of that fresh day, three times, each time from a day computed before the pan
- THEN the median of the three durations after the pan is at most 80 % of the median of the three durations of the fresh day
