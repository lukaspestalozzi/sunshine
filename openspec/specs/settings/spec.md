# settings Specification

## Purpose

The Settings page, its entries, the stored settings and their defaults (spec/SPEC.md 3.11).

## Requirements

### Requirement: SET-1 Settings button
The map screen MUST show a Settings button with the `settings` gear icon and the accessible label `Settings`, placed as UI-14 and UI-17 specify. Tapping it MUST open the Settings page. Leaving the Settings page MUST return to the map as UI-2 and UI-3 specify.

#### Scenario: The Settings button opens the Settings page
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** "settings-button" shows the icon "settings"
- **AND** the accessible name of "settings-button" is "Settings"
- **WHEN** the user taps "settings-button"
- **THEN** "settings-page" is shown
- **AND** the text of "settings-title" is "Settings"

#### Scenario: The back arrow returns to the map as it was left
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12.5
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "settings-back"
- **THEN** "map-screen" is shown
- **AND** the map centre is 46.6863, 7.8632 within 0.0001°
- **AND** the map zoom is 12.5 within 0.01

#### Scenario: The platform's back returns to the map
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user goes back
- **THEN** "map-screen" is shown
- **AND** "settings-page" is not shown

### Requirement: SET-2 Settings page
The Settings page MUST show, in the apps, first the entry `Offline maps` (OFF-4), then the sections `Display`, `Map`, `Calculation`, `Storage`, `Debug` and `About`, in this order, each with its entries of the table under SET-5 in their order (web: no `Offline maps`, WEB-3). Every entry MUST show its current value. The page MUST keep its scroll position across a rotation and when shown again after the `Custom resolution` page or the Offline page.

#### Scenario: The apps' Settings page lists its sections in order
- **PLATFORMS** @android @ios
- **GIVEN** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** "settings-offline-maps" lies above "settings-section-display"
- **AND** "settings-section-display" lies above "setting-coordinates"
- **AND** "setting-coordinates" lies above "setting-keep-screen-on"
- **AND** "setting-keep-screen-on" lies above "settings-section-map"
- **AND** "settings-section-map" lies above "setting-start-at"
- **AND** "setting-start-at" lies above "setting-overlay-opacity"
- **AND** "setting-overlay-opacity" lies above "settings-section-calculation"
- **AND** "settings-section-calculation" lies above "setting-shade-resolution"
- **AND** "setting-shade-resolution" lies above "settings-section-storage"
- **AND** "settings-section-storage" lies above "setting-browsed-limit"
- **AND** "setting-browsed-limit" lies above "clear-browsed-button"
- **AND** "clear-browsed-button" lies above "setting-reuse-searches"
- **AND** "setting-reuse-searches" lies above "clear-saved-button"
- **AND** "clear-saved-button" lies above "settings-section-debug"
- **AND** "settings-section-debug" lies above "debug-switch-timings"
- **AND** "debug-switch-timings" lies above "debug-switch-tiles"
- **AND** "debug-switch-tiles" lies above "debug-switch-day-state"
- **AND** "debug-switch-day-state" lies above "debug-switch-agreement"
- **AND** "debug-switch-agreement" lies above "settings-section-about"
- **AND** the text of "settings-section-display" is "Display"
- **AND** the text of "settings-section-map" is "Map"
- **AND** the text of "settings-section-calculation" is "Calculation"
- **AND** the text of "settings-section-storage" is "Storage"
- **AND** the text of "settings-section-debug" is "Debug"
- **AND** the text of "settings-section-about" is "About"

#### Scenario: The website's Settings page begins with Display
- **PLATFORMS** @web
- **GIVEN** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** "settings-offline-maps" is not shown
- **AND** "settings-section-display" lies above "setting-coordinates"
- **AND** "setting-keep-screen-on" lies above "settings-section-map"
- **AND** "setting-overlay-opacity" lies above "settings-section-calculation"
- **AND** "setting-shade-resolution" lies above "settings-section-storage"
- **AND** "settings-section-storage" lies above "setting-reuse-searches"
- **AND** "setting-reuse-searches" lies above "clear-saved-button"
- **AND** "clear-saved-button" lies above "settings-section-debug"
- **AND** "debug-switch-agreement" lies above "settings-section-about"
- **AND** "setting-browsed-limit" is not shown
- **AND** "clear-browsed-button" is not shown

#### Scenario: Every entry shows its current value
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Coordinates" is "Swiss grid LV95"
- **AND** the stored setting "Keep screen on" is "on"
- **AND** the stored setting "Start at" is "Alps overview"
- **AND** the stored setting "Overlay opacity" is "40 %"
- **AND** the stored setting "Shade resolution" is "Detailed"
- **AND** the stored setting "Reuse searches for" is "7 days"
- **AND** the stored setting "Tiles" is "on"
- **AND** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** the text of "setting-coordinates" is "Coordinates Swiss grid LV95"
- **AND** "setting-keep-screen-on" is selected
- **AND** the text of "setting-start-at" is "Start at Alps overview"
- **AND** the text of "setting-overlay-opacity-value" is "40 %"
- **AND** the text of "setting-shade-resolution" is "Shade resolution Detailed"
- **AND** the text of "setting-reuse-searches" is "Reuse searches for 7 days"
- **AND** "debug-switch-tiles" is selected
- **AND** "debug-switch-timings" is not selected

#### Scenario: The apps' browsed tiles limit shows its value
- **PLATFORMS** @android @ios
- **GIVEN** the stored setting "Browsed tiles limit" is "256 MiB"
- **AND** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** the text of "setting-browsed-limit" is "Browsed tiles limit 256 MiB"

