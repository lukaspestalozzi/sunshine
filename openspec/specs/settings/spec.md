# settings Specification

## Purpose

The Settings button and the Settings page with its entries, choice dialogs, switches and sliders, the Custom resolution page, how changes take effect, and how settings are kept, defaulted and recovered: spec/SPEC.md section 3.11, rules SET-1 to SET-19.

## Requirements

### Requirement: SET-1 Settings button
The map screen MUST show a Settings button with the `settings` gear icon and the accessible label `Settings`, placed as UI-14 and UI-17 specify. Tapping it MUST open the Settings page. Leaving the Settings page MUST return to the map as UI-2 and UI-3 specify.

#### Scenario: The Settings button shows the gear and is read as Settings
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN `#settings-button` shows the symbol `settings`
- AND the accessible name of `#settings-button` is `Settings`
- AND `#settings-button` is announced as a button

#### Scenario: The Settings button ends row 1 of the compact layout
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN the compact layout is shown
- AND `#settings-button` lies right of `#coordinates-label`
- AND `#settings-button` lies above `#overlay-toggle`
- AND `#settings-button` and `#overlay-toggle` share their right edge
- AND `#settings-button` is 48 × 48 pt

#### Scenario: The Settings button stays in the left column of the wide layout
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the window is 820 × 1180 pt
- AND the app is launched
- THEN the wide layout is shown
- AND `#settings-button` lies right of `#coordinates-label`
- AND `#settings-button` lies left of `#crosshair`
- AND `#settings-button` lies left of `#overlay-toggle`

#### Scenario: Tapping the Settings button opens the Settings page
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-page` is shown
- AND `#settings-title` shows `Settings`
- AND `#map-screen` is not shown

#### Scenario: The back arrow returns to the map as it was left
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- AND the user selects the time 15:00
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-back`
- THEN `#map-screen` is shown
- AND `#settings-page` is not shown
- AND the map centre is Interlaken (±0.0002°)
- AND the map zoom is 12 (±0.02)
- AND `#selected-time` shows `15:00`

#### Scenario: The platform back returns to the map as it was left
@android @ios @web
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user goes back
- THEN `#map-screen` is shown
- AND `#settings-page` is not shown
- AND the map centre is Interlaken (±0.0002°)
- AND the map zoom is 12 (±0.02)
- AND `#details` is shown

### Requirement: SET-2 Settings page
The Settings page (UI-26, UI-27) MUST show the sections `Display`, `Map`, `Calculation`, `Storage`, `Debug` and `About`, in this order, each with the entries of the table under SET-5, in their order. Every entry MUST show its current value.

#### Scenario: The sections follow in their order
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-section-display` shows `Display`
- AND `#settings-section-map` shows `Map`
- AND `#settings-section-calculation` shows `Calculation`
- AND `#settings-section-storage` shows `Storage`
- AND `#settings-section-debug` shows `Debug`
- AND `#settings-section-about` shows `About`
- AND `#settings-section-display` lies above `#settings-section-map`
- AND `#settings-section-map` lies above `#settings-section-calculation`
- AND `#settings-section-calculation` lies above `#settings-section-storage`
- AND `#settings-section-storage` lies above `#settings-section-debug`
- AND `#settings-section-debug` lies above `#settings-section-about`

#### Scenario: The Display, Map and Calculation entries lie in their sections in order
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-section-display` lies above `#setting-coordinates`
- AND `#setting-coordinates` lies above `#setting-keep-screen-on`
- AND `#setting-keep-screen-on` lies above `#settings-section-map`
- AND `#settings-section-map` lies above `#setting-start-at`
- AND `#setting-start-at` lies above `#setting-overlay-opacity`
- AND `#setting-overlay-opacity` lies above `#settings-section-calculation`
- AND `#settings-section-calculation` lies above `#setting-shade-resolution`
- AND `#setting-shade-resolution` lies above `#settings-section-storage`

#### Scenario: The Storage, Debug and About entries lie in their sections in order
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-section-storage` lies above `#setting-reuse-searches`
- AND `#setting-reuse-searches` lies above `#setting-reuse-searches-note`
- AND `#setting-reuse-searches-note` lies above `#clear-saved-button`
- AND `#clear-saved-button` lies above `#settings-section-debug`
- AND `#settings-section-debug` lies above `#debug-switch-timings`
- AND `#debug-switch-agreement` lies above `#settings-section-about`
- AND `#settings-section-about` lies above `#about-version`

#### Scenario: Every entry shows its current value
@android @ios @web
- GIVEN the stored settings are:
  | setting            | value           |
  | Coordinates        | Swiss grid LV95 |
  | Keep screen on     | on              |
  | Start at           | Alps overview   |
  | Overlay opacity    | 40 %            |
  | Shade resolution   | Detailed        |
  | Reuse searches for | 7 days          |
  | Timings            | on              |
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN `#setting-coordinates` shows `Coordinates Swiss grid LV95`
- AND `#setting-keep-screen-on` is on
- AND `#setting-start-at` shows `Start at Alps overview`
- AND `#setting-overlay-opacity-value` shows `40 %`
- AND `#setting-shade-resolution` shows `Shade resolution Detailed`
- AND `#setting-reuse-searches` shows `Reuse searches for 7 days`
- AND `#debug-switch-timings` is on
- AND `#debug-switch-tiles` is off

### Requirement: SET-2 Settings page – Offline maps entry of the apps
In the apps, the Settings page MUST show first the entry `Offline maps` (OFF-4), above the `Display` section, and MUST keep its scroll position when it is shown again after the Offline page.

#### Scenario: The Offline maps entry comes before the Display section
@android @ios
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-offline-maps` lies below `#settings-title`
- AND `#settings-offline-maps` lies above `#settings-section-display`

