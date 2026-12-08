# debug-info Specification

## Purpose

The debug switches and the debug box with timings, tile sources, day state and the agreement check (spec/SPEC.md 3.11, DEBUG-1 to DEBUG-7).

## Requirements

### Requirement: DEBUG-1 Debug switches
The `Debug` section MUST hold the switches `Timings`, `Tiles`, `Day state` and `Agreement check` in every build of the app, including the release build and the published website. Each switch MUST show one group of lines in the debug box. While `Agreement check` is off, the agreement check (DEBUG-7) MUST NOT run.

#### Scenario: The Debug section holds the four switches, all off
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** the text of "debug-switch-timings" is "Timings"
- **AND** the text of "debug-switch-tiles" is "Tiles"
- **AND** the text of "debug-switch-day-state" is "Day state"
- **AND** the text of "debug-switch-agreement" is "Agreement check"
- **AND** "debug-switch-timings" is not selected
- **AND** "debug-switch-tiles" is not selected
- **AND** "debug-switch-day-state" is not selected
- **AND** "debug-switch-agreement" is not selected

#### Scenario: One switch shows its own group only
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "tiles.mapterhorn.com" answers every request after 60.0 s
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "debug-switch-timings"
- **AND** the user goes back
- **THEN** line 1 of "debug-box" is "Horizon –"
- **AND** line 2 of "debug-box" is "Sun periods –"
- **AND** line 3 of "debug-box" is "Grid –"
- **AND** line 4 of "debug-box" is "Day –"
- **AND** the text of "debug-box" does not contain "Grid tiles"
- **AND** the text of "debug-box" does not contain "Agreement"

#### Scenario: The agreement check does not run while its switch is off
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Timings" is "on"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **AND** the clock advances by 3.0 s
- **AND** the agreement check is complete
- **WHEN** the user taps "settings-button"
- **AND** the user taps "debug-switch-agreement"
- **AND** the user goes back
- **THEN** line 5 of "debug-box" is "Agreement –"

#### Scenario: Manual check: the Android release build has the debug switches
- **PLATFORMS** @android
- **GIVEN** the release APK of the CI artifact installed on the reference phone
- **WHEN** the person opens Settings, scrolls to the `Debug` section and switches `Timings` on, then returns to the map
- **THEN** the `Debug` section shows the switches `Timings`, `Tiles`, `Day state` and `Agreement check`, and the map screen shows the debug box with the line `Horizon` followed by a duration

#### Scenario: Manual check: the iOS device build has the debug switches
- **PLATFORMS** @ios
- **GIVEN** the device build of the CI artifact, built in the release configuration, installed on the reference iPhone
- **WHEN** the person opens Settings, scrolls to the `Debug` section and switches `Timings` on, then returns to the map
- **THEN** the `Debug` section shows the switches `Timings`, `Tiles`, `Day state` and `Agreement check`, and the map screen shows the debug box with the line `Horizon` followed by a duration

#### Scenario: Manual check: the published website has the debug switches
- **PLATFORMS** @web
- **GIVEN** the website's static files of the CI artifact served from the product owner's host
- **WHEN** the person opens the published website, opens Settings, scrolls to the `Debug` section and switches `Timings` on, then returns to the map
- **THEN** the `Debug` section shows the switches `Timings`, `Tiles`, `Day state` and `Agreement check`, and the map screen shows the debug box with the line `Horizon` followed by a duration

### Requirement: DEBUG-2 Debug box
While at least one debug switch is on, the map screen MUST show the debug box (UI-21); while every switch is off it MUST NOT be shown. It MUST show the lines of the groups switched on, in the order `Timings`, `Tiles`, `Day state`, `Agreement check`, and within each group in the order of DEBUG-4 to DEBUG-7, one value per line.

#### Scenario: No debug box while every switch is off
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** "debug-box" is not shown

#### Scenario: Every group in its order
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 400 × 1200 pt
- **AND** the stored setting "Timings" is "on"
- **AND** the stored setting "Tiles" is "on"
- **AND** the stored setting "Day state" is "on"
- **AND** the stored setting "Agreement check" is "on"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the Sun & shade day is complete
- **THEN** line 1 of "debug-box" matches the pattern "Horizon <t> (tiles <t>)"
- **AND** line 2 of "debug-box" matches the pattern "Sun periods <t>"
- **AND** line 3 of "debug-box" matches the pattern "Grid <t>, image <t>"
- **AND** line 4 of "debug-box" matches the pattern "Day 288 steps (<n> night) <t>"
- **AND** line 5 of "debug-box" matches the pattern "Grid tiles <n>: <n> kept, <n> memory, <n> disk, <n> network, <n> unavailable"
- **AND** line 6 of "debug-box" matches the pattern "Horizon tiles <n>: <n> memory, <n> disk, <n> network, <n> unavailable"
- **AND** line 7 of "debug-box" matches the pattern "Memory <n> of <n> tiles"
- **AND** line 8 of "debug-box" is "Day 288/288 steps, 2 pt / 5 min"
- **AND** line 9 of "debug-box" is "Area 400×1200 pt, zoom 12.0"
- **AND** line 10 of "debug-box" is "Reused 0 %"
- **AND** line 11 of "debug-box" is "Shown own day"
- **AND** line 12 of "debug-box" matches the pattern "Cache <n> days, <n> of <n> MiB"
- **AND** line 13 of "debug-box" is "Agreement –"

