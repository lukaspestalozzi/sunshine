# performance Specification

## Purpose

The time, data and memory budgets and how each is checked (spec/SPEC.md 5.3).

## Requirements

### Requirement: PERF-1 Reference setup: parameters and devices
Every budget of section 5.3 MUST be met on the reference setup unless its requirement names another: a 400 × 850 pt portrait map area, map zoom 12.0 (11.0 where stated), Lauterbrunnen and Interlaken, 2025-12-21 and 2025-06-21 in Europe/Zurich, `Normal` unless stated, on the reference devices: a mid-range 8-core Android phone released in the last 3 years, an iPhone of similar single-core speed, a 4-core laptop and the Android phone's browser (WEB-21).

#### Scenario: Manual check: the Android reference phone qualifies
- **PLATFORMS** @android
- **GIVEN** the phone chosen as the Android reference device
- **WHEN** the person reads its release date and number of processor cores from the manufacturer's data sheet, and measures its map area with Sunshine in portrait as the window's width × height in pt (dp)
- **THEN** it is a mid-range phone released within the last 3 years with 8 processor cores, and its map area lies between 289 000 and 391 000 pt²

#### Scenario: Manual check: the iOS reference iPhone qualifies
- **PLATFORMS** @ios
- **GIVEN** the iPhone chosen as the iOS reference device and the Android reference phone
- **WHEN** the person compares the single-core scores of both in the same published benchmark and measures the iPhone's map area with Sunshine in portrait as width × height in pt
- **THEN** the iPhone's single-core score lies within ±15 % of the Android reference phone's, and its map area lies between 289 000 and 391 000 pt²

#### Scenario: Manual check: the web reference devices qualify
- **PLATFORMS** @web
- **GIVEN** the laptop chosen as the web reference device and the Android reference phone
- **WHEN** the person reads the laptop's number of processor cores and the versions of its browsers
- **THEN** the laptop has 4 cores and runs a current Chromium-based browser and a current Safari, and the Android reference phone runs a current Chromium-based browser for the budgets that WEB-21 assigns to it

### Requirement: PERF-1 Reference setup: reference screen
A device whose visible map area is within ±15 % of 340 000 pt² (289 000 to 391 000 pt²) SHALL count as having the reference screen. On it, the budgets of work over the visible area (the overlay, its day and their data volume) MUST be multiplied by the ratio of its area to 340 000 pt².

#### Scenario: Manual check: a 411 × 891 pt phone scales the Normal overlay budget to 538.5 ms
- **PLATFORMS** @android
- **GIVEN** an Android phone whose map area in portrait is 411 × 891 pt (366 201 pt², ratio 1.077), with Sunshine at Lauterbrunnen (search `46.5935, 7.9091`), map zoom 12.0, `Shade resolution` `Normal` and the debug switch `Timings` on
- **WHEN** the person selects `Sun & shade`, waits for the overlay, selects the next day in the date dialog so that the overlay of the same time on a new date is computed for the whole visible area with its tiles held (a moved map would reuse the cells of the earlier area, SHADE-14), and repeats this twice more
- **THEN** the phone counts as having the reference screen, and the median of the three `Grid` values of the line `Grid <t>, image <t>` is at most 538.5 ms

#### Scenario: Manual check: a 402 × 874 pt iPhone scales the Normal overlay budget to 516.7 ms
- **PLATFORMS** @ios
- **GIVEN** an iPhone whose map area in portrait is 402 × 874 pt (351 348 pt², ratio 1.0334), with Sunshine at Lauterbrunnen (search `46.5935, 7.9091`), map zoom 12.0, `Shade resolution` `Normal` and the debug switch `Timings` on
- **WHEN** the person selects `Sun & shade`, waits for the overlay, selects the next day in the date dialog so that the overlay of the same time on a new date is computed for the whole visible area with its tiles held (a moved map would reuse the cells of the earlier area, SHADE-14), and repeats this twice more
- **THEN** the iPhone counts as having the reference screen, and the median of the three `Grid` values of the line `Grid <t>, image <t>` is at most 516.7 ms

### Requirement: PERF-1 Reference setup: CI checks
A CI check MUST be an automated test on a build machine of at least 2 cores that takes the fastest of at least 3 runs after 2 warm-up runs. It SHALL check only absolute budgets of 20 ms and less of pure computations on data already in memory, and ratios measured on the same machine in the same run. Budgets of data volume SHALL be checked by counting requests and bytes, not by timing.

#### Scenario: A CI budget is the fastest of 3 runs after 2 warm-up runs, at Lauterbrunnen in June
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-06-21 12:00"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **THEN** the fastest of 3 runs after 2 warm-up runs of "the sun position, events and day length for a new time or location" takes at most 5 ms

### Requirement: PERF-1 Reference setup: device checks
A device check MUST be a manual check (TEST-8) on the reference device, read from the debug box's timings (DEBUG-4) or from timing records of the same quantities, taking the median of 3 runs. Every device budget SHALL be checked at least once on each platform.

#### Scenario: Manual check: device timings are read from the debug box on Android
- **PLATFORMS** @android
- **GIVEN** the Android reference phone with Sunshine at Lauterbrunnen (search `46.5935, 7.9091`), map zoom 12.0, and the debug switch `Timings` on
- **WHEN** the person taps the map 20 pt right of the crosshair three times, waiting each time until the headline shows the sun periods, and notes the line `Horizon <t> (tiles <t>)` after each tap
- **THEN** the debug box shows the line `Horizon <t> (tiles <t>)` with a new duration after each tap, and the person records the median of the three durations as the device value

#### Scenario: Manual check: device timings are read from the debug box on iOS
- **PLATFORMS** @ios
- **GIVEN** the iOS reference iPhone with Sunshine at Lauterbrunnen (search `46.5935, 7.9091`), map zoom 12.0, and the debug switch `Timings` on
- **WHEN** the person taps the map 20 pt right of the crosshair three times, waiting each time until the headline shows the sun periods, and notes the line `Horizon <t> (tiles <t>)` after each tap
- **THEN** the debug box shows the line `Horizon <t> (tiles <t>)` with a new duration after each tap, and the person records the median of the three durations as the device value

#### Scenario: Manual check: device timings are read from the debug box on the web
- **PLATFORMS** @web
- **GIVEN** the web reference laptop with the website open in a current Chromium-based browser at Lauterbrunnen (search `46.5935, 7.9091`), map zoom 12.0, a 400 × 850 px viewport, and the debug switch `Timings` on
- **WHEN** the person clicks the map 20 px right of the crosshair three times, waiting each time until the headline shows the sun periods, and notes the line `Horizon <t> (tiles <t>)` after each click
- **THEN** the debug box shows the line `Horizon <t> (tiles <t>)` with a new duration after each click, and the person records the median of the three durations as the device value

### Requirement: PERF-2 Responsive map: frames during gestures
While any computation of section 5.3 runs, the map SHOULD follow pans, zooms and time-tape drags at the display's frame rate, and the tape SHOULD scroll, fling and snap without dropped frames. While the user pans the map or drags or flings the time tape, the interval between two successive frames MUST NOT exceed 100 ms. Check: device.

#### Scenario: Manual check: frames stay within 100 ms while a day computes on Android
- **PLATFORMS** @android
- **GIVEN** the Android reference phone with Sunshine at Lauterbrunnen (search `46.5935, 7.9091`), map zoom 12.0, `Sun & shade` selected and its day being computed (the progress below 100 %), and the developer option "Profile HWUI rendering" showing frame times
- **WHEN** the person pans the map for 5 s, then drags and flings the time tape for 5 s
- **THEN** no frame bar exceeds 100 ms, and the map and the tape follow the finger without visible stutter

#### Scenario: Manual check: frames stay within 100 ms while a day computes on iOS
- **PLATFORMS** @ios
- **GIVEN** the iOS reference iPhone with Sunshine at Lauterbrunnen (search `46.5935, 7.9091`), map zoom 12.0, `Sun & shade` selected and its day being computed, and Instruments' Animation Hitches template recording
- **WHEN** the person pans the map for 5 s, then drags and flings the time tape for 5 s
- **THEN** Instruments shows no interval between two frames longer than 100 ms, and the map and the tape follow the finger without visible stutter

#### Scenario: Manual check: frames stay within 100 ms in the Android reference phone's browser
- **PLATFORMS** @web
- **GIVEN** the Android reference phone with the website open in its Chromium-based browser at Lauterbrunnen (search `46.5935, 7.9091`), map zoom 12.0, `Sun & shade` selected and its day being computed, and a performance trace recorded through remote debugging
- **WHEN** the person pans the map for 5 s, then drags and flings the time tape for 5 s
- **THEN** the trace shows no interval between two frames longer than 100 ms, and the map and the tape follow the finger without visible stutter