#### Scenario: The page keeps its scroll position after the Offline page
@android @ios
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user scrolls `#settings-page` down by 4 pt
- AND the user taps `#settings-offline-maps`
- THEN `#offline-page` is shown
- WHEN the user goes back
- THEN `#settings-page` is shown
- AND `#settings-page` is scrolled by 4 pt

### Requirement: SET-2 Settings page – scroll position kept
The Settings page MUST keep its scroll position when it is shown again after the `Custom resolution` page, also across a rotation (UI-6).

#### Scenario: The page keeps its scroll position after the Custom resolution page
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user scrolls `#settings-page` down by 100 pt
- AND the user taps `#setting-custom-resolution`
- THEN `#custom-resolution-page` is shown
- WHEN the user goes back
- THEN `#settings-page` is scrolled by 100 pt

#### Scenario: The page keeps its scroll position across a rotation on the Custom resolution page
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user scrolls `#settings-page` down by 100 pt
- AND the user taps `#setting-custom-resolution`
- AND the device is rotated to landscape
- AND the user goes back
- THEN `#settings-page` is shown
- AND `#settings-page` is scrolled by 100 pt

### Requirement: SET-3 Choice entries
`Coordinates`, `Start at`, `Shade resolution`, `Browsed tiles limit` and `Reuse searches for` MUST be choice entries (UI-27) that show the selected option's text. Tapping one MUST open its choice dialog (UI-28), a single choice that follows the platform's conventions, listing every option in the order of the table under SET-5, with the selected one marked.

#### Scenario: Tapping a choice entry opens its dialog with the selected option marked
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-shade-resolution`
- THEN the choice dialog `Shade resolution` lists the options `Fast`, `Normal`, `Detailed` and `Custom`, with `Fast` marked

### Requirement: SET-3 Choice entries – choosing and leaving
Choosing an option in a choice dialog MUST select it and apply it at once, with no further confirmation; every other way of leaving the choice MUST change nothing.

#### Scenario: Choosing an option applies it at once without a confirmation
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-coordinates`
- AND the user taps `#choice-option-degrees-minutes-seconds`
- THEN no dialog is shown
- AND `#setting-coordinates` shows `Coordinates Degrees, minutes, seconds`
- WHEN the user taps `#setting-coordinates`
- THEN the choice dialog `Coordinates` lists the options `Decimal`, `Degrees, minutes, seconds` and `Swiss grid LV95`, with `Degrees, minutes, seconds` marked
- WHEN the user taps `#choice-dialog-cancel`
- AND the user goes back
- THEN `#coordinates-text` shows `46°41′10.7″ N, 7°51′47.5″ E` with each number ±0.8

#### Scenario: Cancel leaves the choice unchanged
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-shade-resolution`
- AND the user taps `#choice-dialog-cancel`
- THEN no dialog is shown
- AND `#setting-shade-resolution` shows `Shade resolution Fast`
- WHEN the app is closed
- AND the app is launched
- AND the user taps `#settings-button`
- THEN `#setting-shade-resolution` shows `Shade resolution Fast`

#### Scenario: Going back from a choice dialog changes nothing
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-start-at`
- AND the user goes back
- AND the app is closed
- AND the app is launched
- AND the user taps `#settings-button`
- THEN `#setting-start-at` shows `Start at Last view`

#### Scenario: Tapping outside a choice dialog changes nothing
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-reuse-searches`
- AND the user taps outside the dialog
- AND the app is closed
- AND the app is launched
- AND the user taps `#settings-button`
- THEN `#setting-reuse-searches` shows `Reuse searches for 30 days`

### Requirement: SET-4 Switch entries
`Keep screen on` and the four debug switches MUST be switch entries (UI-27).

#### Scenario: Keep screen on and the debug switches are announced as switches
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#setting-keep-screen-on` is announced as a switch
- AND `#debug-switch-timings` is announced as a switch
- AND `#debug-switch-tiles` is announced as a switch
- AND `#debug-switch-day-state` is announced as a switch
- AND `#debug-switch-agreement` is announced as a switch

#### Scenario: A switch entry turns on and off
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#setting-keep-screen-on` is off
- WHEN the user turns `#setting-keep-screen-on` on
- THEN `#setting-keep-screen-on` is on
- WHEN the user taps `#debug-switch-day-state`
- THEN `#debug-switch-day-state` is on
- WHEN the user taps `#debug-switch-day-state`
- THEN `#debug-switch-day-state` is off

### Requirement: SET-5 Changes take effect at once
A change of any setting MUST take effect as soon as it is made (`Overlay opacity` at the latest when the user lets go of the slider, SET-9; `Custom resolution` when its page is left, SET-12), without restarting the app and without leaving the Settings page.

#### Scenario: A new coordinate format shows on the map without a restart
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user chooses `Swiss grid LV95` for `Coordinates`
- AND the user goes back
- THEN `#coordinates-text` shows `2'632'479, 1'170'652` with each number ±23

#### Scenario: Changes made on the Settings page hold although the page is never left
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user chooses `Alps overview` for `Start at`
- AND the user turns `#debug-switch-tiles` on
- AND the app is closed
- AND the app is launched
- THEN the map centre is the Alps overview
- AND the map zoom is 10
- AND `#debug-box` is shown

### Requirement: SET-5 Changes take effect at once – allowed values and defaults of Display and Map
The settings MUST have these allowed values, in this order, and defaults: `Coordinates`: `Decimal`, `Degrees, minutes, seconds`, `Swiss grid LV95`, default `Decimal`; `Keep screen on`: off, on, default off; `Start at`, with its note when shown: `Last view`, `My location`, `Alps overview`, default `Last view`; `Overlay opacity`: 20 % to 90 % in steps of 10 %, default 60 %.

