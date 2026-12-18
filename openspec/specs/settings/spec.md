# settings Specification

## Purpose

The `Settings` page with its entries, their values and defaults, what the settings do, the About lines, and the debug switches with the debug box on the map screen: section 3.9 of `spec/SPEC.md` (CFG-1 to CFG-4).

## Requirements

### Requirement: CFG-1 Settings
The `Settings` page MUST hold these entries, in order: in the section `Display`, `Coordinates` and `Keep screen on`; in `Map`, `Start at` and `Overlay opacity`; in `Calculation`, `Shade resolution` and, while `Custom` is selected, `Custom resolution`; in `Storage`, `Reuse searches for` and `Clear saved places`; in `Debug`, `Timings`, `Tiles`, `Day state` and `Agreement check`; in `About`, the version, licence, attributions and credits.
Each MUST show its current value.

#### Scenario: The sections Display, Map and Calculation hold their entries in order
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-section-display` shows `Display`
- AND `#setting-coordinates` lies below `#settings-section-display`
- AND `#setting-keep-screen-on` lies below `#setting-coordinates`
- AND `#settings-section-map` lies below `#setting-keep-screen-on`
- AND `#settings-section-map` shows `Map`
- AND `#setting-start-at` lies below `#settings-section-map`
- AND `#setting-overlay-opacity` lies below `#setting-start-at`
- AND `#settings-section-calculation` lies below `#setting-overlay-opacity`
- AND `#settings-section-calculation` shows `Calculation`
- AND `#setting-shade-resolution` lies below `#settings-section-calculation`

#### Scenario: The sections Storage, Debug and About hold their entries in order
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-section-storage` lies below `#setting-shade-resolution`
- AND `#settings-section-storage` shows `Storage`
- AND `#setting-reuse-searches` lies below `#settings-section-storage`
- AND `#clear-saved-button` lies below `#setting-reuse-searches`
- AND `#settings-section-debug` lies below `#clear-saved-button`
- AND `#settings-section-debug` shows `Debug`
- AND `#debug-switch-timings` lies below `#settings-section-debug`
- AND `#debug-switch-tiles` lies below `#debug-switch-timings`
- AND `#debug-switch-day-state` lies below `#debug-switch-tiles`
- AND `#debug-switch-agreement` lies below `#debug-switch-day-state`
- AND `#settings-section-about` lies below `#debug-switch-agreement`
- AND `#settings-section-about` shows `About`
- AND `#about-version` lies below `#settings-section-about`

#### Scenario: The switches, the slider and the button carry their labels
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#setting-keep-screen-on` shows `Keep screen on`
- AND the accessible name of `#setting-overlay-opacity` is `Overlay opacity`
- AND `#clear-saved-button` shows `Clear saved places`
- AND `#debug-switch-timings` shows `Timings`
- AND `#debug-switch-tiles` shows `Tiles`
- AND `#debug-switch-day-state` shows `Day state`
- AND `#debug-switch-agreement` shows `Agreement check`

#### Scenario: A fresh install shows the default value of each entry
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#setting-coordinates` shows `Coordinates Decimal`
- AND `#setting-keep-screen-on` is off
- AND `#setting-start-at` shows `Start at Last view`
- AND `#setting-overlay-opacity-value` shows `60 %`
- AND `#setting-shade-resolution` shows `Shade resolution Normal`
- AND `#setting-reuse-searches` shows `Reuse searches for 30 days`
- AND `#debug-switch-timings` is off
- AND `#debug-switch-tiles` is off
- AND `#debug-switch-day-state` is off
- AND `#debug-switch-agreement` is off

#### Scenario: Each entry shows its stored value
@android @ios @web
- GIVEN the stored settings are:
  | setting            | value                     |
  | Coordinates        | Degrees, minutes, seconds |
  | Keep screen on     | on                        |
  | Start at           | Alps overview             |
  | Overlay opacity    | 80 %                      |
  | Shade resolution   | Detailed                  |
  | Reuse searches for | 7 days                    |
  | Tiles              | on                        |
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN `#setting-coordinates` shows `Coordinates Degrees, minutes, seconds`
- AND `#setting-keep-screen-on` is on
- AND `#setting-start-at` shows `Start at Alps overview`
- AND `#setting-overlay-opacity-value` shows `80 %`
- AND `#setting-shade-resolution` shows `Shade resolution Detailed`
- AND `#setting-reuse-searches` shows `Reuse searches for 7 days`
- AND `#debug-switch-tiles` is on
- AND `#debug-switch-timings` is off

