# test-ids Specification

## Purpose

The test ids by which UI tests address the elements of every screen of the Sunshine app on all platforms, and the drawn states that each implementation exposes to its UI tests without showing them to the user (spec section 4.7: UI-49 and UI-54).

## Requirements

### Requirement: UI-49 Test ids
Every element a test may touch or read MUST carry a test id in kebab case, unique per screen, that UI tests can address on every platform (a test tag, accessibility identifier or `data-testid`). Links inside the attribution lines have no ids; tests find them by their text. Implementations MAY add ids by the same rules.

#### Scenario: Links of the attribution lines are found by their text
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN the user taps `OpenStreetMap` in `#attribution`
- THEN the address `https://www.openstreetmap.org/copyright` is opened outside the app
- AND `#map-screen` is shown

### Requirement: UI-49 Test ids – repeated elements and stable ids
A repeated element MUST carry its id with its 1-based position in display order, e.g. `search-result-1`, and its parts append their name, e.g. `search-result-1-distance`. Ids MUST NOT change with the language, the state or the content.

#### Scenario: Repeated results carry their 1-based position in display order
@android @ios @web
- GIVEN every search is answered with these places:
  | osm       | lat        | lon       | key     | value       | type   | name         | city        | state      | countrycode |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak        |        | Eiger        | Grindelwald | Bern/Berne | CH          |
  | W24518170 | 46.6837746 | 7.8439329 | highway | residential | street | Eigerstrasse | Unterseen   | Bern/Berne | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eig`
- THEN `#search-result-1-title` shows `Eigerstrasse`
- AND `#search-result-1-line` shows `street · Unterseen, Bern/Berne, CH`
- AND `#search-result-1-distance` shows `1.5 km`
- AND `#search-result-2-title` shows `Eiger`
- AND `#search-result-2-line` shows `peak · Grindelwald, Bern/Berne, CH`
- AND `#search-result-2-distance` shows `16 km`
- AND `#search-result-3` is not shown

#### Scenario: Ids stay the same in another language and in every state
@android @ios @web
- GIVEN the device's language is `German (Germany)`
- AND the app is launched
- THEN `#overlay-option-off` is selected
- AND `#location-button` is shown
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#overlay-option-sun-shade` is selected
- AND `#overlay-option-off` is not selected
- AND `#overlay-status-card` is shown

### Requirement: UI-49 Test ids – map, graphics and buttons of the map screen
The map screen MUST carry these test ids: `map-screen` and `map` for the screen and the map, `overlay-layer` for the overlay image, `crosshair` and `sun-line`, `position-dot` and `position-accuracy` for the position dot and its accuracy circle, `settings-button` and `location-button`, and `coordinates-label`, `coordinates-search-icon` and `coordinates-text` for the search pill, its search icon and its coordinates text.

#### Scenario: The map, its graphics, the buttons and the search pill carry their ids
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the device reports the position 46.6863° N, 7.8804° E with an accuracy of 200 m
- THEN `#map-screen` is shown
- AND `#map` is shown
- AND `#crosshair` is shown
- AND `#sun-line` is shown
- AND `#position-dot` is shown
- AND `#position-accuracy` is shown
- AND `#settings-button` is shown
- AND `#location-button` is shown
- AND `#coordinates-label` is shown
- AND `#coordinates-search-icon` is shown
- AND `#coordinates-text` shows `46.6863° N, 7.8632° E` with each number ±0.0001

#### Scenario: The overlay image carries its id
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#overlay-layer` is not shown
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#overlay-layer` is shown

### Requirement: UI-49 Test ids – toggle, cards and notices of the map screen
The map screen MUST carry these test ids: `offline-notice`, `debug-box`, `overlay-toggle`, `overlay-option-off` and `overlay-option-sun-shade` for the segments `Off` and `Sun & shade`, `overlay-status-card`, `overlay-notice` and `overlay-legend`, `legend-shade`, `legend-unknown`, `legend-shade-swatch` and `legend-unknown-swatch`, `first-run-hint` and `first-run-hint-got-it`, `attribution` and `attribution-button`, and `location-notice` for the location notice.

