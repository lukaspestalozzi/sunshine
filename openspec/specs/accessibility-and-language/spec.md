# accessibility-and-language Specification

## Purpose

Accessibility and language of the Sunshine app on every platform: touch targets, descriptions and announcements for screen readers, the platform's text size, English texts with locale-independent formats and no mirroring, and the contrast of texts (spec section 4.6: UI-45 to UI-48 and UI-53).

## Requirements

### Requirement: UI-45 Touch targets
Every element that reacts to a tap MUST be at least 48 × 48 pt to touch, and at least 48 pt tall when it spans the full width: among them buttons, toggle segments, the search pill, the date and time chips, `Now`, the details toggle, the time tape, the attribution button, `Got it`, the notices' actions, page entries, dialog rows, About lines, search results and the clear and delete buttons. The touch target may extend beyond the element's visible bounds.

#### Scenario: The map screen's controls are at least 48 × 48 pt to touch
@android @ios @web
- GIVEN the app is launched
- THEN `#settings-button` is at least 48 × 48 pt to touch
- AND `#location-button` is at least 48 × 48 pt to touch
- AND `#coordinates-label` is at least 48 × 48 pt to touch
- AND `#overlay-option-off` is at least 48 × 48 pt to touch
- AND `#overlay-option-sun-shade` is at least 48 × 48 pt to touch
- AND `#date-button` is at least 48 × 48 pt to touch
- AND `#selected-time` is at least 48 × 48 pt to touch
- AND `#now-button` is at least 48 × 48 pt to touch
- AND `#details-toggle` is at least 48 × 48 pt to touch
- AND `#time-tape` is at least 48 × 48 pt to touch
- AND `#first-run-hint-got-it` is at least 48 × 48 pt to touch

#### Scenario: The attribution button is at least 48 × 48 pt to touch
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN 5 s pass
- THEN `#attribution-button` is at least 48 × 48 pt to touch

#### Scenario: The Settings page's entries, buttons and About lines are at least 48 × 48 pt to touch
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-back` is at least 48 × 48 pt to touch
- AND `#setting-coordinates` is at least 48 × 48 pt to touch
- AND `#setting-keep-screen-on` is at least 48 × 48 pt to touch
- AND `#setting-start-at` is at least 48 × 48 pt to touch
- AND `#setting-overlay-opacity` is at least 48 × 48 pt to touch
- AND `#setting-shade-resolution` is at least 48 × 48 pt to touch
- AND `#setting-reuse-searches` is at least 48 × 48 pt to touch
- AND `#clear-saved-button` is at least 48 × 48 pt to touch
- AND `#debug-switch-timings` is at least 48 × 48 pt to touch
- AND `#about-licence` is at least 48 × 48 pt to touch
- AND `#about-map-attribution` is at least 48 × 48 pt to touch

#### Scenario: The rows and the button of a choice dialog are at least 48 × 48 pt to touch
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-coordinates`
- THEN `#choice-option-decimal` is at least 48 × 48 pt to touch
- AND `#choice-option-degrees-minutes-seconds` is at least 48 × 48 pt to touch
- AND `#choice-option-swiss-grid-lv95` is at least 48 × 48 pt to touch
- AND `#choice-dialog-cancel` is at least 48 × 48 pt to touch

#### Scenario: The Search page's controls and results are at least 48 × 48 pt to touch
@android @ios @web
- GIVEN every search is answered with these places:
  | osm       | lat        | lon       | key     | value | name  | city        | state      | countrycode |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger | Grindelwald | Bern/Berne | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN `#search-back` is at least 48 × 48 pt to touch
- AND `#search-field` is at least 48 × 48 pt to touch
- AND `#search-clear` is at least 48 × 48 pt to touch
- AND `#search-result-1` is at least 48 × 48 pt to touch