#### Scenario: The scroll position is kept across a rotation
- **PLATFORMS** @android @ios
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user scrolls "settings-page" by 150 pt
- **WHEN** the device is rotated to 850 × 400 pt with the insets top 0, bottom 0, left 0 and right 0
- **THEN** the scroll position of "settings-page" is 150 pt within 1 pt

#### Scenario: On the website the scroll position is kept across a resize
- **PLATFORMS** @web
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user scrolls "settings-page" by 150 pt
- **WHEN** the window is resized to 850 × 400 pt
- **THEN** the scroll position of "settings-page" is 150 pt within 1 pt

#### Scenario: The scroll position is kept after the Custom resolution page
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Shade resolution" is "Custom"
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user scrolls "settings-page" by 150 pt
- **WHEN** the user taps "setting-custom-resolution"
- **AND** the user goes back
- **THEN** the scroll position of "settings-page" is 150 pt within 1 pt

#### Scenario: The scroll position is kept after the Offline page
- **PLATFORMS** @android @ios
- **GIVEN** the window is 400 × 600 pt
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user scrolls "settings-page" by 20 pt
- **WHEN** the user taps "settings-offline-maps"
- **AND** the user goes back
- **THEN** the scroll position of "settings-page" is 20 pt within 1 pt

### Requirement: SET-3 Choice entries
`Coordinates`, `Start at`, `Shade resolution`, `Browsed tiles limit` and `Reuse searches for` MUST be choice entries showing the selected option's text. Tapping one MUST open the choice dialog listing every option in the order of SET-5's table, the selected one marked. Tapping a row MUST select that option, apply it at once and close the dialog; there is no OK button. `Cancel`, a tap outside the dialog and the platform's back MUST close it without a change.

#### Scenario: The Coordinates dialog lists its options with the selected one marked
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "setting-coordinates"
- **THEN** "choice-dialog" is shown
- **AND** the text of "choice-dialog" contains "Coordinates"
- **AND** "choice-option-decimal" lies above "choice-option-degrees-minutes-seconds"
- **AND** "choice-option-degrees-minutes-seconds" lies above "choice-option-swiss-grid-lv95"
- **AND** "choice-option-decimal" is selected
- **AND** "choice-option-swiss-grid-lv95" is not selected
- **AND** the text of "choice-dialog" does not contain "OK"

#### Scenario: Tapping a row selects, applies and closes
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "setting-coordinates"
- **WHEN** the user taps "choice-option-degrees-minutes-seconds"
- **THEN** "choice-dialog" is not shown
- **AND** the text of "setting-coordinates" is "Coordinates Degrees, minutes, seconds"
- **AND** the setting "Coordinates" is stored as "Degrees, minutes, seconds"
- **WHEN** the user goes back
- **THEN** the text of "coordinates-label" is "46°41′10.7″ N, 7°51′47.5″ E"

#### Scenario: Cancel closes the dialog without a change
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "setting-coordinates"
- **WHEN** the user taps "choice-dialog-cancel"
- **THEN** "choice-dialog" is not shown
- **AND** the text of "setting-coordinates" is "Coordinates Decimal"

#### Scenario: A tap outside closes the dialog without a change
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "setting-start-at"
- **WHEN** the user taps outside the dialog
- **THEN** "choice-dialog" is not shown
- **AND** the text of "setting-start-at" is "Start at Last view"
- **AND** "settings-page" is shown

#### Scenario: Back closes the dialog without a change
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "setting-reuse-searches"
- **WHEN** the user goes back
- **THEN** "choice-dialog" is not shown
- **AND** "settings-page" is shown
- **AND** the text of "setting-reuse-searches" is "Reuse searches for 30 days"

#### Scenario: The Start at dialog's options in order
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "setting-start-at"
- **THEN** the text of "choice-dialog" contains "Start at"
- **AND** "choice-option-last-view" lies above "choice-option-my-location"
- **AND** "choice-option-my-location" lies above "choice-option-alps-overview"
- **AND** "choice-option-last-view" is selected

#### Scenario: The Shade resolution dialog's options in order
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "setting-shade-resolution"
- **THEN** the text of "choice-dialog" contains "Shade resolution"
- **AND** "choice-option-fast" lies above "choice-option-normal"
- **AND** "choice-option-normal" lies above "choice-option-detailed"
- **AND** "choice-option-detailed" lies above "choice-option-custom"
- **AND** "choice-option-normal" is selected

#### Scenario: The Reuse searches for dialog's options in order
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "setting-reuse-searches"
- **THEN** the text of "choice-dialog" contains "Reuse searches for"
- **AND** "choice-option-1-hour" lies above "choice-option-1-day"
- **AND** "choice-option-1-day" lies above "choice-option-7-days"
- **AND** "choice-option-7-days" lies above "choice-option-30-days"
- **AND** "choice-option-30-days" lies above "choice-option-365-days"
- **AND** "choice-option-30-days" is selected

#### Scenario: The Browsed tiles limit dialog's options in order
- **PLATFORMS** @android @ios
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "setting-browsed-limit"
- **THEN** the text of "choice-dialog" contains "Browsed tiles limit"
- **AND** "choice-option-128-mib" lies above "choice-option-256-mib"
- **AND** "choice-option-256-mib" lies above "choice-option-512-mib"
- **AND** "choice-option-512-mib" lies above "choice-option-1024-mib"
- **AND** "choice-option-1024-mib" lies above "choice-option-2048-mib"
- **AND** "choice-option-512-mib" is selected