### Requirement: CFG-1 Settings – custom resolution
While `Custom` is selected for `Shade resolution`, the section `Calculation` MUST hold the entry `Custom resolution`, a page, after `Shade resolution`.
Its default MUST be the values of `Normal`.

#### Scenario: Custom resolution is listed only while Custom is selected
@android @ios @web
- GIVEN the app is launched
- AND the user taps `#settings-button`
- THEN `#setting-custom-resolution` is not shown
- WHEN the user chooses `Custom` for `Shade resolution`
- THEN `#setting-custom-resolution` is shown
- AND `#setting-shade-resolution` shows `Shade resolution Custom`
- AND `#setting-custom-resolution` lies below `#setting-shade-resolution`
- AND `#settings-section-storage` lies below `#setting-custom-resolution`
- WHEN the user chooses `Normal` for `Shade resolution`
- THEN `#setting-custom-resolution` is not shown

#### Scenario: The Custom resolution entry shows its label and its current values
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN `#setting-shade-resolution` shows `Shade resolution Custom`
- AND `#setting-custom-resolution` shows `Custom resolution <values>` where:
  | placeholder | value    |
  | values      | any text |

#### Scenario: The custom resolution starts at the values of Normal
@android @ios @web
- GIVEN the app is launched
- AND the user taps `#settings-button`
- WHEN the user chooses `Custom` for `Shade resolution`
- AND the user taps `#setting-custom-resolution`
- THEN `#custom-resolution-page` is shown
- AND `#custom-sun-shade-cell-value` shows `2 pt`
- AND `#custom-sun-shade-step-value` shows `5 min`

### Requirement: CFG-1 Settings – entries of the apps
Apps: the `Settings` page MUST also hold `Offline maps`, before the section `Display`, and in the section `Storage` the entries `Browsed tiles limit` and `Clear browsed tiles`, in this order, before `Reuse searches for`.
`Browsed tiles limit` MUST show its current value.

#### Scenario: The apps list Offline maps first and the browsed tiles entries in Storage
@android @ios
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-offline-maps` lies above `#settings-section-display`
- AND `#setting-browsed-limit` lies below `#settings-section-storage`
- AND `#clear-browsed-button` lies below `#setting-browsed-limit`
- AND `#setting-reuse-searches` lies below `#clear-browsed-button`
- AND `#setting-browsed-limit` shows `Browsed tiles limit 512 MiB`
- AND `#clear-browsed-button` shows `Clear browsed tiles`

#### Scenario: The browsed tiles limit shows its stored value
@android @ios
- GIVEN the stored settings are:
  | setting             | value    |
  | Browsed tiles limit | 2048 MiB |
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN `#setting-browsed-limit` shows `Browsed tiles limit 2048 MiB`

### Requirement: CFG-1 Settings – choices
A choice MUST open a single-choice dialog whose `Cancel` changes nothing.
`Coordinates` MUST offer `Decimal`, `Degrees, minutes, seconds` and `Swiss grid LV95`; `Start at` MUST offer `Last view`, `My location` and `Alps overview`; `Shade resolution` MUST offer `Fast`, `Normal`, `Detailed` and `Custom`; `Reuse searches for` MUST offer 1 hour, 1 day, 7 days, 30 days and 365 days.
The defaults MUST be `Decimal`, `Last view`, `Normal` and 30 days.

#### Scenario: Coordinates offers its three formats, and Cancel changes nothing
@android @ios @web
- GIVEN the app is launched
- AND the user taps `#settings-button`
- WHEN the user taps `#setting-coordinates`
- THEN the choice dialog `Coordinates` lists the options `Decimal`, `Degrees, minutes, seconds` and `Swiss grid LV95`, with `Decimal` marked
- WHEN the user taps `#choice-dialog-cancel`
- THEN no dialog is shown
- AND `#setting-coordinates` shows `Coordinates Decimal`