#### Scenario: Only the groups switched on, in their order
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Tiles" is "on"
- **AND** the stored setting "Day state" is "on"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the Sun & shade day is complete
- **THEN** line 1 of "debug-box" matches the pattern "Grid tiles <n>: <n> kept, <n> memory, <n> disk, <n> network, <n> unavailable"
- **AND** line 4 of "debug-box" is "Day 288/288 steps, 2 pt / 5 min"
- **AND** line 8 of "debug-box" matches the pattern "Cache <n> days, <n> of <n> MiB"
- **AND** the text of "debug-box" does not contain "Sun periods"
- **AND** the text of "debug-box" does not contain "Agreement"

#### Scenario: Switching the last switch off removes the box
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Tiles" is "on"
- **AND** the app is launched
- **AND** "debug-box" is shown
- **AND** the user taps "settings-button"
- **WHEN** the user taps "debug-switch-tiles"
- **AND** the user goes back
- **THEN** "debug-box" is not shown

### Requirement: DEBUG-3 Values and formats
Each line MUST show the value of the most recent computation of its kind since launch, and `–` before the first. Values MUST be recorded whether or not the box is shown, so that switching a group on shows the latest values at once; they are not kept across restarts. A duration below 10 s MUST read `<n> ms` in whole milliseconds, rounded down; from 10 s, `<s> s` with one decimal, rounded half up.

#### Scenario: Every switch on before any computation
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 400 × 1000 pt
- **AND** the server "tiles.mapterhorn.com" answers every request after 60.0 s
- **AND** the stored setting "Timings" is "on"
- **AND** the stored setting "Tiles" is "on"
- **AND** the stored setting "Day state" is "on"
- **AND** the stored setting "Agreement check" is "on"
- **AND** the stored setting "First-run hint" is "dismissed"
- **WHEN** the app is launched
- **THEN** line 1 of "debug-box" is "Horizon –"
- **AND** line 2 of "debug-box" is "Sun periods –"
- **AND** line 3 of "debug-box" is "Grid –"
- **AND** line 4 of "debug-box" is "Day –"
- **AND** line 5 of "debug-box" is "Grid tiles –"
- **AND** line 6 of "debug-box" is "Horizon tiles –"
- **AND** line 7 of "debug-box" is "Memory –"
- **AND** line 8 of "debug-box" is "Day –"
- **AND** line 9 of "debug-box" is "Area –"
- **AND** line 10 of "debug-box" is "Reused –"
- **AND** line 11 of "debug-box" is "Shown –"
- **AND** line 12 of "debug-box" is "Cache –"
- **AND** line 13 of "debug-box" is "Agreement –"

#### Scenario: Values recorded while the box is hidden show at once
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "First-run hint" is "dismissed"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **AND** the user taps "settings-button"
- **WHEN** the user taps "debug-switch-timings"
- **AND** the user goes back
- **THEN** line 1 of "debug-box" matches the pattern "Horizon <t> (tiles <t>)"
- **AND** line 2 of "debug-box" matches the pattern "Sun periods <t>"

#### Scenario: Values are not kept across restarts
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Timings" is "on"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **AND** line 1 of "debug-box" matches the pattern "Horizon <t> (tiles <t>)"
- **AND** the user closes the app
- **WHEN** the app is launched
- **THEN** line 1 of "debug-box" is "Horizon –"
- **AND** line 2 of "debug-box" is "Sun periods –"

### Requirement: DEBUG-4 Timings group
`Timings` MUST show four lines: `Horizon <t> (tiles <t>)`, the last horizon profile of the selected location with its total duration and the part spent loading its elevation tiles; `Sun periods <t>`, the last computation of the day's sun periods; `Grid <t>, image <t>`, the last `Sun & shade` overlay of the selected time, its grid and its image; `Day <n> steps (<m> night) <t>`, the last `Sun & shade` day computed to its end, its steps, its overlay night steps (SHADE-5) and its duration.