### Requirement: PERF-2 Responsive map: the interactive path
Work done on the interactive path for a camera move MUST be constant in the size of the area and take under 1 ms. Storage and network access MUST NOT block the interactive path; receiving and drawing positions MUST NOT delay map gestures.

#### Scenario: The map follows a drag while the elevation server sends nothing
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "tiles.mapterhorn.com" accepts every connection and sends nothing
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user drags the map by 100 pt right and 0 pt down
- **THEN** the map centre is 46.6863, 7.8460 within 0.0001°
- **AND** the text of "coordinates-label" is "46.6863° N, 7.8460° E"
- **AND** the interval between two frames stayed at most 100 ms

#### Scenario: Manual check: camera moves and positions do not slow gestures on Android
- **PLATFORMS** @android
- **GIVEN** the Android reference phone with Sunshine at map zoom 12.0, location access allowed, the device receiving positions, and a system trace recording
- **WHEN** the person pans the map quickly across 20 screens at zoom 12 and then at zoom 15
- **THEN** each camera move's work on the main thread takes under 1 ms at both zooms, and the trace shows no disk or network access on the main thread

#### Scenario: Manual check: camera moves and positions do not slow gestures on iOS
- **PLATFORMS** @ios
- **GIVEN** the iOS reference iPhone with Sunshine at map zoom 12.0, location access allowed, the device receiving positions, and Instruments' Time Profiler recording
- **WHEN** the person pans the map quickly across 20 screens at zoom 12 and then at zoom 15
- **THEN** each camera move's work on the main thread takes under 1 ms at both zooms, and the profile shows no disk or network access on the main thread

#### Scenario: Manual check: camera moves and positions do not slow gestures in the phone's browser
- **PLATFORMS** @web
- **GIVEN** the Android reference phone with the website open in its Chromium-based browser at map zoom 12.0, location access allowed, and a performance trace recorded through remote debugging
- **WHEN** the person pans the map quickly across 20 screens at zoom 12 and then at zoom 15
- **THEN** each camera move's work on the page's main thread takes under 1 ms at both zooms

### Requirement: PERF-2 Responsive map: the location button
At any time, tapping the location button MUST change its state, start its waiting pulse and, when it centres the map (LOC-13), start the map move, within one frame (16 ms). Under the platform's reduce-motion setting there SHALL be no pulse, and the button shows the waiting state at once (UI-52).

#### Scenario: A tap without a position starts the waiting pulse at once
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **WHEN** the user taps "location-button"
- **THEN** the icon of "location-button" pulses

#### Scenario: Under reduce motion a tap shows the waiting state at once without a pulse
- **PLATFORMS** @android @ios @web
- **GIVEN** reduce motion is on
- **AND** location access is "precise"
- **AND** the app is launched
- **WHEN** the user taps "location-button"
- **THEN** the icon of "location-button" does not pulse
- **AND** the icon of "location-button" is drawn at 60 % opacity

#### Scenario: A tap in the ready state moves the map at once
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the device reports the position 46.5935, 7.9091 with an accuracy of 20 m
- **WHEN** the user taps "location-button"
- **THEN** the map centre is 46.5935, 7.9091 within 0.0001°
- **AND** the last camera move happened at once

#### Scenario: Manual check: the location button reacts within one frame on Android
- **PLATFORMS** @android
- **GIVEN** the Android reference phone with Sunshine, location access allowed, `Sun & shade` selected and its day being computed, and a system trace recording
- **WHEN** the person taps the location button once before a position is known, and once after the button shows ready
- **THEN** the trace shows the button's new state with its pulse, and the start of the map move, in the first frame after each tap (within 16 ms)

#### Scenario: Manual check: the location button reacts within one frame on iOS
- **PLATFORMS** @ios
- **GIVEN** the iOS reference iPhone with Sunshine, location access allowed, `Sun & shade` selected and its day being computed, and Instruments recording
- **WHEN** the person taps the location button once before a position is known, and once after the button shows ready
- **THEN** the recording shows the button's new state with its pulse, and the start of the map move, in the first frame after each tap (within 16 ms)

#### Scenario: Manual check: the location button reacts within one frame in the phone's browser
- **PLATFORMS** @web
- **GIVEN** the Android reference phone with the website open in its Chromium-based browser, location access allowed, `Sun & shade` selected and its day being computed, and a performance trace recorded through remote debugging
- **WHEN** the person taps the location button once before a position is known, and once after the button shows ready
- **THEN** the trace shows the button's new state with its pulse, and the start of the map move, in the first frame after each tap (within 16 ms)

### Requirement: PERF-3 Sun position and events
Recomputing the sun's position, the day's events and the day length for a new time or location MUST take at most 5 ms. Check: CI and device, with the same budget.

#### Scenario: Recomputing the sun takes at most 5 ms on CI
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **THEN** the fastest of 3 runs after 2 warm-up runs of "the sun position, events and day length for a new time or location" takes at most 5 ms

#### Scenario: Manual check: recomputing the sun takes at most 5 ms on Android
- **PLATFORMS** @android
- **GIVEN** the Android reference phone with Sunshine at Interlaken (search `46.6863, 7.8632`), map zoom 12.0, on 2025-12-21, and a system trace recording
- **WHEN** the person drags the time tape by one step three times, then pans the map by a few pt three times
- **THEN** the median of each three recomputations of the sun's position, events and day length in the trace is at most 5 ms

#### Scenario: Manual check: recomputing the sun takes at most 5 ms on iOS
- **PLATFORMS** @ios
- **GIVEN** the iOS reference iPhone with Sunshine at Interlaken (search `46.6863, 7.8632`), map zoom 12.0, on 2025-12-21, and Instruments' Time Profiler recording
- **WHEN** the person drags the time tape by one step three times, then pans the map by a few pt three times
- **THEN** the median of each three recomputations of the sun's position, events and day length in the recording is at most 5 ms

#### Scenario: Manual check: recomputing the sun takes at most 5 ms on the web laptop
- **PLATFORMS** @web
- **GIVEN** the web reference laptop with the website at Interlaken (search `46.6863, 7.8632`), map zoom 12.0, on 2025-12-21, a 400 × 850 px viewport and the developer tools' performance panel recording, first in a current Chromium-based browser, then in Safari
- **WHEN** the person drags the time tape by one step three times, then pans the map by a few px three times
- **THEN** in both browsers the median of each three recomputations of the sun's position, events and day length is at most 5 ms

### Requirement: PERF-4 Altitude at a location: held tiles
When the tiles of a location are held, its altitude MUST be ready in under 0.1 ms. Check: CI. Example: the four-tile corner 46.55886° N, 7.91016° E (REF-30), with its 4 tiles held, gives its altitude in under 0.1 ms.

#### Scenario: The altitude at the four-tile corner is ready within 0.1 ms with its tiles held
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-ELE" are served
- **AND** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.55886, 7.91016 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude 1132 m"
- **AND** the elevation tile "12/2137/1447" was requested
- **AND** the elevation tile "12/2138/1447" was requested
- **AND** the elevation tile "12/2137/1448" was requested
- **AND** the elevation tile "12/2138/1448" was requested
- **AND** the fastest of 3 runs after 2 warm-up runs of "the altitude at the crosshair" takes at most 0.1 ms

### Requirement: PERF-4 Altitude at a location: stored and decoded tiles
Reading one stored tile MUST take at most 5 ms (apps only), and decoding one tile at most 50 ms. Check: device.

#### Scenario: Manual check: reading and decoding a tile on Android
- **PLATFORMS** @android
- **GIVEN** the Android reference phone with Sunshine, which has browsed Interlaken (search `46.6863, 7.8632`) at map zoom 12.0 so that its elevation tiles are stored, and a system trace recording
- **WHEN** the person closes the app from the recent apps, launches it again at Interlaken, and repeats this twice
- **THEN** in each run reading one stored elevation tile takes at most 5 ms and decoding one tile at most 50 ms, as medians of the 3 runs

#### Scenario: Manual check: reading and decoding a tile on iOS
- **PLATFORMS** @ios
- **GIVEN** the iOS reference iPhone with Sunshine, which has browsed Interlaken (search `46.6863, 7.8632`) at map zoom 12.0 so that its elevation tiles are stored, and Instruments' Time Profiler recording
- **WHEN** the person closes the app from the app switcher, launches it again at Interlaken, and repeats this twice
- **THEN** in each run reading one stored elevation tile takes at most 5 ms and decoding one tile at most 50 ms, as medians of the 3 runs