#### Scenario: The overlay toggle, the status card and its legend carry their ids
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN `#overlay-toggle` is shown
- AND `#overlay-option-off` shows `Off`
- AND `#overlay-option-sun-shade` shows `Sun & shade`
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#overlay-status-card` is shown
- AND `#overlay-notice` shows `Zoom in to see sun and shade`
- AND `#overlay-legend` is shown
- AND `#legend-shade` shows `Shade`
- AND `#legend-unknown` shows `Unknown`
- AND `#legend-shade-swatch` is shown
- AND `#legend-unknown-swatch` is shown

#### Scenario: The cards and the offline notice carry their ids
@android @ios @web
- GIVEN the device is offline
- AND the app is launched
- THEN `#first-run-hint` is shown
- AND `#first-run-hint-got-it` shows `Got it`
- AND `#offline-notice` is shown
- WHEN the user taps `#first-run-hint-got-it`
- THEN `#attribution-button` is shown
- WHEN the user taps `#attribution-button`
- THEN `#attribution` is shown

#### Scenario: The debug box carries its id
@android @ios @web
- GIVEN the stored settings are:
  | setting        | value     |
  | Timings        | on        |
  | First-run hint | dismissed |
- AND the app is launched
- THEN `#debug-box` is shown

#### Scenario: The location notice carries its id
@android @ios @web
- GIVEN the app's location access is refused for good
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN `#location-notice` is shown

### Requirement: UI-49 Test ids – dialogs of the map screen
The map screen's date dialog MUST carry the test ids `date-dialog`, `date-dialog-ok` and `date-dialog-cancel`, and its clock dialog `time-dialog`, `time-dialog-ok` and `time-dialog-cancel`.

#### Scenario: The date and clock dialogs carry their ids
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#date-button`
- THEN `#date-dialog` is shown
- AND `#date-dialog-ok` is shown
- AND `#date-dialog-cancel` is shown
- WHEN the user taps `#date-dialog-cancel`
- AND the user taps `#selected-time`
- THEN `#time-dialog` is shown
- AND `#time-dialog-ok` is shown
- AND `#time-dialog-cancel` is shown

### Requirement: UI-49 Test ids – information panel
The information panel MUST carry these test ids: `sun-panel`; `date-button`, `selected-time` and `now-button` for the date chip, the time chip and `Now`; `sun-state` and `sunshine-headline` for the state badge and the headline; `time-tape`, `time-tape-strip`, `time-tape-needle` and `tape-progress` for the time tape, its strip and needle, and the progress; and `details-toggle` and `details`.

#### Scenario: The panel's parts carry their ids
@android @ios @web
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched
- THEN `#sun-panel` is shown
- AND `#date-button` shows `Sunday 21 Dec`
- AND `#selected-time` shows `12:00`
- AND `#now-button` shows `Now`
- AND `#sun-state` is shown
- AND `#sunshine-headline` is shown
- AND `#time-tape` is shown
- AND `#time-tape-strip` is shown
- AND `#time-tape-needle` is shown
- AND `#tape-progress` shows `100 %`
- AND `#details-toggle` is shown
- AND `#details` is shown

### Requirement: UI-49 Test ids – detail cells
The detail cells of the information panel MUST carry the test ids `details-altitude`, `details-day-length`, `details-azimuth`, `details-elevation`, `details-sunrise`, `details-sunset`, `details-civil-dawn`, `details-civil-dusk`, `details-whole-day` and `details-time-zone`.

#### Scenario: The detail cells carry their ids
@android @ios @web
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`
- AND `#details-day-length` is shown
- AND `#details-azimuth` is shown
- AND `#details-elevation` is shown
- AND `#details-sunrise` shows `Sunrise 08:10` with each time ±2 min
- AND `#details-sunset` shows `Sunset 16:43` with each time ±2 min
- AND `#details-civil-dawn` shows `Civil dawn 07:35` with each time ±2 min
- AND `#details-civil-dusk` shows `Civil dusk 17:19` with each time ±2 min
- AND `#details-time-zone` shows `Time zone Europe/Zurich`
- AND `#details-whole-day` is not shown