#### Scenario: Coordinates and Start at offer their values with the defaults marked
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#setting-keep-screen-on` is off
- WHEN the user taps `#setting-coordinates`
- THEN the choice dialog `Coordinates` lists the options `Decimal`, `Degrees, minutes, seconds` and `Swiss grid LV95`, with `Decimal` marked
- WHEN the user taps `#choice-dialog-cancel`
- AND the user taps `#setting-start-at`
- THEN the choice dialog `Start at` lists the options `Last view`, `My location` and `Alps overview`, with `Last view` marked

#### Scenario: Overlay opacity runs from 20 % to 90 % with 60 % by default
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#setting-overlay-opacity-value` shows `60 %`
- WHEN the user moves the slider `#setting-overlay-opacity` to `20 %`
- THEN `#setting-overlay-opacity-value` shows `20 %`
- WHEN the user moves the slider `#setting-overlay-opacity` to `90 %`
- THEN `#setting-overlay-opacity-value` shows `90 %`
- WHEN the user moves the slider `#setting-overlay-opacity` to `50 %`
- THEN `#setting-overlay-opacity-value` shows `50 %`

### Requirement: SET-5 Changes take effect at once – allowed values and defaults of Calculation, Storage and Debug
The settings MUST have these allowed values, in this order, and defaults: `Shade resolution`: `Fast`, `Normal`, `Detailed`, `Custom`, default `Normal`; `Custom resolution`, shown only while `Custom` is selected: two values (SET-11), default the values of `Normal`; `Reuse searches for`, with its note: `1 hour`, `1 day`, `7 days`, `30 days`, `365 days`, default `30 days`; the debug switches `Timings`, `Tiles`, `Day state`, `Agreement check`: off, on, default off.

#### Scenario: Shade resolution and Reuse searches for offer their values with the defaults marked
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-shade-resolution`
- THEN the choice dialog `Shade resolution` lists the options `Fast`, `Normal`, `Detailed` and `Custom`, with `Normal` marked
- WHEN the user taps `#choice-dialog-cancel`
- AND the user taps `#setting-reuse-searches`
- THEN the choice dialog `Reuse searches for` lists the options `1 hour`, `1 day`, `7 days`, `30 days` and `365 days`, with `30 days` marked

#### Scenario: The debug switches are off and Custom resolution is hidden by default
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#setting-custom-resolution` is not shown
- AND `#debug-switch-timings` is off
- AND `#debug-switch-tiles` is off
- AND `#debug-switch-day-state` is off
- AND `#debug-switch-agreement` is off

### Requirement: SET-5 Changes take effect at once – Storage entries of the apps
In the apps, the `Storage` section MUST start with `Browsed tiles limit` and its note, with the allowed values `128 MiB`, `256 MiB`, `512 MiB`, `1024 MiB`, `2048 MiB`, in this order, default `512 MiB`, then the button `Clear browsed tiles` and its status line (OFF-24, OFF-25), before `Reuse searches for`.

#### Scenario: Browsed tiles limit offers its values with 512 MiB marked
@android @ios
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-browsed-limit`
- THEN the choice dialog `Browsed tiles limit` lists the options `128 MiB`, `256 MiB`, `512 MiB`, `1024 MiB` and `2048 MiB`, with `512 MiB` marked

#### Scenario: The browsed tiles entries open the Storage section
@android @ios
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-section-storage` lies above `#setting-browsed-limit`
- AND `#setting-browsed-limit` lies above `#setting-browsed-limit-note`
- AND `#setting-browsed-limit-note` lies above `#clear-browsed-button`
- AND `#clear-browsed-button` lies above `#setting-reuse-searches`

### Requirement: SET-6 Coordinates
`Coordinates` MUST set the format (MAP-10) of the selected location's coordinates on the map and of every other position the app shows in that format, such as region names (OFF-17).

#### Scenario: The coordinates are decimal by default
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#coordinates-text` shows `46.6863° N, 7.8632° E` with each number ±0.0001

#### Scenario: Degrees, minutes, seconds format the coordinates on the map
@android @ios @web
- GIVEN the stored settings are:
  | setting        | value                     |
  | Coordinates    | Degrees, minutes, seconds |
  | First-run hint | dismissed                 |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#coordinates-text` shows `46°41′10.7″ N, 7°51′47.5″ E` with each number ±0.4

#### Scenario: Swiss grid LV95 formats the coordinates on the map
@android @ios @web
- GIVEN the stored settings are:
  | setting        | value           |
  | Coordinates    | Swiss grid LV95 |
  | First-run hint | dismissed       |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#coordinates-text` shows `2'632'479, 1'170'652` with each number ±11

#### Scenario: Swiss grid LV95 outside its area shows decimal coordinates
@android @ios @web
- GIVEN the stored settings are:
  | setting        | value           |
  | Coordinates    | Swiss grid LV95 |
  | First-run hint | dismissed       |
- AND the app is launched showing Rjukan at map zoom 12
- THEN `#coordinates-text` shows `59.8787° N, 8.5942° E` with each number ±0.0001

### Requirement: SET-7 Keep screen on
While `Keep screen on` is on and the map screen is in front, the device's screen timeout MUST NOT turn the screen off. On every page, while the app is in the background and while the switch is off, the screen timeout MUST apply. The user can always turn the screen off by hand.

#### Scenario: The screen timeout applies by default
@android @ios @web
- GIVEN the app is launched
- THEN the app does not keep the screen on

#### Scenario: Keep screen on holds the screen on the map screen only
@android @ios @web
- GIVEN the stored settings are:
  | setting        | value |
  | Keep screen on | on    |
- AND the app is launched
- THEN the app does keep the screen on
- WHEN the user taps `#settings-button`
- THEN the app does not keep the screen on
- WHEN the user goes back
- THEN the app does keep the screen on
- WHEN the user taps `#coordinates-label`
- THEN the app does not keep the screen on
- WHEN the user goes back
- THEN the app does keep the screen on