### Requirement: SET-4 Switch entries
`Keep screen on` and the four debug switches MUST be switch entries; a tap anywhere on the row MUST toggle the switch.

#### Scenario: A tap on the label toggles Keep screen on
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "setting-keep-screen-on" at -150 pt right of its centre
- **THEN** "setting-keep-screen-on" is selected
- **AND** the accessible role of "setting-keep-screen-on" is "switch"
- **WHEN** the user taps "setting-keep-screen-on"
- **THEN** "setting-keep-screen-on" is not selected

#### Scenario: A tap on the row toggles a debug switch
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "debug-switch-day-state" at -150 pt right of its centre
- **THEN** "debug-switch-day-state" is selected
- **AND** the setting "Day state" is stored as "on"

### Requirement: SET-5 Changes take effect at once
A change of any setting MUST take effect as soon as it is made (the opacity slider when the user lets go of it; `Custom resolution` when its page is left, SET-12), without restarting the app and without leaving the Settings page. The settings' allowed values and defaults SHALL be those of the table under SET-5.

#### Scenario: The defaults of a fresh install
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is freshly installed
- **AND** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** the text of "setting-coordinates" is "Coordinates Decimal"
- **AND** "setting-keep-screen-on" is not selected
- **AND** the text of "setting-start-at" is "Start at Last view"
- **AND** the text of "setting-overlay-opacity-value" is "60 %"
- **AND** the text of "setting-shade-resolution" is "Shade resolution Normal"
- **AND** "setting-custom-resolution" is not shown
- **AND** the text of "setting-reuse-searches" is "Reuse searches for 30 days"
- **AND** "debug-switch-timings" is not selected
- **AND** "debug-switch-tiles" is not selected
- **AND** "debug-switch-day-state" is not selected
- **AND** "debug-switch-agreement" is not selected

#### Scenario: The apps' default browsed tiles limit
- **PLATFORMS** @android @ios
- **GIVEN** the app is freshly installed
- **AND** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** the text of "setting-browsed-limit" is "Browsed tiles limit 512 MiB"

#### Scenario: A change shows on the Settings page at once
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "setting-shade-resolution"
- **WHEN** the user taps "choice-option-custom"
- **THEN** "setting-custom-resolution" is shown
- **AND** "settings-page" is shown
- **AND** the setting "Shade resolution" is stored as "Custom"

#### Scenario: Overlay opacity covers 20 % to 90 %
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user moves the slider "setting-overlay-opacity" to "20 %"
- **THEN** the text of "setting-overlay-opacity-value" is "20 %"
- **AND** the setting "Overlay opacity" is stored as "20 %"
- **WHEN** the user moves the slider "setting-overlay-opacity" to "90 %"
- **THEN** the text of "setting-overlay-opacity-value" is "90 %"
- **AND** the setting "Overlay opacity" is stored as "90 %"

### Requirement: SET-6 Coordinates
`Coordinates` MUST set the format (MAP-10) of the selected location's coordinates on the map and of every other position the app shows in that format, such as region names (OFF-17).

#### Scenario: Each format on the map
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "setting-coordinates"
- **AND** the user taps "choice-option-swiss-grid-lv95"
- **WHEN** the user goes back
- **THEN** the text of "coordinates-label" is "2'632'479, 1'170'652"
- **WHEN** the user taps "settings-button"
- **AND** the user taps "setting-coordinates"
- **AND** the user taps "choice-option-decimal"
- **AND** the user goes back
- **THEN** the text of "coordinates-label" is "46.6863° N, 7.8632° E"

#### Scenario: Region names follow the Coordinates setting
- **PLATFORMS** @android @ios
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **AND** the user taps "download-button"
- **AND** the text of "region-1-name" is "46.6863° N, 7.8632° E"
- **AND** the user goes back
- **AND** the user taps "setting-coordinates"
- **AND** the user taps "choice-option-swiss-grid-lv95"
- **WHEN** the user taps "settings-offline-maps"
- **THEN** the text of "region-1-name" is "2'632'479, 1'170'652"

### Requirement: SET-7 Keep screen on
While `Keep screen on` is on and the map screen is in front, the screen timeout MUST NOT turn the screen off; on every page, in the background and while the switch is off, it MUST apply. The user can always turn the screen off by hand. Web: the website MUST hold the screen wake lock while the map screen is visible and the switch is on, request it again when the page becomes visible again, and not show the entry where the browser cannot keep the screen on.

#### Scenario: The map screen keeps the screen on while the switch is on
- **PLATFORMS** @android @ios
- **GIVEN** the stored setting "Keep screen on" is "on"
- **WHEN** the app is launched
- **THEN** the app keeps the screen on

#### Scenario: Pages and the background let the screen turn off
- **PLATFORMS** @android @ios
- **GIVEN** the stored setting "Keep screen on" is "on"
- **AND** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** the app lets the screen turn off
- **WHEN** the user goes back
- **THEN** the app keeps the screen on
- **WHEN** the user taps "coordinates-label"
- **THEN** the app lets the screen turn off
- **WHEN** the user goes back
- **AND** the app goes to the background
- **THEN** the app lets the screen turn off
- **WHEN** the app returns to the foreground
- **THEN** the app keeps the screen on

#### Scenario: The switch off lets the screen turn off
- **PLATFORMS** @android @ios
- **GIVEN** the stored setting "Keep screen on" is "on"
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "setting-keep-screen-on"
- **WHEN** the user goes back
- **THEN** the app lets the screen turn off