#### Scenario: The whole-day cell carries its id
@android @ios @web
- GIVEN the device's time zone is `Europe/Oslo`
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Longyearbyen at map zoom 12
- THEN `#details-whole-day` shows `Sun below the horizon all day`

### Requirement: UI-49 Test ids – Settings page frame, headings and debug switches
The Settings page MUST carry these test ids: `settings-page`, `settings-back` and `settings-title` for the page, its back arrow and its title; the section headings `settings-section-display`, `settings-section-map`, `settings-section-calculation`, `settings-section-storage`, `settings-section-debug` and `settings-section-about`; and the debug switches `debug-switch-timings`, `debug-switch-tiles`, `debug-switch-day-state` and `debug-switch-agreement`.

#### Scenario: The Settings page's frame, headings and debug switches carry their ids
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-page` is shown
- AND `#settings-back` is shown
- AND `#settings-title` shows `Settings`
- AND `#settings-section-display` shows `Display`
- AND `#settings-section-map` shows `Map`
- AND `#settings-section-calculation` shows `Calculation`
- AND `#settings-section-storage` shows `Storage`
- AND `#settings-section-debug` shows `Debug`
- AND `#settings-section-about` shows `About`
- AND `#debug-switch-timings` is off
- AND `#debug-switch-tiles` is off
- AND `#debug-switch-day-state` is off
- AND `#debug-switch-agreement` is off

### Requirement: UI-49 Test ids – Settings page entries
The Settings page MUST carry these test ids: `setting-coordinates`, `setting-keep-screen-on`, `setting-start-at` and its location note `setting-start-at-note`, the `Overlay opacity` slider `setting-overlay-opacity` and its value `setting-overlay-opacity-value`, `setting-shade-resolution`, the `Custom resolution` link `setting-custom-resolution`, `setting-reuse-searches` and its note `setting-reuse-searches-note`, and `clear-saved-button` with its result or failure `clear-saved-message`.

#### Scenario: The Settings page's entries carry their ids
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#setting-coordinates` is shown
- AND `#setting-keep-screen-on` is off
- AND `#setting-start-at` is shown
- AND `#setting-overlay-opacity` is shown
- AND `#setting-overlay-opacity-value` shows `60 %`
- AND `#setting-shade-resolution` is shown
- AND `#setting-custom-resolution` is not shown
- AND `#setting-reuse-searches` is shown
- AND `#setting-reuse-searches-note` shows `A search repeated within this time is answered without a request.`
- AND `#clear-saved-button` shows `Clear saved places`

#### Scenario: The Settings page's conditional entries and lines carry their ids
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user chooses `My location` for `Start at`
- AND the user refuses for good in the location permission dialog
- THEN `#setting-start-at-note` shows `Location access is off: the map opens at the last view.`
- WHEN the user chooses `Custom` for `Shade resolution`
- THEN `#setting-custom-resolution` is shown
- WHEN the user taps `#clear-saved-button`
- THEN `#clear-saved-message` shows `Saved places cleared`

### Requirement: UI-49 Test ids – About lines
The About lines MUST carry the test ids `about-version`, `about-licence`, `about-map-attribution`, `about-elevation-attribution`, `about-search-attribution`, `about-icons` and `about-font`.

#### Scenario: The About lines carry their ids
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

### Requirement: UI-49 Test ids – choice dialog
The choice dialog MUST carry the test ids `choice-dialog` and `choice-dialog-cancel`, and each of its options `choice-option-` followed by the option's text in kebab case, e.g. `choice-option-degrees-minutes-seconds`, `choice-option-512-mib` or `choice-option-30-days`.