#### Scenario: Manual check: decoding a tile on the web laptop
- **PLATFORMS** @web
- **GIVEN** the web reference laptop with the website at Interlaken (search `46.6863, 7.8632`), map zoom 12.0, and the developer tools' performance panel recording with the cache disabled, first in a current Chromium-based browser, then in Safari
- **WHEN** the person reloads the page three times
- **THEN** in both browsers decoding one elevation tile takes at most 50 ms, as the median of the 3 runs

### Requirement: PERF-5 Horizon of a location: time
Measured from the moment the camera has rested for 300 ms (HOR-10), at the reference places, the horizon MUST be ready within 300 ms with all tiles held and within 2 s with the tiles stored, for up to 53 tiles; cold, its time is not budgeted and its data volume is as PERF-18. Check: device. Web: the browser's cache counts as stored (HOR-12), and WEB-21 doubles the time on the phone's browser.

#### Scenario: Manual check: horizon times at the reference places on Android
- **PLATFORMS** @android
- **GIVEN** the Android reference phone with Sunshine at map zoom 12.0 and the debug switch `Timings` on, having browsed Lauterbrunnen (`46.5935, 7.9091`) and Interlaken (`46.6863, 7.8632`) so that their elevation tiles are stored
- **WHEN** at each place the person, with the tiles held, taps the map 20 pt right of the crosshair three times; then closes the app from the recent apps and launches it again at the place, three times, so that the tiles are only stored
- **THEN** at both places the median `Horizon` duration is at most 300 ms with the tiles held and at most 2 s with the tiles stored, and the `Horizon tiles` line counts at most 53 tiles

#### Scenario: Manual check: horizon times at the reference places on iOS
- **PLATFORMS** @ios
- **GIVEN** the iOS reference iPhone with Sunshine at map zoom 12.0 and the debug switch `Timings` on, having browsed Lauterbrunnen (`46.5935, 7.9091`) and Interlaken (`46.6863, 7.8632`) so that their elevation tiles are stored
- **WHEN** at each place the person, with the tiles held, taps the map 20 pt right of the crosshair three times; then closes the app from the app switcher and launches it again at the place, three times, so that the tiles are only stored
- **THEN** at both places the median `Horizon` duration is at most 300 ms with the tiles held and at most 2 s with the tiles stored, and the `Horizon tiles` line counts at most 53 tiles

#### Scenario: Manual check: horizon times at the reference places on the web laptop
- **PLATFORMS** @web
- **GIVEN** the web reference laptop with the website at map zoom 12.0, a 400 × 850 px viewport and the debug switch `Timings` on, having browsed Lauterbrunnen (`46.5935, 7.9091`) and Interlaken (`46.6863, 7.8632`), first in a current Chromium-based browser, then in Safari
- **WHEN** at each place the person, with the tiles held, clicks the map 20 px right of the crosshair three times; then reloads the page at the place three times, so that the tiles come from the browser's cache
- **THEN** in both browsers, at both places, the median `Horizon` duration is at most 300 ms with the tiles held and at most 2 s with the tiles from the cache

#### Scenario: Manual check: horizon times in the Android reference phone's browser at twice the budget
- **PLATFORMS** @web
- **GIVEN** the Android reference phone with the website open in its Chromium-based browser at map zoom 12.0 and the debug switch `Timings` on, having browsed Lauterbrunnen (`46.5935, 7.9091`) and Interlaken (`46.6863, 7.8632`)
- **WHEN** at each place the person, with the tiles held, taps the map 20 pt right of the crosshair three times; then reloads the page at the place three times
- **THEN** at both places the median `Horizon` duration is at most 600 ms with the tiles held and at most 4 s with the tiles from the browser's cache

### Requirement: PERF-5 Horizon of a location: unavailable tiles
A horizon computed with some tiles unavailable (offline) MUST NOT take longer than the same horizon computed with all tiles. Check: CI, as a ratio.

#### Scenario: A horizon with unavailable tiles takes no longer than with all tiles, at Interlaken
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-INT" are served
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **THEN** "the horizon at the crosshair with the elevation tiles of zoom 10 unavailable" takes at most 1.0 times as long as "the horizon at the crosshair"

### Requirement: PERF-6 Sun periods and state: periods from a horizon
From a computed horizon, the sun periods of a day MUST be ready within 50 ms. Check: device; WEB-21 doubles it on the phone's browser.

#### Scenario: Manual check: sun periods within 50 ms on Android
- **PLATFORMS** @android
- **GIVEN** the Android reference phone with Sunshine at Lauterbrunnen (search `46.5935, 7.9091`), map zoom 12.0, its horizon computed, and the debug switch `Timings` on
- **WHEN** the person selects 2025-06-21, then 2025-12-21, then 2025-06-21 in the date dialog
- **THEN** the median of the three `Sun periods` durations is at most 50 ms

#### Scenario: Manual check: sun periods within 50 ms on iOS
- **PLATFORMS** @ios
- **GIVEN** the iOS reference iPhone with Sunshine at Lauterbrunnen (search `46.5935, 7.9091`), map zoom 12.0, its horizon computed, and the debug switch `Timings` on
- **WHEN** the person selects 2025-06-21, then 2025-12-21, then 2025-06-21 in the date dialog
- **THEN** the median of the three `Sun periods` durations is at most 50 ms

#### Scenario: Manual check: sun periods within 50 ms on the web laptop and 100 ms in the phone's browser
- **PLATFORMS** @web
- **GIVEN** the website at Lauterbrunnen (search `46.5935, 7.9091`), map zoom 12.0, its horizon computed, and the debug switch `Timings` on, on the web reference laptop in a current Chromium-based browser and in Safari, and in the Android reference phone's browser
- **WHEN** in each browser the person selects 2025-06-21, then 2025-12-21, then 2025-06-21 in the date dialog
- **THEN** the median of the three `Sun periods` durations is at most 50 ms in both browsers of the laptop and at most 100 ms in the phone's browser

### Requirement: PERF-6 Sun periods and state: state at a new time
The sunshine state at a newly selected time MUST be ready within 1 ms. Check: CI.

#### Scenario: The state at a newly selected time is ready within 1 ms at Lauterbrunnen
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-LAU" are served
- **AND** the stored last view is 46.5935, 7.9091 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **THEN** the fastest of 3 runs after 2 warm-up runs of "the sunshine state at the crosshair at a newly selected time" takes at most 1 ms

### Requirement: PERF-6 Sun periods and state: date change
A date change at the same location MUST NOT read elevation data again. Check: CI.

#### Scenario: Selecting another date at Lauterbrunnen reads no elevation tile
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-LAU" are served
- **AND** the stored last view is 46.5935, 7.9091 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **AND** the recorded requests are cleared
- **WHEN** the user taps "date-button"
- **AND** the user picks the date "2025-06-21" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **AND** the app settles
- **THEN** no elevation tile was read
- **AND** the text of "sunshine-headline" is not "Sunshine …"

### Requirement: PERF-6 Sun periods and state: recent locations
Returning to one of the 4 most recently computed locations SHOULD show its periods without computing the horizon again (HOR-10); this recommendation SHALL be checked by a manual check on each platform.

#### Scenario: Manual check: returning to a recent location reuses its horizon on Android
- **PLATFORMS** @android
- **GIVEN** the Android reference phone with Sunshine at map zoom 12.0 and the debug switch `Timings` on
- **WHEN** the person searches and chooses `46.6863, 7.8632`, waits for the headline, then chooses `46.5935, 7.9091`, waits for the headline and notes the `Horizon` line, and chooses `46.6863, 7.8632` again
- **THEN** at the return to Interlaken the headline shows its sun periods without `Sunshine …` staying visible, and the `Horizon` line is the one noted at Lauterbrunnen, not a new computation

#### Scenario: Manual check: returning to a recent location reuses its horizon on iOS
- **PLATFORMS** @ios
- **GIVEN** the iOS reference iPhone with Sunshine at map zoom 12.0 and the debug switch `Timings` on
- **WHEN** the person searches and chooses `46.6863, 7.8632`, waits for the headline, then chooses `46.5935, 7.9091`, waits for the headline and notes the `Horizon` line, and chooses `46.6863, 7.8632` again
- **THEN** at the return to Interlaken the headline shows its sun periods without `Sunshine …` staying visible, and the `Horizon` line is the one noted at Lauterbrunnen, not a new computation