#### Scenario: Keep screen on does not hold the screen in the background
@android @ios @web
- GIVEN the stored settings are:
  | setting        | value |
  | Keep screen on | on    |
- AND the app is launched
- WHEN the app goes to the background
- THEN the app does not keep the screen on
- WHEN the app returns to the foreground
- THEN the app does keep the screen on

#### Scenario: The switch turns keeping the screen on and off
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user turns `#setting-keep-screen-on` on
- AND the user goes back
- THEN the app does keep the screen on
- WHEN the user taps `#settings-button`
- AND the user turns `#setting-keep-screen-on` off
- AND the user goes back
- THEN the app does not keep the screen on

#### Scenario: The user turns the screen off by hand while Keep screen on is on
@android @ios @web
- GIVEN the stored settings are:
  | setting        | value |
  | Keep screen on | on    |
- AND the app is launched
- WHEN the screen turns off
- THEN the app does not keep the screen on
- WHEN the screen turns on
- AND the app returns to the foreground
- THEN the app does keep the screen on

### Requirement: SET-7 Keep screen on – website
Web: the website MUST hold the browser's screen wake lock while the map screen is visible and the switch is on, and request it again when the page becomes visible again; where the browser cannot keep the screen on, the entry `Keep screen on` MUST NOT be shown.

#### Scenario: The website requests the wake lock again when the page is visible again
@web
- GIVEN the stored settings are:
  | setting        | value |
  | Keep screen on | on    |
- AND the app is launched
- THEN the app does keep the screen on
- WHEN the app goes to the background
- THEN the app does not keep the screen on
- WHEN the app returns to the foreground
- THEN the app does keep the screen on

#### Scenario: Without a screen wake lock the website shows no Keep screen on entry
@web
- GIVEN the browser offers no screen wake lock
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN `#setting-keep-screen-on` is not shown
- AND `#setting-coordinates` is shown

### Requirement: SET-8 Start at
`Start at` MUST set the view the map shows at launch (MAP-5). Selecting `My location` while location access is not allowed MUST ask for access as LOC-6 specifies.

#### Scenario: Alps overview opens the map at the Alps overview
@android @ios @web
- GIVEN the stored settings are:
  | setting   | value                     |
  | Start at  | Alps overview             |
  | Last view | Interlaken at map zoom 12 |
- AND the app is launched
- THEN the map centre is the Alps overview
- AND the map zoom is 10

#### Scenario: Last view opens the map at the last view
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN the map centre is Interlaken
- AND the map zoom is 12

#### Scenario: My location opens at the last view and moves to the first fresh position
@android @ios @web
- GIVEN the app's location access is precise
- AND the stored settings are:
  | setting   | value                     |
  | Start at  | My location               |
  | Last view | Interlaken at map zoom 12 |
- AND the app is launched
- THEN the map centre is Interlaken
- WHEN the device reports the position Lauterbrunnen
- THEN the map centre is Lauterbrunnen
- AND the map zoom is 12

#### Scenario: Selecting My location asks for access and keeps the map where it is
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user chooses `My location` for `Start at`
- THEN the location permission dialog is shown
- WHEN the user allows precise access in the location permission dialog
- THEN `#setting-start-at` shows `Start at My location`
- AND `#setting-start-at-note` is not shown
- WHEN the user goes back
- THEN the map centre is Interlaken (±0.0002°)
- AND the map zoom is 12 (±0.02)

#### Scenario: My location stays selected when access is refused
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user chooses `My location` for `Start at`
- THEN the location permission dialog is shown
- WHEN the user refuses for good in the location permission dialog
- THEN `#setting-start-at` shows `Start at My location`
- AND `#setting-start-at-note` shows `Location access is off: the map opens at the last view.`
- AND `#location-notice` is not shown

### Requirement: SET-8 Start at – location note
While `My location` is selected and access is not allowed, the page MUST show below `Start at` the note `Location access is off: the map opens at the last view.`; access MUST be checked again whenever the Settings page returns to the foreground (LOC-7).

#### Scenario: The note shows while My location is selected without access
@android @ios @web
- GIVEN the stored settings are:
  | setting  | value       |
  | Start at | My location |
- AND the app is launched
- THEN the location permission dialog is not shown
- WHEN the user taps `#settings-button`
- THEN `#setting-start-at-note` shows `Location access is off: the map opens at the last view.`
- AND `#setting-start-at-note` lies below `#setting-start-at`

#### Scenario: No note while another start view is selected without access
@android @ios @web
- GIVEN the app's location access is refused for good
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN `#setting-start-at-note` is not shown

#### Scenario: The note disappears when access is allowed outside the app
@android @ios @web
- GIVEN the stored settings are:
  | setting  | value       |
  | Start at | My location |
- AND the app's location access is refused for good
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN `#setting-start-at-note` is shown
- WHEN the app goes to the background
- AND the app's location access is precise
- AND the app returns to the foreground
- THEN `#setting-start-at-note` is not shown

#### Scenario: The note appears when access is withdrawn outside the app
@android @ios @web
- GIVEN the stored settings are:
  | setting  | value       |
  | Start at | My location |
- AND the app's location access is precise
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN `#setting-start-at-note` is not shown
- WHEN the app goes to the background
- AND the app's location access is refused for good
- AND the app returns to the foreground
- THEN `#setting-start-at-note` shows `Location access is off: the map opens at the last view.`

### Requirement: SET-9 Overlay opacity
`Overlay opacity` MUST be a slider entry (UI-27) with one position per allowed value, its value shown as `<n> %`. While the user drags, the value text MUST follow the slider; the new opacity MUST be stored and shown on the map at the latest when the user lets go. Its effect is specified in SHADE-8 and UI-34.