#### Scenario: The switch off by default
- **PLATFORMS** @android @ios
- **WHEN** the app is launched
- **THEN** the app lets the screen turn off

#### Scenario: On the website no wake lock is held while the switch is off
- **PLATFORMS** @web
- **WHEN** the app is launched
- **THEN** the app lets the screen turn off

#### Scenario: On the website the wake lock is held on the map and requested again
- **PLATFORMS** @web
- **GIVEN** the stored setting "Keep screen on" is "on"
- **AND** the app is launched
- **AND** the app keeps the screen on
- **WHEN** the user taps "settings-button"
- **THEN** the app lets the screen turn off
- **WHEN** the user goes back
- **THEN** the app keeps the screen on
- **WHEN** the app goes to the background
- **THEN** the app lets the screen turn off
- **WHEN** the app returns to the foreground
- **THEN** the app keeps the screen on

#### Scenario: On the website without a wake lock the entry is not shown
- **PLATFORMS** @web
- **GIVEN** the browser offers no screen wake lock
- **AND** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** "setting-keep-screen-on" is not shown
- **AND** "setting-coordinates" is shown

#### Scenario: Manual check: the screen stays on, and the user can still turn it off, on a phone
- **PLATFORMS** @android @ios
- **GIVEN** the reference device with a screen timeout of 30 s (Android: Display, Screen timeout; iOS: Display & Brightness, Auto-Lock), Sunshine with `Keep screen on` switched on
- **WHEN** the person leaves the map screen untouched for 2 min, then opens the Settings page and leaves it untouched for 1 min, then returns to the map and presses the side button once
- **THEN** the screen stays on for the 2 min on the map screen, dims and turns off within about 30 s on the Settings page, and turns off at once when the side button is pressed on the map screen

#### Scenario: Manual check: the website keeps the screen on in the phone's browser
- **PLATFORMS** @web
- **GIVEN** the published website in the Android reference phone's browser, the phone's screen timeout set to 30 s, `Keep screen on` switched on
- **WHEN** the person leaves the map screen untouched for 2 min, then opens the Settings page and leaves it untouched for 1 min
- **THEN** the screen stays on for the 2 min on the map screen and turns off within about 30 s on the Settings page

### Requirement: SET-8 Start at
`Start at` MUST set the view the map shows at launch (MAP-5). Selecting `My location` while location access is not allowed MUST ask for access as LOC-6 specifies. While `My location` is selected and access is not allowed, the page MUST show below `Start at` the note `Location access is off: the map opens at the last view.`; access MUST be checked again whenever the Settings page returns to the foreground (LOC-7).

#### Scenario: Alps overview ignores the last view
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Start at" is "Alps overview"
- **AND** the stored last view is 46.9480, 7.4474 at zoom 13
- **WHEN** the app is launched
- **THEN** the map centre is 46.8182, 8.2275 within 0.0001°
- **AND** the map zoom is 10 within 0.01

#### Scenario: Last view starts at the last view
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Start at" is "Last view"
- **AND** the stored last view is 46.9480, 7.4474 at zoom 13
- **WHEN** the app is launched
- **THEN** the map centre is 46.9480, 7.4474 within 0.0001°
- **AND** the map zoom is 13 within 0.01

#### Scenario: My location starts at the last view and moves to the first fresh position
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Start at" is "My location"
- **AND** location access is "precise"
- **AND** the stored last view is 46.9480, 7.4474 at zoom 13
- **AND** the app is launched
- **AND** the map centre is 46.9480, 7.4474 within 0.0001°
- **WHEN** the device reports the position 46.6863, 7.8632 with an accuracy of 20 m
- **AND** the app settles
- **THEN** the map centre is 46.6863, 7.8632 within 0.0001°
- **AND** the map zoom is 13 within 0.01

#### Scenario: Selecting My location without access asks and shows the note
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "not allowed"
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the location dialog will be answered with "refused for good"
- **WHEN** the user taps "setting-start-at"
- **AND** the user taps "choice-option-my-location"
- **THEN** the location dialog was shown
- **AND** the text of "setting-start-at" is "Start at My location"
- **AND** the text of "setting-start-at-note" is "Location access is off: the map opens at the last view."
- **AND** "setting-start-at" lies above "setting-start-at-note"

#### Scenario: No note with access or with another option
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the stored setting "Start at" is "My location"
- **AND** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** "setting-start-at-note" is not shown
- **WHEN** the user taps "setting-start-at"
- **AND** the user taps "choice-option-last-view"
- **THEN** "setting-start-at-note" is not shown

#### Scenario: The note disappears when access was allowed while the page was in the background
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "refused for good"
- **AND** the stored setting "Start at" is "My location"
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the text of "setting-start-at-note" is "Location access is off: the map opens at the last view."
- **AND** the app goes to the background
- **AND** location access is "approximate"
- **WHEN** the app returns to the foreground
- **THEN** "setting-start-at-note" is not shown

### Requirement: SET-9 Overlay opacity
`Overlay opacity` MUST be a slider entry with one position per allowed value, its value shown as `<n> %`. While the user drags, the value text MUST follow the slider; the new opacity MUST be stored and applied when the user lets go. Its effect is specified in SHADE-8, UI-34 and PERF-17.