#### Scenario: Manual check: returning to a recent location reuses its horizon on the web
- **PLATFORMS** @web
- **GIVEN** the web reference laptop with the website at map zoom 12.0 and the debug switch `Timings` on
- **WHEN** the person searches and chooses `46.6863, 7.8632`, waits for the headline, then chooses `46.5935, 7.9091`, waits for the headline and notes the `Horizon` line, and chooses `46.6863, 7.8632` again
- **THEN** at the return to Interlaken the headline shows its sun periods without `Sunshine …` staying visible, and the `Horizon` line is the one noted at Lauterbrunnen, not a new computation

### Requirement: PERF-7 Sun and shade of the selected time: tiles held
With the visible area's tiles held, the `Sun & shade` overlay of one time MUST be computed on the reference device, using all cores, within `Fast` ≤ 250 ms, `Normal` ≤ 500 ms and `Detailed` ≤ 1 s, at zoom 12 and at zoom 11 alike. Check: device; WEB-21 doubles it on the phone's browser.

#### Scenario: Manual check: overlay of one time with tiles held on Android
- **PLATFORMS** @android
- **GIVEN** the Android reference phone with Sunshine at Lauterbrunnen (search `46.5935, 7.9091`), map zoom 12.0, `Sun & shade` selected, its first overlay shown, and the debug switch `Timings` on
- **WHEN** for each of `Fast`, `Normal` and `Detailed` the person selects the next day in the date dialog three times, so that each time the overlay of the same time on a new date is computed for the whole visible area with its tiles held, waiting each time for the overlay, and then repeats this at map zoom 11.0
- **THEN** the median `Grid` duration is at most 250 ms for `Fast`, 500 ms for `Normal` and 1 s for `Detailed`, at zoom 12 and at zoom 11

#### Scenario: Manual check: overlay of one time with tiles held on iOS
- **PLATFORMS** @ios
- **GIVEN** the iOS reference iPhone with Sunshine at Lauterbrunnen (search `46.5935, 7.9091`), map zoom 12.0, `Sun & shade` selected, its first overlay shown, and the debug switch `Timings` on
- **WHEN** for each of `Fast`, `Normal` and `Detailed` the person selects the next day in the date dialog three times, so that each time the overlay of the same time on a new date is computed for the whole visible area with its tiles held, waiting each time for the overlay, and then repeats this at map zoom 11.0
- **THEN** the median `Grid` duration is at most 250 ms for `Fast`, 500 ms for `Normal` and 1 s for `Detailed`, at zoom 12 and at zoom 11

#### Scenario: Manual check: overlay of one time with tiles held on the web laptop
- **PLATFORMS** @web
- **GIVEN** the web reference laptop with the website at Lauterbrunnen (search `46.5935, 7.9091`), map zoom 12.0, a 400 × 850 px viewport, `Sun & shade` selected, its first overlay shown, and the debug switch `Timings` on, first in a current Chromium-based browser, then in Safari
- **WHEN** for each of `Fast`, `Normal` and `Detailed` the person selects the next day in the date dialog three times, so that each time the overlay of the same time on a new date is computed for the whole visible area with its tiles held, waiting each time for the overlay, and then repeats this at map zoom 11.0
- **THEN** in both browsers the median `Grid` duration is at most 250 ms for `Fast`, 500 ms for `Normal` and 1 s for `Detailed`, at zoom 12 and at zoom 11

#### Scenario: Manual check: overlay of one time with tiles held in the phone's browser at twice the budget
- **PLATFORMS** @web
- **GIVEN** the Android reference phone with the website open in its Chromium-based browser at Lauterbrunnen (search `46.5935, 7.9091`), map zoom 12.0, `Sun & shade` selected, its first overlay shown, and the debug switch `Timings` on
- **WHEN** for each of `Fast`, `Normal` and `Detailed` the person selects the next day in the date dialog three times, so that each time the overlay of the same time on a new date is computed for the whole visible area with its tiles held, waiting each time for the overlay, and then repeats this at map zoom 11.0
- **THEN** the median `Grid` duration is at most 500 ms for `Fast`, 1 s for `Normal` and 2 s for `Detailed`, at zoom 12 and at zoom 11

### Requirement: PERF-7 Sun and shade of the selected time: tiles stored
With the visible area's tiles stored (about 70 tiles), the overlay of one time MUST be ready within 3 s; cold, its data volume is as PERF-18. Check: device; WEB-21 doubles it on the phone's browser.

#### Scenario: Manual check: overlay of one time with tiles stored on Android
- **PLATFORMS** @android
- **GIVEN** the Android reference phone with Sunshine, which has shown the `Sun & shade` overlay at Lauterbrunnen (`46.5935, 7.9091`) at map zoom 12.0 with `Normal`, so that its tiles are stored, and the debug switch `Timings` on
- **WHEN** the person closes the app from the recent apps, launches it again, selects `Sun & shade` and waits for the overlay, three times
- **THEN** the median `Grid` duration is at most 3 s, and the `Grid tiles` line counts most tiles as `disk`

#### Scenario: Manual check: overlay of one time with tiles stored on iOS
- **PLATFORMS** @ios
- **GIVEN** the iOS reference iPhone with Sunshine, which has shown the `Sun & shade` overlay at Lauterbrunnen (`46.5935, 7.9091`) at map zoom 12.0 with `Normal`, so that its tiles are stored, and the debug switch `Timings` on
- **WHEN** the person closes the app from the app switcher, launches it again, selects `Sun & shade` and waits for the overlay, three times
- **THEN** the median `Grid` duration is at most 3 s, and the `Grid tiles` line counts most tiles as `disk`

#### Scenario: Manual check: overlay of one time with tiles in the browser's cache
- **PLATFORMS** @web
- **GIVEN** the website, which has shown the `Sun & shade` overlay at Lauterbrunnen (`46.5935, 7.9091`) at map zoom 12.0 with `Normal` and the debug switch `Timings` on, on the web reference laptop in a current Chromium-based browser and in Safari, and in the Android reference phone's browser
- **WHEN** in each browser the person reloads the page, selects `Sun & shade` and waits for the overlay, three times
- **THEN** the median `Grid` duration is at most 3 s in both browsers of the laptop and at most 6 s in the phone's browser

### Requirement: PERF-7 Sun and shade of the selected time: night
A night position (SHADE-5) MUST take at most 20 ms. Check: device, and on CI with the same budget.

#### Scenario: The overlay of a night time at Interlaken takes at most 20 ms on CI
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-INT" are served
- **AND** the elevation tiles of the set "T-INT-O" are served
- **AND** the current time is "2025-12-21 02:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** the overlay is drawn "shade" at 0 pt right and 100 pt down from the crosshair
- **AND** the fastest of 3 runs after 2 warm-up runs of "the Sun & shade overlay of the selected time" takes at most 20 ms

#### Scenario: Manual check: the overlay of a night time within 20 ms on Android
- **PLATFORMS** @android
- **GIVEN** the Android reference phone with Sunshine at Interlaken (search `46.6863, 7.8632`), map zoom 12.0, 2025-12-21 at 02:00, `Sun & shade` selected and the debug switch `Timings` on
- **WHEN** the person selects the next day in the date dialog three times, waiting each time for the overlay of 02:00 on the new date
- **THEN** the median `Grid` duration is at most 20 ms

#### Scenario: Manual check: the overlay of a night time within 20 ms on iOS
- **PLATFORMS** @ios
- **GIVEN** the iOS reference iPhone with Sunshine at Interlaken (search `46.6863, 7.8632`), map zoom 12.0, 2025-12-21 at 02:00, `Sun & shade` selected and the debug switch `Timings` on
- **WHEN** the person selects the next day in the date dialog three times, waiting each time for the overlay of 02:00 on the new date
- **THEN** the median `Grid` duration is at most 20 ms

#### Scenario: Manual check: the overlay of a night time on the web reference devices
- **PLATFORMS** @web
- **GIVEN** the website at Interlaken (search `46.6863, 7.8632`), map zoom 12.0, 2025-12-21 at 02:00, `Sun & shade` selected and the debug switch `Timings` on, on the web reference laptop in a current Chromium-based browser and in Safari, and in the Android reference phone's browser
- **WHEN** in each browser the person selects the next day in the date dialog three times, waiting each time for the overlay of 02:00 on the new date
- **THEN** the median `Grid` duration is at most 20 ms in both browsers of the laptop and at most 40 ms in the phone's browser

### Requirement: PERF-8 Showing a computed time: within 100 ms
When the overlay of the selected time is already computed, the time from the change of time, date, overlay switch or app return to the overlay drawn MUST be at most 100 ms, also for a step combined from an earlier day's cells and new cells after a pan, and an earlier day's step on its own area. Each time-tape step MUST take its colour within 100 ms of its state becoming known. Check: device.