#### Scenario: Start at offers its three views, and Cancel changes nothing
@android @ios @web
- GIVEN the app is launched
- AND the user taps `#settings-button`
- WHEN the user taps `#setting-start-at`
- THEN the choice dialog `Start at` lists the options `Last view`, `My location` and `Alps overview`, with `Last view` marked
- WHEN the user taps `#choice-dialog-cancel`
- THEN no dialog is shown
- AND `#setting-start-at` shows `Start at Last view`

#### Scenario: Shade resolution offers its four resolutions, and Cancel changes nothing
@android @ios @web
- GIVEN the app is launched
- AND the user taps `#settings-button`
- WHEN the user taps `#setting-shade-resolution`
- THEN the choice dialog `Shade resolution` lists the options `Fast`, `Normal`, `Detailed` and `Custom`, with `Normal` marked
- WHEN the user taps `#choice-dialog-cancel`
- THEN no dialog is shown
- AND `#setting-shade-resolution` shows `Shade resolution Normal`

#### Scenario: Reuse searches for offers its five durations, and Cancel changes nothing
@android @ios @web
- GIVEN the app is launched
- AND the user taps `#settings-button`
- WHEN the user taps `#setting-reuse-searches`
- THEN the choice dialog `Reuse searches for` lists the options `1 hour`, `1 day`, `7 days`, `30 days` and `365 days`, with `30 days` marked
- WHEN the user taps `#choice-dialog-cancel`
- THEN no dialog is shown
- AND `#setting-reuse-searches` shows `Reuse searches for 30 days`

#### Scenario: The dialog marks a stored value, and Cancel keeps it
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value    |
  | Shade resolution | Detailed |
- AND the app is launched
- AND the user taps `#settings-button`
- WHEN the user taps `#setting-shade-resolution`
- THEN the choice dialog `Shade resolution` lists the options `Fast`, `Normal`, `Detailed` and `Custom`, with `Detailed` marked
- WHEN the user taps `#choice-dialog-cancel`
- THEN no dialog is shown
- AND `#setting-shade-resolution` shows `Shade resolution Detailed`

#### Scenario: A chosen option becomes the entry's value and is marked in the dialog
@android @ios @web
- GIVEN the app is launched
- AND the user taps `#settings-button`
- WHEN the user chooses `7 days` for `Reuse searches for`
- THEN no dialog is shown
- AND `#setting-reuse-searches` shows `Reuse searches for 7 days`
- WHEN the user taps `#setting-reuse-searches`
- THEN the choice dialog `Reuse searches for` lists the options `1 hour`, `1 day`, `7 days`, `30 days` and `365 days`, with `7 days` marked

#### Scenario: A chosen Start at becomes the entry's value and is marked in the dialog
@android @ios @web
- GIVEN the app is launched
- AND the user taps `#settings-button`
- WHEN the user chooses `Alps overview` for `Start at`
- THEN no dialog is shown
- AND `#setting-start-at` shows `Start at Alps overview`
- WHEN the user taps `#setting-start-at`
- THEN the choice dialog `Start at` lists the options `Last view`, `My location` and `Alps overview`, with `Alps overview` marked

### Requirement: CFG-1 Settings – choices of the apps
Apps: `Browsed tiles limit` MUST offer 128, 256, 512, 1024 and 2048 MiB, each for map and for elevation, in a single-choice dialog whose `Cancel` changes nothing.
Its default MUST be 512 MiB.

#### Scenario: Browsed tiles limit offers its five sizes, and Cancel changes nothing
@android @ios
- GIVEN the app is launched
- AND the user taps `#settings-button`
- WHEN the user taps `#setting-browsed-limit`
- THEN the choice dialog `Browsed tiles limit` lists the options `128 MiB`, `256 MiB`, `512 MiB`, `1024 MiB` and `2048 MiB`, with `512 MiB` marked
- WHEN the user taps `#choice-dialog-cancel`
- THEN no dialog is shown
- AND `#setting-browsed-limit` shows `Browsed tiles limit 512 MiB`