#### Scenario: The value follows the slider and is stored when it is let go
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user moves the slider "setting-overlay-opacity" to "30 %" and holds it
- **THEN** the text of "setting-overlay-opacity-value" is "30 %"
- **AND** the setting "Overlay opacity" is stored as "60 %"
- **WHEN** the user lets go of the slider "setting-overlay-opacity"
- **THEN** the setting "Overlay opacity" is stored as "30 %"
- **AND** the accessible role of "setting-overlay-opacity" is "adjustable"

#### Scenario: Shade is drawn at 60 % by default
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 02:00"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** the pixel at 100, 300 pt has the colour "#89A2C0" within 2 per channel

#### Scenario: Shade is drawn at the opacity let go at
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 02:00"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **AND** the user taps "settings-button"
- **AND** the user moves the slider "setting-overlay-opacity" to "30 %"
- **WHEN** the user goes back
- **AND** the app settles
- **THEN** the pixel at 100, 300 pt has the colour "#C4D1E0" within 2 per channel

### Requirement: SET-10 Shade resolution
`Shade resolution` MUST set the cell size and step of the overlay: the presets' values and what a change does are those of SHADE-15 (`Fast` 4 pt and 10 min, `Normal` 2 pt and 5 min, `Detailed` 1 pt and 5 min); `Custom` SHALL take the values of `Custom resolution` (SET-11).

#### Scenario: Fast sets 10-minute steps on the tape
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "setting-shade-resolution"
- **AND** the user taps "choice-option-fast"
- **AND** the user goes back
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** the time tape strip has 144 steps

#### Scenario: The presets' cell and step in the debug box
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Day state" is "on"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the stored setting "Shade resolution" is "Fast"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the Sun & shade day is complete
- **THEN** line 1 of "debug-box" is "Day 144/144 steps, 4 pt / 10 min"
- **WHEN** the user taps "settings-button"
- **AND** the user taps "setting-shade-resolution"
- **AND** the user taps "choice-option-normal"
- **AND** the user goes back
- **AND** the Sun & shade day is complete
- **THEN** line 1 of "debug-box" is "Day 288/288 steps, 2 pt / 5 min"

#### Scenario: Detailed sets 1 pt cells and 5-minute steps
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Day state" is "on"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the stored setting "Shade resolution" is "Detailed"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** the time tape strip has 288 steps
- **AND** line 1 of "debug-box" matches the pattern "Day <n>/288 steps, 1 pt / 5 min"

#### Scenario: Custom takes the Custom resolution values
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Shade resolution" is "Custom"
- **AND** the stored setting "Sun & shade step" is "15 min"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** the time tape strip has 96 steps

### Requirement: SET-11 Custom resolution page
While `Custom` is selected, the link entry `Custom resolution` MUST be shown directly below `Shade resolution`, and tapping it MUST open its page (UI-29); otherwise the entry MUST NOT be shown. The page MUST show `Sun & shade cell` (1 to 8 pt, whole numbers, default `2 pt`) and `Sun & shade step` (5, 10, 15, 20, 30 min, default `5 min`). The values MUST be the defaults until changed, be kept while another preset is selected and apply again when `Custom` is selected again.

#### Scenario: The entry is shown only while Custom is selected
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **AND** "setting-custom-resolution" is not shown
- **WHEN** the user taps "setting-shade-resolution"
- **AND** the user taps "choice-option-custom"
- **THEN** "setting-shade-resolution" lies above "setting-custom-resolution"
- **AND** "setting-custom-resolution" lies above "settings-section-storage"
- **WHEN** the user taps "setting-custom-resolution"
- **THEN** "custom-resolution-page" is shown
- **AND** the text of "custom-resolution-title" is "Custom resolution"
- **AND** the text of "custom-sun-shade-cell-value" is "2 pt"
- **AND** the text of "custom-sun-shade-step-value" is "5 min"

#### Scenario: The sliders reach their allowed ends
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Shade resolution" is "Custom"
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "setting-custom-resolution"
- **WHEN** the user moves the slider "custom-sun-shade-cell" to "1 pt"
- **THEN** the text of "custom-sun-shade-cell-value" is "1 pt"
- **WHEN** the user moves the slider "custom-sun-shade-cell" to "8 pt"
- **AND** the user moves the slider "custom-sun-shade-step" to "30 min"
- **THEN** the text of "custom-sun-shade-cell-value" is "8 pt"
- **AND** the text of "custom-sun-shade-step-value" is "30 min"
- **WHEN** the user moves the slider "custom-sun-shade-step" to "20 min"
- **THEN** the text of "custom-sun-shade-step-value" is "20 min"

#### Scenario: Custom values are kept under another preset and apply again
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Shade resolution" is "Custom"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "setting-custom-resolution"
- **AND** the user moves the slider "custom-sun-shade-cell" to "4 pt"
- **AND** the user moves the slider "custom-sun-shade-step" to "15 min"
- **AND** the user goes back
- **AND** the user taps "setting-shade-resolution"
- **AND** the user taps "choice-option-normal"
- **AND** "setting-custom-resolution" is not shown
- **WHEN** the user taps "setting-shade-resolution"
- **AND** the user taps "choice-option-custom"
- **AND** the user taps "setting-custom-resolution"
- **THEN** the text of "custom-sun-shade-cell-value" is "4 pt"
- **AND** the text of "custom-sun-shade-step-value" is "15 min"
- **WHEN** the user goes back
- **AND** the user goes back
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** the time tape strip has 96 steps