#### Scenario: The Timings lines after a computed day
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Timings" is "on"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the Sun & shade day is complete
- **THEN** line 1 of "debug-box" matches the pattern "Horizon <t> (tiles <t>)"
- **AND** line 2 of "debug-box" matches the pattern "Sun periods <t>"
- **AND** line 3 of "debug-box" matches the pattern "Grid <t>, image <t>"
- **AND** line 4 of "debug-box" matches the pattern "Day 288 steps (<n> night) <t>"

#### Scenario: The Day line counts the steps of the shade resolution
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Timings" is "on"
- **AND** the stored setting "Shade resolution" is "Fast"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the Sun & shade day is complete
- **THEN** line 4 of "debug-box" matches the pattern "Day 144 steps (<n> night) <t>"

#### Scenario: Before Sun & shade the grid and day lines stay empty
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Timings" is "on"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** line 1 of "debug-box" matches the pattern "Horizon <t> (tiles <t>)"
- **AND** line 3 of "debug-box" is "Grid –"
- **AND** line 4 of "debug-box" is "Day –"

### Requirement: DEBUG-5 Tiles group
`Tiles` MUST show three lines about elevation tiles: `Grid tiles <n>: <k> kept, <c> memory, <d> disk, <w> network, <u> unavailable` for the last `Sun & shade` grid; `Horizon tiles <n>: <c> memory, <d> disk, <w> network, <u> unavailable` for the last horizon profile of the selected location; `Memory <n> of <max> tiles`. `<n>` SHALL be the sum of the sources. Web: tiles the browser's cache answered count as `network`, and a source that does not exist on the web counts 0 (WEB-20).

#### Scenario: The Tiles lines after a computed overlay
- **PLATFORMS** @android @ios
- **GIVEN** the stored setting "Tiles" is "on"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** line 1 of "debug-box" matches the pattern "Grid tiles <n>: <n> kept, <n> memory, <n> disk, <n> network, <n> unavailable"
- **AND** line 2 of "debug-box" matches the pattern "Horizon tiles <n>: <n> memory, <n> disk, <n> network, <n> unavailable"
- **AND** line 3 of "debug-box" matches the pattern "Memory <n> of <n> tiles"

#### Scenario: On the website no tile comes from a disk
- **PLATFORMS** @web
- **GIVEN** the stored setting "Tiles" is "on"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** line 1 of "debug-box" matches the pattern "Grid tiles <n>: <n> kept, <n> memory, 0 disk, <n> network, <n> unavailable"
- **AND** line 2 of "debug-box" matches the pattern "Horizon tiles <n>: <n> memory, 0 disk, <n> network, <n> unavailable"
- **AND** line 3 of "debug-box" matches the pattern "Memory <n> of <n> tiles"

#### Scenario: Tiles that could not be had count as unavailable
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "tiles.mapterhorn.com" answers every request with status 503
- **AND** the stored setting "Tiles" is "on"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** line 1 of "debug-box" matches the pattern "Grid tiles <n>: 0 kept, 0 memory, 0 disk, 0 network, <n> unavailable"

### Requirement: DEBUG-6 Day state group
`Day state` MUST show five lines about the `Sun & shade` day: `Day <c>/<n> steps, <cell> pt / <step> min`; `Area <w>×<h> pt, zoom <z>` in whole pt and the map zoom with one decimal, rounded half up; `Reused <p> %`, the share of its area covered by a reused earlier day (SHADE-14), `Reused 0 %` without one; `Shown <source>` (`own day`, `earlier day`, `previous overlay`, or `Shown –` while no overlay is shown); `Cache <n> days, <m> of <max> MiB`.

#### Scenario: The Day state lines of a computed day
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Day state" is "on"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the Sun & shade day is complete
- **THEN** line 1 of "debug-box" is "Day 288/288 steps, 2 pt / 5 min"
- **AND** line 2 of "debug-box" is "Area 400×850 pt, zoom 12.0"
- **AND** line 3 of "debug-box" is "Reused 0 %"
- **AND** line 4 of "debug-box" is "Shown own day"
- **AND** line 5 of "debug-box" matches the pattern "Cache <n> days, <n> of <n> MiB"

#### Scenario: The map zoom is shown with one decimal
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Day state" is "on"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 11.26
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** line 2 of "debug-box" is "Area 400×850 pt, zoom 11.3"

#### Scenario: No overlay shown while Off
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Day state" is "on"
- **AND** the stored setting "First-run hint" is "dismissed"
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** line 4 of "debug-box" is "Shown –"

#### Scenario: A half-screen pan reuses half of the area
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Day state" is "on"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the Sun & shade day is complete
- **WHEN** the user drags the map by 200 pt right and 0 pt down
- **AND** the Sun & shade day is complete
- **THEN** the number in line 3 of "debug-box" is 50 within 2
- **AND** line 3 of "debug-box" matches the pattern "Reused <n> %"