#### Scenario: The value text follows the slider while dragging and is stored on letting go
@android @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user moves the slider `#setting-overlay-opacity` to `30 %` without letting go
- THEN `#setting-overlay-opacity-value` shows `30 %`
- WHEN the user moves the slider `#setting-overlay-opacity` to `80 %` without letting go
- THEN `#setting-overlay-opacity-value` shows `80 %`
- WHEN the user lets go of the slider
- AND the app is closed
- AND the app is launched
- AND the user taps `#settings-button`
- THEN `#setting-overlay-opacity-value` shows `80 %`

#### Scenario: The new opacity is drawn on the map
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user taps `#settings-button`
- AND the user moves the slider `#setting-overlay-opacity` to `20 %`
- AND the user goes back
- THEN the overlay shows shade around the crosshair
- WHEN the user taps `#settings-button`
- AND the user moves the slider `#setting-overlay-opacity` to `90 %`
- AND the user goes back
- THEN the overlay shows shade around the crosshair

### Requirement: SET-11 Custom resolution page
While `Custom` is selected, the link entry `Custom resolution` MUST be shown directly below `Shade resolution`, and tapping it MUST open the `Custom resolution` page (UI-26, UI-29); while another preset is selected, the entry MUST NOT be shown.

#### Scenario: The Custom resolution entry is shown only while Custom is selected
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#setting-custom-resolution` is not shown
- WHEN the user chooses `Custom` for `Shade resolution`
- THEN `#setting-custom-resolution` shows `Custom resolution`
- AND `#setting-custom-resolution` lies below `#setting-shade-resolution`
- AND `#setting-custom-resolution` lies above `#settings-section-storage`
- WHEN the user chooses `Detailed` for `Shade resolution`
- THEN `#setting-custom-resolution` is not shown

#### Scenario: Tapping Custom resolution opens its page
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-custom-resolution`
- THEN `#custom-resolution-page` is shown
- AND `#custom-resolution-title` shows `Custom resolution`
- AND `#settings-page` is not shown

### Requirement: SET-11 Custom resolution page – values
The page MUST show the values `Sun & shade cell`, 1 to 8 pt in whole numbers, default `2 pt`, and `Sun & shade step`, 5, 10, 15, 20 or 30 min, default `5 min`. Until the user changes them, the values MUST be the defaults, those of `Normal`. They MUST be kept when another preset is selected and apply again when `Custom` is selected again.

#### Scenario: The custom values start as those of Normal
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user chooses `Custom` for `Shade resolution`
- AND the user taps `#setting-custom-resolution`
- THEN `#custom-sun-shade-cell-value` shows `2 pt`
- AND `#custom-sun-shade-step-value` shows `5 min`

#### Scenario: The cell runs from 1 to 8 pt and the step from 5 to 30 min
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-custom-resolution`
- AND the user moves the slider `#custom-sun-shade-cell` to `1 pt`
- THEN `#custom-sun-shade-cell-value` shows `1 pt`
- WHEN the user moves the slider `#custom-sun-shade-cell` to `8 pt`
- THEN `#custom-sun-shade-cell-value` shows `8 pt`
- WHEN the user moves the slider `#custom-sun-shade-step` to `30 min`
- THEN `#custom-sun-shade-step-value` shows `30 min`
- WHEN the user moves the slider `#custom-sun-shade-step` to `10 min`
- THEN `#custom-sun-shade-step-value` shows `10 min`

#### Scenario: The custom values are kept under another preset and apply again
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Custom    |
  | Sun & shade cell | 8 pt      |
  | Sun & shade step | 30 min    |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the strip has 48 steps of 30 min
- WHEN the user taps `#settings-button`
- AND the user chooses `Fast` for `Shade resolution`
- AND the user goes back
- THEN the strip has 144 steps of 10 min
- WHEN the user taps `#settings-button`
- AND the user chooses `Custom` for `Shade resolution`
- AND the user goes back
- THEN the strip has 48 steps of 30 min

### Requirement: SET-12 Custom values apply when the page is left
Changes on the `Custom resolution` page MUST be stored and take effect when the user leaves the page (UI-2); adjusting a slider MUST NOT start a computation. When the values are unchanged on leaving, nothing is recomputed. Across a rotation, values being edited MUST behave as UI-6 says.

#### Scenario: New custom values take effect when the page is left
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Custom    |
  | Sun & shade cell | 8 pt      |
  | Sun & shade step | 30 min    |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-custom-resolution`
- AND the user moves the slider `#custom-sun-shade-cell` to `6 pt`
- AND the user moves the slider `#custom-sun-shade-step` to `20 min`
- AND the user goes back
- THEN `#settings-page` is shown
- WHEN the user goes back
- THEN the strip has 72 steps of 20 min

#### Scenario: Custom values are stored when the page is left
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-custom-resolution`
- AND the user moves the slider `#custom-sun-shade-cell` to `3 pt`
- AND the user moves the slider `#custom-sun-shade-step` to `15 min`
- AND the user taps `#custom-resolution-back`
- AND the app is closed
- AND the app is launched
- AND the user taps `#settings-button`
- AND the user taps `#setting-custom-resolution`
- THEN `#custom-sun-shade-cell-value` shows `3 pt`
- AND `#custom-sun-shade-step-value` shows `15 min`

#### Scenario: Values being edited survive a rotation
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-custom-resolution`
- AND the user moves the slider `#custom-sun-shade-cell` to `6 pt`
- AND the device is rotated to landscape
- THEN `#custom-resolution-page` is shown
- AND `#custom-sun-shade-cell-value` shows `6 pt`
- WHEN the device is rotated to portrait
- AND the user goes back
- AND the user taps `#setting-custom-resolution`
- THEN `#custom-sun-shade-cell-value` shows `6 pt`