### Requirement: SET-12 Custom values apply when the page is left
Changes on the `Custom resolution` page MUST be stored and take effect when the user leaves the page (UI-2); adjusting a slider MUST NOT start a computation. Unchanged values on leaving SHALL recompute nothing. A rotation MUST keep the values being edited without applying them (UI-6). Values not yet applied MAY be lost when the platform ends the app while the page is open; the stored values then stay as they were (UI-7).

#### Scenario: Values are stored only when the page is left
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Shade resolution" is "Custom"
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "setting-custom-resolution"
- **WHEN** the user moves the slider "custom-sun-shade-cell" to "4 pt"
- **THEN** the setting "Sun & shade cell" is stored as "2 pt"
- **WHEN** the user taps "custom-resolution-back"
- **THEN** the setting "Sun & shade cell" is stored as "4 pt"
- **AND** "settings-page" is shown

#### Scenario: Adjusting a slider starts no computation
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Shade resolution" is "Custom"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the Sun & shade day is complete
- **AND** the user taps "settings-button"
- **AND** the user taps "setting-custom-resolution"
- **AND** the recorded requests are cleared
- **WHEN** the user moves the slider "custom-sun-shade-cell" to "6 pt"
- **AND** the user moves the slider "custom-sun-shade-step" to "30 min"
- **AND** the app settles
- **THEN** no request was sent to "tiles.mapterhorn.com"
- **AND** the setting "Sun & shade step" is stored as "5 min"

#### Scenario: Leaving with unchanged values recomputes nothing
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Shade resolution" is "Custom"
- **AND** the stored setting "Day state" is "on"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the Sun & shade day is complete
- **AND** the user taps "settings-button"
- **AND** the user taps "setting-custom-resolution"
- **AND** the user moves the slider "custom-sun-shade-cell" to "5 pt"
- **AND** the user moves the slider "custom-sun-shade-cell" to "2 pt"
- **WHEN** the user goes back
- **AND** the user goes back
- **THEN** the text of "tape-progress" is "100 %"
- **AND** line 1 of "debug-box" is "Day 288/288 steps, 2 pt / 5 min"

#### Scenario: A rotation keeps the edited values without applying them
- **PLATFORMS** @android @ios
- **GIVEN** the stored setting "Shade resolution" is "Custom"
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "setting-custom-resolution"
- **AND** the user moves the slider "custom-sun-shade-cell" to "4 pt"
- **WHEN** the device is rotated to 850 × 400 pt with the insets top 0, bottom 0, left 0 and right 0
- **THEN** the text of "custom-sun-shade-cell-value" is "4 pt"
- **AND** the setting "Sun & shade cell" is stored as "2 pt"
- **WHEN** the user goes back
- **THEN** the setting "Sun & shade cell" is stored as "4 pt"

#### Scenario: On the website a resize keeps the edited values without applying them
- **PLATFORMS** @web
- **GIVEN** the stored setting "Shade resolution" is "Custom"
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "setting-custom-resolution"
- **AND** the user moves the slider "custom-sun-shade-cell" to "4 pt"
- **WHEN** the window is resized to 850 × 400 pt
- **THEN** the text of "custom-sun-shade-cell-value" is "4 pt"
- **AND** the setting "Sun & shade cell" is stored as "2 pt"

#### Scenario: Values not applied before the platform ends the app leave the stored ones
- **PLATFORMS** @android @ios
- **GIVEN** the stored setting "Shade resolution" is "Custom"
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "setting-custom-resolution"
- **AND** the user moves the slider "custom-sun-shade-cell" to "4 pt"
- **AND** the app goes to the background
- **WHEN** the platform ends the app in the background and recreates it
- **THEN** the setting "Sun & shade cell" is stored as "2 pt"
- **AND** the text of "custom-sun-shade-cell-value" is "2 pt"

### Requirement: SET-13 Browsed tiles limit (apps only)
`Browsed tiles limit` MUST limit the browsed tiles (OFF-1) as STORE-2 specifies. Below the entry the page MUST show the note `Lowering the limit removes the least recently used browsed tiles now.` (apps only; the website shows neither, WEB-3).

#### Scenario: The limit and its note
- **PLATFORMS** @android @ios
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "setting-browsed-limit"
- **AND** the user taps "choice-option-128-mib"
- **THEN** the text of "setting-browsed-limit" is "Browsed tiles limit 128 MiB"
- **AND** the setting "Browsed tiles limit" is stored as "128 MiB"
- **AND** the text of "setting-browsed-limit-note" is "Lowering the limit removes the least recently used browsed tiles now."
- **AND** "setting-browsed-limit" lies above "setting-browsed-limit-note"

#### Scenario: The website has no browsed tiles limit
- **PLATFORMS** @web
- **GIVEN** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** "setting-browsed-limit" is not shown
- **AND** "setting-browsed-limit-note" is not shown

### Requirement: SET-14 Clear browsed tiles (apps only)
The button `Clear browsed tiles` and its status line MUST act as OFF-24 and OFF-25 specify (apps only; the website shows neither, WEB-3). The status line MUST stay until the user leaves the Settings page.

#### Scenario: Clearing browsed tiles shows its line until the page is left
- **PLATFORMS** @android @ios
- **GIVEN** the map tile "11/1068/722" is stored, received 60 s ago with the headers "Cache-Control: max-age=604800"
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the app settles
- **WHEN** the user taps "clear-browsed-button"
- **AND** the app settles
- **THEN** the text of "clear-browsed-message" is "Browsed tiles cleared"
- **AND** the map tile "11/1068/722" is not stored
- **WHEN** the device is rotated to 850 × 400 pt with the insets top 0, bottom 0, left 0 and right 0
- **THEN** the text of "clear-browsed-message" is "Browsed tiles cleared"
- **WHEN** the user goes back
- **AND** the user taps "settings-button"
- **AND** the app settles
- **THEN** "clear-browsed-message" is not shown