### Requirement: DEBUG-7 Agreement check: result
While `Agreement check` is on, 3 s after a `Sun & shade` overlay is shown and while it stays shown, the app MUST check 50 cells chosen at random over its area against the point tracer at the overlay's time, with the sun position of the cell's computed area, skipping a cell whose profile cannot be computed. The line MUST read `Agreement …` while checking, then `Agreement <a> of <n> cells (<p> %)` with p = a × 100 / n rounded down (`0 %` when n = 0), in the background.

#### Scenario: No check before 3 s
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Agreement check" is "on"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** line 1 of "debug-box" is "Agreement –"

#### Scenario: On flat terrain at noon 50 of 50 cells agree
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the stored setting "Agreement check" is "on"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **WHEN** the clock advances by 3.0 s
- **AND** the agreement check is complete
- **THEN** line 1 of "debug-box" is "Agreement 50 of 50 cells (100 %)"

#### Scenario: Agreement … while the check waits for its tiles
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Agreement check" is "on"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **AND** the server "tiles.mapterhorn.com" answers every request after 60.0 s
- **WHEN** the clock advances by 3.0 s
- **AND** the app settles
- **THEN** line 1 of "debug-box" is "Agreement …"
- **AND** "overlay-layer" is shown
- **AND** "overlay-option-off" is enabled

#### Scenario: Every cell skipped gives 0 of 0 cells
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "tiles.mapterhorn.com" answers every request with status 404
- **AND** the stored setting "Agreement check" is "on"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **WHEN** the clock advances by 3.0 s
- **AND** the agreement check is complete
- **THEN** line 1 of "debug-box" is "Agreement 0 of 0 cells (0 %)"

#### Scenario: The check's profiles do not change the selected location's values
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tile "12/2137/1445" is answered with status 404
- **AND** the elevation tile "13/4274/2890" is answered with status 404
- **AND** the elevation tile "14/8549/5781" is answered with status 404
- **AND** the stored setting "Timings" is "on"
- **AND** the stored setting "Agreement check" is "on"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the stored last view is 46.71727, 7.85522 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **WHEN** the clock advances by 3.0 s
- **AND** the agreement check is complete
- **THEN** line 5 of "debug-box" matches the pattern "Agreement <n> of <n> cells (<n> %)"
- **AND** line 1 of "debug-box" is "Horizon –"
- **AND** line 2 of "debug-box" is "Sun periods –"
- **AND** the text of "sunshine-headline" is "Sunshine unknown"

### Requirement: DEBUG-7 Agreement check: cancelling
A newer overlay, switching the overlay off or switching the check off MUST cancel a running check, leaving `Agreement –`, never `Agreement …`. Otherwise the line SHALL keep the last result until the next check starts.

#### Scenario: Switching the overlay off cancels a running check
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Agreement check" is "on"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **AND** the server "tiles.mapterhorn.com" answers every request after 60.0 s
- **AND** the clock advances by 3.0 s
- **AND** the app settles
- **AND** line 1 of "debug-box" is "Agreement …"
- **WHEN** the user taps "overlay-option-off"
- **THEN** line 1 of "debug-box" is "Agreement –"
- **WHEN** the clock advances by 70.0 s
- **AND** the app settles
- **THEN** line 1 of "debug-box" is "Agreement –"

#### Scenario: A newer overlay cancels a running check
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Agreement check" is "on"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the Sun & shade day is complete
- **AND** the server "tiles.mapterhorn.com" answers every request after 60.0 s
- **AND** the clock advances by 3.0 s
- **AND** the app settles
- **AND** line 1 of "debug-box" is "Agreement …"
- **WHEN** the screen reader performs the action "Later" on "time-tape"
- **THEN** line 1 of "debug-box" is "Agreement –"

#### Scenario: Switching the check off cancels a running check
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Agreement check" is "on"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **AND** the server "tiles.mapterhorn.com" answers every request after 60.0 s
- **AND** the clock advances by 3.0 s
- **AND** the app settles
- **AND** line 1 of "debug-box" is "Agreement …"
- **AND** the user taps "settings-button"
- **WHEN** the user taps "debug-switch-agreement"
- **AND** the user taps "debug-switch-agreement"
- **AND** the user goes back
- **THEN** line 1 of "debug-box" is "Agreement –"

#### Scenario: The result stays until the next check starts
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the stored setting "Agreement check" is "on"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **AND** the clock advances by 3.0 s
- **AND** the agreement check is complete
- **WHEN** the clock advances by 0.5 s
- **AND** the app settles
- **THEN** line 1 of "debug-box" is "Agreement 50 of 50 cells (100 %)"