#### Scenario: Moving the sliders starts no computation before the page is left
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Custom    |
  | Sun & shade cell | 8 pt      |
  | Sun & shade step | 30 min    |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- AND 1 s passes
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-custom-resolution`
- AND the user moves the slider `#custom-sun-shade-cell` to `6 pt`
- AND the user moves the slider `#custom-sun-shade-step` to `20 min`
- THEN no Sun & shade computations have started between 2 s and 2 s
- WHEN the user goes back
- AND the user goes back
- THEN the strip has 72 steps of 20 min
- AND at least 1 Sun & shade computation has started between 2 s and 2 s

#### Scenario: Leaving the page with the values unchanged recomputes nothing
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Custom    |
  | Sun & shade cell | 8 pt      |
  | Sun & shade step | 30 min    |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- AND 1 s passes
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-custom-resolution`
- AND the user moves the slider `#custom-sun-shade-cell` to `6 pt`
- AND the user moves the slider `#custom-sun-shade-cell` to `8 pt`
- AND the user goes back
- AND the user goes back
- THEN the strip has 48 steps of 30 min
- AND no Sun & shade computations have started between 2 s and 2 s

### Requirement: SET-12 Custom values apply when the page is left – recreation by the platform
In the apps, across a recreation by the platform, values being edited on the `Custom resolution` page MUST behave as UI-7 says: the page shows the stored values, and values not yet stored are lost.

#### Scenario: Values not yet stored are lost when the platform recreates the app
@android @ios
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-custom-resolution`
- AND the user moves the slider `#custom-sun-shade-cell` to `6 pt`
- AND the app goes to the background
- AND the platform ends the app in the background
- AND the app returns to the foreground
- THEN `#custom-resolution-page` is shown
- AND `#custom-sun-shade-cell-value` shows `2 pt`

### Requirement: SET-13 Browsed tiles limit (apps only)
`Browsed tiles limit` MUST limit the browsed tiles (OFF-1) as STORE-2 specifies. Below the entry the page MUST show the note `Lowering the limit removes the least recently used browsed tiles now.`

#### Scenario: The limit shows its value and its note below it
@android @ios
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#setting-browsed-limit` shows `Browsed tiles limit 512 MiB`
- AND `#setting-browsed-limit-note` shows `Lowering the limit removes the least recently used browsed tiles now.`
- AND `#setting-browsed-limit-note` lies below `#setting-browsed-limit`

#### Scenario: Lowering the limit removes browsed map tiles at once
@android @ios
- GIVEN every map tile is answered with files of 32768 KiB
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user chooses `128 MiB` for `Browsed tiles limit`
- THEN the stored map tiles take 128 MiB
- AND `#setting-browsed-limit` shows `Browsed tiles limit 128 MiB`

### Requirement: SET-15 Reuse searches for
`Reuse searches for` MUST set how long a saved search answer is reused (NET-8, SRCH-21). Below the entry the page MUST show the note `A search repeated within this time is answered without a request.`

#### Scenario: The note shows below Reuse searches for
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#setting-reuse-searches-note` shows `A search repeated within this time is answered without a request.`
- AND `#setting-reuse-searches-note` lies below `#setting-reuse-searches`

#### Scenario: A saved answer younger than 30 days is reused by default
@android @ios @web
- GIVEN the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 29 days ago, with these places:
  | osm       | lat      | lon     | name  |
  | N31664302 | 46.57763 | 8.00547 | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN no search requests have been sent

#### Scenario: With 1 hour an answer received 59 min ago is reused
@android @ios @web
- GIVEN the stored settings are:
  | setting            | value  |
  | Reuse searches for | 1 hour |
- AND the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 59 min ago, with these places:
  | osm       | lat      | lon     | name  |
  | N31664302 | 46.57763 | 8.00547 | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN no search requests have been sent

#### Scenario: With 1 hour an answer received 61 min ago is not reused
@android @ios @web
- GIVEN the stored settings are:
  | setting            | value  |
  | Reuse searches for | 1 hour |
- AND the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 61 min ago, with these places:
  | osm       | lat      | lon     | name  |
  | N31664302 | 46.57763 | 8.00547 | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN exactly 1 search request has been sent

#### Scenario: A shorter period chosen on the Settings page applies to the next search
@android @ios @web
- GIVEN the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 2 days ago, with these places:
  | osm       | lat      | lon     | name  |
  | N31664302 | 46.57763 | 8.00547 | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user chooses `1 day` for `Reuse searches for`
- AND the user goes back
- AND the user searches for `eiger`
- THEN exactly 1 search request has been sent

### Requirement: SET-17 Settings kept
Every setting, the two `Custom resolution` values and the four debug switches, also when changed in quick succession, MUST be kept (STORE-1), together with the last view (MAP-6), whether the panel's details are expanded and whether the first-run hint has been dismissed.

#### Scenario: The Display and Map settings are kept across launches
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user chooses `Swiss grid LV95` for `Coordinates`
- AND the user turns `#setting-keep-screen-on` on
- AND the user chooses `Alps overview` for `Start at`
- AND the user moves the slider `#setting-overlay-opacity` to `70 %`
- AND the app is closed
- AND the app is launched
- AND the user taps `#settings-button`
- THEN `#setting-coordinates` shows `Coordinates Swiss grid LV95`
- AND `#setting-keep-screen-on` is on
- AND `#setting-start-at` shows `Start at Alps overview`
- AND `#setting-overlay-opacity-value` shows `70 %`