#### Scenario: The options of the coordinates dialog carry their texts in kebab case
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-coordinates`
- THEN `#choice-dialog` is shown
- AND `#choice-option-decimal` shows `Decimal`
- AND `#choice-option-degrees-minutes-seconds` shows `Degrees, minutes, seconds`
- AND `#choice-option-swiss-grid-lv95` shows `Swiss grid LV95`
- AND `#choice-dialog-cancel` is shown

#### Scenario: The options of the reuse dialog carry their texts in kebab case
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-reuse-searches`
- THEN `#choice-option-1-hour` is shown
- AND `#choice-option-1-day` is shown
- AND `#choice-option-7-days` is shown
- AND `#choice-option-30-days` is selected
- AND `#choice-option-365-days` is shown

### Requirement: UI-49 Test ids – Custom resolution page
The Custom resolution page MUST carry the test ids `custom-resolution-page`, `custom-resolution-back` and `custom-resolution-title`, the sliders `custom-sun-shade-cell` and `custom-sun-shade-step`, and their values `custom-sun-shade-cell-value` and `custom-sun-shade-step-value`.

#### Scenario: The Custom resolution page carries its ids
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user chooses `Custom` for `Shade resolution`
- AND the user taps `#setting-custom-resolution`
- THEN `#custom-resolution-page` is shown
- AND `#custom-resolution-back` is shown
- AND `#custom-resolution-title` shows `Custom resolution`
- AND `#custom-sun-shade-cell` is shown
- AND `#custom-sun-shade-cell-value` shows `2 pt`
- AND `#custom-sun-shade-step` is shown
- AND `#custom-sun-shade-step-value` shows `5 min`

### Requirement: UI-49 Test ids – Search page
The Search page MUST carry the test ids `search-page` and `search-back`, the field `search-field` and its clear button `search-clear`, the notice `search-notice` and `No places found` as `search-none-found`, the result list `search-results`, each result entry `search-result-<n>` with its parts `search-result-<n>-title`, `search-result-<n>-line` and `search-result-<n>-distance`, and the attribution line `search-attribution`.

#### Scenario: The Search page and its results carry their ids
@android @ios @web
- GIVEN every search is answered with these places:
  | osm       | lat        | lon       | key     | value | name  | city        | state      | countrycode |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger | Grindelwald | Bern/Berne | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN `#search-page` is shown
- AND `#search-back` is shown
- AND `#search-field` is shown
- AND `#search-clear` is shown
- AND `#search-results` is shown
- AND `#search-result-1` is shown
- AND `#search-result-1-title` shows `Eiger`
- AND `#search-result-1-line` shows `peak · Grindelwald, Bern/Berne, CH`
- AND `#search-result-1-distance` shows `16 km`
- AND `#search-attribution` shows `Search: Photon by komoot, © OpenStreetMap contributors`

#### Scenario: The Search page's notice and empty result carry their ids
@android @ios @web
- GIVEN every search is not answered
- AND the app is launched
- WHEN the user searches for `eiger`
- THEN `#search-notice` shows `Searching…`
- WHEN the held requests to `photon.komoot.io` are answered
- THEN `#search-none-found` shows `No places found`

### Requirement: UI-49 Test ids – elements of the website
Web: the slowed notice MUST carry the test id `slowed-notice`, the date dialog's date field `date-dialog-field` and the clock dialog's time field `time-dialog-field`.

#### Scenario: The website's dialog fields carry their ids
@web
- GIVEN the app is launched
- WHEN the user taps `#date-button`
- THEN `#date-dialog-field` is shown
- WHEN the user taps `#date-dialog-cancel`
- AND the user taps `#selected-time`
- THEN `#time-dialog-field` is shown

#### Scenario: The website's slowed notice carries its id
@web
- GIVEN the window is 1600 × 1200 pt
- AND the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user drags the map from 790 pt right of the crosshair to 790 pt left of the crosshair
- AND the user drags the map from 790 pt right of the crosshair to 790 pt left of the crosshair
- AND the user drags the map from 790 pt right of the crosshair to 790 pt left of the crosshair
- AND the user drags the map from 790 pt right of the crosshair to 790 pt left of the crosshair
- AND the user drags the map from 790 pt right of the crosshair to 790 pt left of the crosshair
- AND the user drags the map from 790 pt right of the crosshair to 790 pt left of the crosshair
- AND the clock reaches 9 s
- THEN `#slowed-notice` shows `Loading slowed to spare the free map servers.`