#### Scenario: A chosen browsed tiles limit becomes the entry's value
@android @ios
- GIVEN the app is launched
- AND the user taps `#settings-button`
- WHEN the user chooses `128 MiB` for `Browsed tiles limit`
- THEN no dialog is shown
- AND `#setting-browsed-limit` shows `Browsed tiles limit 128 MiB`

### Requirement: CFG-1 Settings – switches and overlay opacity
`Keep screen on` and the debug switches `Timings`, `Tiles`, `Day state` and `Agreement check` MUST each be off or on, and off by default.
`Overlay opacity` MUST go from 20 % to 90 % in steps of 10 %, and be 60 % by default.

#### Scenario: Each switch can be turned on and off again
@android @ios @web
- GIVEN the app is launched
- AND the user taps `#settings-button`
- WHEN the user turns `#setting-keep-screen-on` on
- AND the user turns `#debug-switch-timings` on
- AND the user turns `#debug-switch-tiles` on
- AND the user turns `#debug-switch-day-state` on
- AND the user turns `#debug-switch-agreement` on
- THEN `#setting-keep-screen-on` is on
- AND `#debug-switch-timings` is on
- AND `#debug-switch-tiles` is on
- AND `#debug-switch-day-state` is on
- AND `#debug-switch-agreement` is on
- WHEN the user turns `#setting-keep-screen-on` off
- AND the user turns `#debug-switch-day-state` off
- THEN `#setting-keep-screen-on` is off
- AND `#debug-switch-day-state` is off
- AND `#debug-switch-timings` is on

#### Scenario: The opacity slider stops at 20 %, 30 %, 40 % and 50 %
@android @ios @web
- GIVEN the app is launched
- AND the user taps `#settings-button`
- THEN `#setting-overlay-opacity-value` shows `60 %`
- WHEN the user moves the slider `#setting-overlay-opacity` to `50 %`
- THEN `#setting-overlay-opacity-value` shows `50 %`
- WHEN the user moves the slider `#setting-overlay-opacity` to `40 %`
- THEN `#setting-overlay-opacity-value` shows `40 %`
- WHEN the user moves the slider `#setting-overlay-opacity` to `30 %`
- THEN `#setting-overlay-opacity-value` shows `30 %`
- WHEN the user moves the slider `#setting-overlay-opacity` to `20 %`
- THEN `#setting-overlay-opacity-value` shows `20 %`

#### Scenario: The opacity slider stops at 70 %, 80 % and 90 % and back at 60 %
@android @ios @web
- GIVEN the app is launched
- AND the user taps `#settings-button`
- WHEN the user moves the slider `#setting-overlay-opacity` to `70 %`
- THEN `#setting-overlay-opacity-value` shows `70 %`
- WHEN the user moves the slider `#setting-overlay-opacity` to `80 %`
- THEN `#setting-overlay-opacity-value` shows `80 %`
- WHEN the user moves the slider `#setting-overlay-opacity` to `90 %`
- THEN `#setting-overlay-opacity-value` shows `90 %`
- WHEN the user moves the slider `#setting-overlay-opacity` to `60 %`
- THEN `#setting-overlay-opacity-value` shows `60 %`

### Requirement: CFG-1 Settings – changes take effect at once
Every change MUST take effect at once, without a restart: `Overlay opacity` at the latest when the slider is let go, `Custom resolution` when its page is left.

#### Scenario: A chosen coordinate format shows on the map without a restart
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN `#coordinates-text` shows `46.6863° N, 7.8632° E`
- WHEN the user taps `#settings-button`
- AND the user chooses `Swiss grid LV95` for `Coordinates`
- THEN `#setting-coordinates` shows `Coordinates Swiss grid LV95`
- WHEN the user taps `#settings-back`
- THEN `#coordinates-text` shows `2'632'479, 1'170'652`
- WHEN the user taps `#settings-button`
- AND the user chooses `Degrees, minutes, seconds` for `Coordinates`
- AND the user taps `#settings-back`
- THEN `#coordinates-text` shows `46°41′10.7″ N, 7°51′47.5″ E`