#### Scenario: The shade resolution and the custom values are kept across launches
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user chooses `Custom` for `Shade resolution`
- AND the user taps `#setting-custom-resolution`
- AND the user moves the slider `#custom-sun-shade-cell` to `5 pt`
- AND the user moves the slider `#custom-sun-shade-step` to `20 min`
- AND the user goes back
- AND the app is closed
- AND the app is launched
- AND the user taps `#settings-button`
- THEN `#setting-shade-resolution` shows `Shade resolution Custom`
- WHEN the user taps `#setting-custom-resolution`
- THEN `#custom-sun-shade-cell-value` shows `5 pt`
- AND `#custom-sun-shade-step-value` shows `20 min`

#### Scenario: The storage choice and the debug switches are kept across launches
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user chooses `365 days` for `Reuse searches for`
- AND the user turns `#debug-switch-timings` on
- AND the user turns `#debug-switch-tiles` on
- AND the user turns `#debug-switch-day-state` on
- AND the user turns `#debug-switch-agreement` on
- AND the app is closed
- AND the app is launched
- AND the user taps `#settings-button`
- THEN `#setting-reuse-searches` shows `Reuse searches for 365 days`
- AND `#debug-switch-timings` is on
- AND `#debug-switch-tiles` is on
- AND `#debug-switch-day-state` is on
- AND `#debug-switch-agreement` is on

#### Scenario: The last of changes in quick succession is kept
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user chooses `Swiss grid LV95` for `Coordinates`
- AND the user chooses `Degrees, minutes, seconds` for `Coordinates`
- AND the user taps `#debug-switch-timings`
- AND the user taps `#debug-switch-timings`
- AND the user taps `#debug-switch-tiles`
- AND the app is closed
- AND the app is launched
- AND the user taps `#settings-button`
- THEN `#setting-coordinates` shows `Coordinates Degrees, minutes, seconds`
- AND `#debug-switch-timings` is off
- AND `#debug-switch-tiles` is on

#### Scenario: The last view, the details and the dismissed hint are kept
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#first-run-hint-got-it`
- AND the user taps `#details-toggle`
- AND the user pans the map to Lauterbrunnen
- AND the app is closed
- AND the app is launched
- THEN the map centre is Lauterbrunnen (±0.0002°)
- AND the map zoom is 12 (±0.02)
- AND `#details` is shown
- AND `#first-run-hint` is not shown

#### Scenario: The settings survive the end of the process, a cleared cache and a device restart
@android @ios
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user chooses `Degrees, minutes, seconds` for `Coordinates`
- AND the user turns `#debug-switch-tiles` on
- AND the app's process ends
- AND the app's cache is cleared
- AND the device restarts
- AND the app is launched
- AND the user taps `#settings-button`
- THEN `#setting-coordinates` shows `Coordinates Degrees, minutes, seconds`
- AND `#debug-switch-tiles` is on

### Requirement: SET-17 Settings kept – read before the first map
The kept values MUST be read before the map is first shown, so that the first map already follows them.

#### Scenario: The first map already follows the stored settings
@android @ios @web
- GIVEN the stored settings are:
  | setting        | value                     |
  | Coordinates    | Degrees, minutes, seconds |
  | Start at       | Alps overview             |
  | Last view      | Interlaken at map zoom 12 |
  | Tiles          | on                        |
  | Details        | expanded                  |
  | First-run hint | dismissed                 |
- AND the app is launched
- THEN the map centre is the Alps overview
- AND the map zoom is 10
- AND `#coordinates-text` shows `46°49′05.5″ N, 8°13′39.0″ E` with each number ±0.4
- AND `#debug-box` is shown
- AND `#details` is shown
- AND `#first-run-hint` is not shown

### Requirement: SET-17 Settings kept – website
Web: the website MUST keep them in the browser's storage for the site, across reloads and later visits in the same browser; clearing the site's data restores every default. When the browser refuses that storage, the website MUST keep working without saving: a change takes effect as usual, and every default applies at the next page load (WEB-10).

#### Scenario: A reload and a later visit keep the settings
@web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user chooses `Degrees, minutes, seconds` for `Coordinates`
- AND the user goes back
- AND the user reloads the page
- THEN `#coordinates-text` shows `46°49′<s>″ N, 8°13′<t>″ E` where:
  | placeholder | value      |
  | s           | any number |
  | t           | any number |
- WHEN the app is closed
- AND the app is launched
- THEN `#coordinates-text` shows `46°49′<s>″ N, 8°13′<t>″ E` where:
  | placeholder | value      |
  | s           | any number |
  | t           | any number |

#### Scenario: Clearing the site's data restores every default
@web
- GIVEN the stored settings are:
  | setting        | value                     |
  | Coordinates    | Degrees, minutes, seconds |
  | Tiles          | on                        |
  | First-run hint | dismissed                 |
- AND the app is launched
- THEN `#coordinates-text` shows `46°49′05.5″ N, 8°13′39.0″ E` with each number ±0.4
- WHEN the app is closed
- AND the user clears the app's data
- AND the app is launched
- THEN `#coordinates-text` shows `46.8182° N, 8.2275° E` with each number ±0.0001
- AND `#debug-box` is not shown
- AND `#first-run-hint` is shown

#### Scenario: Without browser storage a change applies until the next page load
@web
- GIVEN the browser refuses storage for the site
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user chooses `Degrees, minutes, seconds` for `Coordinates`
- AND the user goes back
- THEN `#coordinates-text` shows `46°49′05.5″ N, 8°13′39.0″ E` with each number ±0.8
- WHEN the user reloads the page
- THEN `#coordinates-text` shows `46.8182° N, 8.2275° E` with each number ±0.0001
- WHEN the user taps `#settings-button`
- THEN `#setting-coordinates` shows `Coordinates Decimal`

### Requirement: SET-18 Defaults
When no value is stored for a setting, its default (table under SET-5) MUST apply; the details are then collapsed, the hint is not dismissed, and there is no last view (DOM-4).