### Requirement: UI-49 Test ids – elements of the apps (apps only)
In the apps, the `Offline maps` entry MUST carry the test id `settings-offline-maps`, `Browsed tiles limit` and its note `setting-browsed-limit` and `setting-browsed-limit-note`, `Clear browsed tiles` and its result or reason `clear-browsed-button` and `clear-browsed-message`, and the location notice's action `location-notice-action`.

#### Scenario: The apps' Settings entries carry their ids
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- THEN `#settings-offline-maps` is shown
- AND `#setting-browsed-limit` is shown
- AND `#setting-browsed-limit-note` shows `Lowering the limit removes the least recently used browsed tiles now.`
- AND `#clear-browsed-button` shows `Clear browsed tiles`
- WHEN the user taps `#clear-browsed-button`
- THEN `#clear-browsed-message` shows `Browsed tiles cleared`
- WHEN the user taps `#setting-browsed-limit`
- THEN `#choice-option-512-mib` is selected

#### Scenario: The location notice's action carries its id
@android @ios
- GIVEN the app's location access is refused for good
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN `#location-notice-action` shows `Settings`

### Requirement: UI-49 Test ids – Offline page (apps only)
In the apps, the Offline page MUST carry the test ids `offline-page`, `offline-back` and `offline-title` for the page, its back arrow and its title, `download-button` and the line below it `download-info`, `regions-heading` and `no-regions` for `Regions` and `No offline regions yet`, and `storage-map`, `storage-elevation` and `storage-limit-note` for the storage lines and the limit sentence.

#### Scenario: The Offline page without regions carries its ids
@android @ios
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#offline-page` is shown
- AND `#offline-back` is shown
- AND `#offline-title` shows `Offline maps`
- AND `#download-button` shows `Download visible area`
- AND `#download-info` shows `Zoom in to map zoom 11 or more to download an area`
- AND `#regions-heading` shows `Regions`
- AND `#no-regions` shows `No offline regions yet`
- AND `#storage-map` is shown
- AND `#storage-elevation` is shown
- AND `#storage-limit-note` is shown

### Requirement: UI-49 Test ids – region entries and delete confirmation (apps only)
In the apps, each region entry MUST carry `region-<n>` with its parts `region-<n>-name`, `region-<n>-status` and `region-<n>-delete`, and the delete confirmation `delete-dialog`, `delete-dialog-text`, `delete-dialog-confirm` and `delete-dialog-cancel`.

#### Scenario: A region entry and the delete confirmation carry their ids on Android
@android
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- THEN `#region-1` is shown
- AND `#region-1-name` shows `46.6863° N, 7.8632° E` with each number ±0.0001
- AND `#region-1-status` is shown
- WHEN the user taps `#region-1-delete`
- THEN `#delete-dialog` is shown
- AND `#delete-dialog-text` shows `Delete the offline region 46.6863° N, 7.8632° E?` with each number ±0.0001
- AND `#delete-dialog-confirm` is shown
- AND `#delete-dialog-cancel` is shown

#### Scenario: A region entry and the delete confirmation carry their ids on iOS
@ios
- GIVEN the device has 4096 MiB of free storage
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN `#region-1` is shown
- AND `#region-1-name` shows `46.6863° N, 7.8632° E` with each number ±0.0001
- AND `#region-1-status` is shown
- WHEN the user taps `#region-1-delete`
- THEN `#delete-dialog` is shown
- AND `#delete-dialog-text` shows `Delete the offline region 46.6863° N, 7.8632° E?` with each number ±0.0001
- AND `#delete-dialog-confirm` is shown
- AND `#delete-dialog-cancel` is shown