#### Scenario: Manual check: computed times are shown within 100 ms on Android
- **PLATFORMS** @android
- **GIVEN** the Android reference phone with Sunshine at Lauterbrunnen (search `46.5935, 7.9091`), map zoom 12.0, `Sun & shade` selected, its day complete, and a screen recording at 60 frames per second
- **WHEN** the person drags the tape to another step, switches the overlay off and on, goes home and returns, then pans by half a screen and, once that day is complete, drags the tape again, each three times
- **THEN** in the recording the overlay of the new time is drawn at most 6 frames (100 ms) after each change, also for the combined steps after the pan, and each strip step takes its colour at most 6 frames after its state is known

#### Scenario: Manual check: computed times are shown within 100 ms on iOS
- **PLATFORMS** @ios
- **GIVEN** the iOS reference iPhone with Sunshine at Lauterbrunnen (search `46.5935, 7.9091`), map zoom 12.0, `Sun & shade` selected, its day complete, and a screen recording at 60 frames per second
- **WHEN** the person drags the tape to another step, switches the overlay off and on, goes home and returns, then pans by half a screen and, once that day is complete, drags the tape again, each three times
- **THEN** in the recording the overlay of the new time is drawn at most 6 frames (100 ms) after each change, also for the combined steps after the pan, and each strip step takes its colour at most 6 frames after its state is known

#### Scenario: Manual check: computed times are shown within 100 ms on the laptop and 200 ms in the phone's browser
- **PLATFORMS** @web
- **GIVEN** the website at Lauterbrunnen (search `46.5935, 7.9091`), map zoom 12.0, `Sun & shade` selected, its day complete, with a performance trace recording, on the web reference laptop in a current Chromium-based browser and in Safari, and in the Android reference phone's browser
- **WHEN** in each browser the person drags the tape to another step, switches the overlay off and on, hides the tab and shows it again, then pans by half a screen and, once that day is complete, drags the tape again, each three times
- **THEN** the overlay of the new time is drawn, and each strip step takes its colour, at most 100 ms after the change in both browsers of the laptop and at most 200 ms in the phone's browser

### Requirement: PERF-8 Showing a computed time: combined steps
Drawing a step combined from two grids MUST take at most 1.5 times as long as drawing a step from one grid, on the same machine. Check: CI, as a ratio.

#### Scenario: Drawing a combined step takes at most 1.5 times as long as a step of one grid
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-LAU" are served
- **AND** the elevation tiles of the set "T-LAU-O" are served
- **AND** the stored last view is 46.5935, 7.9091 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** "drawing a Sun & shade step combined from two grids" takes at most 1.5 times as long as "drawing a Sun & shade step from one grid"

### Requirement: PERF-9 Whole day of sun and shade
At the reference setup, with the elevation tiles stored, a fresh `Sun & shade` day, computed in the background as SHADE-12 specifies, SHOULD be complete within 110 s. This budget SHALL be checked on the device; WEB-21 doubles it on the phone's browser.

#### Scenario: Manual check: a fresh day within 110 s on Android
- **PLATFORMS** @android
- **GIVEN** the Android reference phone with Sunshine, which has browsed the `Sun & shade` day at Lauterbrunnen (`46.5935, 7.9091`) at map zoom 12.0 with `Normal` on 2025-12-21, so that its tiles are stored, and the debug switch `Timings` on
- **WHEN** the person closes the app from the recent apps, launches it again, selects 2025-12-21 and `Sun & shade` and waits until the progress reads `100 %`, three times
- **THEN** the median duration of the line `Day <n> steps (<m> night) <t>` is at most 110 s

#### Scenario: Manual check: a fresh day within 110 s on iOS
- **PLATFORMS** @ios
- **GIVEN** the iOS reference iPhone with Sunshine, which has browsed the `Sun & shade` day at Lauterbrunnen (`46.5935, 7.9091`) at map zoom 12.0 with `Normal` on 2025-12-21, so that its tiles are stored, and the debug switch `Timings` on
- **WHEN** the person closes the app from the app switcher, launches it again, selects 2025-12-21 and `Sun & shade` and waits until the progress reads `100 %`, three times
- **THEN** the median duration of the line `Day <n> steps (<m> night) <t>` is at most 110 s

#### Scenario: Manual check: a fresh day within 110 s on the laptop and 220 s in the phone's browser
- **PLATFORMS** @web
- **GIVEN** the website, which has browsed the `Sun & shade` day at Lauterbrunnen (`46.5935, 7.9091`) at map zoom 12.0 with `Normal` on 2025-12-21 and the debug switch `Timings` on, on the web reference laptop in a current Chromium-based browser and in Safari, and in the Android reference phone's browser
- **WHEN** in each browser the person reloads the page, selects 2025-12-21 and `Sun & shade` and waits until the progress reads `100 %`, three times
- **THEN** the median duration of the `Day` line is at most 110 s in both browsers of the laptop and at most 220 s in the phone's browser

### Requirement: PERF-10 Day after a pan
After a pan by half a screen at zoom 12, with the earlier day complete (SHADE-14), computing the new area's day MUST take at most 70 % of the time of a fresh day of the same area and date, on the same device. Check: device; on CI as a ratio.

#### Scenario: The day after a half-screen pan takes at most 70 % of a fresh day on CI
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at 500.0 m
- **AND** the stored last view is 46.5935, 7.9091 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** "the Sun & shade day of the visible area after a pan by half a screen, reusing the complete day of the area before the pan" takes at most 0.7 times as long as "a fresh Sun & shade day of the same visible area after the pan"

#### Scenario: Manual check: the day after a pan takes at most 70 % of a fresh day on Android
- **PLATFORMS** @android
- **GIVEN** the Android reference phone with Sunshine at Lauterbrunnen (search `46.5935, 7.9091`), map zoom 12.0, 2025-12-21, `Normal`, the elevation tiles of the area and its neighbours stored, and the debug switches `Timings` and `Day state` on
- **WHEN** the person selects `Sun & shade`, waits for `100 %`, pans by half a screen to the east and waits for `100 %`; then closes the app, launches it at the panned position, selects `Sun & shade` and waits for `100 %`; each three times
- **THEN** the median `Day` duration after the pan, with `Reused 50 %` (±2 %), is at most 70 % of the median `Day` duration of the fresh day at the panned position

#### Scenario: Manual check: the day after a pan takes at most 70 % of a fresh day on iOS
- **PLATFORMS** @ios
- **GIVEN** the iOS reference iPhone with Sunshine at Lauterbrunnen (search `46.5935, 7.9091`), map zoom 12.0, 2025-12-21, `Normal`, the elevation tiles of the area and its neighbours stored, and the debug switches `Timings` and `Day state` on
- **WHEN** the person selects `Sun & shade`, waits for `100 %`, pans by half a screen to the east and waits for `100 %`; then closes the app, launches it at the panned position, selects `Sun & shade` and waits for `100 %`; each three times
- **THEN** the median `Day` duration after the pan, with `Reused 50 %` (±2 %), is at most 70 % of the median `Day` duration of the fresh day at the panned position

#### Scenario: Manual check: the day after a pan takes at most 70 % of a fresh day on the web
- **PLATFORMS** @web
- **GIVEN** the website at Lauterbrunnen (search `46.5935, 7.9091`), map zoom 12.0, 2025-12-21, `Normal`, a 400 × 850 px viewport and the debug switches `Timings` and `Day state` on, on the web reference laptop in a current Chromium-based browser and in Safari, and in the Android reference phone's browser
- **WHEN** in each browser the person selects `Sun & shade`, waits for `100 %`, pans by half a screen to the east and waits for `100 %`; then reloads the page at the panned position, selects `Sun & shade` and waits for `100 %`; each three times
- **THEN** in each browser the median `Day` duration after the pan is at most 70 % of the median `Day` duration of the fresh day at the panned position

### Requirement: PERF-11 Recall of computed days: within 100 ms
A computed day MUST be shown within 100 ms, without being computed again, when its date is selected again, the overlay is switched off and on, the user returns to the app, or the shade resolution returns to a preset whose day is computed. Check: device; WEB-21 doubles it on the phone's browser.

#### Scenario: A complete day is shown again without computing after the overlay is switched off and on
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-LAU" are served
- **AND** the elevation tiles of the set "T-LAU-O" are served
- **AND** the stored setting "Shade resolution" is "Fast"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the Sun & shade day is complete
- **AND** the recorded requests are cleared
- **WHEN** the user taps "overlay-option-off"
- **AND** the user taps "overlay-option-sun-shade"
- **THEN** "overlay-notice" is not shown
- **AND** the text of "tape-progress" is "100 %"
- **WHEN** the app goes to the background
- **AND** the app returns to the foreground
- **THEN** "overlay-notice" is not shown
- **AND** the text of "tape-progress" is "100 %"
- **WHEN** the app settles
- **THEN** no elevation tile was read