#### Scenario: A new overlay opacity is drawn once the slider is let go
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- THEN the pixel at (8, 8) pt from the crosshair is #89A2C0 (±2 per channel)
- WHEN the user taps `#settings-button`
- AND the user moves the slider `#setting-overlay-opacity` to `20 %`
- AND the user taps `#settings-back`
- THEN the pixel at (8, 8) pt from the crosshair is #D8E0EA (±2 per channel)

#### Scenario: A chosen shade resolution sets the time step without a restart
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 10
- AND the user taps `#overlay-option-sun-shade`
- THEN the strip has 288 steps of 5 min
- WHEN the user taps `#settings-button`
- AND the user chooses `Fast` for `Shade resolution`
- AND the user taps `#settings-back`
- THEN the strip has 144 steps of 10 min

#### Scenario: A custom resolution takes effect when its page is left
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
- AND the app is launched showing Interlaken at map zoom 10
- AND the user taps `#overlay-option-sun-shade`
- THEN the strip has 288 steps of 5 min
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-custom-resolution`
- AND the user moves the slider `#custom-sun-shade-step` to `30 min`
- AND the user taps `#custom-resolution-back`
- AND the user taps `#settings-back`
- THEN the strip has 48 steps of 30 min

#### Scenario: A shorter Reuse searches for applies to the next search without a restart
@android @ios @web
- GIVEN the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 2 h ago, with these places:
  | osm       | lat      | lon     | name  |
  | N31664302 | 46.57763 | 8.00547 | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN no search requests have been sent
- WHEN the user taps `#search-back`
- AND the user taps `#settings-button`
- AND the user chooses `1 hour` for `Reuse searches for`
- AND the user taps `#settings-back`
- AND the user searches for `eiger`
- THEN exactly 1 search request has been sent

### Requirement: CFG-2 Effects
`Coordinates` MUST set the format of every position shown.

#### Scenario: Decimal is the format of a fresh install
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN `#coordinates-text` shows `46.6863° N, 7.8632° E`

#### Scenario: Degrees, minutes, seconds formats the crosshair's position
@android @ios @web
- GIVEN the stored settings are:
  | setting     | value                     |
  | Coordinates | Degrees, minutes, seconds |
- AND the app is launched showing the Alps overview at map zoom 10
- THEN `#coordinates-text` shows `46°49′05.5″ N, 8°13′39.0″ E`

#### Scenario: Swiss grid LV95 formats the crosshair's position
@android @ios @web
- GIVEN the stored settings are:
  | setting     | value           |
  | Coordinates | Swiss grid LV95 |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#coordinates-text` shows `2'632'479, 1'170'652`

#### Scenario: An offline region's name follows the chosen format
@android @ios
- GIVEN the stored settings are:
  | setting     | value                     |
  | Coordinates | Degrees, minutes, seconds |
- AND the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-name` shows `46°41′10.7″ N, 7°51′47.5″ E`
- WHEN the user taps `#offline-back`
- AND the user chooses `Swiss grid LV95` for `Coordinates`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-name` shows `2'632'479, 1'170'652`

### Requirement: CFG-2 Effects – keep screen on
`Keep screen on` MUST keep the screen on while the map screen is in front.

#### Scenario: The screen is kept on only while Keep screen on is on
@android @ios @web
- GIVEN the app is launched
- THEN the app does not keep the screen on
- WHEN the user taps `#settings-button`
- AND the user turns `#setting-keep-screen-on` on
- AND the user taps `#settings-back`
- THEN the app does keep the screen on
- WHEN the user taps `#settings-button`
- AND the user turns `#setting-keep-screen-on` off
- AND the user taps `#settings-back`
- THEN the app does not keep the screen on

#### Scenario: A stored Keep screen on holds from the launch
@android @ios @web
- GIVEN the stored settings are:
  | setting        | value |
  | Keep screen on | on    |
- AND the app is launched
- THEN the app does keep the screen on