#### Scenario: The website has no Clear browsed tiles
- **PLATFORMS** @web
- **GIVEN** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** "clear-browsed-button" is not shown
- **AND** "clear-browsed-message" is not shown

### Requirement: SET-15 Reuse searches for
`Reuse searches for` MUST set how long a saved search answer is reused (NET-8, SRCH-21). Below the entry the page MUST show the note `A search repeated within this time is answered without a request.`

#### Scenario: The note below the entry
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** the text of "setting-reuse-searches-note" is "A search repeated within this time is answered without a request."
- **AND** "setting-reuse-searches" lies above "setting-reuse-searches-note"

#### Scenario: 1 day sends a request for a saved answer of 2 days
- **PLATFORMS** @android @ios @web
- **GIVEN** the device holds a saved answer for "eiger" around "46.7, 7.9" received 2.0 days ago, listing ""
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "setting-reuse-searches"
- **AND** the user taps "choice-option-1-day"
- **AND** the user goes back
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "eiger" into "search-field"
- **AND** the app settles
- **THEN** the request "https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.9&limit=10" was sent

#### Scenario: 7 days reuses a saved answer of 2 days
- **PLATFORMS** @android @ios @web
- **GIVEN** the device holds a saved answer for "eiger" around "46.7, 7.9" received 2.0 days ago, listing ""
- **AND** the stored setting "Reuse searches for" is "7 days"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "eiger" into "search-field"
- **AND** the app settles
- **THEN** no request was sent to "photon.komoot.io"
- **AND** the text of "search-none-found" is "No places found"

### Requirement: SET-16 Clear saved places
The button `Clear saved places` and its status line MUST act as SRCH-29 specifies. The status line MUST stay until the user leaves the Settings page.

#### Scenario: The status line stays until the page is left
- **PLATFORMS** @android @ios
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "clear-saved-button"
- **AND** the text of "clear-saved-message" is "Saved places cleared"
- **WHEN** the device is rotated to 850 × 400 pt with the insets top 0, bottom 0, left 0 and right 0
- **THEN** the text of "clear-saved-message" is "Saved places cleared"
- **WHEN** the user goes back
- **AND** the user taps "settings-button"
- **THEN** "clear-saved-message" is not shown

#### Scenario: On the website the status line stays until the page is left
- **PLATFORMS** @web
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "clear-saved-button"
- **AND** the text of "clear-saved-message" is "Saved places cleared"
- **WHEN** the window is resized to 850 × 400 pt
- **THEN** the text of "clear-saved-message" is "Saved places cleared"
- **WHEN** the user goes back
- **AND** the user taps "settings-button"
- **THEN** "clear-saved-message" is not shown

### Requirement: SET-17 Settings kept
Every setting, the two `Custom resolution` values and the four debug switches, also when changed in quick succession, MUST be kept (STORE-1), with the last view, the details' state and the hint's dismissal, and read before the map is first shown. Web: they MUST be kept in the site's browser storage across reloads and visits; clearing the site's data restores the defaults; when storage is refused, the website MUST keep working: changes apply, defaults return at the next load.

#### Scenario: Settings changed in quick succession are kept across launches
- **PLATFORMS** @android @ios
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "debug-switch-timings"
- **AND** the user taps "debug-switch-tiles"
- **AND** the user taps "setting-keep-screen-on"
- **AND** the user taps "setting-coordinates"
- **AND** the user taps "choice-option-swiss-grid-lv95"
- **WHEN** the user closes the app
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **THEN** "debug-switch-timings" is selected
- **AND** "debug-switch-tiles" is selected
- **AND** "setting-keep-screen-on" is selected
- **AND** the text of "setting-coordinates" is "Coordinates Swiss grid LV95"
- **AND** the setting "Timings" is stored as "on"
- **AND** the setting "Tiles" is stored as "on"

#### Scenario: The custom values, the details and the hint are kept across launches
- **PLATFORMS** @android @ios
- **GIVEN** the stored setting "Shade resolution" is "Custom"
- **AND** the app is launched
- **AND** the user taps "first-run-hint-got-it"
- **AND** the user taps "details-toggle"
- **AND** the user taps "settings-button"
- **AND** the user taps "setting-custom-resolution"
- **AND** the user moves the slider "custom-sun-shade-cell" to "3 pt"
- **AND** the user moves the slider "custom-sun-shade-step" to "20 min"
- **AND** the user goes back
- **AND** the user goes back
- **WHEN** the user closes the app
- **AND** the app is launched
- **THEN** "details" is shown
- **AND** "first-run-hint" is not shown
- **AND** the setting "Sun & shade cell" is stored as "3 pt"
- **AND** the setting "Sun & shade step" is stored as "20 min"
- **AND** the setting "Details" is stored as "expanded"
- **AND** the setting "First-run hint" is stored as "dismissed"

#### Scenario: The first frame already follows the stored settings
- **PLATFORMS** @android @ios
- **GIVEN** the stored setting "Coordinates" is "Degrees, minutes, seconds"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "coordinates-label" is "46°41′10.7″ N, 7°51′47.5″ E"
- **AND** "details" is shown
- **AND** the map centre is 46.6863, 7.8632 within 0.0001°