#### Scenario: A complete day is shown again when its preset is selected again
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-LAU" are served
- **AND** the elevation tiles of the set "T-LAU-O" are served
- **AND** the stored setting "Shade resolution" is "Fast"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the Sun & shade day is complete
- **WHEN** the user taps "settings-button"
- **AND** the user taps "setting-shade-resolution"
- **AND** the user taps "choice-option-detailed"
- **AND** the user taps "setting-shade-resolution"
- **AND** the user taps "choice-option-fast"
- **AND** the user goes back
- **THEN** "overlay-notice" is not shown
- **AND** the text of "tape-progress" is "100 %"

#### Scenario: Manual check: computed days are recalled within 100 ms on Android
- **PLATFORMS** @android
- **GIVEN** the Android reference phone with Sunshine at Lauterbrunnen (search `46.5935, 7.9091`), map zoom 12.0, `Sun & shade` selected and the days of 2025-12-21 and 2025-12-22 complete, and a screen recording at 60 frames per second
- **WHEN** the person selects the other date, switches the overlay off and on, goes home and returns, and switches `Shade resolution` to `Fast` and back to `Normal`, each three times
- **THEN** in the recording the computed overlay is drawn at most 6 frames (100 ms) after each change, without the notice `Computing sun and shade …`

#### Scenario: Manual check: computed days are recalled within 100 ms on iOS
- **PLATFORMS** @ios
- **GIVEN** the iOS reference iPhone with Sunshine at Lauterbrunnen (search `46.5935, 7.9091`), map zoom 12.0, `Sun & shade` selected and the days of 2025-12-21 and 2025-12-22 complete, and a screen recording at 60 frames per second
- **WHEN** the person selects the other date, switches the overlay off and on, goes home and returns, and switches `Shade resolution` to `Fast` and back to `Normal`, each three times
- **THEN** in the recording the computed overlay is drawn at most 6 frames (100 ms) after each change, without the notice `Computing sun and shade …`

#### Scenario: Manual check: computed days are recalled within 100 ms on the laptop and 200 ms in the phone's browser
- **PLATFORMS** @web
- **GIVEN** the website at Lauterbrunnen (search `46.5935, 7.9091`), map zoom 12.0, `Sun & shade` selected and the days of 2025-12-21 and 2025-12-22 complete, with a performance trace recording, on the web reference laptop in a current Chromium-based browser and in Safari, and in the Android reference phone's browser
- **WHEN** in each browser the person selects the other date, switches the overlay off and on, hides the tab and shows it again, and switches `Shade resolution` to `Fast` and back to `Normal`, each three times
- **THEN** the computed overlay is drawn at most 100 ms after each change in both browsers of the laptop and at most 200 ms in the phone's browser, without the notice `Computing sun and shade …`

### Requirement: PERF-11 Recall of computed days: kept days
At least the 4 most recently used days MUST be recallable, on every platform; more MAY be kept (SHADE-13). With 50 computed days kept, finding the day to show MUST take at most 1 ms. Check: CI for the 1 ms with 50 days.

#### Scenario: The first of 4 computed days is shown again without computing
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-LAU" are served
- **AND** the elevation tiles of the set "T-LAU-O" are served
- **AND** the stored setting "Shade resolution" is "Fast"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the Sun & shade day is complete
- **AND** the user taps "date-button"
- **AND** the user picks the date "2025-12-22" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **AND** the Sun & shade day is complete
- **AND** the user taps "date-button"
- **AND** the user picks the date "2025-12-23" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **AND** the Sun & shade day is complete
- **AND** the user taps "date-button"
- **AND** the user picks the date "2025-12-24" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **AND** the Sun & shade day is complete
- **AND** the recorded requests are cleared
- **WHEN** the user taps "date-button"
- **AND** the user picks the date "2025-12-21" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **THEN** "overlay-notice" is not shown
- **AND** the text of "tape-progress" is "100 %"
- **WHEN** the app settles
- **THEN** no elevation tile was read

#### Scenario: Finding the day to show among 50 kept days takes at most 1 ms
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-LAU" are served
- **AND** the elevation tiles of the set "T-LAU-O" are served
- **AND** the stored last view is 46.5935, 7.9091 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** the fastest of 3 runs after 2 warm-up runs of "finding the day to show among 50 kept days" takes at most 1 ms

### Requirement: PERF-13 Time-tape strip
From a computed horizon, the colours of a day's 288 strip steps MUST be ready within 20 ms. An update of the strip's steps MUST take at most 5 ms. Check: CI.

#### Scenario: The strip's 288 steps at Interlaken are coloured within 20 ms and updated within 5 ms
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-INT" are served
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **THEN** the time tape strip has 288 steps
- **AND** the fastest of 3 runs after 2 warm-up runs of "the colours of the day's 288 strip steps from the crosshair's horizon" takes at most 20 ms
- **AND** the fastest of 3 runs after 2 warm-up runs of "an update of the strip's steps" takes at most 5 ms

### Requirement: PERF-14 Place search, local work: timings
Off the interactive path, on the reference device: the saved matches for a changed text, with 20,000 saved places, MUST be listed within 50 ms; an answer of 10 results MUST be parsed, saved and listed within 50 ms of its arrival; parsing or formatting coordinates MUST take at most 1 ms; choosing a result MUST compute the camera within 1 ms. Network time is not budgeted. Check: device.

#### Scenario: Manual check: local search work on Android
- **PLATFORMS** @android
- **GIVEN** the Android reference phone with a test build of Sunshine holding 20,000 saved places, 4,000 of them with `Eiger` in their title, and a system trace recording
- **WHEN** the person types `eig` in the search field, waits for Photon's answer of 10 results, types `46.6863, 7.8632`, chooses the coordinates entry, and repeats this twice; and notes how many of the requests reached the 10 s limit
- **THEN** the medians are: saved matches listed within 50 ms of the change, the answer parsed, saved and listed within 50 ms of its arrival, the coordinates parsed and formatted within 1 ms, the camera computed within 1 ms of the tap; and the person records the number of requests that reached the 10 s limit

#### Scenario: Manual check: local search work on iOS
- **PLATFORMS** @ios
- **GIVEN** the iOS reference iPhone with a test build of Sunshine holding 20,000 saved places, 4,000 of them with `Eiger` in their title, and Instruments' Time Profiler recording
- **WHEN** the person types `eig` in the search field, waits for Photon's answer of 10 results, types `46.6863, 7.8632`, chooses the coordinates entry, and repeats this twice; and notes how many of the requests reached the 10 s limit
- **THEN** the medians are: saved matches listed within 50 ms of the change, the answer parsed, saved and listed within 50 ms of its arrival, the coordinates parsed and formatted within 1 ms, the camera computed within 1 ms of the tap; and the person records the number of requests that reached the 10 s limit

#### Scenario: Manual check: local search work on the web laptop
- **PLATFORMS** @web
- **GIVEN** the web reference laptop with a test build of the website holding 20,000 saved places, 4,000 of them with `Eiger` in their title, in a current Chromium-based browser and in Safari, each with the developer tools' performance panel recording
- **WHEN** in each browser the person types `eig` in the search field, waits for Photon's answer of 10 results, types `46.6863, 7.8632`, chooses the coordinates entry, and repeats this twice; and notes how many of the requests reached the 10 s limit
- **THEN** in both browsers the medians are: saved matches listed within 50 ms of the change, the answer parsed, saved and listed within 50 ms of its arrival, the coordinates parsed and formatted within 1 ms, the camera computed within 1 ms of the tap; and the person records the number of requests that reached the 10 s limit

### Requirement: PERF-14 Place search, local work: the first frame
Choosing a result MUST compute the camera, and the map's first frame MUST show the chosen place.

#### Scenario: The map's first frame after choosing typed coordinates shows the chosen place
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "coordinates-label"
- **AND** the user types "46.5935, 7.9091" into "search-field"
- **AND** the user taps "search-result-1"
- **THEN** "map-screen" is shown
- **AND** the map centre is 46.5935, 7.9091 within 0.0001°
- **AND** the last camera move happened at once

### Requirement: PERF-16 Offline page and storage (apps only): page and list
The Offline page MUST show its first frame within 100 ms. Its list of regions with their sizes, and its storage lines, MUST be complete within 200 ms with 20 regions. A deleted region's entry MUST leave the list in the next frame. Check: device.