### Requirement: UI-45 Touch targets – links in lines of text
Links inside a line of text (the attribution lines of the attribution card and the first-run hint, and the Search page's attribution line) MUST be at least 24 × 24 pt to touch, and their touch targets MUST NOT overlap each other.

#### Scenario: The attribution card's links are at least 24 × 24 pt to touch
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN `#attribution` is shown
- AND `OpenStreetMap` is at least 24 × 24 pt to touch
- AND `OpenTopoMap` is at least 24 × 24 pt to touch
- AND `CC-BY-SA` is at least 24 × 24 pt to touch
- AND `Mapterhorn` is at least 24 × 24 pt to touch

#### Scenario: The first-run hint's links are at least 24 × 24 pt to touch
@android @ios @web
- GIVEN the app is launched
- THEN `#first-run-hint` is shown
- AND `OpenStreetMap` is at least 24 × 24 pt to touch
- AND `OpenTopoMap` is at least 24 × 24 pt to touch
- AND `CC-BY-SA` is at least 24 × 24 pt to touch
- AND `Mapterhorn` is at least 24 × 24 pt to touch

#### Scenario: The Search page's attribution links are at least 24 × 24 pt to touch
@android @ios @web
- GIVEN every search is answered with these places:
  | osm       | lat        | lon       | key     | value | name  | city        | state      | countrycode |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger | Grindelwald | Bern/Berne | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN `#search-attribution` shows `Search: Photon by komoot, © OpenStreetMap contributors`
- AND `Photon` is at least 24 × 24 pt to touch
- AND `OpenStreetMap` is at least 24 × 24 pt to touch

#### Scenario: The attribution card's links have touch targets that do not overlap
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN `#attribution` is shown
- AND the touch targets of `OpenStreetMap`, `OpenTopoMap`, `CC-BY-SA` and `Mapterhorn` do not overlap

#### Scenario: The first-run hint's links have touch targets that do not overlap
@android @ios @web
- GIVEN the app is launched
- THEN `#first-run-hint` is shown
- AND the touch targets of `OpenStreetMap`, `OpenTopoMap`, `CC-BY-SA` and `Mapterhorn` do not overlap

#### Scenario: The Search page's attribution links have touch targets that do not overlap
@android @ios @web
- GIVEN every search is answered with these places:
  | osm       | lat        | lon       | key     | value | name  | city        | state      | countrycode |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger | Grindelwald | Bern/Berne | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN `#search-attribution` is shown
- AND the touch targets of `Photon` and `OpenStreetMap` do not overlap

### Requirement: UI-45 Touch targets – Offline page and notice actions (apps only)
In the apps, the elements that react to a tap on the Offline page (`Download visible area`, its back arrow and the region entries' delete buttons), the `Offline maps` entry, `Clear browsed tiles`, `Browsed tiles limit` and the actions of the location notices MUST be at least 48 × 48 pt to touch.

#### Scenario: The apps' own entries, buttons and notice actions are at least 48 × 48 pt to touch
@android @ios
- GIVEN the app's location access is refused for good
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN `#location-notice-action` is at least 48 × 48 pt to touch
- WHEN the user taps `#settings-button`
- THEN `#settings-offline-maps` is at least 48 × 48 pt to touch
- AND `#setting-browsed-limit` is at least 48 × 48 pt to touch
- AND `#clear-browsed-button` is at least 48 × 48 pt to touch
- WHEN the user taps `#settings-offline-maps`
- THEN `#offline-back` is at least 48 × 48 pt to touch
- AND `#download-button` is at least 48 × 48 pt to touch

#### Scenario: A region's delete button is at least 48 × 48 pt to touch on Android
@android
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- THEN `#region-1-delete` is at least 48 × 48 pt to touch

#### Scenario: A region's delete button is at least 48 × 48 pt to touch on iOS
@ios
- GIVEN the device has 4096 MiB of free storage
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN `#region-1-delete` is at least 48 × 48 pt to touch

### Requirement: UI-46 Descriptions for screen readers
Elements without visible text MUST carry these exact descriptions, and elements with visible text MUST be read by that text: the Settings button `Settings` (SET-1); the location button, in every state, `My location`; the attribution button `Map attribution` (ABOUT-1); the search icon of the search pill, read together with the coordinates, `Search places`; the details toggle `Show details` or `Hide details` (SUN-7); the back arrows `Back` (UI-26, UI-31); the search field's clear button `Clear`.

#### Scenario: The map screen's elements without visible text carry their descriptions
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN the accessible name of `#settings-button` is `Settings`
- AND the accessible name of `#location-button` is `My location`
- AND the accessible name of `#coordinates-search-icon` is `Search places`
- AND the accessible name of `#details-toggle` is `Show details`
- WHEN 5 s pass
- THEN the accessible name of `#attribution-button` is `Map attribution`
- WHEN the user taps `#details-toggle`
- THEN the accessible name of `#details-toggle` is `Hide details`

#### Scenario: The location button is described as My location in every state
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN the location button is waiting
- AND the accessible name of `#location-button` is `My location`
- WHEN the device reports the position 46.8182° N, 8.2275° E
- THEN the location button is ready
- AND the accessible name of `#location-button` is `My location`

#### Scenario: Back arrows and the clear button carry their descriptions
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN the accessible name of `#settings-back` is `Back`
- WHEN the user chooses `Custom` for `Shade resolution`
- AND the user taps `#setting-custom-resolution`
- THEN the accessible name of `#custom-resolution-back` is `Back`
- WHEN the user goes back
- AND the user goes back
- AND the user taps `#coordinates-label`
- AND the user types `bern`
- THEN the accessible name of `#search-back` is `Back`
- AND the accessible name of `#search-clear` is `Clear`

#### Scenario: Elements with visible text are read by that text
@android @ios @web
- GIVEN the app is launched
- THEN the accessible name of `#now-button` is `Now`
- AND the accessible name of `#first-run-hint-got-it` is `Got it`
- AND the accessible name of `#overlay-option-sun-shade` is `Sun & shade`
- AND the accessible name of `#date-button` is `Sunday 21 Dec`
- AND the accessible name of `#selected-time` is `12:00`

### Requirement: UI-46 Descriptions for screen readers – time tape and sliders
The time tape MUST be described as `Timeline`, an adjustable control whose value is the selected time and whose adjustments are `Earlier` and `Later` (TIME-12). Sliders (SET-9, UI-29) MUST be described by the label of their entry, such as `Overlay opacity`, with the value that their entry shows, such as `60 %`.

#### Scenario: The time tape is the adjustable control Timeline
@android @ios @web
- GIVEN the app is launched
- THEN the accessible name of `#time-tape` is `Timeline`
- AND the accessible value of `#time-tape` is `12:00`
- AND `#time-tape` offers the accessibility actions `Earlier` and `Later`
- WHEN the user performs the accessibility action `Later` on `#time-tape`
- THEN the accessible value of `#time-tape` is `12:05`
- AND `#selected-time` shows `12:05`
- WHEN the user performs the accessibility action `Earlier` on `#time-tape`
- THEN the accessible value of `#time-tape` is `12:00`

#### Scenario: The opacity slider is read by its label and its value
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN the accessible name of `#setting-overlay-opacity` is `Overlay opacity`
- AND the accessible value of `#setting-overlay-opacity` is `60 %`
- WHEN the user moves the slider `#setting-overlay-opacity` to `30 %`
- THEN the accessible value of `#setting-overlay-opacity` is `30 %`
- AND `#setting-overlay-opacity-value` shows `30 %`

#### Scenario: The sliders of the Custom resolution page are read by their labels and values
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user chooses `Custom` for `Shade resolution`
- AND the user taps `#setting-custom-resolution`
- THEN the accessible name of `#custom-sun-shade-cell` is `Sun & shade cell`
- AND the accessible value of `#custom-sun-shade-cell` is `2 pt`
- AND the accessible name of `#custom-sun-shade-step` is `Sun & shade step`
- AND the accessible value of `#custom-sun-shade-step` is `5 min`

### Requirement: UI-46 Descriptions for screen readers – roles and states
The overlay toggle MUST be announced as one group from which a single option is chosen; each segment is read by its label, and the selected segment is marked as selected. Switches and the options of a choice dialog MUST announce their state. The date chip, the time chip and the details toggle MUST be announced as buttons.

#### Scenario: The overlay toggle is one group of single choices
@android @ios @web
- GIVEN the app is launched
- THEN `#overlay-toggle` is announced as a group of single choices
- AND the accessible name of `#overlay-option-off` is `Off`
- AND `#overlay-option-off` is selected
- AND `#overlay-option-sun-shade` is not selected
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#overlay-option-sun-shade` is selected
- AND `#overlay-option-off` is not selected

#### Scenario: The chips and the details toggle are announced as buttons
@android @ios @web
- GIVEN the app is launched
- THEN `#date-button` is announced as a button
- AND `#selected-time` is announced as a button
- AND `#details-toggle` is announced as a button

#### Scenario: Switches and choice options announce their state
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#debug-switch-timings` is announced as a switch
- AND `#debug-switch-timings` is off
- WHEN the user turns `#debug-switch-timings` on
- THEN `#debug-switch-timings` is on
- WHEN the user taps `#setting-coordinates`
- THEN `#choice-option-decimal` is selected
- AND `#choice-option-swiss-grid-lv95` is not selected

### Requirement: UI-46 Descriptions for screen readers – details and map graphics
Screen readers MUST read the details (UI-18) row by row, left before right, each cell as its label, a space and its value, e.g. `Altitude 568 m`. The crosshair, the sun line, the overlay and the map's graphics MUST NOT be announced.

#### Scenario: The details are read row by row, each cell as label and value
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-INT`
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN the screen reader reads `#details-altitude`, `#details-day-length`, `#details-azimuth`, `#details-elevation`, `#details-sunrise`, `#details-sunset`, `#details-civil-dawn`, `#details-civil-dusk` and `#details-time-zone` in this order
- AND the accessible name of `#details-altitude` is `Altitude 568 m`
- AND the accessible name of `#details-time-zone` is `Time zone Europe/Zurich`

#### Scenario: The crosshair, the sun line, the overlay and the position dot are not announced
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the app's location access is precise
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the device reports the position 46.6863° N, 7.8804° E
- AND the user taps `#overlay-option-sun-shade`
- THEN `#overlay-layer` is shown
- AND `#crosshair` is not announced
- AND `#sun-line` is not announced
- AND `#overlay-layer` is not announced
- AND `#position-dot` is not announced

### Requirement: UI-46 Descriptions for screen readers – status messages
Status messages MUST be announced by screen readers when they appear or change, politely (after the current speech) and without moving the focus: the offline notice and the website's request-limit notice (MAP-12), the status card's notice (SHADE-10), the location notices (LOC-8), the Search page's notices and changes of its results count (SRCH-3), and the result of `Clear saved places` (SRCH-29). The strip's progress (TIME-17) and the state badge are not announced on change.

#### Scenario: The map screen's notices are announced politely
@android @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#overlay-notice` shows `Zoom in to see sun and shade`
- AND `#overlay-notice` is announced politely when it changes
- WHEN the device goes offline
- THEN `#offline-notice` is announced politely when it changes

#### Scenario: A location notice is announced politely
@android @web
- GIVEN the app's location access is refused for good
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN `#location-notice` is announced politely when it changes

#### Scenario: The Search page's notice and the result of clearing saved places are announced politely
@android @web
- GIVEN every search is not answered
- AND the app is launched
- WHEN the user searches for `eiger`
- THEN `#search-notice` shows `Searching…`
- AND `#search-notice` is announced politely when it changes
- WHEN the user taps `#search-back`
- AND the user taps `#settings-button`
- AND the user taps `#clear-saved-button`
- THEN `#clear-saved-message` shows `Saved places cleared`
- AND `#clear-saved-message` is announced politely when it changes

#### Scenario: Manual check: VoiceOver announces the status messages politely
@ios
- GIVEN the iOS app on a device with VoiceOver on, at the Alps overview, with location access refused for good
- WHEN the user selects `Sun & shade`, turns on airplane mode, taps the location button, searches for `eiger`, and on the Settings page taps `Clear saved places`
- THEN VoiceOver announces `Zoom in to see sun and shade`, the offline notice, `Location access is off for Sunshine.`, the Search page's notice and `Saved places cleared` each after the current speech, without moving the VoiceOver focus, and does not announce changes of the progress or the state badge

#### Scenario: The strip's progress and the state badge are not announced when they change
@android @web
- GIVEN every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `…`
- AND `#sun-state` is not announced when it changes
- AND `#tape-progress` is not announced when it changes
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#sun-state` shows `Sun`
- AND `#sun-state` is not announced when it changes
- AND `#tape-progress` is not announced when it changes

### Requirement: UI-46 Descriptions for screen readers – zoom actions of the map
The map MUST offer screen readers the actions `Zoom in` and `Zoom out` (one zoom level about the map's centre, within MAP-1's limits), so that zooming needs no multi-finger gesture (WCAG 2.5.1).

#### Scenario: Zoom in and Zoom out change the zoom by one level about the centre
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN `#map` offers the accessibility actions `Zoom in` and `Zoom out`
- WHEN the user performs the accessibility action `Zoom in` on `#map`
- THEN the map zoom is 13
- AND the map centre is Interlaken
- WHEN the user performs the accessibility action `Zoom out` on `#map`
- THEN the map zoom is 12
- AND the map centre is Interlaken

#### Scenario: Zoom in and Zoom out stop at the map's zoom limits
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 17
- WHEN the user performs the accessibility action `Zoom in` on `#map`
- THEN the map zoom is 17
- WHEN the user performs the accessibility action `Zoom out` on `#map`
- THEN the map zoom is 16

### Requirement: UI-46 Descriptions for screen readers – time tape and map of the website
Web: the time tape MUST be a slider whose value text is its state, the selected time (TIME-12), and whose `Earlier` and `Later` are the Left and Right arrow keys; the focusable map MUST offer `Zoom in` and `Zoom out` as its `+` and `-` keys, named in its `aria-keyshortcuts` (WEB-11).

#### Scenario: The website's time tape is a slider adjusted with the arrow keys
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched
- THEN `#time-tape` is announced as a slider
- AND the accessible value of `#time-tape` is `12:00`
- WHEN the user presses `ArrowRight` on `#time-tape`
- THEN the accessible value of `#time-tape` is `12:05`
- WHEN the user presses `ArrowLeft` on `#time-tape`
- THEN the accessible value of `#time-tape` is `12:00`

#### Scenario: The website's map names and handles its zoom keys
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#map` names the key shortcuts `+ -`
- WHEN the user presses `+` on `#map`
- THEN the map zoom is 13
- AND the map centre is Interlaken
- WHEN the user presses `-` on `#map`
- THEN the map zoom is 12

### Requirement: UI-46 Descriptions for screen readers – offline regions (apps only)
In the apps, the region delete button MUST carry the description `Delete region` (OFF-17), and `Added to the list below.` (OFF-12) and the results of `Clear browsed tiles` (OFF-24) MUST be announced by screen readers as polite status messages, without moving the focus.

#### Scenario: Starting a download is announced and the region's delete button is described on Android
@android
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- THEN `#download-info` shows `Added to the list below.`
- AND `#download-info` is announced politely when it changes
- AND the accessible name of `#region-1-delete` is `Delete region`

#### Scenario: The region's delete button is described on iOS
@ios
- GIVEN the device has 4096 MiB of free storage
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN `#download-info` shows `Added to the list below.`
- AND the accessible name of `#region-1-delete` is `Delete region`

#### Scenario: The result of clearing browsed tiles is announced politely on Android
@android
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#clear-browsed-button`
- THEN `#clear-browsed-message` shows `Browsed tiles cleared`
- AND `#clear-browsed-message` is announced politely when it changes

#### Scenario: Manual check: VoiceOver announces the Offline page's status messages politely
@ios
- GIVEN the iOS app on a device with VoiceOver on, the map at Interlaken at map zoom 12
- WHEN the user opens the Offline page and taps `Download visible area`, then goes back to the Settings page and, once the download is complete, taps `Clear browsed tiles`
- THEN VoiceOver announces `Added to the list below.` and `Browsed tiles cleared` each after the current speech, without moving the VoiceOver focus

### Requirement: UI-47 Text size
Texts MUST follow the platform's text size setting, up to the level in scope. Elements that hold text grow to fit it: the pill and the headline wrap (the coordinates after the comma), the toggle's labels wrap between words and the toggle grows, the chips and rows grow, the date/time row takes further lines (UI-18), and the details, entries and results wrap. No text MUST be cut off, except the debug box's lower lines (UI-21); content that does not fit scrolls (UI-14, UI-17).

#### Scenario: At 200 % text size the texts stay whole and the panel's content scrolls
@android @ios @web
- GIVEN the text size is 200 %
- AND the stored settings are:
  | setting        | value     |
  | Details        | expanded  |
  | First-run hint | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#coordinates-text` shows `46.6863° N, 7.8632° E` with each number ±0.0001
- AND `#overlay-option-sun-shade` shows `Sun & shade`
- AND `#date-button` shows `Sunday 21 Dec`
- AND the content of `#sun-panel` does scroll
- WHEN the user scrolls `#sun-panel` until `#details-time-zone` is in view
- THEN `#details-time-zone` is fully visible
- AND `#details-time-zone` shows `Time zone Europe/Zurich`

#### Scenario: At 200 % text size no text is cut off on the map screen and the pages
@android @web
- GIVEN the text size is 200 %
- AND every search is answered with these places:
  | osm       | lat        | lon       | key     | value | name  | city        | state      | countrycode |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger | Grindelwald | Bern/Berne | CH          |
- AND the stored settings are:
  | setting        | value     |
  | Details        | expanded  |
  | First-run hint | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- THEN no text on the screen is truncated or cut off
- WHEN the user taps `#settings-button`
- THEN no text on the screen is truncated or cut off
- WHEN the user goes back
- AND the user searches for `eiger`
- THEN `#search-result-1-line` shows `peak · Grindelwald, Bern/Berne, CH`
- AND no text on the screen is truncated or cut off

### Requirement: UI-47 Text size – level in scope and sizes that do not change
The level in scope is the one that the platform's section names (AND-13, IOS-12, WEB-19); beyond it the layout is best effort. Sizes in pt of non-text elements MUST NOT change with the text size: the buttons' 48 pt, the attribution button's circle, the crosshair, the sun line, the tape's strip and its 70 pt per hour. The fit statements of UI-18, UI-23 and UI-24 are required at the default text size.

#### Scenario: At 200 % text size the buttons stay 48 pt and the tape keeps 70 pt per hour
@android @ios @web
- GIVEN the text size is 200 %
- AND the first-run hint has been dismissed
- AND the app is launched
- THEN `#settings-button` is 48 × 48 pt
- AND `#location-button` is 48 × 48 pt
- WHEN the user drags the time tape 70 pt left
- THEN `#selected-time` shows `13:00`

### Requirement: UI-47 Text size – text spacing of the website
Web: no text MUST be cut off or overlap when the user's style sheet sets line height to 1.5 times the font size, spacing after paragraphs to 2 times, letter spacing to 0.12 times and word spacing to 0.16 times the font size (WCAG 1.4.12).

#### Scenario: At twice the browser's font size no text of the website is cut off
@web
- GIVEN the text size is 200 %
- AND the first-run hint has been dismissed
- AND the app is launched
- THEN no text on the screen is truncated or cut off
- WHEN the user taps `#settings-button`
- THEN no text on the screen is truncated or cut off

#### Scenario: With the text spacing of WCAG 1.4.12 no text of the website is cut off or overlaps
@web
- GIVEN the user's style sheet sets the text spacing of WCAG 1.4.12
- AND the first-run hint has been dismissed
- AND the app is launched
- THEN no text on the screen is truncated or cut off
- AND the floating elements are at least 0 pt apart and do not overlap
- WHEN the user taps `#settings-button`
- THEN no text on the screen is truncated or cut off

### Requirement: UI-48 Language and direction
Every text the app shows MUST be English and the same on every device, whatever the device's language. Numbers, dates, times and sizes MUST be formatted independently of the device's locale, as section 2.9 and the feature sections specify.

#### Scenario: Texts and formats stay English under German with a 12-hour clock
@android @ios @web
- GIVEN the device's language is `German (Germany)`
- AND the device's 12-hour clock is on
- AND the current time is 2025-12-21 15:30
- AND the terrain is a plain at 1500 m
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#date-button` shows `Sunday 21 Dec`
- AND `#selected-time` shows `15:30`
- AND `#now-button` shows `Now`
- AND `#coordinates-text` shows `46.6863° N, 7.8632° E` with each number ±0.0001
- AND `#details-altitude` shows `Altitude 1500 m`
- AND `#details-sunset` shows `Sunset 16:43` with each time ±2 min
- AND `#tape-progress` shows `100 %`

#### Scenario: The Settings page stays English under German
@android @ios @web
- GIVEN the device's language is `German (Germany)`
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-title` shows `Settings`
- AND `#setting-overlay-opacity-value` shows `60 %`
- WHEN the user taps `#setting-coordinates`
- THEN the choice dialog `Coordinates` lists the options `Decimal`, `Degrees, minutes, seconds` and `Swiss grid LV95`, with `Decimal` marked

### Requirement: UI-48 Language and direction – no mirroring and platform dialogs
The layout MUST NOT be mirrored for right-to-left languages. Dialogs supplied by the platform, such as permission dialogs and native date or clock dialogs, MAY use the device's language for their own texts (e.g. `Abbrechen`); UI tests MUST run on a device set to English.

#### Scenario: The layout is not mirrored and digits stay ASCII under Arabic
@android @ios @web
- GIVEN the device's language is `Arabic (Egypt)`
- AND the first-run hint has been dismissed
- AND the app is launched
- THEN `#settings-button` lies right of `#coordinates-label`
- AND `#overlay-option-off` lies left of `#overlay-option-sun-shade`
- AND `#now-button` lies right of `#selected-time`
- AND `#selected-time` shows `12:00`
- AND `#coordinates-text` shows `46.8182° N, 8.2275° E` with each number ±0.0001
- WHEN 5 s pass
- THEN `#attribution-button` lies left of `#location-button`

#### Scenario: A native date dialog in the device's language is cancelled by its test id
@android @ios @web
- GIVEN the device's language is `German (Germany)`
- AND the app is launched
- WHEN the user taps `#date-button`
- THEN the date dialog is open at 2025-12-21
- WHEN the user taps `#date-dialog-cancel`
- THEN no dialog is shown
- AND `#date-button` shows `Sunday 21 Dec`

### Requirement: UI-53 Contrast
Every text MUST have a contrast ratio of at least 7:1 against its background (WCAG 2 relative luminance), as the pairs of UI-33 give. The only exceptions are the texts of UI-53's table of exceptions and texts that the platform draws in its own controls and dialogs in colours the app cannot set (UI-38).

#### Scenario: The map screen's texts reach 7:1
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN the contrast of the foreground of `#sunshine-headline` against its background is at least 7:1
- AND the contrast of the foreground of `#coordinates-text` against its background is at least 7:1
- AND the contrast of the foreground of `#tape-progress` against its background is at least 7:1
- AND the contrast of the foreground of `#date-button` against its background is at least 7:1
- AND the contrast of the foreground of `#now-button` against its background is at least 7:1
- AND the contrast of the foreground of `#overlay-option-off` against its background is at least 7:1
- AND the contrast of the foreground of `#overlay-option-sun-shade` against its background is at least 7:1

#### Scenario: The Settings page's texts reach 7:1
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN the contrast of the foreground of `#settings-title` against its background is at least 7:1
- AND the contrast of the foreground of `#setting-reuse-searches-note` against its background is at least 7:1
- AND the contrast of the foreground of `#setting-overlay-opacity-value` against its background is at least 7:1
- AND the contrast of the foreground of `#about-version` against its background is at least 7:1

### Requirement: UI-53 Contrast – exceptions
These texts MUST reach at least the ratio of their pair instead of 7:1: `Delete` in the delete confirmation, Here on Paper 5.06:1; the search field's placeholder and disabled buttons' labels, Slate on Mist 6.43:1; and the state badge (not body text), Paper on Shade 6.10:1, Paper on Night 17.33:1, Ink on Sun 10.34:1 and Ink on Fog 13.15:1.

#### Scenario: The search field's placeholder reaches Slate on Mist
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#coordinates-label`
- THEN the contrast of the foreground of `#search-field` against its background is at least 6.4:1

#### Scenario: The Night badge reaches Paper on Night
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Night`
- AND the contrast of the foreground of `#sun-state` against its background is at least 7:1

#### Scenario: The Unknown badge reaches Ink on Fog
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Unknown`
- AND the contrast of the foreground of `#sun-state` against its background is at least 7:1

#### Scenario: The Sun and Shade badges reach their pairs' ratios
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-INT`
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Sun`
- AND the contrast of the foreground of `#sun-state` against its background is at least 7:1
- WHEN the user selects the time 15:00
- THEN `#sun-state` shows `Shade`
- AND the contrast of the foreground of `#sun-state` against its background is at least 6:1

#### Scenario: The Delete button of the delete confirmation reaches Here on Paper on Android
@android
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND the user taps `#region-1-delete`
- THEN `#delete-dialog-confirm` is shown
- AND the contrast of the foreground of `#delete-dialog-confirm` against its background is at least 5:1