#### Scenario: The last view is kept across launches
- **PLATFORMS** @android @ios
- **GIVEN** the app is launched
- **AND** the map is centred on 46.5935, 7.9091 at zoom 13
- **AND** the app goes to the background
- **WHEN** the user closes the app
- **AND** the app is launched
- **THEN** the map centre is 46.5935, 7.9091 within 0.0001°
- **AND** the map zoom is 13 within 0.01

#### Scenario: On the website settings are kept across reloads
- **PLATFORMS** @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "debug-switch-timings"
- **AND** the user taps "debug-switch-tiles"
- **AND** the user taps "setting-coordinates"
- **AND** the user taps "choice-option-degrees-minutes-seconds"
- **WHEN** the page is reloaded
- **THEN** the text of "coordinates-label" is "46°41′10.7″ N, 7°51′47.5″ E"
- **AND** the setting "Timings" is stored as "on"
- **AND** the setting "Tiles" is stored as "on"

#### Scenario: On the website a later visit keeps the settings
- **PLATFORMS** @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "setting-coordinates"
- **AND** the user taps "choice-option-swiss-grid-lv95"
- **AND** the user goes back
- **WHEN** the user closes the app
- **AND** the app is launched
- **THEN** the text of "coordinates-label" is "2'632'479, 1'170'652"

#### Scenario: On the website clearing the site's data restores every default
- **PLATFORMS** @web
- **GIVEN** the stored setting "Coordinates" is "Swiss grid LV95"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user closes the app
- **WHEN** the app is freshly installed
- **AND** the app is launched
- **THEN** the text of "coordinates-label" is "46.8182° N, 8.2275° E"
- **AND** "details" is not shown
- **AND** "first-run-hint" is shown

#### Scenario: On the website refused storage keeps the site working without saving
- **PLATFORMS** @web
- **GIVEN** the browser refuses storage for the site
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "setting-coordinates"
- **AND** the user taps "choice-option-degrees-minutes-seconds"
- **WHEN** the user goes back
- **THEN** the text of "coordinates-label" is "46°49′05.5″ N, 8°13′39.0″ E"
- **WHEN** the page is reloaded
- **THEN** the text of "coordinates-label" is "46.8182° N, 8.2275° E"

### Requirement: SET-18 Defaults
When no value is stored for a setting, its default (table under SET-5) MUST apply; the details MUST then be collapsed, the hint not dismissed, and there SHALL be no last view (DOM-4).

#### Scenario: Nothing stored gives every default at launch
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is freshly installed
- **WHEN** the app is launched
- **THEN** the text of "coordinates-label" is "46.8182° N, 8.2275° E"
- **AND** the map zoom is 10 within 0.01
- **AND** "details" is not shown
- **AND** "first-run-hint" is shown
- **AND** "debug-box" is not shown
- **AND** "overlay-option-off" is selected

#### Scenario: One setting stored, the others at their defaults
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Reuse searches for" is "1 day"
- **AND** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** the text of "setting-reuse-searches" is "Reuse searches for 1 day"
- **AND** the text of "setting-coordinates" is "Coordinates Decimal"
- **AND** the text of "setting-overlay-opacity-value" is "60 %"

### Requirement: SET-19 Unreadable or disallowed values
When a stored value cannot be read or is not one of its setting's allowed values, that setting alone MUST use its default, shown on the Settings page; every other setting MUST keep its stored value. Each `Custom resolution` value SHALL fall back on its own. A last view that DOM-14 counts as missing is no last view. When the stored settings as a whole cannot be read, every default MUST apply. The app MUST NOT fail to start because of stored values.

#### Scenario: A disallowed value falls back alone
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Coordinates" is "Hexadecimal"
- **AND** the stored setting "Overlay opacity" is "65 %"
- **AND** the stored setting "Reuse searches for" is "7 days"
- **AND** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** the text of "setting-coordinates" is "Coordinates Decimal"
- **AND** the text of "setting-overlay-opacity-value" is "60 %"
- **AND** the text of "setting-reuse-searches" is "Reuse searches for 7 days"

#### Scenario: A value of another type falls back alone
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Start at" holds a value of another type
- **AND** the stored setting "Shade resolution" is "Fast"
- **AND** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** the text of "setting-start-at" is "Start at Last view"
- **AND** the text of "setting-shade-resolution" is "Shade resolution Fast"

#### Scenario: Each custom value falls back on its own
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Shade resolution" is "Custom"
- **AND** the stored setting "Sun & shade cell" is "9 pt"
- **AND** the stored setting "Sun & shade step" is "15 min"
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "setting-custom-resolution"
- **THEN** the text of "custom-sun-shade-cell-value" is "2 pt"
- **AND** the text of "custom-sun-shade-step-value" is "15 min"

#### Scenario: A last view out of range is no last view
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 18
- **AND** the stored setting "Coordinates" is "Degrees, minutes, seconds"
- **WHEN** the app is launched
- **THEN** the map centre is 46.8182, 8.2275 within 0.0001°
- **AND** the text of "coordinates-label" is "46°49′05.5″ N, 8°13′39.0″ E"

#### Scenario: Unreadable stored settings give every default and the app starts
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored settings cannot be read
- **WHEN** the app is launched
- **THEN** "map-screen" is shown
- **AND** the text of "coordinates-label" is "46.8182° N, 8.2275° E"
- **AND** "details" is not shown
- **WHEN** the user taps "settings-button"
- **THEN** the text of "setting-coordinates" is "Coordinates Decimal"
- **AND** the text of "setting-shade-resolution" is "Shade resolution Normal"