#### Scenario: The screen is not kept on while a page replaces the map
@android @ios @web
- GIVEN the stored settings are:
  | setting        | value |
  | Keep screen on | on    |
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN the app does not keep the screen on
- WHEN the user taps `#settings-back`
- THEN the app does keep the screen on
- WHEN the user taps `#coordinates-label`
- THEN the app does not keep the screen on

#### Scenario: The screen is kept on again after a return from the background
@android @ios @web
- GIVEN the stored settings are:
  | setting        | value |
  | Keep screen on | on    |
- AND the app is launched
- WHEN the app goes to the background
- AND the app returns to the foreground
- THEN the app does keep the screen on

### Requirement: CFG-2 Effects – keep screen on of the website
Web: `Keep screen on` MUST hold a screen wake lock while the map screen is in front; the entry MUST be hidden where the browser has none.

#### Scenario: The website holds a screen wake lock while Keep screen on is on
@web
- GIVEN the app is launched
- AND the user taps `#settings-button`
- WHEN the user turns `#setting-keep-screen-on` on
- AND the user taps `#settings-back`
- THEN the app does keep the screen on

#### Scenario: The entry is hidden where the browser offers no screen wake lock
@web
- GIVEN the browser offers no screen wake lock
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN `#setting-keep-screen-on` is not shown
- AND `#setting-coordinates` is shown
- AND `#setting-start-at` is shown

#### Scenario: A stored Keep screen on does nothing where the browser offers no screen wake lock
@web
- GIVEN the browser offers no screen wake lock
- AND the stored settings are:
  | setting        | value |
  | Keep screen on | on    |
- AND the app is launched
- THEN `#map-screen` is shown
- AND the app does not keep the screen on

### Requirement: CFG-2 Effects – clear saved places
`Clear saved places` MUST remove every saved place, answer and recent entry without asking, then read `Saved places cleared`, or `Saved places could not be cleared. Try again.`

#### Scenario: Clear saved places removes the places and the answers without asking
@android @ios @web
- GIVEN the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 h ago, with these places:
  | osm       | lat      | lon     | name  |
  | N31664302 | 46.57763 | 8.00547 | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#settings-button`
- THEN the app has saved exactly 1 place
- AND the app has saved an answer to `eiger`
- WHEN the user taps `#clear-saved-button`
- THEN no dialog is shown
- AND `#clear-saved-message` shows `Saved places cleared`
- AND the app has saved no places
- AND the app has not saved an answer to `eiger`

#### Scenario: A failed clearing says so, and a second try clears
@android @ios @web
- GIVEN the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 h ago, with these places:
  | osm       | lat      | lon     | name  |
  | N31664302 | 46.57763 | 8.00547 | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#settings-button`
- AND removing the saved places fails
- WHEN the user taps `#clear-saved-button`
- THEN `#clear-saved-message` shows `Saved places could not be cleared. Try again.`
- AND no dialog is shown
- WHEN the user taps `#clear-saved-button`
- THEN `#clear-saved-message` shows `Saved places cleared`
- AND the app has saved no places
- AND the app has not saved an answer to `eiger`

#### Scenario: A cleared answer is no longer reused by a search
@android @ios @web
- GIVEN the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 h ago, with these places:
  | osm       | lat      | lon     | name  |
  | N31664302 | 46.57763 | 8.00547 | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#clear-saved-button`
- AND the user taps `#settings-back`
- AND the user searches for `eiger`
- THEN exactly 1 search request has been sent
- AND `#search-none-found` shows `No places found`

#### Scenario: A cleared place no longer matches a search offline
@android @ios @web
- GIVEN the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 h ago, with these places:
  | osm       | lat      | lon     | name  |
  | N31664302 | 46.57763 | 8.00547 | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#clear-saved-button`
- AND the user taps `#settings-back`
- AND the device goes offline
- AND the user searches for `eiger`
- THEN `#search-none-found` shows `No places found`
- AND `#search-result-1` is not shown

### Requirement: CFG-3 About
About MUST show `Sunshine <version>`, `Licence: Apache-2.0` (linked to the licence text), the three attributions of SRC-2, each linked to its first address, `Icons: Material Symbols (Apache License 2.0)` and `Font: Atkinson Hyperlegible Next and Mono (SIL Open Font License 1.1)`, and an entry `Open-source licences` with the notices of the bundled libraries.