#### Scenario: A deleted region leaves the list at once
- **PLATFORMS** @android @ios
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the notification dialog will be answered with "allowed"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 11
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **AND** the user taps "download-button"
- **AND** "region-1" is shown
- **WHEN** the user taps "region-1-delete"
- **AND** the user taps "delete-dialog-confirm"
- **THEN** "region-1" is not shown
- **AND** the text of "no-regions" is "No offline regions yet"

#### Scenario: Manual check: the Offline page with 20 regions on Android
- **PLATFORMS** @android
- **GIVEN** the Android reference phone with Sunshine holding 20 complete regions, and a screen recording at 60 frames per second
- **WHEN** the person opens Settings, taps `Offline maps`, goes back and taps it again, three times, and then deletes one region
- **THEN** the page's first frame appears at most 6 frames (100 ms) after the tap, every region entry with its size and both storage lines are complete at most 12 frames (200 ms) after the tap, and the deleted region's entry is gone in the frame after `Delete`

#### Scenario: Manual check: the Offline page with 20 regions on iOS
- **PLATFORMS** @ios
- **GIVEN** the iOS reference iPhone with Sunshine holding 20 complete regions, and a screen recording at 60 frames per second
- **WHEN** the person opens Settings, taps `Offline maps`, goes back and taps it again, three times, and then deletes one region
- **THEN** the page's first frame appears at most 6 frames (100 ms) after the tap, every region entry with its size and both storage lines are complete at most 12 frames (200 ms) after the tap, and the deleted region's entry is gone in the frame after `Delete`

### Requirement: PERF-16 Offline page and storage (apps only): freeing space
The space freed by a deleted region's elevation tiles MUST show within 5 s, and that of its map tiles within 10 s (±1 MiB). Removing least-recently-used browsed tiles MUST take at most 1 s per 100 tiles, off the interactive path. Lowering `Browsed tiles limit` or `Clear browsed tiles` MUST finish within 10 s; `Clear browsed tiles` shows its result line by then. Check: device.

#### Scenario: Manual check: freeing space on Android
- **PLATFORMS** @android
- **GIVEN** the Android reference phone with Sunshine holding one complete region at map zoom 11 around Lauterbrunnen that no other region shares, and about 500 MiB of browsed map tiles with `Browsed tiles limit` at `1024 MiB`
- **WHEN** the person deletes the region on the Offline page and watches the storage lines with a stopwatch; then sets `Browsed tiles limit` to `128 MiB`, reopens the Offline page after 10 s; then taps `Clear browsed tiles`
- **THEN** `Elevation tiles` falls by the region's elevation size within 5 s and `Map tiles` by its map size within 10 s (±1 MiB); after lowering the limit `Map tiles` shows at most 129 MiB of browsed tiles plus the regions' tiles; `Browsed tiles cleared` appears within 10 s of the tap, and the map stays responsive throughout

#### Scenario: Manual check: freeing space on iOS
- **PLATFORMS** @ios
- **GIVEN** the iOS reference iPhone with Sunshine holding one complete region at map zoom 11 around Lauterbrunnen that no other region shares, and about 500 MiB of browsed map tiles with `Browsed tiles limit` at `1024 MiB`
- **WHEN** the person deletes the region on the Offline page and watches the storage lines with a stopwatch; then sets `Browsed tiles limit` to `128 MiB`, reopens the Offline page after 10 s; then taps `Clear browsed tiles`
- **THEN** `Elevation tiles` falls by the region's elevation size within 5 s and `Map tiles` by its map size within 10 s (±1 MiB); after lowering the limit `Map tiles` shows at most 129 MiB of browsed tiles plus the regions' tiles; `Browsed tiles cleared` appears within 10 s of the tap, and the map stays responsive throughout

### Requirement: PERF-17 Settings: reading at start
Reading the settings at start MUST take at most 50 ms. The first frame MUST already follow them, with no flash of the default view. Check: device.

#### Scenario: The first frame follows the stored settings and the last view
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Coordinates" is "Degrees, minutes, seconds"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "coordinates-label" is "46°41′10.7″ N, 7°51′47.5″ E"
- **AND** the map centre is 46.6863, 7.8632 within 0.0001°
- **AND** the map zoom is 12 within 0.01

#### Scenario: Manual check: reading the settings within 50 ms on Android
- **PLATFORMS** @android
- **GIVEN** the Android reference phone with Sunshine whose settings are all changed from their defaults, with the last view at Interlaken, and a system trace and a 60 frames per second screen recording running
- **WHEN** the person closes the app from the recent apps and launches it, three times
- **THEN** reading the settings takes at most 50 ms as the median of the 3 runs, and no frame of the recording shows the Alps overview or the `Decimal` format before the stored view and format

#### Scenario: Manual check: reading the settings within 50 ms on iOS
- **PLATFORMS** @ios
- **GIVEN** the iOS reference iPhone with Sunshine whose settings are all changed from their defaults, with the last view at Interlaken, and Instruments and a 60 frames per second screen recording running
- **WHEN** the person closes the app from the app switcher and launches it, three times
- **THEN** reading the settings takes at most 50 ms as the median of the 3 runs, and no frame of the recording shows the Alps overview or the `Decimal` format before the stored view and format

#### Scenario: Manual check: reading the settings within 50 ms on the web laptop
- **PLATFORMS** @web
- **GIVEN** the web reference laptop with the website, whose settings are all changed from their defaults, with the last view at Interlaken, in a current Chromium-based browser and in Safari, each with the developer tools' performance panel recording with screenshots
- **WHEN** in each browser the person reloads the page three times
- **THEN** reading the settings takes at most 50 ms as the median of the 3 runs, and no screenshot shows the Alps overview or the `Decimal` format before the stored view and format

### Requirement: PERF-17 Settings: changes and About
A change of `Overlay opacity` MUST show within 100 ms, without computing anything again. A change of `Coordinates` MUST show in the next frame. The About section MUST open within 100 ms. Check: device.

#### Scenario: A change of the overlay opacity computes nothing again
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-INT" are served
- **AND** the elevation tiles of the set "T-INT-O" are served
- **AND** the stored setting "Shade resolution" is "Fast"
- **AND** the current time is "2025-12-21 02:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the Sun & shade day is complete
- **AND** the recorded requests are cleared
- **WHEN** the user taps "settings-button"
- **AND** the user moves the slider "setting-overlay-opacity" to "30 %"
- **AND** the user goes back
- **THEN** the overlay is drawn "shade" at 0 pt right and 100 pt down from the crosshair
- **AND** no elevation tile was read

#### Scenario: A change of the coordinates format shows when the map returns
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "settings-button"
- **AND** the user taps "setting-coordinates"
- **AND** the user taps "choice-option-swiss-grid-lv95"
- **AND** the user goes back
- **THEN** the text of "coordinates-label" is "2'632'479, 1'170'652"

#### Scenario: Manual check: opacity, coordinates and About on Android
- **PLATFORMS** @android
- **GIVEN** the Android reference phone with Sunshine at Lauterbrunnen, `Sun & shade` shown, a system trace and a 60 frames per second screen recording running
- **WHEN** the person changes `Overlay opacity` three times and returns to the map, changes `Coordinates` three times, and scrolls the Settings page to the About section three times
- **THEN** the new opacity is drawn at most 6 frames (100 ms) after letting go of the slider with no overlay computation in the trace, the new coordinates format appears in the next frame, and the About section is shown at most 6 frames after the tap or scroll that opens it

#### Scenario: Manual check: opacity, coordinates and About on iOS
- **PLATFORMS** @ios
- **GIVEN** the iOS reference iPhone with Sunshine at Lauterbrunnen, `Sun & shade` shown, Instruments and a 60 frames per second screen recording running
- **WHEN** the person changes `Overlay opacity` three times and returns to the map, changes `Coordinates` three times, and scrolls the Settings page to the About section three times
- **THEN** the new opacity is drawn at most 6 frames (100 ms) after letting go of the slider with no overlay computation in the recording, the new coordinates format appears in the next frame, and the About section is shown at most 6 frames after the tap or scroll that opens it

#### Scenario: Manual check: opacity, coordinates and About on the web laptop
- **PLATFORMS** @web
- **GIVEN** the web reference laptop with the website at Lauterbrunnen, `Sun & shade` shown, in a current Chromium-based browser and in Safari, each with the developer tools' performance panel recording
- **WHEN** in each browser the person changes `Overlay opacity` three times and returns to the map, changes `Coordinates` three times, and scrolls the Settings page to the About section three times
- **THEN** the new opacity is drawn at most 100 ms after letting go of the slider with no overlay computation in the trace, the new coordinates format appears in the next frame, and the About section is shown at most 100 ms after the click or scroll that opens it