### Requirement: UI-54 Drawn states readable by tests
For UI tests only, each implementation MUST expose these drawn states under the elements' test ids, in a form its UI test tooling can read, without showing them to the user: for the time tape's strip, the state of each step of the selected day (`sun`, `shade`, `night`, `unknown` or `not computed`) with the step's time; for the sun line, its style (`solid`, `dashed` or `dotted`), its azimuth in degrees and its length in pt.

#### Scenario: The strip exposes each step's state with its time
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-INT`
- AND the app is launched showing Interlaken at map zoom 12
- THEN the strip has 288 steps of 5 min
- AND the strip step at 02:00 is night
- AND the strip step at 12:00 is sun
- AND the strip step at 15:00 is shade
- AND the first strip step that is not night is between 08:05 and 08:15
- AND the last strip step that is not night is between 16:35 and 16:45

#### Scenario: The strip exposes steps not computed yet
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- THEN the strip step at 02:00 is night
- AND the strip step at 12:00 is not computed
- AND no strip step is sun

#### Scenario: The strip exposes unknown steps
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 12
- THEN the strip step at 02:00 is night
- AND the strip step at 12:00 is unknown
- AND no strip step is not computed

#### Scenario: The sun line exposes the dashed style, its azimuth and its length at night
@android @ios @web
- GIVEN the window is 402 × 874 pt
- AND the current time is 2025-12-21 02:00
- AND the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- WHEN 5 s pass
- THEN the sun line is dashed
- AND the sun line points to the azimuth 46.9°
- AND the sun line is 120.6 pt long (±20.1 pt)

#### Scenario: The sun line exposes the dotted style while the state is not computed
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- THEN the sun line is dotted
- AND the sun line points to the azimuth 173.5°

#### Scenario: The sun line exposes the solid style in sun
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-INT`
- AND the app is launched showing Interlaken at map zoom 12
- THEN the sun line is solid
- AND the sun line points to the azimuth 173.5°

### Requirement: UI-54 Drawn states readable by tests – badge, position dot and icons
Each implementation MUST also expose, for UI tests only and without showing them to the user: the state that the badge's text shows (`sun`, `shade`, `night`, `unknown` or `not computed` for `Sun`, `Shade`, `Night`, `Unknown` or `…`); whether the position dot's position is fresh or old; the symbol shown by each element of UI-37's table, such as `my_location`; and the location button's icon: `pulsing` while waiting, `dimmed` while waiting under the reduce-motion setting (UI-52), else `steady`.

#### Scenario: The location button exposes its symbol and its icon, and the dot its freshness
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#location-button` shows the symbol `location_searching`
- AND the location button's icon is steady
- WHEN the user taps `#location-button`
- THEN `#location-button` shows the symbol `location_searching`
- AND the location button's icon is pulsing
- WHEN the device reports the position 46.6863° N, 7.8804° E
- THEN `#location-button` shows the symbol `my_location`
- AND the location button's icon is steady
- AND the position dot is fresh at 46.6863° N, 7.8804° E
- WHEN 61 s pass
- THEN the position dot is old at 46.6863° N, 7.8804° E
- AND `#location-button` shows the symbol `location_searching`

#### Scenario: Under the reduce-motion setting the waiting icon is exposed as dimmed
@android @ios @web
- GIVEN the device's reduce-motion setting is on
- AND the app's location access is precise
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN the location button's icon is dimmed
- AND `#location-button` shows the symbol `location_searching`

#### Scenario: The Settings and attribution buttons expose their symbols
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN `#settings-button` shows the symbol `settings`
- WHEN 5 s pass
- THEN `#attribution-button` shows the symbol `info`

#### Scenario: The badge's state is shown only as its text
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Night`

#### Scenario: The badge exposes the state that its text shows
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `…`
- AND the state badge is not computed
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#sun-state` shows `Sun`
- AND the state badge is sun
- WHEN the user selects the time 02:00
- THEN `#sun-state` shows `Night`
- AND the state badge is night