#### Scenario: A fresh install opens the map with the defaults
@android @ios @web
- GIVEN the app is launched
- THEN the map centre is the Alps overview
- AND the map zoom is 10
- AND `#coordinates-text` shows `46.8182° N, 8.2275° E` with each number ±0.0001
- AND `#first-run-hint` is shown
- AND `#details` is not shown
- AND `#debug-box` is not shown
- AND the app does not keep the screen on

#### Scenario: A fresh install shows every default on the Settings page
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
- AND `#debug-switch-agreement` is off

#### Scenario: Settings without a stored value take their defaults beside a stored one
@android @ios @web
- GIVEN the stored settings are:
  | setting     | value           |
  | Coordinates | Swiss grid LV95 |
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN `#setting-coordinates` shows `Coordinates Swiss grid LV95`
- AND `#setting-start-at` shows `Start at Last view`
- AND `#setting-overlay-opacity-value` shows `60 %`
- AND `#setting-shade-resolution` shows `Shade resolution Normal`
- AND `#setting-reuse-searches` shows `Reuse searches for 30 days`

### Requirement: SET-19 Unreadable or disallowed values
When a stored value cannot be read (e.g. stored as another type) or is not one of its setting's allowed values, that setting alone MUST use its default, and the Settings page MUST show that default; every other setting MUST keep its stored value. Each of the two `Custom resolution` values falls back on its own, to its default.

#### Scenario: An unreadable value falls back alone to its default
@android @ios @web
- GIVEN the stored settings are:
  | setting         | value                     |
  | Coordinates     | unreadable                |
  | Keep screen on  | unreadable                |
  | Start at        | Alps overview             |
  | Last view       | Interlaken at map zoom 12 |
  | Overlay opacity | 40 %                      |
  | First-run hint  | dismissed                 |
- AND the app is launched
- THEN the map centre is the Alps overview
- AND `#coordinates-text` shows `46.8182° N, 8.2275° E` with each number ±0.0001
- WHEN the user taps `#settings-button`
- THEN `#setting-coordinates` shows `Coordinates Decimal`
- AND `#setting-keep-screen-on` is off
- AND `#setting-start-at` shows `Start at Alps overview`
- AND `#setting-overlay-opacity-value` shows `40 %`

#### Scenario: Values that are not allowed fall back alone to their defaults
@android @ios @web
- GIVEN the stored settings are:
  | setting            | value                     |
  | Coordinates        | Degrees, minutes, seconds |
  | Overlay opacity    | 100 %                     |
  | Shade resolution   | Ultra                     |
  | Reuse searches for | 2 days                    |
  | Start at           | Somewhere                 |
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN `#setting-coordinates` shows `Coordinates Degrees, minutes, seconds`
- AND `#setting-overlay-opacity-value` shows `60 %`
- AND `#setting-shade-resolution` shows `Shade resolution Normal`
- AND `#setting-reuse-searches` shows `Reuse searches for 30 days`
- AND `#setting-start-at` shows `Start at Last view`

#### Scenario: An opacity between the allowed steps falls back to 60 %
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value |
  | Overlay opacity  | 75 %  |
  | Shade resolution | Fast  |
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN `#setting-overlay-opacity-value` shows `60 %`
- AND `#setting-shade-resolution` shows `Shade resolution Fast`

#### Scenario: A disallowed custom cell falls back on its own
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
  | Sun & shade cell | 9 pt   |
  | Sun & shade step | 15 min |
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-custom-resolution`
- THEN `#custom-sun-shade-cell-value` shows `2 pt`
- AND `#custom-sun-shade-step-value` shows `15 min`

#### Scenario: An unreadable custom step falls back on its own
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value      |
  | Shade resolution | Custom     |
  | Sun & shade cell | 4 pt       |
  | Sun & shade step | unreadable |
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-custom-resolution`
- THEN `#custom-sun-shade-cell-value` shows `4 pt`
- AND `#custom-sun-shade-step-value` shows `5 min`

### Requirement: SET-19 Unreadable or disallowed values – last view and settings as a whole
A last view that DOM-14 counts as missing MUST be no last view. When the stored settings as a whole cannot be read, every default MUST apply. The app MUST NOT fail to start because of stored values.

#### Scenario: A last view with a zoom beyond 17 is no last view
@android @ios @web
- GIVEN the stored settings are:
  | setting        | value                     |
  | Last view      | Interlaken at map zoom 18 |
  | Coordinates    | Degrees, minutes, seconds |
  | First-run hint | dismissed                 |
- AND the app is launched
- THEN the map centre is the Alps overview
- AND the map zoom is 10
- AND `#coordinates-text` shows `46°49′05.5″ N, 8°13′39.0″ E` with each number ±0.4

#### Scenario: A last view with a latitude beyond 90° is no last view
@android @ios @web
- GIVEN the stored settings are:
  | setting   | value                                |
  | Last view | 95.0000° N, 7.8632° E at map zoom 12 |
- AND the app is launched
- THEN the map centre is the Alps overview
- AND the map zoom is 10

#### Scenario: An unreadable last view is no last view
@android @ios @web
- GIVEN the stored settings are:
  | setting   | value      |
  | Last view | unreadable |
- AND the app is launched
- THEN the map centre is the Alps overview
- AND the map zoom is 10

#### Scenario: Settings that cannot be read as a whole give every default
@android @ios @web
- GIVEN the stored settings cannot be read as a whole
- AND the app is launched
- THEN the map centre is the Alps overview
- AND the map zoom is 10
- AND `#first-run-hint` is shown
- AND `#details` is not shown
- WHEN the user taps `#settings-button`
- THEN `#setting-coordinates` shows `Coordinates Decimal`
- AND `#setting-overlay-opacity-value` shows `60 %`
- AND `#setting-shade-resolution` shows `Shade resolution Normal`