### Requirement: PERF-18 Data volume: horizon
In the Alps at the reference setup, cold, a location's horizon SHOULD need at most 53 elevation tiles (about 7 MB). It SHALL be checked on CI by counting requests against pinned tiles (B.11), at the places of its example: Interlaken, Lauterbrunnen, Grindelwald, Mürren, Kleine Scheidegg, Viganella, Bristen, Vicosoprano, Rattenberg and Rjukan (measured: 44, 18, 27, 21, 44, 24, 19, 30, 53 and 42 tiles).

#### Scenario: The horizon at Interlaken needs at most 53 elevation tiles
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-INT" are served
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** at most 53 elevation tiles were requested

#### Scenario: The horizon at Lauterbrunnen needs at most 53 elevation tiles
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-LAU" are served
- **AND** the stored last view is 46.5935, 7.9091 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** at most 53 elevation tiles were requested

#### Scenario: The horizon at Grindelwald needs at most 53 elevation tiles
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-GRI" are served
- **AND** the stored last view is 46.6242, 8.0414 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** at most 53 elevation tiles were requested

#### Scenario: The horizon at Mürren needs at most 53 elevation tiles
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-MUE" are served
- **AND** the stored last view is 46.5590, 7.8920 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** at most 53 elevation tiles were requested

#### Scenario: The horizon at Kleine Scheidegg needs at most 53 elevation tiles
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-KS" are served
- **AND** the stored last view is 46.5853, 7.9610 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** at most 53 elevation tiles were requested

#### Scenario: The horizon at Viganella needs at most 53 elevation tiles
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-VIG" are served
- **AND** the device's time zone is "Europe/Rome"
- **AND** the stored last view is 46.0519, 8.1939 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** at most 53 elevation tiles were requested

#### Scenario: The horizon at Bristen needs at most 53 elevation tiles
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-BRI" are served
- **AND** the stored last view is 46.7694, 8.6918 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** at most 53 elevation tiles were requested

#### Scenario: The horizon at Vicosoprano needs at most 53 elevation tiles
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-VIC" are served
- **AND** the stored last view is 46.3507, 9.6216 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** at most 53 elevation tiles were requested

#### Scenario: The horizon at Rattenberg needs at most 53 elevation tiles
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-RAT" are served
- **AND** the device's time zone is "Europe/Vienna"
- **AND** the stored last view is 47.4399, 11.8941 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** at most 53 elevation tiles were requested

#### Scenario: The horizon at Rjukan needs at most 53 elevation tiles
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-RJU" are served
- **AND** the device's time zone is "Europe/Oslo"
- **AND** the stored last view is 59.8787, 8.5942 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** at most 53 elevation tiles were requested

### Requirement: PERF-18 Data volume: overlay
In the Alps at the reference setup, cold, a new screen's overlay SHOULD need at most 70 elevation tiles (about 10 MB); it needs 45–70 tiles, 7–10 MB. It SHALL be checked on CI by counting requests against pinned tiles (B.11).

#### Scenario: The overlay of a new screen at Interlaken needs at most 70 elevation tiles
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-INT-O" are served
- **AND** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **AND** the recorded requests are cleared
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** at most 70 elevation tiles were requested for the overlay of the selected time

#### Scenario: The overlay of a new screen at Lauterbrunnen in June needs at most 70 elevation tiles
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-LAU-O" are served
- **AND** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the current time is "2025-06-21 12:00"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **AND** the recorded requests are cleared
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** at most 70 elevation tiles were requested for the overlay of the selected time

### Requirement: PERF-18 Data volume: altitude
In the Alps at the reference setup, cold, an altitude MUST need at most 4 tiles of zoom 12 (about 140 KiB each). Check: CI, by counting requests against pinned tiles (B.11).

#### Scenario: The altitude at the four-tile corner needs its 4 tiles of zoom 12 and no other
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-ELE" are served
- **AND** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the stored last view is 46.55886, 7.91016 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** at most 4 elevation tiles were requested
- **AND** every elevation tile requested is of zoom 12 to 12

#### Scenario: The altitude at Interlaken needs at most 4 tiles of zoom 12
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-ELE" are served
- **AND** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** at most 4 elevation tiles were requested
- **AND** every elevation tile requested is of zoom 12 to 12

### Requirement: PERF-19 Memory
At the reference setup, the reference device MUST NOT stop the app for lack of memory while it computes a horizon, an overlay of one time or a whole day, and it MUST keep the recall of PERF-11. Check: device.

#### Scenario: Manual check: no stop for lack of memory on Android
- **PLATFORMS** @android
- **GIVEN** the Android reference phone with Sunshine at Lauterbrunnen (search `46.5935, 7.9091`), map zoom 12.0, `Normal`, and `adb logcat` running
- **WHEN** the person selects `Sun & shade` and completes the days of 2025-12-21, 2025-12-22, 2025-12-23 and 2025-12-24, then selects 2025-12-21 again
- **THEN** the app is never stopped (no low-memory kill or out-of-memory error in the log), and the day of 2025-12-21 is shown at once with the progress `100 %`

#### Scenario: Manual check: no stop for lack of memory on iOS
- **PLATFORMS** @ios
- **GIVEN** the iOS reference iPhone with Sunshine at Lauterbrunnen (search `46.5935, 7.9091`), map zoom 12.0, `Normal`, and Xcode's memory gauge attached
- **WHEN** the person selects `Sun & shade` and completes the days of 2025-12-21, 2025-12-22, 2025-12-23 and 2025-12-24, then selects 2025-12-21 again
- **THEN** the app is never terminated for memory (no jetsam event), and the day of 2025-12-21 is shown at once with the progress `100 %`

#### Scenario: Manual check: no stop for lack of memory on the web laptop
- **PLATFORMS** @web
- **GIVEN** the web reference laptop with the website at Lauterbrunnen (search `46.5935, 7.9091`), map zoom 12.0, `Normal`, a 400 × 850 px viewport, in a current Chromium-based browser and in Safari
- **WHEN** in each browser the person selects `Sun & shade` and completes the days of 2025-12-21, 2025-12-22, 2025-12-23 and 2025-12-24, then selects 2025-12-21 again
- **THEN** the tab never crashes or reloads for lack of memory, and the day of 2025-12-21 is shown at once with the progress `100 %`

### Requirement: PERF-20 Debug instrumentation
Recording the debug box's values MUST NOT slow any computation by more than 1 %. The box MUST show a new value within 1 s. The agreement check runs in the background and has no budget. Check: device, comparing the timings with the box switched on and off.

#### Scenario: Manual check: the debug box costs at most 1 % on Android
- **PLATFORMS** @android
- **GIVEN** the Android reference phone with Sunshine at Lauterbrunnen (search `46.5935, 7.9091`), map zoom 12.0, `Normal`, with the tiles held, and a system trace recording
- **WHEN** the person computes the horizon and the overlay three times with every debug switch off, then three times with `Timings`, `Tiles` and `Day state` on, reading the durations from the trace
- **THEN** each median with the switches on exceeds the one with them off by at most 1 %, and each new value appears in the debug box within 1 s of its computation's end

#### Scenario: Manual check: the debug box costs at most 1 % on iOS
- **PLATFORMS** @ios
- **GIVEN** the iOS reference iPhone with Sunshine at Lauterbrunnen (search `46.5935, 7.9091`), map zoom 12.0, `Normal`, with the tiles held, and Instruments' Time Profiler recording
- **WHEN** the person computes the horizon and the overlay three times with every debug switch off, then three times with `Timings`, `Tiles` and `Day state` on, reading the durations from the recording
- **THEN** each median with the switches on exceeds the one with them off by at most 1 %, and each new value appears in the debug box within 1 s of its computation's end

#### Scenario: Manual check: the debug box costs at most 1 % on the web laptop
- **PLATFORMS** @web
- **GIVEN** the web reference laptop with the website at Lauterbrunnen (search `46.5935, 7.9091`), map zoom 12.0, `Normal`, with the tiles held, in a current Chromium-based browser and in Safari, each with the developer tools' performance panel recording
- **WHEN** in each browser the person computes the horizon and the overlay three times with every debug switch off, then three times with `Timings`, `Tiles` and `Day state` on, reading the durations from the trace
- **THEN** each median with the switches on exceeds the one with them off by at most 1 %, and each new value appears in the debug box within 1 s of its computation's end