#### Scenario: About shows the version, the licence, the attributions and the credits
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#about-version` shows `Sunshine <version>`
- AND `#about-licence` shows `Licence: Apache-2.0`
- AND `#about-map-attribution` shows `Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)`
- AND `#about-elevation-attribution` shows `Elevation: © Mapterhorn and its sources`
- AND `#about-search-attribution` shows `Search: Photon by komoot, © OpenStreetMap contributors`
- AND `#about-icons` shows `Icons: Material Symbols (Apache License 2.0)`
- AND `#about-font` shows `Font: Atkinson Hyperlegible Next and Mono (SIL Open Font License 1.1)`
- AND `#about-open-source-licences` shows `Open-source licences`

#### Scenario: The About lines stand in the order in which the rule names them
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#about-licence` lies below `#about-version`
- AND `#about-map-attribution` lies below `#about-licence`
- AND `#about-elevation-attribution` lies below `#about-map-attribution`
- AND `#about-search-attribution` lies below `#about-elevation-attribution`
- AND `#about-icons` lies below `#about-search-attribution`
- AND `#about-font` lies below `#about-icons`
- AND `#about-open-source-licences` lies below `#about-font`

#### Scenario: Each attribution in About opens its first address outside the app
@android @ios @web
- GIVEN the app is launched
- AND the user taps `#settings-button`
- THEN no address has been opened outside the app
- WHEN the user taps `#about-map-attribution`
- THEN the address `https://www.openstreetmap.org/copyright` is opened outside the app
- WHEN the user taps `#about-elevation-attribution`
- THEN the address `https://mapterhorn.com/attribution/` is opened outside the app
- WHEN the user taps `#about-search-attribution`
- THEN the address `https://photon.komoot.io/` is opened outside the app
- AND `#settings-page` is shown

#### Scenario: The licence line is a link
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#about-licence` is announced as a link

### Requirement: CFG-4 Debug
The four debug switches MUST exist in every build, releases included.
While one is on, the map screen MUST show a debug box with its group of lines, each the latest value since launch.
The debug box MUST never scroll and never cover the crosshair.

#### Scenario: The debug box shows only while a debug switch is on
@android @ios @web
- GIVEN the app is launched
- THEN `#debug-box` is not shown
- WHEN the user taps `#settings-button`
- AND the user turns `#debug-switch-timings` on
- AND the user taps `#settings-back`
- THEN `#debug-box` is shown
- WHEN the user taps `#settings-button`
- AND the user turns `#debug-switch-timings` off
- AND the user taps `#settings-back`
- THEN `#debug-box` is not shown

#### Scenario: The debug box stays while another switch is still on
@android @ios @web
- GIVEN the stored settings are:
  | setting   | value |
  | Tiles     | on    |
  | Day state | on    |
- AND the app is launched
- THEN `#debug-box` is shown
- WHEN the user taps `#settings-button`
- AND the user turns `#debug-switch-tiles` off
- AND the user taps `#settings-back`
- THEN `#debug-box` is shown
- WHEN the user taps `#settings-button`
- AND the user turns `#debug-switch-day-state` off
- AND the user taps `#settings-back`
- THEN `#debug-box` is not shown

#### Scenario: The debug box with every group does not scroll and leaves the crosshair clear
@android @ios @web
- GIVEN the stored settings are:
  | setting         | value     |
  | Timings         | on        |
  | Tiles           | on        |
  | Day state       | on        |
  | Agreement check | on        |
  | First-run hint  | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#debug-box` is shown
- AND `#debug-box` cannot be scrolled
- AND no floating element lies within 0 pt of the crosshair's box

#### Scenario: The debug box does not scroll or cover the crosshair in a low window
@android @ios @web
- GIVEN the stored settings are:
  | setting         | value     |
  | Timings         | on        |
  | Tiles           | on        |
  | Day state       | on        |
  | Agreement check | on        |
  | First-run hint  | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the device is rotated to landscape
- THEN `#debug-box` cannot be scrolled
- AND no floating element lies within 0 pt of the crosshair's box

#### Scenario: Manual check: the debug switches exist in the delivered build
@android @ios @web
- GIVEN the build that CI delivers for the platform, the release build included, installed on a device or, for the website, opened in a browser
- WHEN the user opens `Settings`, scrolls to the section `Debug` and turns `Timings` on
- THEN the switches `Timings`, `Tiles`, `Day state` and `Agreement check` are shown, and the map screen shows the debug box

### Requirement: CFG-4 Debug – Timings
`Timings` MUST show the duration of the last horizon (with the part spent on tiles), sun periods, overlay and whole day.

#### Scenario: The debug box shows while Timings alone is on
@android @ios @web
- GIVEN the stored settings are:
  | setting | value |
  | Timings | on    |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#debug-box` is shown

### Requirement: CFG-4 Debug – Tiles
`Tiles` MUST show, per data source (network, storage, memory, unavailable), the tiles read for the overlay and for the horizon, and the memory used.

#### Scenario: The tiles of a first horizon are counted as read from the network
@android @ios @web
- GIVEN the stored settings are:
  | setting | value |
  | Tiles   | on    |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#debug-box` is shown
- AND the debug box counts at least 1 network tile for the horizon
- AND the debug box counts no unavailable tiles for the horizon

#### Scenario: Tiles that fail are counted as unavailable for the horizon
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the stored settings are:
  | setting | value |
  | Tiles   | on    |
- AND the app is launched showing Interlaken at map zoom 12
- THEN the debug box counts at least 1 unavailable tile for the horizon
- AND the debug box counts no network tiles for the horizon

#### Scenario: The tile counts are those of the latest horizon
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the stored settings are:
  | setting | value |
  | Tiles   | on    |
- AND the app is launched showing Interlaken at map zoom 12
- THEN the debug box counts at least 1 unavailable tile for the horizon
- WHEN every elevation tile is answered normally again
- AND the user drags the map 100 pt left
- THEN the debug box counts at least 1 network tile for the horizon
- AND the debug box counts no unavailable tiles for the horizon

#### Scenario: Tiles held from an earlier horizon are counted as read from memory
@android @ios @web
- GIVEN the stored settings are:
  | setting | value |
  | Tiles   | on    |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user drags the map 20 pt left
- THEN the debug box counts at least 1 memory tile for the horizon
- AND the debug box counts no unavailable tiles for the horizon

#### Scenario: Offline in a complete region the horizon's tiles are counted as read from storage
@android @ios
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the stored settings are:
  | setting | value |
  | Tiles   | on    |
- AND the device is offline
- AND the app is launched showing Interlaken at map zoom 17
- THEN the debug box counts at least 1 storage tile for the horizon
- AND the debug box counts no network tiles for the horizon
- AND the debug box counts no unavailable tiles for the horizon

#### Scenario: No tile is counted for the overlay while the overlay is off
@android @ios @web
- GIVEN the stored settings are:
  | setting | value |
  | Tiles   | on    |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#overlay-option-off` is selected
- AND the debug box counts at least 1 network tile for the horizon
- AND the debug box counts no network tiles for the overlay
- AND the debug box counts no storage tiles for the overlay
- AND the debug box counts no memory tiles for the overlay
- AND the debug box counts no unavailable tiles for the overlay

### Requirement: CFG-4 Debug – Day state
`Day state` MUST show the steps ready of the day, the cell and step, the area and zoom, the share of reused cells, and the kept days.

#### Scenario: The debug box shows while Day state alone is on
@android @ios @web
- GIVEN the stored settings are:
  | setting   | value |
  | Day state | on    |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#debug-box` is shown

### Requirement: CFG-4 Debug – Agreement check
`Agreement check` MUST show, once per shown overlay, in the background, the share of at least 50 random cells that agree with LIGHT-1 at their point.

#### Scenario: The debug box shows while Agreement check alone is on
@android @ios @web
- GIVEN the stored settings are:
  | setting         | value |
  | Agreement check | on    |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#debug-box` is shown
