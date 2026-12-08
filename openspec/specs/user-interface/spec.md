# user-interface Specification

## Purpose

Screens, navigation, layout, visual style, states, accessibility and test ids (spec/SPEC.md section 4).

## Requirements

### Requirement: UI-1 Screens: the screens of the app
The app MUST consist of exactly these screens: the map screen, shown at every launch; the Settings page; the Offline page (apps only) and the Custom resolution page, both sub-pages of the Settings page; the Search page. Each page SHALL fill the whole window and replace the map screen while it is shown; it is not a sheet, popup or side panel. There is no splash screen, onboarding page, menu, tab bar or navigation drawer.

#### Scenario: A launch shows the map screen and no page
- **PLATFORMS** @android @ios @web
- **WHEN** the app is launched
- **THEN** "map-screen" is shown
- **AND** "settings-page" is not shown
- **AND** "search-page" is not shown
- **AND** "custom-resolution-page" is not shown

#### Scenario: The Settings page fills the whole window in place of the map screen
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** "settings-page" spans x 0 to 360 and y 0 to 800 pt within 0.5 pt
- **AND** "map-screen" is not shown

#### Scenario: The Search page fills the whole window in place of the map screen
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the app is launched
- **WHEN** the user taps "coordinates-label"
- **THEN** "search-page" spans x 0 to 360 and y 0 to 800 pt within 0.5 pt
- **AND** "map-screen" is not shown

#### Scenario: The Custom resolution page is a sub-page of the Settings page and fills the window
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the stored setting "Shade resolution" is "Custom"
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "setting-custom-resolution"
- **THEN** "custom-resolution-page" spans x 0 to 360 and y 0 to 800 pt within 0.5 pt
- **AND** "settings-page" is not shown
- **AND** "map-screen" is not shown

#### Scenario: The Offline page is a sub-page of the Settings page and fills the window
- **PLATFORMS** @android @ios
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "settings-offline-maps"
- **THEN** "offline-page" spans x 0 to 360 and y 0 to 800 pt within 0.5 pt
- **AND** "settings-page" is not shown
- **AND** "map-screen" is not shown

#### Scenario: The website has no Offline page
- **PLATFORMS** @web
- **GIVEN** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** "settings-page" is shown
- **AND** "settings-offline-maps" is not shown

### Requirement: UI-1 Screens: dialogs, cards and links
Besides the screens, the app SHALL show only dialogs (the date and clock dialogs, the Settings choice dialogs, the region delete confirmation and the platform's permission dialogs) and transient notices; the attribution card and the first-run hint MUST be cards on the map screen. A link MUST open the device's browser outside the app and leave the app's screen as it is. Web: a link opens another browser tab (WEB-16).

#### Scenario: The date dialog opens over the map screen
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **WHEN** the user taps "date-button"
- **THEN** "date-dialog" is shown
- **AND** "map-screen" is shown

#### Scenario: A choice dialog opens over the Settings page
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "setting-coordinates"
- **THEN** "choice-dialog" is shown
- **AND** "settings-page" is shown

#### Scenario: The first-run hint is a card on the map screen
- **PLATFORMS** @android @ios @web
- **WHEN** the app is launched
- **THEN** "first-run-hint" is shown
- **AND** "map-screen" is shown

#### Scenario: The attribution card is a card on the map screen
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "First-run hint" is "dismissed"
- **WHEN** the app is launched
- **THEN** "attribution" is shown
- **AND** "map-screen" is shown

#### Scenario: A link of the About section opens outside the app
- **PLATFORMS** @android @ios
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "about-licence"
- **THEN** the link "https://www.apache.org/licenses/LICENSE-2.0" was opened outside the app
- **AND** "settings-page" is shown

#### Scenario: On the website a link of the About section opens another tab
- **PLATFORMS** @web
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "about-licence"
- **THEN** the link "https://www.apache.org/licenses/LICENSE-2.0" was opened outside the app
- **AND** "settings-page" is shown

#### Scenario: A link of the attribution card leaves the map screen as it is
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **WHEN** the user taps the link "OpenTopoMap" in "attribution"
- **THEN** the link "https://opentopomap.org" was opened outside the app
- **AND** "map-screen" is shown
- **AND** "attribution" is shown

### Requirement: UI-2 Moving between screens
The user MUST move between screens only as UI-2's table lists: the Settings button opens the Settings page, the search pill the Search page; `Offline maps` (apps only) and `Custom resolution` open their sub-pages; back from a sub-page returns to the Settings page, from the Settings and Search pages to the map screen. On every page the back arrow of its top bar and the platform's back navigation MUST do the same thing.

#### Scenario: The Settings button opens the Settings page
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** "settings-page" is shown

#### Scenario: The search pill opens the Search page
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **WHEN** the user taps "coordinates-label"
- **THEN** "search-page" is shown

#### Scenario: Offline maps opens the Offline page
- **PLATFORMS** @android @ios
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "settings-offline-maps"
- **THEN** "offline-page" is shown

#### Scenario: Custom resolution opens its page
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Shade resolution" is "Custom"
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "setting-custom-resolution"
- **THEN** "custom-resolution-page" is shown

#### Scenario: The back arrow of the Settings page returns to the map screen
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "settings-back"
- **THEN** "map-screen" is shown
- **AND** "settings-page" is not shown

#### Scenario: The platform back of the Settings page returns to the map screen
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user goes back
- **THEN** "map-screen" is shown
- **AND** "settings-page" is not shown

#### Scenario: The back arrow of the Custom resolution page stores its values and returns to the Settings page
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Shade resolution" is "Custom"
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "setting-custom-resolution"
- **AND** the user moves the slider "custom-sun-shade-cell" to "4 pt"
- **WHEN** the user taps "custom-resolution-back"
- **THEN** "settings-page" is shown
- **AND** "custom-resolution-page" is not shown
- **AND** the setting "Sun & shade cell" is stored as "4 pt"

#### Scenario: The platform back of the Custom resolution page stores its values and returns to the Settings page
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Shade resolution" is "Custom"
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "setting-custom-resolution"
- **AND** the user moves the slider "custom-sun-shade-step" to "15 min"
- **WHEN** the user goes back
- **THEN** "settings-page" is shown
- **AND** the setting "Sun & shade step" is stored as "15 min"

#### Scenario: The back arrow of the Offline page returns to the Settings page
- **PLATFORMS** @android @ios
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **WHEN** the user taps "offline-back"
- **THEN** "settings-page" is shown
- **AND** "offline-page" is not shown

#### Scenario: The platform back of the Offline page returns to the Settings page
- **PLATFORMS** @android @ios
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **WHEN** the user goes back
- **THEN** "settings-page" is shown
- **AND** "offline-page" is not shown

#### Scenario: The back arrow of the Search page returns to the map screen and empties the field
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "eiger"
- **WHEN** the user taps "search-back"
- **THEN** "map-screen" is shown
- **AND** "search-page" is not shown
- **WHEN** the user taps "coordinates-label"
- **THEN** the text field "search-field" is empty

#### Scenario: The platform back of the Search page returns to the map screen and empties the field
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "eiger"
- **WHEN** the user goes back
- **THEN** "map-screen" is shown
- **WHEN** the user taps "coordinates-label"
- **THEN** the text field "search-field" is empty

#### Scenario: Choosing a result returns to the map screen at the chosen place
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user sets the text of "search-field" to "46.5935, 7.9091"
- **WHEN** the user taps "search-result-1"
- **THEN** "map-screen" is shown
- **AND** the map centre is 46.5935, 7.9091 within 0.0001°
- **WHEN** the user taps "coordinates-label"
- **THEN** the text field "search-field" is empty

#### Scenario: Android's back on the map screen sends the app to the background
- **PLATFORMS** @android
- **GIVEN** the app is launched
- **AND** the map is centred on 46.5935, 7.9091 at zoom 13
- **WHEN** the user goes back
- **THEN** the last view is stored as 46.5935, 7.9091 at zoom 13
- **WHEN** the app returns to the foreground
- **THEN** "map-screen" is shown
- **AND** the map centre is 46.5935, 7.9091 within 0.0001°

### Requirement: UI-3 Map state kept across page visits
When the map screen is shown again after a page, it MUST show the state it was left in, apart from what a changed setting or a chosen search result changes: the camera (centre ±0.0001°, zoom ±0.01), the selected time, the overlay selection, the location button's state (waiting included), the details' state, the first-run hint's state and the attribution card's state. An overlay that was complete MUST be shown again without being computed again and without a computing notice.

#### Scenario: Camera, time, overlay selection, details and waiting location button survive a visit to the Settings page
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **AND** the map is centred on 46.5935, 7.9091 at zoom 10.5
- **AND** the user taps "selected-time"
- **AND** the user sets the clock dialog to "15:00"
- **AND** the user taps "time-dialog-ok"
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the user taps "details-toggle"
- **AND** the user taps "location-button"
- **AND** the icon of "location-button" pulses
- **WHEN** the user taps "settings-button"
- **AND** the user taps "settings-back"
- **THEN** the map centre is 46.5935, 7.9091 within 0.0001°
- **AND** the map zoom is 10.5 within 0.01
- **AND** the text of "selected-time" is "15:00"
- **AND** "overlay-option-sun-shade" is selected
- **AND** "details" is shown
- **AND** the icon of "location-button" pulses

#### Scenario: The first-run hint stays shown across a visit to the Search page
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** "first-run-hint" is shown
- **WHEN** the user taps "coordinates-label"
- **AND** the user taps "search-back"
- **THEN** "first-run-hint" is shown

#### Scenario: Time spent on a page counts towards the 5 s of the expanded attribution card
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **AND** "attribution" is shown
- **AND** the clock advances by 3.0 s
- **WHEN** the user taps "settings-button"
- **AND** the clock advances by 2.5 s
- **AND** the user taps "settings-back"
- **THEN** "attribution" is not shown
- **AND** "attribution-button" is shown

#### Scenario: An expanded attribution card is still expanded after a short page visit
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **AND** the clock advances by 1.0 s
- **WHEN** the user taps "settings-button"
- **AND** the clock advances by 1.0 s
- **AND** the user taps "settings-back"
- **THEN** "attribution" is shown
- **AND** "attribution-button" is not shown

#### Scenario: A collapsed attribution card stays collapsed after a page visit
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **AND** the clock advances by 5.5 s
- **AND** "attribution-button" is shown
- **WHEN** the user taps "settings-button"
- **AND** the user taps "settings-back"
- **THEN** "attribution" is not shown
- **AND** "attribution-button" is shown

#### Scenario: A complete overlay is shown again after a page visit without a computing notice
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 02:00"
- **AND** the stored last view is 46.8182, 8.2275 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **AND** "overlay-notice" is not shown
- **WHEN** the user taps "settings-button"
- **AND** the user taps "settings-back"
- **THEN** "overlay-notice" is not shown
- **AND** the overlay is drawn "shade" at -100 pt right and 100 pt down from the crosshair

### Requirement: UI-4 The area a page works on
The Offline page MUST work on the map area visible when the Settings page was opened, and the Search page on the map area visible when the search pill was tapped: its centre, its zoom and the map's width and height in pt. The page MUST NOT follow later changes of the map; a rotation while the Search, Settings or Offline page is open SHALL NOT change the area. The Offline estimate and download and the Search page's ranking, distances and fitted zoom use this area.

#### Scenario: The Search page fits a chosen area to the map size it was opened with, also after a rotation
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 400 × 800 pt
- **AND** the stored last view is 46.0, 8.0 at zoom 12
- **AND** Photon's answer for "test area" holds the result "name=Test Area; osm_type=R; osm_id=1; osm_key=place; osm_value=region; countrycode=CH; lat=46.0; lon=8.0; extent=7.5,46.5,8.5,45.5"
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the device is rotated to 800 × 400 pt with the insets top 0, bottom 0, left 0 and right 0
- **AND** the user types "test area"
- **AND** the app settles
- **AND** the user taps "search-result-1"
- **THEN** the map centre is 46.0, 8.0 within 0.0001°
- **AND** the map zoom is 8.14 within 0.01

#### Scenario: The Search page biases its request by the crosshair it was opened with, also after a rotation
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the device is rotated to 850 × 400 pt with the insets top 0, bottom 0, left 0 and right 0
- **AND** the user types "eiger"
- **AND** the app settles
- **THEN** the request "https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.9&limit=10" was sent

#### Scenario: The Offline page estimates the area visible when the Settings page was opened, also after a rotation
- **PLATFORMS** @android @ios
- **GIVEN** the stored last view is 46.5935, 7.9091 at zoom 11
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **AND** the text of "download-info" contains "10.5 × 22.3 km"
- **WHEN** the device is rotated to 850 × 400 pt with the insets top 0, bottom 0, left 0 and right 0
- **THEN** the text of "download-info" contains "10.5 × 22.3 km"
- **WHEN** the user goes back
- **AND** the user taps "settings-offline-maps"
- **THEN** the text of "download-info" contains "10.5 × 22.3 km"

### Requirement: UI-6 Rotation and window size changes: what is kept
A rotation of the device or a change of the window's size MUST NOT change the screen shown, the camera's centre and zoom, the selected time, the overlay selection, the location button's state, the states of the details, the hint and the attribution card, the area of an open Offline or Search page, the search field's text and its results, unstored Custom resolution values, an open dialog with its selection, a status line shown on a page, or the scroll position of the page shown.

#### Scenario: A rotation keeps the map screen's state
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **AND** the map is centred on 46.5935, 7.9091 at zoom 10.5
- **AND** the user taps "selected-time"
- **AND** the user sets the clock dialog to "15:00"
- **AND** the user taps "time-dialog-ok"
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the user taps "details-toggle"
- **AND** the user taps "location-button"
- **WHEN** the device is rotated to 850 × 400 pt with the insets top 0, bottom 0, left 0 and right 0
- **THEN** "map-screen" is shown
- **AND** the map centre is 46.5935, 7.9091 within 0.0001°
- **AND** the map zoom is 10.5 within 0.01
- **AND** the text of "selected-time" is "15:00"
- **AND** "overlay-option-sun-shade" is selected
- **AND** "details" is shown
- **AND** the icon of "location-button" pulses
- **AND** "first-run-hint" is shown

#### Scenario: A rotation keeps the expanded attribution card and its 5 s
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **AND** the clock advances by 3.0 s
- **WHEN** the device is rotated to 850 × 400 pt with the insets top 0, bottom 0, left 0 and right 0
- **THEN** "attribution" is shown
- **AND** "attribution" disappears within 2.5 s
- **AND** "attribution-button" is shown

#### Scenario: A rotation keeps an open date dialog with the date picked in it
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "date-button"
- **AND** the user picks the date "2025-12-25" in the date dialog
- **WHEN** the device is rotated to 850 × 400 pt with the insets top 0, bottom 0, left 0 and right 0
- **THEN** "date-dialog" is shown
- **WHEN** the user taps "date-dialog-ok"
- **THEN** the text of "date-button" is "Thursday 25 Dec"

#### Scenario: A rotation keeps an open clock dialog with the time set in it
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "selected-time"
- **AND** the user sets the clock dialog to "16:45"
- **WHEN** the device is rotated to 850 × 400 pt with the insets top 0, bottom 0, left 0 and right 0
- **THEN** "time-dialog" is shown
- **WHEN** the user taps "time-dialog-ok"
- **THEN** the text of "selected-time" is "16:45"

#### Scenario: A rotation keeps an open choice dialog of the Settings page
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "setting-coordinates"
- **WHEN** the device is rotated to 850 × 400 pt with the insets top 0, bottom 0, left 0 and right 0
- **THEN** "choice-dialog" is shown
- **AND** "choice-option-decimal" is selected

#### Scenario: A rotation keeps the search text and its results
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user sets the text of "search-field" to "46.5935, 7.9091"
- **WHEN** the device is rotated to 850 × 400 pt with the insets top 0, bottom 0, left 0 and right 0
- **THEN** "search-page" is shown
- **AND** the text of "search-field" is "46.5935, 7.9091"
- **AND** 1 entries "search-result" are shown
- **AND** the text of "search-result-1-title" is "46.5935° N, 7.9091° E"

#### Scenario: A rotation keeps Custom resolution values that are not stored yet, without storing them
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Shade resolution" is "Custom"
- **AND** the stored setting "Sun & shade cell" is "2 pt"
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "setting-custom-resolution"
- **AND** the user moves the slider "custom-sun-shade-cell" to "4 pt"
- **WHEN** the device is rotated to 850 × 400 pt with the insets top 0, bottom 0, left 0 and right 0
- **THEN** "custom-resolution-page" is shown
- **AND** the text of "custom-sun-shade-cell-value" is "4 pt"
- **AND** the setting "Sun & shade cell" is stored as "2 pt"

#### Scenario: A rotation keeps the status line of Clear saved places
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "clear-saved-button"
- **AND** the text of "clear-saved-message" is "Saved places cleared"
- **WHEN** the device is rotated to 850 × 400 pt with the insets top 0, bottom 0, left 0 and right 0
- **THEN** the text of "clear-saved-message" is "Saved places cleared"

#### Scenario: A rotation keeps the scroll position of the Settings page
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user scrolls "settings-page" by 200 pt
- **WHEN** the device is rotated to 850 × 400 pt with the insets top 0, bottom 0, left 0 and right 0
- **THEN** "settings-page" is shown
- **AND** the scroll position of "settings-page" is 200 pt within 0.5 pt

#### Scenario: A change of the window's size keeps the map screen's camera and time
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 12
- **AND** the user taps "selected-time"
- **AND** the user sets the clock dialog to "09:30"
- **AND** the user taps "time-dialog-ok"
- **WHEN** the window is resized to 700 × 850 pt
- **THEN** the map centre is 46.6863, 7.8632 within 0.0001°
- **AND** the map zoom is 12 within 0.01
- **AND** the text of "selected-time" is "09:30"

### Requirement: UI-6 Rotation and window size changes: the layout follows
After a rotation or a change of the window's size the layout MUST follow the window's size at once, choosing the compact or the wide layout again (UI-13), and the overlay MUST follow the visible area as after any other camera change (SHADE-11). Positions that follow from the rules alone are checked within ±0.5 pt.

#### Scenario: A rotation to landscape switches to the wide layout at once
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** "overlay-toggle" spans x 8 to 392 and y 64 to 112 pt within 0.5 pt
- **WHEN** the device is rotated to 850 × 400 pt with the insets top 0, bottom 0, left 0 and right 0
- **THEN** "overlay-toggle" spans x 482 to 842 and y 8 to 56 pt within 0.5 pt
- **AND** "sun-panel" spans x 8 to 368 pt within 0.5 pt

#### Scenario: A rotation back to portrait switches to the compact layout at once
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the device is rotated to 850 × 400 pt with the insets top 0, bottom 0, left 0 and right 0
- **WHEN** the device is rotated to 400 × 850 pt with the insets top 0, bottom 0, left 0 and right 0
- **THEN** "overlay-toggle" spans x 8 to 392 and y 64 to 112 pt within 0.5 pt
- **AND** "sun-panel" spans x 0 to 400 pt within 0.5 pt

#### Scenario: The overlay follows the visible area after a change of the window's size
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 02:00"
- **AND** the stored last view is 46.8182, 8.2275 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **WHEN** the window is resized to 850 × 850 pt
- **THEN** the text of "overlay-notice" is "Computing sun and shade …"
- **WHEN** the app settles
- **THEN** "overlay-notice" is not shown
- **AND** the overlay is drawn "shade" at 300 pt right and 0 pt down from the crosshair

### Requirement: UI-7 Recreation after the platform ended the app (apps only)
When the platform ends the app in the background and recreates it at the user's return, the app MUST show the screen that was shown, with the camera, the selected time, the overlay selection, an open Offline or Search page with its area, and an open choice dialog of the Settings page. The search field MUST be empty, focused and shown with the keyboard; the Custom resolution page MUST show the stored values; the location button MUST be idle. It SHALL NOT count as a launch.

#### Scenario: The map screen comes back with its camera, time and overlay selection, but an idle location button
- **PLATFORMS** @android @ios
- **GIVEN** the stored setting "First-run hint" is "dismissed"
- **AND** location access is "precise"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **AND** the map is centred on 46.5935, 7.9091 at zoom 10.5
- **AND** the user taps "selected-time"
- **AND** the user sets the clock dialog to "15:00"
- **AND** the user taps "time-dialog-ok"
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the clock advances by 6.0 s
- **AND** the user taps "location-button"
- **AND** the icon of "location-button" pulses
- **WHEN** the app goes to the background
- **AND** the current time is "2025-12-21 14:00"
- **AND** the platform ends the app in the background and recreates it
- **THEN** "map-screen" is shown
- **AND** the map centre is 46.5935, 7.9091 within 0.0001°
- **AND** the map zoom is 10.5 within 0.01
- **AND** the text of "selected-time" is "15:00"
- **AND** "overlay-option-sun-shade" is selected
- **AND** "attribution" is not shown
- **AND** the icon of "location-button" does not pulse
- **AND** "location-button" shows the icon "location_searching"

#### Scenario: The Search page comes back empty, focused, with the keyboard and its area
- **PLATFORMS** @android @ios
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "bern"
- **WHEN** the app goes to the background
- **AND** the platform ends the app in the background and recreates it
- **THEN** "search-page" is shown
- **AND** the text field "search-field" is empty
- **AND** "search-field" has the keyboard focus
- **AND** the keyboard is shown
- **WHEN** the user types "eiger"
- **AND** the app settles
- **THEN** the request "https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.9&limit=10" was sent

#### Scenario: An open choice dialog of the Settings page comes back
- **PLATFORMS** @android @ios
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "setting-start-at"
- **WHEN** the app goes to the background
- **AND** the platform ends the app in the background and recreates it
- **THEN** "settings-page" is shown
- **AND** "choice-dialog" is shown
- **AND** "choice-option-last-view" is selected

#### Scenario: The Custom resolution page comes back with the stored values
- **PLATFORMS** @android @ios
- **GIVEN** the stored setting "Shade resolution" is "Custom"
- **AND** the stored setting "Sun & shade cell" is "3 pt"
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "setting-custom-resolution"
- **AND** the user moves the slider "custom-sun-shade-cell" to "6 pt"
- **WHEN** the app goes to the background
- **AND** the platform ends the app in the background and recreates it
- **THEN** "custom-resolution-page" is shown
- **AND** the text of "custom-sun-shade-cell-value" is "3 pt"
- **AND** the setting "Sun & shade cell" is stored as "3 pt"

#### Scenario: The Offline page comes back with the area it was opened with
- **PLATFORMS** @android @ios
- **GIVEN** the stored last view is 46.5935, 7.9091 at zoom 11
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **WHEN** the app goes to the background
- **AND** the platform ends the app in the background and recreates it
- **THEN** "offline-page" is shown
- **AND** the text of "download-info" contains "10.5 × 22.3 km"

#### Scenario: Recreation does not follow Start at
- **PLATFORMS** @android @ios
- **GIVEN** the stored setting "Start at" is "Alps overview"
- **AND** the app is launched
- **AND** the map is centred on 46.5935, 7.9091 at zoom 13
- **WHEN** the app goes to the background
- **AND** the platform ends the app in the background and recreates it
- **THEN** the map centre is 46.5935, 7.9091 within 0.0001°
- **AND** the map zoom is 13 within 0.01

### Requirement: UI-8 Launch
Every launch by the user MUST start on the map screen and MUST NOT open a page, also after the user closed the app or the platform ended it without restoring it. At launch the camera SHALL follow `Start at`, the selected time is the current time, the overlay toggle shows `Off`, the details' and the hint's states are as stored, the attribution card is shown expanded or, while it is not dismissed, the first-run hint, and no animation runs.

#### Scenario: A launch after the user closed the app on the Settings page starts on the map screen
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user closes the app
- **AND** the app is launched
- **THEN** "map-screen" is shown
- **AND** "settings-page" is not shown

#### Scenario: A launch after the platform ended the app without restoring it starts on the map screen
- **PLATFORMS** @android @ios
- **GIVEN** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the app's process ends
- **AND** the app is launched
- **THEN** "map-screen" is shown
- **AND** "search-page" is not shown

#### Scenario: A launch shows the state of a launch, whatever was shown before
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Start at" is "Alps overview"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the stored setting "Details" is "expanded"
- **AND** the current time is "2025-12-21 09:41:30"
- **AND** the app is launched
- **AND** the map is centred on 46.5935, 7.9091 at zoom 13
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the clock advances by 6.0 s
- **WHEN** the user closes the app
- **AND** the current time is "2025-12-21 10:15"
- **AND** the app is launched
- **THEN** "map-screen" is shown
- **AND** the map centre is 46.8182, 8.2275 within 0.0001°
- **AND** the map zoom is 10 within 0.01
- **AND** the last camera move happened at once
- **AND** the text of "selected-time" is "10:15"
- **AND** "overlay-option-off" is selected
- **AND** "details" is shown
- **AND** "attribution" is shown
- **AND** "first-run-hint" is not shown

#### Scenario: A launch shows the first-run hint while it is not dismissed
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "First-run hint" is "not dismissed"
- **AND** the stored setting "Details" is "collapsed"
- **WHEN** the app is launched
- **THEN** "first-run-hint" is shown
- **AND** "attribution" is not shown
- **AND** "details" is not shown
- **AND** the icon of "location-button" does not pulse

### Requirement: UI-9 Page transitions
Opening a page and returning to the map screen SHOULD each be complete within 100 ms of the tap on a mid-range phone with the map at zoom 12; transitions use the platform's default style, shortened to end within this budget, and are instant under reduce motion. A return MUST NOT wait for any computation: the first map frame SHALL show the previous camera and the tiles already loaded, and computations continue behind it.

#### Scenario: A return to the map screen does not wait for a horizon being computed
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "tiles.mapterhorn.com" answers every request after 60 s
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the text of "sunshine-headline" is "Sunshine …"
- **AND** the user taps "settings-button"
- **WHEN** the user taps "settings-back"
- **THEN** "map-screen" is shown within 0.1 s
- **AND** the map centre is 46.6863, 7.8632 within 0.0001°
- **AND** the text of "sunshine-headline" is "Sunshine …"

#### Scenario: Opening a page ends within 100 ms
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** "settings-page" is shown within 0.1 s
- **AND** "map-screen" is not shown

#### Scenario: Under reduce motion a page opens and closes at once
- **PLATFORMS** @android @ios @web
- **GIVEN** reduce motion is on
- **AND** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** "settings-page" is shown
- **AND** "map-screen" is not shown
- **WHEN** the user taps "settings-back"
- **THEN** "map-screen" is shown
- **AND** "settings-page" is not shown

#### Scenario: Manual check: page transitions on the reference device take at most 100 ms
- **PLATFORMS** @android @ios @web
- **GIVEN** the platform's reference device of PERF-1 (web: the Android reference phone's browser), Sunshine at Interlaken at map zoom 12 with the map tiles loaded, and a screen recording at 60 frames per second running
- **WHEN** the person taps the Settings button, waits 2 s, taps the back arrow, and repeats this three times
- **THEN** in the recording, counted frame by frame from the frame with the tap, the Settings page is complete within 6 frames (100 ms) and the map screen at its previous camera within 6 frames after each back tap, in the median of the three runs

### Requirement: UI-10 Edge to edge and safe area
The map MUST fill the whole window, behind the system bars and cutouts. Every other element of the map screen MUST lie inside the safe area, at least 8 pt from its edges; elements are 8 pt apart unless stated otherwise. In the compact layout the panel's background SHALL reach the window's bottom and side edges while its padding keeps its content inside the safe area. The crosshair MUST sit at the centre of the whole map. Positions that follow from the rules alone are checked within ±0.5 pt.

#### Scenario: The map fills the whole window, insets included
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **WHEN** the app is launched
- **THEN** "map" spans x 0 to 360 and y 0 to 800 pt within 0.5 pt
- **AND** "crosshair" spans x 164 to 196 and y 384 to 416 pt within 0.5 pt

#### Scenario: Floating elements keep 8 pt from the edges of the safe area
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **WHEN** the app is launched
- **THEN** "coordinates-label" spans x 8 to 296 and y 32 to 80 pt within 0.5 pt
- **AND** "settings-button" spans x 304 to 352 and y 32 to 80 pt within 0.5 pt
- **AND** "settings-button" lies inside the safe area
- **AND** "location-button" lies inside the safe area
- **AND** "overlay-toggle" lies inside the safe area

#### Scenario: The docked panel reaches the window's edges while its content stays in the safe area
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** "sun-panel" spans x 0 to 360 and y 546 to 800 pt within 0.5 pt
- **AND** "time-tape" spans x 16 to 344 pt within 0.5 pt
- **AND** "date-button" lies inside the safe area
- **AND** "details-toggle" lies inside the safe area
- **AND** "tape-progress" lies inside the safe area

#### Scenario: A left inset in a compact landscape window moves the content but not the panel's background
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 640 × 360 pt with the insets top 0, bottom 0, left 48 and right 0
- **WHEN** the app is launched
- **THEN** "sun-panel" spans x 0 to 640 pt within 0.5 pt
- **AND** "time-tape" spans x 64 to 624 pt within 0.5 pt
- **AND** "date-button" spans x 64 to 188.1 pt within 1 pt
- **AND** "coordinates-label" spans x 56 to 576 pt within 0.5 pt

#### Scenario: A right inset moves the buttons at the right end
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 640 × 360 pt with the insets top 0, bottom 0, left 0 and right 48
- **WHEN** the app is launched
- **THEN** "settings-button" spans x 536 to 584 pt within 0.5 pt
- **AND** "location-button" spans x 536 to 584 pt within 0.5 pt
- **AND** "time-tape" spans x 16 to 576 pt within 0.5 pt

### Requirement: UI-11 Stacking order
From bottom to top the map screen MUST draw: the map tiles; the overlay; the position dot with its accuracy circle; the sun line; the crosshair; the floating elements; transient notices; dialogs. Floating elements SHALL block touches only within their own touch boxes; drags and taps outside them reach the map. A drag inside the information panel scrolls its content or operates the time tape, and does not move the map.

#### Scenario: The crosshair is drawn over the sun line
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the current time is "2025-12-21 12:25"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the sun line points to 180.0° within 1.0°
- **AND** the pixel at 200, 435 pt has the colour "#14202B" within 8 per channel
- **AND** the pixel at 200, 455 pt has the colour "#FFC400" within 8 per channel

#### Scenario: The sun line is drawn over the overlay
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 01:54"
- **AND** the stored last view is 46.8182, 8.2275 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **WHEN** the app settles
- **THEN** the sun line points to 45.0° within 1.0°
- **AND** the overlay is drawn "shade" at -100 pt right and 100 pt down from the crosshair
- **AND** the pixel at 221.21, 403.79 pt has the colour "#FFC400" within 8 per channel

#### Scenario: The position dot is drawn over the overlay and the sun line
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 01:54"
- **AND** the stored last view is 46.8182, 8.2275 at zoom 12
- **AND** location access is "precise"
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **WHEN** the device reports the position 46.820692, 8.231141 with an accuracy of 20 m
- **THEN** "position-dot" is shown
- **AND** the pixel at 221.21, 403.79 pt has the colour "#D42A20" within 8 per channel

#### Scenario: Floating elements are drawn over the position dot
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.8182, 8.2275 at zoom 12
- **AND** location access is "precise"
- **AND** the app is launched
- **WHEN** the device reports the position 46.864346, 8.253593 with an accuracy of 20 m
- **THEN** "position-dot" is shown
- **AND** the pixel at 348, 32 pt has the colour "#FFFFFF" within 8 per channel

#### Scenario: A tap outside the floating elements reaches the map
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps the map at 100 pt right and 0 pt down from the crosshair
- **AND** the app settles
- **THEN** the map centre is 46.6863, 7.8804 within 0.0001°

#### Scenario: Taps and drags on the information panel do not move the map
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "sunshine-headline"
- **AND** the user drags "sunshine-headline" by 100 pt right
- **AND** the app settles
- **THEN** the map centre is 46.6863, 7.8632 within 0.0001°
- **AND** the map zoom is 12 within 0.01

### Requirement: UI-12 Floating elements: map controls
The search pill MUST be the column less 56 pt wide and at least 48 pt tall, Paper, fully rounded, with a 1 pt Rule outline, padding 14 pt left and right, the 20 pt search icon, 8 pt, then the coordinates in Label Ink. The Settings and location buttons MUST be 48 × 48 pt Paper with 10 pt corners and a 24 pt Ink icon; the attribution button a Paper circle 32 pt across in a 48 × 48 pt touch box; the toggle the column × 48 pt with a 1.5 pt Ink outline.

#### Scenario: The search pill's size, outline and content
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **WHEN** the app is launched
- **THEN** "coordinates-label" is 288 pt wide and 48 pt tall within 0.5 pt
- **AND** "coordinates-search-icon" spans x 22 to 42 and y 46 to 66 pt within 0.5 pt
- **AND** "coordinates-search-icon" shows the icon "search"
- **AND** the pixel of "coordinates-label" at 144, 0.25 pt has the colour "#C5CDD5" within 8 per channel
- **AND** the pixel of "coordinates-label" at 144, 6 pt has the colour "#FFFFFF" within 2 per channel
- **AND** the text of "coordinates-label" is set in "Atkinson Hyperlegible Next" at 15 pt with weight 600

#### Scenario: The Settings and location buttons are 48 pt Paper squares with an icon
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **WHEN** the app is launched
- **THEN** "settings-button" is 48 pt wide and 48 pt tall within 0.5 pt
- **AND** "location-button" is 48 pt wide and 48 pt tall within 0.5 pt
- **AND** the pixel of "settings-button" at 4, 24 pt has the colour "#FFFFFF" within 2 per channel
- **AND** the pixel of "location-button" at 4, 24 pt has the colour "#FFFFFF" within 2 per channel
- **AND** "settings-button" shows the icon "settings"

#### Scenario: The attribution button is a 32 pt circle in a 48 pt touch box
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **AND** the app settles
- **WHEN** the clock advances by 5.5 s
- **THEN** "attribution-button" spans x 16 to 48 and y 498 to 530 pt within 0.5 pt
- **AND** the touch box of "attribution-button" spans x 8 to 56 and y 490 to 538 pt within 0.5 pt
- **AND** "attribution-button" shows the icon "info"

#### Scenario: The overlay toggle is as wide as the column with an Ink outline
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **WHEN** the app is launched
- **THEN** "overlay-toggle" is 344 pt wide and 48 pt tall within 0.5 pt
- **AND** the pixel of "overlay-toggle" at 86, 0.5 pt has the colour "#14202B" within 8 per channel

### Requirement: UI-12 Floating elements: cards and the panel
The status card MUST be as wide as its content, at most the column, with 12 pt corners and padding 8 pt / 12 pt; the attribution card and the first-run hint as wide as the column. In the compact layout the panel MUST span the window's full width, docked to its bottom edge, with 16 pt top corners; in the wide layout it is W wide and floating. Floating elements MUST be opaque: nothing over the map is translucent except the overlay and the accuracy circle.

#### Scenario: The status card's legend swatch is opaque Shade
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **THEN** "overlay-status-card" spans y 144 to 200 pt within 0.5 pt
- **AND** the text of "overlay-notice" is "Zoom in to see sun and shade"
- **AND** the text of "overlay-notice" is set in "Atkinson Hyperlegible Next" at 14 pt with weight 600
- **AND** the pixel of "legend-shade" at 8, 8 pt has the colour "#3A6496" within 2 per channel

#### Scenario: The attribution card and the first-run hint are as wide as the column
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **WHEN** the app is launched
- **THEN** "first-run-hint" spans x 8 to 352 pt within 0.5 pt
- **WHEN** the user taps "first-run-hint-got-it"
- **AND** the user taps "attribution-button"
- **THEN** "attribution" spans x 8 to 352 pt within 0.5 pt

#### Scenario: The compact panel is docked across the window's full width
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** "sun-panel" spans x 0 to 360 and y 546 to 800 pt within 0.5 pt
- **AND** the pixel of "sun-panel" at 180, 6 pt has the colour "#FFFFFF" within 2 per channel

#### Scenario: The wide panel floats in the left column
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 800 × 360 pt
- **AND** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** "sun-panel" spans x 8 to 368 and y 132 to 352 pt within 0.5 pt

#### Scenario: A card over the overlay is opaque
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the current time is "2025-12-21 02:00"
- **AND** the stored last view is 46.8182, 8.2275 at zoom 12
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **WHEN** the app settles
- **THEN** "attribution" spans y 186 to 250 pt within 0.5 pt
- **AND** the pixel of "attribution" at 4, 32 pt has the colour "#FFFFFF" within 2 per channel
- **AND** the overlay is drawn "shade" at -100 pt right and 100 pt down from the crosshair

### Requirement: UI-12 Floating elements: notices, debug box and shadows
Transient notices MUST be at least 48 pt tall, as wide as their content, at most min(safe area width − 16 pt, 600 pt), with Ink fill and 10 pt corners. The debug box SHALL have 10 pt corners, padding 6 pt / 8 pt and one line per value in Mono Ink. The floating shadow MUST be #3314202B offset 2 pt down with an 8 pt blur, the docked shadow #2914202B offset 2 pt up with a 12 pt blur; a shadow is not part of its element's size or touch box.

#### Scenario: A transient notice is an Ink card at least 48 pt tall
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** location access is "refused for good"
- **AND** the app is launched
- **WHEN** the user taps "location-button"
- **THEN** "location-notice" is shown
- **AND** the pixel of "location-notice" at 4, 24 pt has the colour "#14202B" within 8 per channel

#### Scenario: The debug box uses Atkinson Hyperlegible Mono
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Timings" is "on"
- **WHEN** the app is launched
- **THEN** "debug-box" is shown
- **AND** the text of "debug-box" is set in "Atkinson Hyperlegible Mono" at 12 pt with weight 500

#### Scenario: Manual check: floating and docked shadows
- **PLATFORMS** @android @ios @web
- **GIVEN** Sunshine on the platform's reference device in a portrait window, with plain light map tiles around the Settings button and the information panel
- **WHEN** the person takes a screenshot and zooms into the Settings button and the panel's top edge
- **THEN** a soft dark shadow lies below the Settings button, about 2 pt lower than the button and fading out over about 8 pt, with none above it; a soft dark shadow lies above the docked panel, fading out over about 12 pt; the button and panel themselves keep their 48 pt and docked sizes, and no page or dialog other than the platform's own dialogs shows a shadow

### Requirement: UI-13 Layouts
The map screen MUST use the compact layout when the window is in portrait (w ≤ h) and w < 600 pt, and in every window in which W < 240 pt or Wr < 240 pt; it MUST use the wide layout in every other window, and choose again at every change of the window's size. The layout is observed through the place of the overlay toggle: row 2 of the top column in the compact layout, the top of the right column in the wide layout, within ±0.5 pt.

#### Scenario: 360 × 800 pt with T 24 and B 34 is compact
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **WHEN** the app is launched
- **THEN** "overlay-toggle" spans x 8 to 352 and y 88 to 136 pt within 0.5 pt

#### Scenario: 400 × 850 pt with T 24 and B 34 is compact
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 400 × 850 pt with the insets top 24, bottom 34, left 0 and right 0
- **WHEN** the app is launched
- **THEN** "overlay-toggle" spans x 8 to 392 and y 88 to 136 pt within 0.5 pt

#### Scenario: 412 × 915 pt with T 24 and B 34 is compact
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 412 × 915 pt with the insets top 24, bottom 34, left 0 and right 0
- **WHEN** the app is launched
- **THEN** "overlay-toggle" spans x 8 to 404 and y 88 to 136 pt within 0.5 pt

#### Scenario: 599 × 960 pt with T 24 is compact
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 599 × 960 pt with the insets top 24, bottom 0, left 0 and right 0
- **WHEN** the app is launched
- **THEN** "overlay-toggle" spans x 8 to 591 and y 88 to 136 pt within 0.5 pt

#### Scenario: 600 × 960 pt with T 24 is wide with W and Wr of 260 pt
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 600 × 960 pt with the insets top 24, bottom 0, left 0 and right 0
- **WHEN** the app is launched
- **THEN** "overlay-toggle" spans x 332 to 592 and y 32 to 80 pt within 0.5 pt
- **AND** "sun-panel" spans x 8 to 268 pt within 0.5 pt

#### Scenario: 820 × 1180 pt with T 24 and B 20 is wide with W and Wr of 360 pt
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 820 × 1180 pt with the insets top 24, bottom 20, left 0 and right 0
- **WHEN** the app is launched
- **THEN** "overlay-toggle" spans x 452 to 812 and y 32 to 80 pt within 0.5 pt
- **AND** "sun-panel" spans x 8 to 368 pt within 0.5 pt

#### Scenario: 800 × 360 pt is wide with W and Wr of 360 pt
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 800 × 360 pt
- **WHEN** the app is launched
- **THEN** "overlay-toggle" spans x 432 to 792 and y 8 to 56 pt within 0.5 pt
- **AND** "sun-panel" spans x 8 to 368 pt within 0.5 pt

#### Scenario: 732 × 412 pt with L 48 is wide with W 278 pt and Wr 326 pt
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 732 × 412 pt with the insets top 0, bottom 0, left 48 and right 0
- **WHEN** the app is launched
- **THEN** "overlay-toggle" spans x 398 to 724 and y 8 to 56 pt within 0.5 pt
- **AND** "sun-panel" spans x 56 to 334 pt within 0.5 pt

#### Scenario: 1280 × 800 pt is wide with W and Wr of 360 pt
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 1280 × 800 pt
- **WHEN** the app is launched
- **THEN** "overlay-toggle" spans x 912 to 1272 and y 8 to 56 pt within 0.5 pt
- **AND** "sun-panel" spans x 8 to 368 pt within 0.5 pt

#### Scenario: 640 × 360 pt without insets is wide with W and Wr of 280 pt
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 640 × 360 pt
- **WHEN** the app is launched
- **THEN** "overlay-toggle" spans x 352 to 632 and y 8 to 56 pt within 0.5 pt
- **AND** "sun-panel" spans x 8 to 288 pt within 0.5 pt

#### Scenario: 640 × 360 pt with L 48 is compact because W is 232 pt
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 640 × 360 pt with the insets top 0, bottom 0, left 48 and right 0
- **WHEN** the app is launched
- **THEN** "overlay-toggle" spans x 56 to 632 and y 64 to 112 pt within 0.5 pt
- **AND** "sun-panel" spans x 0 to 640 pt within 0.5 pt

#### Scenario: The layout is chosen again when the window grows from 599 to 600 pt wide
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 599 × 960 pt with the insets top 24, bottom 0, left 0 and right 0
- **AND** the app is launched
- **WHEN** the window is resized to 600 × 960 pt
- **THEN** "overlay-toggle" spans x 332 to 592 and y 32 to 80 pt within 0.5 pt
- **WHEN** the window is resized to 599 × 960 pt
- **THEN** "overlay-toggle" spans x 8 to 591 and y 88 to 136 pt within 0.5 pt

### Requirement: UI-14 Compact layout: top column
In the compact layout the crosshair's box MUST span x w/2 − 16 to w/2 + 16 and y h/2 − 16 to h/2 + 16. The top column SHALL span x L + 8 to w − R − 8 (width C) from y T + 8, its items left-aligned and 8 pt apart: row 1 (48 pt: the search pill, C − 56 pt wide, 8 pt, the Settings button); row 2, the overlay toggle; the status card; the offline notice; the top card; the debug box. Positions that follow from the rules alone are checked within ±0.5 pt.

#### Scenario: 360 × 800 pt: crosshair, row 1 and toggle segments
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **WHEN** the app is launched
- **THEN** "crosshair" spans x 164 to 196 and y 384 to 416 pt within 0.5 pt
- **AND** "coordinates-label" spans x 8 to 296 and y 32 to 80 pt within 0.5 pt
- **AND** "settings-button" spans x 304 to 352 and y 32 to 80 pt within 0.5 pt
- **AND** "overlay-toggle" spans x 8 to 352 and y 88 to 136 pt within 0.5 pt
- **AND** "overlay-option-off" spans x 9.5 to 179.5 pt within 0.5 pt
- **AND** "overlay-option-sun-shade" spans x 180.5 to 350.5 pt within 0.5 pt

#### Scenario: 400 × 850 pt: crosshair, row 1 and toggle segments
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 400 × 850 pt with the insets top 24, bottom 34, left 0 and right 0
- **WHEN** the app is launched
- **THEN** "crosshair" spans x 184 to 216 and y 409 to 441 pt within 0.5 pt
- **AND** "coordinates-label" spans x 8 to 336 and y 32 to 80 pt within 0.5 pt
- **AND** "settings-button" spans x 344 to 392 and y 32 to 80 pt within 0.5 pt
- **AND** "overlay-option-off" spans x 9.5 to 199.5 pt within 0.5 pt
- **AND** "overlay-option-sun-shade" spans x 200.5 to 390.5 pt within 0.5 pt

#### Scenario: 412 × 915 pt: crosshair, row 1 and toggle segments
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 412 × 915 pt with the insets top 24, bottom 34, left 0 and right 0
- **WHEN** the app is launched
- **THEN** "crosshair" spans x 190 to 222 and y 441.5 to 473.5 pt within 0.5 pt
- **AND** "coordinates-label" spans x 8 to 348 and y 32 to 80 pt within 0.5 pt
- **AND** "settings-button" spans x 356 to 404 and y 32 to 80 pt within 0.5 pt
- **AND** "overlay-option-off" spans x 9.5 to 205.5 pt within 0.5 pt
- **AND** "overlay-option-sun-shade" spans x 206.5 to 402.5 pt within 0.5 pt

#### Scenario: The status card without a notice below the toggle
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the current time is "2025-12-21 02:00"
- **AND** the stored last view is 46.8182, 8.2275 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **WHEN** the app settles
- **THEN** "overlay-notice" is not shown
- **AND** "overlay-status-card" spans y 144 to 178 pt within 0.5 pt

#### Scenario: The status card with a one-line notice below the toggle
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **THEN** the text of "overlay-notice" is "Zoom in to see sun and shade"
- **AND** "overlay-status-card" spans y 144 to 200 pt within 0.5 pt

#### Scenario: The offline notice below a status card without a notice
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the device is offline
- **AND** the current time is "2025-12-21 02:00"
- **AND** the stored last view is 46.8182, 8.2275 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **WHEN** the app settles
- **THEN** "overlay-status-card" spans y 144 to 178 pt within 0.5 pt
- **AND** "offline-notice" spans y 186 to 216 pt within 0.5 pt

#### Scenario: The offline notice below a status card with a notice
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the device is offline
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **THEN** "overlay-status-card" spans y 144 to 200 pt within 0.5 pt
- **AND** "offline-notice" spans y 208 to 238 pt within 0.5 pt

#### Scenario: The same top column items in a 412 × 915 pt window
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 412 × 915 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the device is offline
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **THEN** "overlay-status-card" spans y 144 to 200 pt within 0.5 pt
- **AND** "offline-notice" spans y 208 to 238 pt within 0.5 pt

#### Scenario: At launch offline, the offline notice and the attribution card below it
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the device is offline
- **AND** the stored setting "First-run hint" is "dismissed"
- **WHEN** the app is launched
- **THEN** "offline-notice" spans y 144 to 174 pt within 0.5 pt
- **AND** "attribution" spans y 182 to 246 pt within 0.5 pt

#### Scenario: At launch offline, the first-run hint below the offline notice
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 400 × 850 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the device is offline
- **WHEN** the app is launched
- **THEN** "offline-notice" spans y 144 to 174 pt within 0.5 pt
- **AND** "first-run-hint" spans y 182 to 346 pt within 0.5 pt

#### Scenario: At launch online, the attribution card below the toggle
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 400 × 850 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the stored setting "First-run hint" is "dismissed"
- **WHEN** the app is launched
- **THEN** "attribution" spans y 144 to 208 pt within 0.5 pt

#### Scenario: At launch online, the first-run hint below the toggle
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **WHEN** the app is launched
- **THEN** "first-run-hint" spans y 144 to 308 pt within 0.5 pt

#### Scenario: An attribution card reopened below the status card with a notice and the offline notice
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the device is offline
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **AND** the clock advances by 5.5 s
- **AND** the user taps "overlay-option-sun-shade"
- **WHEN** the user taps "attribution-button"
- **THEN** "overlay-status-card" spans y 144 to 200 pt within 0.5 pt
- **AND** "offline-notice" spans y 208 to 238 pt within 0.5 pt
- **AND** "attribution" spans y 246 to 310 pt within 0.5 pt

### Requirement: UI-14 Compact layout: room above the crosshair
The top column's lowest item MUST end at least 8 pt above the crosshair's box (y ≤ h/2 − 24). When its items do not fit they SHALL give way in this order: the debug box loses its lowest lines; the top card takes the room left and scrolls, down to 32 pt (attribution card) or 42 pt (hint); the status card does the same, down to 34 pt; the top card is not shown; the status card is not shown. Row 1, row 2 and the offline notice keep their size. A top card not shown for lack of room keeps its state.

#### Scenario: 360 × 800 pt, the worst case: the debug box keeps two lines and ends before the crosshair's room ends
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the device is offline
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the stored setting "Timings" is "on"
- **AND** the app is launched
- **AND** the clock advances by 5.5 s
- **AND** the user taps "overlay-option-sun-shade"
- **WHEN** the user taps "attribution-button"
- **THEN** "attribution" spans y 246 to 310 pt within 0.5 pt
- **AND** "debug-box" spans y 318 to 362 pt within 0.5 pt
- **AND** the text of "debug-box" is shown on 2 lines

#### Scenario: 640 × 360 pt with L 48, offline: neither the status card nor a top card fits
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 640 × 360 pt with the insets top 0, bottom 0, left 48 and right 0
- **AND** the device is offline
- **AND** the current time is "2025-12-21 02:00"
- **AND** the stored last view is 46.8182, 8.2275 at zoom 12
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **WHEN** the app settles
- **THEN** "coordinates-label" spans x 56 to 576 and y 8 to 56 pt within 0.5 pt
- **AND** "settings-button" spans x 584 to 632 and y 8 to 56 pt within 0.5 pt
- **AND** "overlay-toggle" spans x 56 to 632 and y 64 to 112 pt within 0.5 pt
- **AND** "overlay-option-off" spans x 57.5 to 343.5 pt within 0.5 pt
- **AND** "offline-notice" spans y 120 to 150 pt within 0.5 pt
- **AND** "overlay-status-card" is not shown
- **AND** "attribution" is not shown
- **AND** "sun-panel" spans y 214 to 360 pt within 0.5 pt
- **AND** "location-button" spans y 158 to 206 pt within 0.5 pt

#### Scenario: 640 × 360 pt with L 48: a status card without a notice fits
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 640 × 360 pt with the insets top 0, bottom 0, left 48 and right 0
- **AND** the current time is "2025-12-21 02:00"
- **AND** the stored last view is 46.8182, 8.2275 at zoom 12
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **AND** the clock advances by 5.5 s
- **AND** the user taps "overlay-option-sun-shade"
- **WHEN** the app settles
- **THEN** "overlay-status-card" spans y 120 to 154 pt within 0.5 pt
- **AND** "sun-panel" spans y 218 to 360 pt within 0.5 pt
- **AND** "location-button" spans y 162 to 210 pt within 0.5 pt
- **AND** "sun-panel" can be scrolled

#### Scenario: 640 × 360 pt with L 48: a status card with its notice takes the room left and scrolls
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 640 × 360 pt with the insets top 0, bottom 0, left 48 and right 0
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **AND** the clock advances by 5.5 s
- **WHEN** the user taps "overlay-option-sun-shade"
- **THEN** "overlay-status-card" spans y 120 to 156 pt within 0.5 pt
- **AND** "overlay-status-card" can be scrolled
- **AND** "sun-panel" spans y 220 to 360 pt within 0.5 pt
- **AND** "location-button" spans y 164 to 212 pt within 0.5 pt

#### Scenario: 640 × 360 pt with L 48: at launch the attribution card takes the room left and scrolls
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 640 × 360 pt with the insets top 0, bottom 0, left 48 and right 0
- **AND** the stored setting "First-run hint" is "dismissed"
- **WHEN** the app is launched
- **THEN** "attribution" spans y 120 to 156 pt within 0.5 pt
- **AND** "attribution" can be scrolled
- **AND** "sun-panel" spans y 220 to 360 pt within 0.5 pt

#### Scenario: 640 × 360 pt with L 48: the first-run hint does not fit and stays undismissed
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 640 × 360 pt with the insets top 0, bottom 0, left 48 and right 0
- **WHEN** the app is launched
- **THEN** "first-run-hint" is not shown
- **AND** "attribution" is not shown
- **AND** "sun-panel" spans y 204 to 360 pt within 0.5 pt
- **AND** "location-button" spans y 148 to 196 pt within 0.5 pt
- **WHEN** the window is resized to 640 × 800 pt
- **THEN** "first-run-hint" is shown

### Requirement: UI-14 Compact layout: information panel
The panel MUST be docked to the window's bottom edge across its full width, with an inner width of w − L − R − 32 pt. Its height SHALL be its content's height plus its padding, but its top MUST stay at least 8 pt below the crosshair's box (y ≥ h/2 + 24) and at least 64 pt below the top column's lowest item; where the content is taller, the panel takes the room left and its content scrolls below the pinned date/time row. Positions that follow from the rules alone are checked within ±0.5 pt.

#### Scenario: 360 × 800 pt, case (a): the panel starts at y 546
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the text of "sunshine-headline" is shown on 1 lines
- **AND** "sun-panel" spans y 546 to 800 pt within 0.5 pt
- **AND** "sun-panel" cannot be scrolled

#### Scenario: 400 × 850 pt, case (a): the panel starts at y 596
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 400 × 850 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the text of "sunshine-headline" is shown on 1 lines
- **AND** "sun-panel" spans y 596 to 850 pt within 0.5 pt

#### Scenario: 412 × 915 pt, case (a): the panel starts at y 661
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 412 × 915 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the text of "sunshine-headline" is shown on 1 lines
- **AND** "sun-panel" spans y 661 to 915 pt within 0.5 pt

#### Scenario: 360 × 800 pt, case (b): the panel is 276 pt tall and starts at y 524 without scrolling
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth and 30.0° in the sectors "170-175, 195-200"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the text of "sunshine-headline" is shown on 2 lines
- **AND** "sun-panel" spans y 524 to 800 pt within 0.5 pt
- **AND** "sun-panel" cannot be scrolled

#### Scenario: 360 × 800 pt, case (b) with B 24: the panel starts at y 534
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 24, left 0 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth and 30.0° in the sectors "170-175, 195-200"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the text of "sunshine-headline" is shown on 2 lines
- **AND** "sun-panel" spans y 534 to 800 pt within 0.5 pt

#### Scenario: 400 × 850 pt, case (b): the panel starts at y 574, 149 pt below the crosshair's centre
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 400 × 850 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth and 30.0° in the sectors "170-175, 195-200"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the text of "sunshine-headline" is shown on 2 lines
- **AND** "sun-panel" spans y 574 to 850 pt within 0.5 pt

#### Scenario: 412 × 915 pt, case (b): the panel starts at y 639, 181.5 pt below the crosshair's centre
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 412 × 915 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth and 30.0° in the sectors "170-175, 195-200"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the text of "sunshine-headline" is shown on 2 lines
- **AND** "sun-panel" spans y 639 to 915 pt within 0.5 pt

#### Scenario: 360 × 800 pt, case (c): the panel is 324 pt tall and starts at y 476
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the stored last view is -46.7, -11.6 at zoom 10
- **AND** the current time is "2025-12-21 02:30"
- **AND** the app is launched
- **AND** the user taps "date-button"
- **AND** the user picks the date "2027-10-31" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **WHEN** the app settles
- **THEN** the text of "date-button" is "Sunday 31 Oct 2027"
- **AND** the text of "selected-time" is "02:30 UTC+2"
- **AND** the text of "sunshine-headline" is shown on 2 lines
- **AND** "sun-panel" spans y 476 to 800 pt within 0.5 pt

#### Scenario: 400 × 850 pt with a three-line headline: the panel starts at y 549
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 400 × 850 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth and 30.0° in the sectors "160-165, 180-185, 200-205"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the text of "sunshine-headline" is shown on 3 lines
- **AND** "sun-panel" spans y 549 to 850 pt within 0.5 pt

#### Scenario: 360 × 800 pt, case (b) with the details expanded: the panel stops at y 424 and scrolls below the pinned row
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth and 30.0° in the sectors "170-175, 195-200"
- **AND** the stored setting "Details" is "expanded"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** "sun-panel" spans y 424 to 800 pt within 0.5 pt
- **AND** "sun-panel" can be scrolled
- **AND** "date-button" spans y 440 to 480 pt within 0.5 pt
- **WHEN** the user scrolls "sun-panel" by 100 pt
- **THEN** "date-button" spans y 440 to 480 pt within 0.5 pt
- **AND** the scroll position of "sun-panel" is 100 pt within 0.5 pt

### Requirement: UI-14 Compact layout: buttons above the panel
The location button MUST sit with its right edge at x w − R − 8 and its bottom 8 pt above the panel's top; the attribution button, while shown, with its touch box at x L + 8 to L + 56 and the touch box's bottom 8 pt above the panel's top. Both SHALL move with the panel's top. Positions that follow from the rules alone are checked within ±0.5 pt.

#### Scenario: 360 × 800 pt, case (b): the location and attribution buttons above the panel
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth and 30.0° in the sectors "170-175, 195-200"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **AND** the app settles
- **WHEN** the clock advances by 5.5 s
- **THEN** "location-button" spans x 304 to 352 and y 468 to 516 pt within 0.5 pt
- **AND** the touch box of "attribution-button" spans x 8 to 56 and y 468 to 516 pt within 0.5 pt
- **AND** "attribution-button" spans x 16 to 48 and y 476 to 508 pt within 0.5 pt

#### Scenario: 400 × 850 pt, case (b): the location button above the panel
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 400 × 850 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth and 30.0° in the sectors "170-175, 195-200"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** "location-button" spans x 344 to 392 and y 518 to 566 pt within 0.5 pt

#### Scenario: 412 × 915 pt, case (b): the location button above the panel
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 412 × 915 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth and 30.0° in the sectors "170-175, 195-200"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** "location-button" spans x 356 to 404 and y 583 to 631 pt within 0.5 pt

#### Scenario: The buttons move with the panel's top when the details expand
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth and 30.0° in the sectors "170-175, 195-200"
- **AND** reduce motion is on
- **AND** the app is launched
- **AND** the app settles
- **WHEN** the user taps "details-toggle"
- **THEN** "sun-panel" spans y 424 to 800 pt within 0.5 pt
- **AND** "location-button" spans x 304 to 352 and y 368 to 416 pt within 0.5 pt

### Requirement: UI-15 Crosshair
The crosshair MUST be drawn at the centre of the map in a 32 × 32 pt box: a horizontal and a vertical line through the centre, each reaching 16 pt from the centre on both sides, each Ink 2 pt wide drawn on a Paper line 5 pt wide, with round ends. It SHALL NOT be a touch target: taps on it reach the map. Positions are checked within ±0.5 pt; colours of pixels within 8 per channel.

#### Scenario: The crosshair is an Ink cross on a Paper cross in a 32 pt box
- **PLATFORMS** @android @ios @web
- **GIVEN** the device is offline
- **WHEN** the app is launched
- **THEN** "crosshair" spans x 184 to 216 and y 409 to 441 pt within 0.5 pt
- **AND** the pixel of "crosshair" at 26, 16 pt has the colour "#14202B" within 8 per channel
- **AND** the pixel of "crosshair" at 26, 17.75 pt has the colour "#FFFFFF" within 8 per channel
- **AND** the pixel of "crosshair" at 26, 19.5 pt has the colour "#E1E6EB" within 8 per channel
- **AND** the pixel of "crosshair" at 16, 6 pt has the colour "#14202B" within 8 per channel

#### Scenario: A double tap on the crosshair reaches the map
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user double-taps the map at 0 pt right and 0 pt down from the crosshair
- **AND** the app settles
- **THEN** the map zoom is 13 within 0.01
- **AND** the map centre is 46.6863, 7.8632 within 0.0001°

### Requirement: UI-16 Sun line: length
The sun line MUST start at the crosshair's centre and point towards the sun's azimuth, north up; its nominal length SHALL be 30 % of the map's shorter side. It MUST end 8 pt before the first floating element it would reach within its nominal length plus 8 pt, but MUST NOT be shorter than 40 pt, passing under an element less than 48 pt away. Lengths are checked within ±0.5 pt, or ±1 pt where the sun's azimuth tolerance (±0.2°, DOM-20) moves the end.

#### Scenario: Shorter side 400 pt, an element 60 pt from the centre in the line's direction: 52 pt
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 400 × 560 pt
- **AND** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the current time is "2025-12-21 12:25"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** "sun-panel" spans y 340 to 560 pt within 0.5 pt
- **AND** the sun line points to 180.0° within 1.0°
- **AND** the sun line is 52 pt long within 0.5 pt

#### Scenario: Shorter side 400 pt, an element 30 pt from the centre: 40 pt, passing under it
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 400 × 500 pt
- **AND** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the current time is "2025-12-21 12:25"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** "sun-panel" spans y 280 to 500 pt within 0.5 pt
- **AND** the sun line is 40 pt long within 0.5 pt
- **AND** the pixel at 200, 285 pt has the colour "#FFFFFF" within 8 per channel

#### Scenario: 411 × 891 pt, nothing in the line's way: 123.3 pt
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 411 × 891 pt
- **AND** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the sun line is 123.3 pt long within 1 pt

#### Scenario: 360 × 800 pt, azimuth 90°: from 180, 400 to 288, 400
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the current time is "2025-06-21 09:05"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the sun line points to 90.0° within 1.0°
- **AND** the sun line is "solid"
- **AND** the sun line is 108 pt long within 0.5 pt
- **AND** "sun-line" spans x 180 to 288 pt within 0.5 pt

#### Scenario: 360 × 800 pt, case (b): 108 pt
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth and 30.0° in the sectors "170-175, 195-200"
- **AND** the current time is "2025-12-21 12:25"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** "sun-panel" spans y 524 to 800 pt within 0.5 pt
- **AND** the sun line points to 180.0° within 1.0°
- **AND** the sun line is 108 pt long within 0.5 pt

#### Scenario: 360 × 800 pt, case (c), panel top y 476: 68 pt at azimuth 180°
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the stored last view is -46.7, -11.6 at zoom 10
- **AND** the current time is "2025-12-21 02:30"
- **AND** the app is launched
- **AND** the user taps "date-button"
- **AND** the user picks the date "2027-10-31" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **WHEN** the app settles
- **THEN** "sun-panel" spans y 476 to 800 pt within 0.5 pt
- **AND** the sun line points to 180.0° within 1.0°
- **AND** the sun line is 68 pt long within 0.5 pt

#### Scenario: 360 × 800 pt, case (b), details expanded, panel top y 424: 40 pt southward, its last 16 pt under the panel
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth and 30.0° in the sectors "170-175, 195-200"
- **AND** the current time is "2025-12-21 12:25"
- **AND** the stored setting "Details" is "expanded"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** "sun-panel" spans y 424 to 800 pt within 0.5 pt
- **AND** the sun line is "solid"
- **AND** the sun line is 40 pt long within 0.5 pt
- **AND** the pixel at 180, 420 pt has the colour "#FFC400" within 8 per channel
- **AND** the pixel at 180, 430 pt has the colour "#FFFFFF" within 8 per channel

#### Scenario: 400 × 850 pt, case (b) with the attribution card at launch: 120 pt northward and southward
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 400 × 850 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth and 30.0° in the sectors "170-175, 195-200"
- **AND** the current time is "2025-12-21 00:25"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** "attribution" spans y 144 to 208 pt within 0.5 pt
- **AND** the sun line points to 0.0° within 1.0°
- **AND** the sun line is 120 pt long within 0.5 pt
- **WHEN** the user taps "selected-time"
- **AND** the user sets the clock dialog to "12:25"
- **AND** the user taps "time-dialog-ok"
- **THEN** the sun line points to 180.0° within 1.0°
- **AND** the sun line is 120 pt long within 0.5 pt

#### Scenario: 400 × 850 pt with a three-line headline, panel top y 549: 116 pt southward
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 400 × 850 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth and 30.0° in the sectors "160-165, 180-185, 200-205"
- **AND** the current time is "2025-12-21 12:25"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** "sun-panel" spans y 549 to 850 pt within 0.5 pt
- **AND** the sun line points to 180.0° within 1.0°
- **AND** the sun line is 116 pt long within 0.5 pt

#### Scenario: 400 × 850 pt, the first-run hint at y 144–308: 109 pt northward
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 400 × 850 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the current time is "2025-12-21 00:25"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** "first-run-hint" spans y 144 to 308 pt within 0.5 pt
- **AND** the sun line points to 0.0° within 1.0°
- **AND** the sun line is 109 pt long within 0.5 pt

#### Scenario: 400 × 850 pt, the first-run hint at y 182–346 below the offline notice: 71 pt northward
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 400 × 850 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the device is offline
- **AND** the current time is "2025-12-21 00:25"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** "first-run-hint" spans y 182 to 346 pt within 0.5 pt
- **AND** the sun line points to 0.0° within 1.0°
- **AND** the sun line is 71 pt long within 0.5 pt

#### Scenario: 400 × 850 pt, an attribution card reopened at y 246–310: 107 pt northward
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 400 × 850 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the device is offline
- **AND** the current time is "2025-12-21 00:25"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **AND** the clock advances by 5.5 s
- **AND** the user taps "overlay-option-sun-shade"
- **WHEN** the user taps "attribution-button"
- **THEN** "attribution" spans y 246 to 310 pt within 0.5 pt
- **AND** the sun line points to 0.0° within 1.0°
- **AND** the sun line is 107 pt long within 0.5 pt

#### Scenario: 412 × 915 pt, case (b): 123.6 pt
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 412 × 915 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth and 30.0° in the sectors "170-175, 195-200"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** "sun-panel" spans y 639 to 915 pt within 0.5 pt
- **AND** the sun line is 123.6 pt long within 0.5 pt

#### Scenario: 800 × 360 pt (wide), case (b): 108 pt southward, 56 pt at 210°, 40 pt at 225°, 270° and 315°
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 800 × 360 pt
- **AND** the horizon of every location is a complete 10.0° at every azimuth and 30.0° in the sectors "170-175, 195-200"
- **AND** the current time is "2025-12-21 12:25"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** "sun-panel" spans y 110 to 352 pt within 0.5 pt
- **AND** the sun line points to 180.0° within 1.0°
- **AND** the sun line is 108 pt long within 0.5 pt
- **WHEN** the user taps "selected-time"
- **AND** the user sets the clock dialog to "14:33"
- **AND** the user taps "time-dialog-ok"
- **THEN** the sun line points to 210.0° within 1.0°
- **AND** the sun line is 56 pt long within 1 pt
- **WHEN** the user taps "selected-time"
- **AND** the user sets the clock dialog to "15:45"
- **AND** the user taps "time-dialog-ok"
- **THEN** the sun line points to 225.0° within 1.0°
- **AND** the sun line is 40 pt long within 0.5 pt
- **WHEN** the user taps "selected-time"
- **AND** the user sets the clock dialog to "20:01"
- **AND** the user taps "time-dialog-ok"
- **THEN** the sun line points to 270.0° within 1.0°
- **AND** the sun line is 40 pt long within 0.5 pt
- **WHEN** the user taps "selected-time"
- **AND** the user sets the clock dialog to "22:57"
- **AND** the user taps "time-dialog-ok"
- **THEN** the sun line points to 315.0° within 1.0°
- **AND** the sun line is 40 pt long within 0.5 pt

#### Scenario: 800 × 360 pt, Sun & shade, the status card without a notice at y 64–98: 80 pt towards its lower left corner
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 800 × 360 pt
- **AND** the current time is "2025-12-21 01:03"
- **AND** the stored last view is 46.8182, 8.2275 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **WHEN** the app settles
- **THEN** "overlay-status-card" spans y 64 to 98 pt within 0.5 pt
- **AND** the sun line points to 21.3° within 1.0°
- **AND** the sun line is 80 pt long within 1 pt

#### Scenario: 800 × 360 pt, the status card with a one-line notice at y 64–120: 76.9 pt at azimuth 45°
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 800 × 360 pt
- **AND** the current time is "2025-12-21 01:54"
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **THEN** "overlay-status-card" spans y 64 to 120 pt within 0.5 pt
- **AND** the sun line points to 45.0° within 1.0°
- **AND** the sun line is 76.9 pt long within 1 pt

#### Scenario: 732 × 412 pt with L 48 (wide): nominal 123.6 pt
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 732 × 412 pt with the insets top 0, bottom 0, left 48 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the current time is "2025-12-21 12:25"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the sun line points to 180.0° within 1.0°
- **AND** the sun line is 123.6 pt long within 0.5 pt

#### Scenario: 1280 × 800 pt (wide): 240 pt
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 1280 × 800 pt
- **AND** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the sun line is 240 pt long within 0.5 pt

#### Scenario: 820 × 1180 pt (wide): 246 pt
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 820 × 1180 pt with the insets top 24, bottom 20, left 0 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the sun line is 246 pt long within 0.5 pt

### Requirement: UI-16 Sun line: look and style
The sun line MUST be a Sun line 3 pt wide drawn on an Ink line 6 pt wide, with flat ends, its pattern starting at the crosshair's centre. Its style SHALL follow SUN-9: solid; dashed with dashes 8 pt drawn and 6 pt gaps; dotted with dots 2 pt drawn and 6 pt gaps. Colours of pixels are checked within 8 per channel, over plain white map tiles.

#### Scenario: A solid sun line is Sun with an Ink edge
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the current time is "2025-12-21 12:25"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the sun line is "solid"
- **AND** the sun line points to 180.0° within 1.0°
- **AND** the pixel at 200, 455 pt has the colour "#FFC400" within 8 per channel
- **AND** the pixel at 202.25, 455 pt has the colour "#14202B" within 8 per channel
- **AND** the pixel at 204, 455 pt has the colour "#FFFFFF" within 8 per channel

#### Scenario: A dashed sun line has 8 pt dashes and 6 pt gaps from the centre
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 30.0° at every azimuth
- **AND** the current time is "2025-12-21 12:25"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the sun line is "dashed"
- **AND** the pixel at 200, 450 pt has the colour "#FFFFFF" within 8 per channel
- **AND** the pixel at 200, 455 pt has the colour "#FFC400" within 8 per channel

#### Scenario: A dotted sun line has 2 pt dots and 6 pt gaps from the centre
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "tiles.mapterhorn.com" fails every request with a network error
- **AND** the current time is "2025-12-21 12:25"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the sun line is "dotted"
- **AND** the pixel at 200, 450 pt has the colour "#FFC400" within 8 per channel
- **AND** the pixel at 200, 453 pt has the colour "#FFFFFF" within 8 per channel

### Requirement: UI-17 Wide layout: columns
In the wide layout the left column MUST be W = min(360 pt, w/2 − L − 40 pt) wide, spanning x L + 8 to L + 8 + W, and the right column Wr = min(360 pt, w/2 − R − 40 pt) wide, spanning x w − R − 8 − Wr to w − R − 8. The left column SHALL hold row 1, the offline notice, the top card and the debug box from y T + 8, and the panel with its bottom at y h − B − 8; the right column the toggle and the status card from y T + 8, and the buttons at its bottom. Positions are checked within ±0.5 pt.

#### Scenario: 800 × 360 pt without insets
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 800 × 360 pt
- **AND** the horizon of every location is a complete 10.0° at every azimuth and 30.0° in the sectors "170-175, 195-200"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **AND** the app settles
- **WHEN** the clock advances by 5.5 s
- **THEN** "crosshair" spans x 384 to 416 pt within 0.5 pt
- **AND** "coordinates-label" spans x 8 to 312 and y 8 to 56 pt within 0.5 pt
- **AND** "settings-button" spans x 320 to 368 and y 8 to 56 pt within 0.5 pt
- **AND** "overlay-toggle" spans x 432 to 792 and y 8 to 56 pt within 0.5 pt
- **AND** "overlay-option-off" spans x 433.5 to 611.5 pt within 0.5 pt
- **AND** "overlay-option-sun-shade" spans x 612.5 to 790.5 pt within 0.5 pt
- **AND** "sun-panel" spans x 8 to 368 and y 110 to 352 pt within 0.5 pt
- **AND** "time-tape" spans x 24 to 352 pt within 0.5 pt
- **AND** "location-button" spans x 744 to 792 and y 304 to 352 pt within 0.5 pt
- **AND** the touch box of "attribution-button" spans x 688 to 736 and y 304 to 352 pt within 0.5 pt

#### Scenario: 732 × 412 pt with L 48
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 732 × 412 pt with the insets top 0, bottom 0, left 48 and right 0
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **WHEN** the clock advances by 5.5 s
- **THEN** "crosshair" spans x 350 to 382 pt within 0.5 pt
- **AND** "coordinates-label" spans x 56 to 278 and y 8 to 56 pt within 0.5 pt
- **AND** "settings-button" spans x 286 to 334 and y 8 to 56 pt within 0.5 pt
- **AND** "overlay-toggle" spans x 398 to 724 and y 8 to 56 pt within 0.5 pt
- **AND** "overlay-option-off" spans x 399.5 to 560.5 pt within 0.5 pt
- **AND** "overlay-option-sun-shade" spans x 561.5 to 722.5 pt within 0.5 pt
- **AND** "sun-panel" spans x 56 to 334 pt within 0.5 pt
- **AND** "location-button" spans x 676 to 724 and y 356 to 404 pt within 0.5 pt
- **AND** the touch box of "attribution-button" spans x 620 to 668 and y 356 to 404 pt within 0.5 pt

#### Scenario: 1280 × 800 pt without insets
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 1280 × 800 pt
- **AND** the horizon of every location is a complete 10.0° at every azimuth and 30.0° in the sectors "170-175, 195-200"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **AND** the app settles
- **WHEN** the clock advances by 5.5 s
- **THEN** "crosshair" spans x 624 to 656 pt within 0.5 pt
- **AND** "coordinates-label" spans x 8 to 312 and y 8 to 56 pt within 0.5 pt
- **AND** "settings-button" spans x 320 to 368 and y 8 to 56 pt within 0.5 pt
- **AND** "overlay-toggle" spans x 912 to 1272 and y 8 to 56 pt within 0.5 pt
- **AND** "sun-panel" spans x 8 to 368 and y 550 to 792 pt within 0.5 pt
- **AND** "location-button" spans x 1224 to 1272 and y 744 to 792 pt within 0.5 pt
- **AND** the touch box of "attribution-button" spans x 1168 to 1216 and y 744 to 792 pt within 0.5 pt

#### Scenario: 820 × 1180 pt with T 24 and B 20: row 1 and the toggle span y 32–80
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 820 × 1180 pt with the insets top 24, bottom 20, left 0 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth and 30.0° in the sectors "170-175, 195-200"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **AND** the app settles
- **WHEN** the clock advances by 5.5 s
- **THEN** "crosshair" spans x 394 to 426 pt within 0.5 pt
- **AND** "coordinates-label" spans x 8 to 312 and y 32 to 80 pt within 0.5 pt
- **AND** "settings-button" spans x 320 to 368 and y 32 to 80 pt within 0.5 pt
- **AND** "overlay-toggle" spans x 452 to 812 and y 32 to 80 pt within 0.5 pt
- **AND** "sun-panel" spans x 8 to 368 and y 910 to 1152 pt within 0.5 pt
- **AND** "location-button" spans x 764 to 812 and y 1104 to 1152 pt within 0.5 pt
- **AND** the touch box of "attribution-button" spans x 708 to 756 and y 1104 to 1152 pt within 0.5 pt

#### Scenario: 732 × 412 pt with L 48: the coordinates get 166 pt
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 732 × 412 pt with the insets top 0, bottom 0, left 48 and right 0
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "coordinates-label" is "46.6863° N, 7.8632° E"
- **AND** the text of "coordinates-label" is shown on 1 lines
- **AND** "coordinates-label" is 222 pt wide and 48 pt tall within 0.5 pt

#### Scenario: 732 × 412 pt with L 48: Swiss grid LV95 fits on one line
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 732 × 412 pt with the insets top 0, bottom 0, left 48 and right 0
- **AND** the stored setting "Coordinates" is "Swiss grid LV95"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "coordinates-label" is "2'632'479, 1'170'652"
- **AND** the text of "coordinates-label" is shown on 1 lines

#### Scenario: 732 × 412 pt with L 48: degrees, minutes, seconds wrap after the comma within the 48 pt pill
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 732 × 412 pt with the insets top 0, bottom 0, left 48 and right 0
- **AND** the stored setting "Coordinates" is "Degrees, minutes, seconds"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "coordinates-label" is shown on 2 lines
- **AND** line 1 of "coordinates-label" is "46°41′10.7″ N,"
- **AND** line 2 of "coordinates-label" is "7°51′47.5″ E"
- **AND** "coordinates-label" is 222 pt wide and 48 pt tall within 0.5 pt

### Requirement: UI-17 Wide layout: when the groups meet
Within each column the top group MUST end at least 8 pt above the bottom elements. In the left column, step by step: the debug box loses its lowest lines; the top card takes the room left and scrolls, down to its minimum; the panel takes the room left and its content scrolls below the pinned date/time row; the top card is not shown. In the right column the status card SHALL take the room left and scroll, down to 34 pt, and is otherwise not shown. Positions are checked within ±0.5 pt.

#### Scenario: 800 × 360 pt at launch: the attribution card gets 38 of its 64 pt and scrolls
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 800 × 360 pt
- **AND** the horizon of every location is a complete 10.0° at every azimuth and 30.0° in the sectors "170-175, 195-200"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** "attribution" spans y 64 to 102 pt within 0.5 pt
- **AND** "attribution" can be scrolled
- **AND** "sun-panel" spans y 110 to 352 pt within 0.5 pt

#### Scenario: 800 × 360 pt offline at launch: the attribution card keeps its minimum and the panel scrolls by 32 pt
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 800 × 360 pt
- **AND** the horizon of every location is a complete 10.0° at every azimuth and 30.0° in the sectors "170-175, 195-200"
- **AND** the device is offline
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** "offline-notice" spans y 64 to 94 pt within 0.5 pt
- **AND** "attribution" spans y 102 to 134 pt within 0.5 pt
- **AND** "sun-panel" spans y 142 to 352 pt within 0.5 pt
- **AND** "sun-panel" can be scrolled

#### Scenario: 732 × 412 pt with L 48 on the terrain of Interlaken: a 315 pt panel with two date/time lines and a three-line headline
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 732 × 412 pt with the insets top 0, bottom 0, left 48 and right 0
- **AND** the elevation tiles of the set "T-INT" are served
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **AND** the app settles
- **WHEN** the clock advances by 5.5 s
- **THEN** the text of "sunshine-headline" is shown on 3 lines
- **AND** line 1 of "sunshine-headline" is "Sunshine"
- **AND** line 2 of "sunshine-headline" has the form "##:##–##:##,"
- **AND** line 3 of "sunshine-headline" has the form "##:##–##:##"
- **AND** "sun-panel" spans y 89 to 404 pt within 0.5 pt
- **AND** "sun-panel" cannot be scrolled

#### Scenario: 732 × 412 pt with L 48 at launch: the four-line attribution card keeps its minimum and the panel scrolls by 15 pt
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 732 × 412 pt with the insets top 0, bottom 0, left 48 and right 0
- **AND** the elevation tiles of the set "T-INT" are served
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** "attribution" spans y 64 to 96 pt within 0.5 pt
- **AND** "attribution" can be scrolled
- **AND** "sun-panel" spans y 104 to 404 pt within 0.5 pt
- **AND** "sun-panel" can be scrolled

#### Scenario: 1280 × 800 pt: the first-run hint above the panel
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 1280 × 800 pt
- **AND** the horizon of every location is a complete 10.0° at every azimuth and 30.0° in the sectors "170-175, 195-200"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** "first-run-hint" spans y 64 to 228 pt within 0.5 pt
- **AND** "sun-panel" spans y 550 to 792 pt within 0.5 pt

#### Scenario: A low wide window: the status card takes the room left above the location button and scrolls
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 800 × 170 pt
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **THEN** "location-button" spans y 114 to 162 pt within 0.5 pt
- **AND** "overlay-status-card" spans y 64 to 106 pt within 0.5 pt
- **AND** "overlay-status-card" can be scrolled

#### Scenario: A lower wide window: the status card does not fit and is not shown
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 800 × 160 pt
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **THEN** "location-button" spans y 104 to 152 pt within 0.5 pt
- **AND** "overlay-status-card" is not shown

### Requirement: UI-18 Information panel layout: parts and height
Within its padding the panel MUST hold, top to bottom at its inner width: the date/time row (48 pt per line); 8 pt, the state badge with the headline (max(28 pt, 25 pt × lines)); 12 pt, the time tape (56 pt); the footer row (48 pt) with the details toggle and the progress; 8 pt, the details while expanded. Expanded details SHALL add 220 pt, and 26 pt more with the whole-day text. In portrait windows of at least 360 × 800 pt with B ≤ 34 pt the panel MUST fit a two-line headline without scrolling.

#### Scenario: 400 × 850 pt, case (a): the parts of the panel from top to bottom
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** "sun-panel" spans y 630 to 850 pt within 0.5 pt
- **AND** "date-button" spans y 646 to 686 pt within 0.5 pt
- **AND** "now-button" spans y 646 to 686 pt within 0.5 pt
- **AND** "sun-state" spans y 698 to 726 pt within 0.5 pt
- **AND** "time-tape" spans x 16 to 384 and y 738 to 794 pt within 0.5 pt
- **AND** the text of "tape-progress" is "100 %"
- **AND** the text of "details-toggle" is "Details"
- **AND** "details-toggle" shows the icon "expand_more"

#### Scenario: 400 × 1000 pt: expanded details add 220 pt below the footer row
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 400 × 1000 pt
- **AND** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the stored setting "Details" is "expanded"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** "sun-panel" spans y 560 to 1000 pt within 0.5 pt
- **AND** "details-toggle" shows the icon "expand_less"
- **AND** "details-altitude" spans x 16 to 194 and y 780 to 816 pt within 0.5 pt
- **AND** "details-day-length" spans x 206 to 384 and y 780 to 816 pt within 0.5 pt
- **AND** "details-civil-dawn" spans y 912 to 948 pt within 0.5 pt
- **AND** "details-time-zone" spans x 16 to 384 and y 956 to 992 pt within 0.5 pt
- **AND** "details-whole-day" is not shown

#### Scenario: 400 × 1000 pt: the whole-day text adds 26 pt
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 400 × 1000 pt
- **AND** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the current time is "2025-06-21 12:00"
- **AND** the stored last view is 78.2232, 15.6267 at zoom 10
- **AND** the stored setting "Details" is "expanded"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the text of "details-whole-day" is "Sun above the horizon all day"
- **AND** "sun-panel" spans y 534 to 1000 pt within 0.5 pt
- **AND** "details-whole-day" spans x 16 to 384 pt within 0.5 pt
- **AND** "details-time-zone" spans y 956 to 992 pt within 0.5 pt

#### Scenario: 360 × 800 pt with B 34 pt: a two-line headline fits without scrolling
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth and 30.0° in the sectors "170-175, 195-200"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the text of "sunshine-headline" is shown on 2 lines
- **AND** "sun-panel" cannot be scrolled

### Requirement: UI-18 Information panel layout: date/time row
The date/time row MUST hold the date chip, 8 pt, the time chip, at least 8 pt, and `Now` at its right end. When they do not fit on one line, `Now` SHALL move to a second line at its right end; when the chips still do not fit, the time chip moves there too, at its left. The row grows by 48 pt per line and stays at the panel's top while the rest scrolls. Widths from text measurement are checked within ±1 pt, other positions within ±0.5 pt, line placement exactly.

#### Scenario: 360 × 800 pt on the terrain of Interlaken on 2025-12-21 at 12:00: chips, badge and headline
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the elevation tiles of the set "T-INT" are served
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the text of "date-button" is "Sunday 21 Dec"
- **AND** the text of "selected-time" is "12:00"
- **AND** "date-button" spans x 16 to 140.1 pt within 1 pt
- **AND** "selected-time" spans x 148.1 to 210.6 pt within 1 pt
- **AND** "now-button" spans x 290.2 to 344 pt within 1 pt
- **AND** "sun-state" spans x 16 to 95.5 pt within 1 pt
- **AND** "sunshine-headline" spans x 105.5 to 344 pt within 1 pt
- **AND** the times in "sunshine-headline" are "10:09, 14:51, 15:11, 15:52" within 5 min
- **AND** the text of "sunshine-headline" is shown on 2 lines
- **AND** line 1 of "sunshine-headline" has the form "Sunshine ##:##–##:##,"
- **AND** line 2 of "sunshine-headline" has the form "##:##–##:##"
- **AND** "sun-panel" spans y 524 to 800 pt within 0.5 pt

#### Scenario: 360 × 800 pt on 2027-10-31 at the second 02:30: Now moves to a second line and the pinned row is 96 pt tall
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the current time is "2025-12-21 02:30"
- **AND** the app is launched
- **AND** the user taps "date-button"
- **AND** the user picks the date "2027-10-31" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **AND** the text of "selected-time" is "02:30 UTC+2"
- **WHEN** the user taps "time-tape" at 70 pt right of its centre
- **AND** the app settles
- **THEN** the text of "date-button" is "Sunday 31 Oct 2027"
- **AND** the text of "selected-time" is "02:30 UTC+1"
- **AND** the text of "sunshine-headline" is shown on 1 lines
- **AND** "sun-panel" spans y 498 to 800 pt within 0.5 pt
- **AND** "date-button" spans x 16 to 178 pt within 1 pt
- **AND** "date-button" spans y 514 to 554 pt within 0.5 pt
- **AND** "selected-time" spans x 186 to 299 pt within 1 pt
- **AND** "selected-time" spans y 514 to 554 pt within 0.5 pt
- **AND** "now-button" spans x 290.2 to 344 pt within 1 pt
- **AND** "now-button" spans y 562 to 602 pt within 0.5 pt

#### Scenario: Inner width 246 pt: Now alone moves to the second line
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 732 × 412 pt with the insets top 0, bottom 0, left 48 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **AND** the app settles
- **WHEN** the clock advances by 5.5 s
- **THEN** the text of "sunshine-headline" is shown on 2 lines
- **AND** "sun-panel" spans y 114 to 404 pt within 0.5 pt
- **AND** "date-button" spans x 72 to 196.1 pt within 1 pt
- **AND** "date-button" spans y 130 to 170 pt within 0.5 pt
- **AND** "selected-time" spans x 204.1 to 266.6 pt within 1 pt
- **AND** "selected-time" spans y 130 to 170 pt within 0.5 pt
- **AND** "now-button" spans x 264.2 to 318 pt within 1 pt
- **AND** "now-button" spans y 178 to 218 pt within 0.5 pt

#### Scenario: Inner width 246 pt on 2027-10-31 at the second 02:30: the time chip moves to the second line too
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 732 × 412 pt with the insets top 0, bottom 0, left 48 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the current time is "2025-12-21 02:30"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **AND** the clock advances by 5.5 s
- **AND** the user taps "date-button"
- **AND** the user picks the date "2027-10-31" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **WHEN** the user taps "time-tape" at 70 pt right of its centre
- **AND** the app settles
- **THEN** the text of "date-button" is "Sunday 31 Oct 2027"
- **AND** the text of "selected-time" is "02:30 UTC+1"
- **AND** the text of "sunshine-headline" is shown on 2 lines
- **AND** "sun-panel" spans y 114 to 404 pt within 0.5 pt
- **AND** "date-button" spans x 72 to 234 pt within 1 pt
- **AND** "date-button" spans y 130 to 170 pt within 0.5 pt
- **AND** "selected-time" spans x 72 to 185 pt within 1 pt
- **AND** "selected-time" spans y 178 to 218 pt within 0.5 pt
- **AND** "now-button" spans x 264.2 to 318 pt within 1 pt
- **AND** "now-button" spans y 178 to 218 pt within 0.5 pt

### Requirement: UI-18 Information panel layout: headline
The headline MUST stand 10 pt right of the state badge in Headline Ink and wrap under its own first line, not under the badge. It SHALL break only at the space after a comma, and after `Sunshine` when `Sunshine` and the first period do not fit on one line together; it never breaks inside a period, unless a single period is wider than the line, and it is never cut off. Which line each part lands on is checked exactly; widths from text measurement within ±1 pt.

#### Scenario: Sunshine all day fits on one line next to the badge in a 360 pt window
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the horizon of every location is a complete -80.0° at every azimuth
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the text of "sunshine-headline" is "Sunshine all day"
- **AND** the text of "sunshine-headline" is shown on 1 lines
- **AND** the text of "sunshine-headline" is set in "Atkinson Hyperlegible Next" at 19 pt with weight 600

#### Scenario: The headline breaks after Sunshine when the first period does not fit beside it
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 732 × 412 pt with the insets top 0, bottom 0, left 48 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the text of "sunshine-headline" is shown on 2 lines
- **AND** line 1 of "sunshine-headline" is "Sunshine"
- **AND** line 2 of "sunshine-headline" has the form "##:##–##:##"

#### Scenario: Four periods wrap at the spaces after the commas, never inside a period
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 400 × 850 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth and 30.0° in the sectors "160-165, 180-185, 200-205"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the text of "sunshine-headline" is shown on 3 lines
- **AND** line 1 of "sunshine-headline" has the form "Sunshine ##:##–##:##,"
- **AND** line 2 of "sunshine-headline" has the form "##:##–##:##, ##:##–##:##,"
- **AND** line 3 of "sunshine-headline" has the form "##:##–##:##"
- **AND** "sunshine-headline" spans x 105.5 to 384 pt within 1 pt

### Requirement: UI-18 Information panel layout: details
The details MUST be a grid of two equal columns, each (inner width − 12 pt) / 2 wide and 12 pt apart, rows 8 pt apart; each cell SHALL be its label in Secondary Slate over its value in Value Ink, 36 pt tall at the default text size, in the rows `Altitude`/`Day length`, `Azimuth`/`Elevation`, `Sunrise`/`Sunset`, `Civil dawn`/`Civil dusk`; then the whole-day text, if any, and `Time zone`, each spanning both columns. Positions are checked within ±0.5 pt.

#### Scenario: In a 360 pt window each column is 158 pt wide
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the stored setting "Details" is "expanded"
- **WHEN** the app is launched
- **THEN** "details-altitude" spans x 16 to 174 pt within 0.5 pt
- **AND** "details-day-length" spans x 186 to 344 pt within 0.5 pt
- **AND** "details-azimuth" spans x 16 to 174 pt within 0.5 pt
- **AND** "details-sunset" spans x 186 to 344 pt within 0.5 pt
- **AND** "details-time-zone" spans x 16 to 344 pt within 0.5 pt

#### Scenario: The cells hold their labels over their values
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the text of "details-altitude" is "Altitude 500 m"
- **AND** the text of "details-time-zone" is "Time zone Europe/Zurich"
- **AND** the text of "details-azimuth" contains "Azimuth"
- **AND** the text of "details-elevation" contains "Elevation"
- **AND** the text of "details-sunrise" contains "Sunrise"
- **AND** the text of "details-sunset" contains "Sunset"
- **AND** the text of "details-civil-dawn" contains "Civil dawn"
- **AND** the text of "details-civil-dusk" contains "Civil dusk"
- **AND** the text of "details-day-length" contains "Day length"

### Requirement: UI-19 Time tape geometry
The time tape MUST be 56 pt tall at the default text size: the strip from 4 pt to 28 pt below its top, hour ticks from 28 pt to 34 pt, hour labels with tops at 36 pt, and the needle, 3 pt wide Ink at the tape's horizontal centre from 0 pt to 34 pt with a Sun circle 10 pt across on its top end. The scale SHALL be 70 pt per hour (±1 pt); beyond the selected day's first and last step the tape shows the panel's Paper. Positions are checked within ±0.5 pt, pixel colours within 8 per channel.

#### Scenario: 360 × 800 pt, case (a): the tape, its strip and its needle
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** "time-tape" spans x 16 to 344 and y 654 to 710 pt within 0.5 pt
- **AND** "time-tape-strip" spans y 658 to 682 pt within 0.5 pt
- **AND** the pixel at 180, 674 pt has the colour "#14202B" within 8 per channel
- **AND** the pixel at 180, 654 pt has the colour "#FFC400" within 8 per channel
- **AND** the pixel at 200, 670 pt has the colour "#FFC400" within 8 per channel

#### Scenario: 70 pt on the tape are one hour
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the app is launched
- **WHEN** the user taps "time-tape" at 70 pt right of its centre
- **THEN** the text of "selected-time" is "13:00"
- **WHEN** the user taps "time-tape" at -140 pt right of its centre
- **THEN** the text of "selected-time" is "11:00"

#### Scenario: Before the day's first step the tape shows Paper
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the current time is "2025-12-21 00:00"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** "time-tape" spans y 654 to 710 pt within 0.5 pt
- **AND** the pixel at 80, 670 pt has the colour "#FFFFFF" within 8 per channel
- **AND** the pixel at 280, 670 pt has the colour "#0E1B2C" within 8 per channel

### Requirement: UI-20 First-run hint card
The hint MUST be the top card, its items 8 pt apart: the text of MAP-14 in Secondary Ink; the two attribution lines of ABOUT-1 in Small Ink with their links, broken as UI-50 specifies; a row with `Got it` at its right end, a small primary button. At the default text size its height SHALL be 12 + 18 × text lines + 8 + 16 × attribution lines + 8 + 40 + 12 pt. Heights and positions are checked within ±0.5 pt, widths from text measurement within ±1 pt, line breaks exactly.

#### Scenario: 360 × 800 pt: two text lines, three attribution lines, 164 pt
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **WHEN** the app is launched
- **THEN** "first-run-hint" spans x 8 to 352 and y 144 to 308 pt within 0.5 pt
- **AND** the text of "first-run-hint" is shown on 6 lines
- **AND** line 1 of "first-run-hint" is "Drag the map or tap a point to place the crosshair."
- **AND** line 2 of "first-run-hint" is "Drag the timeline to change the time."
- **AND** line 3 of "first-run-hint" is "Map data: © OpenStreetMap contributors, SRTM |"
- **AND** line 4 of "first-run-hint" is "Map style: © OpenTopoMap (CC-BY-SA)"
- **AND** line 5 of "first-run-hint" is "Elevation: © Mapterhorn and its sources"
- **AND** line 6 of "first-run-hint" is "Got it"
- **AND** "first-run-hint-got-it" spans x 277.3 to 340 pt within 1 pt
- **AND** "first-run-hint-got-it" spans y 256 to 296 pt within 0.5 pt

#### Scenario: 732 × 412 pt with L 48: three text lines and four attribution lines
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 732 × 412 pt with the insets top 0, bottom 0, left 48 and right 0
- **WHEN** the app is launched
- **THEN** the text of "first-run-hint" is shown on 8 lines
- **AND** line 4 of "first-run-hint" is "Map data: © OpenStreetMap contributors,"
- **AND** line 5 of "first-run-hint" is "SRTM |"
- **AND** line 8 of "first-run-hint" is "Got it"
- **AND** "first-run-hint" can be scrolled

### Requirement: UI-21 Debug box
The debug box MUST be the last item of the top column (compact) or of the left column's top group (wide). It SHALL be as wide as its longest line, at most the column, with longer lines wrapping; its height is at most the room left: lines that do not fit are cut off at the bottom, the box does not scroll, and when not even one line fits (28 pt) it is not shown. It MUST NOT cover the crosshair, the panel, the buttons, the toggle or the status card. Positions are checked within ±0.5 pt.

#### Scenario: 360 × 800 pt, Off, online, no top card: the box starts at y 144 and stops at 13 lines
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the server "tiles.mapterhorn.com" answers every request after 60 s
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the stored setting "Timings" is "on"
- **AND** the stored setting "Tiles" is "on"
- **AND** the stored setting "Day state" is "on"
- **AND** the stored setting "Agreement check" is "on"
- **AND** the app is launched
- **WHEN** the clock advances by 5.5 s
- **THEN** "attribution" is not shown
- **AND** "debug-box" spans y 144 to 364 pt within 0.5 pt
- **AND** "debug-box" cannot be scrolled
- **AND** "debug-box" does not overlap "crosshair"
- **AND** "debug-box" does not overlap "sun-panel"
- **AND** "debug-box" does not overlap "location-button"

#### Scenario: The debug box is not shown when not even one line fits
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 640 × 360 pt with the insets top 0, bottom 0, left 48 and right 0
- **AND** the device is offline
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the stored setting "Timings" is "on"
- **WHEN** the app is launched
- **THEN** "offline-notice" spans y 120 to 150 pt within 0.5 pt
- **AND** "debug-box" is not shown

### Requirement: UI-22 Transient notices
The location notices MUST be drawn above every other element of the map screen except dialogs. A notice SHALL be horizontally centred in the safe area; its bottom is 8 pt above the panel's top in the compact layout and 8 pt above the safe area's bottom edge in the wide layout, in front of the panel and the buttons, which it may cover. A notice MUST NOT block the map. Positions are checked within ±0.5 pt.

#### Scenario: 360 × 800 pt, case (b): the notice's bottom is at y 516
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth and 30.0° in the sectors "170-175, 195-200"
- **AND** location access is "refused for good"
- **AND** the app is launched
- **AND** the app settles
- **WHEN** the user taps "location-button"
- **THEN** "location-notice" is shown
- **AND** "sun-panel" spans y 524 to 800 pt within 0.5 pt
- **AND** "location-notice" ends at y 516 pt within 0.5 pt
- **AND** "location-notice" lies inside the safe area

#### Scenario: 800 × 360 pt (wide): the notice's bottom is 8 pt above the safe area's bottom edge
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 800 × 360 pt
- **AND** location access is "refused for good"
- **AND** the app is launched
- **WHEN** the user taps "location-button"
- **THEN** "location-notice" ends at y 352 pt within 0.5 pt

#### Scenario: A notice does not block the map
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** location access is "refused for good"
- **AND** the app is launched
- **AND** the user taps "location-button"
- **AND** "location-notice" is shown
- **WHEN** the user drags the map by 100 pt right and 0 pt down
- **AND** the app settles
- **THEN** the map centre is 46.6863, 7.8460 within 0.0001°

### Requirement: UI-23 Elements that stay uncovered
At the default text size, in windows at least 360 pt wide and 2 × T + 348 pt tall, the Settings, location and attribution buttons and the toggle MUST lie inside the safe area and overlap nothing; the pill MUST end 8 pt left of the Settings button; nothing floating covers the crosshair's box; the status card covers neither the panel nor the Settings button, the top card neither the toggle nor the panel. In lower windows row 1, row 2 and the offline notice SHALL keep their size and place.

#### Scenario: 360 × 800 pt with every top column item: nothing covers the controls, the crosshair or the panel
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the device is offline
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the stored setting "Timings" is "on"
- **AND** the app is launched
- **AND** the clock advances by 5.5 s
- **AND** the user taps "overlay-option-sun-shade"
- **WHEN** the user taps "attribution-button"
- **THEN** "settings-button" lies inside the safe area
- **AND** "location-button" lies inside the safe area
- **AND** "overlay-toggle" lies inside the safe area
- **AND** "coordinates-label" spans x 8 to 296 pt within 0.5 pt
- **AND** "settings-button" spans x 304 to 352 pt within 0.5 pt
- **AND** "settings-button" does not overlap "location-button"
- **AND** "coordinates-label" does not overlap "overlay-toggle"
- **AND** "overlay-status-card" does not overlap "settings-button"
- **AND** "overlay-status-card" does not overlap "sun-panel"
- **AND** "overlay-status-card" does not overlap "crosshair"
- **AND** "attribution" does not overlap "overlay-toggle"
- **AND** "attribution" does not overlap "sun-panel"
- **AND** "attribution" does not overlap "crosshair"
- **AND** "debug-box" does not overlap "crosshair"
- **AND** "offline-notice" does not overlap "crosshair"
- **AND** "sun-panel" does not overlap "crosshair"
- **AND** "location-button" does not overlap "sun-panel"

#### Scenario: 360 × 396 pt with T 24, the lowest window of the rule: the buttons stay inside the safe area and off the crosshair
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 396 pt with the insets top 24, bottom 0, left 0 and right 0
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **WHEN** the clock advances by 5.5 s
- **THEN** "crosshair" spans y 182 to 214 pt within 0.5 pt
- **AND** "sun-panel" spans y 222 to 396 pt within 0.5 pt
- **AND** "location-button" spans x 304 to 352 and y 166 to 214 pt within 0.5 pt
- **AND** the touch box of "attribution-button" spans x 8 to 56 and y 166 to 214 pt within 0.5 pt
- **AND** "location-button" lies inside the safe area
- **AND** "attribution-button" lies inside the safe area
- **AND** "location-button" does not overlap "crosshair"
- **AND** "attribution-button" does not overlap "crosshair"
- **AND** "overlay-toggle" does not overlap "crosshair"
- **AND** "settings-button" does not overlap "overlay-toggle"

#### Scenario: 360 × 300 pt, lower than the rule: row 1, row 2 and the offline notice keep their size and place
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 300 pt
- **AND** the device is offline
- **WHEN** the app is launched
- **THEN** "coordinates-label" spans x 8 to 296 and y 8 to 56 pt within 0.5 pt
- **AND** "settings-button" spans x 304 to 352 and y 8 to 56 pt within 0.5 pt
- **AND** "overlay-toggle" spans x 8 to 352 and y 64 to 112 pt within 0.5 pt
- **AND** "offline-notice" spans y 120 to 150 pt within 0.5 pt

### Requirement: UI-24 Narrow windows
In a compact window 360 pt wide without side insets, at the default text size, row 1 MUST span x 8–352 (the pill x 8–296, the Settings button x 304–352); the toggle MUST span x 8–352 with two segments of 170 pt and show `Off` and `Sun & shade` each on one line, untruncated; the coordinates MUST fit on one line in each format. `Sun & shade` SHALL wrap onto two lines only in a toggle narrower than 196.4 pt, which then stays 48 pt tall. Positions within ±0.5 pt; line breaks exactly.

#### Scenario: 360 × 800 pt: row 1, the toggle and its one-line labels
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **WHEN** the app is launched
- **THEN** "coordinates-label" spans x 8 to 296 pt within 0.5 pt
- **AND** "settings-button" spans x 304 to 352 pt within 0.5 pt
- **AND** "overlay-toggle" spans x 8 to 352 pt within 0.5 pt
- **AND** "overlay-option-off" spans x 9.5 to 179.5 pt within 0.5 pt
- **AND** "overlay-option-sun-shade" spans x 180.5 to 350.5 pt within 0.5 pt
- **AND** the text of "overlay-option-off" is "Off"
- **AND** the text of "overlay-option-off" is shown on 1 lines
- **AND** the text of "overlay-option-sun-shade" is "Sun & shade"
- **AND** the text of "overlay-option-sun-shade" is shown on 1 lines

#### Scenario: 360 × 800 pt: decimal coordinates fit on one line
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "coordinates-label" is "46.6863° N, 7.8632° E"
- **AND** the text of "coordinates-label" is shown on 1 lines
- **AND** "coordinates-label" is 288 pt wide and 48 pt tall within 0.5 pt

#### Scenario: 360 × 800 pt: degrees, minutes and seconds fit on one line
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the stored setting "Coordinates" is "Degrees, minutes, seconds"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "coordinates-label" is "46°41′10.7″ N, 7°51′47.5″ E"
- **AND** the text of "coordinates-label" is shown on 1 lines
- **AND** "coordinates-label" is 288 pt wide and 48 pt tall within 0.5 pt

#### Scenario: 360 × 800 pt: Swiss grid LV95 fits on one line
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the stored setting "Coordinates" is "Swiss grid LV95"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "coordinates-label" is "2'632'479, 1'170'652"
- **AND** the text of "coordinates-label" is shown on 1 lines

#### Scenario: A toggle 184 pt wide, narrower than 196.4 pt: Sun & shade wraps and the toggle stays 48 pt tall
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 200 × 400 pt
- **WHEN** the app is launched
- **THEN** "overlay-toggle" is 184 pt wide and 48 pt tall within 0.5 pt
- **AND** the text of "overlay-option-sun-shade" is shown on 2 lines
- **AND** line 1 of "overlay-option-sun-shade" is "Sun &"
- **AND** line 2 of "overlay-option-sun-shade" is "shade"
- **AND** the text of "overlay-option-off" is shown on 1 lines

#### Scenario: A toggle 204 pt wide, wider than 196.4 pt: Sun & shade stays on one line
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 220 × 440 pt
- **WHEN** the app is launched
- **THEN** "overlay-toggle" is 204 pt wide and 48 pt tall within 0.5 pt
- **AND** the text of "overlay-option-sun-shade" is shown on 1 lines

#### Scenario: 640 × 360 pt without insets (wide, Wr 280 pt): segments of 138 pt, labels on one line
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 640 × 360 pt
- **WHEN** the app is launched
- **THEN** "overlay-option-off" spans x 353.5 to 491.5 pt within 0.5 pt
- **AND** "overlay-option-sun-shade" spans x 492.5 to 630.5 pt within 0.5 pt
- **AND** the text of "overlay-option-off" is shown on 1 lines
- **AND** the text of "overlay-option-sun-shade" is shown on 1 lines

#### Scenario: 600 × 960 pt with T 24 (W and Wr 260 pt): segments of 128 pt, Sun & shade on one line
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 600 × 960 pt with the insets top 24, bottom 0, left 0 and right 0
- **WHEN** the app is launched
- **THEN** "overlay-option-off" spans x 333.5 to 461.5 pt within 0.5 pt
- **AND** "overlay-option-sun-shade" spans x 462.5 to 590.5 pt within 0.5 pt
- **AND** the text of "overlay-option-sun-shade" is shown on 1 lines

### Requirement: UI-25 Nothing else on the map
The map screen MUST NOT show zoom buttons, a compass, a scale bar or a map provider's logo. Its only attribution SHALL be the attribution card and its button, or the first-run hint holding the same lines.

#### Scenario: The attribution is the card at launch, then its button
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **AND** "attribution" is shown
- **AND** "attribution-button" is not shown
- **WHEN** the clock advances by 5.5 s
- **THEN** "attribution" is not shown
- **AND** "attribution-button" is shown

#### Scenario: Manual check: no zoom buttons, compass, scale bar or provider logo on the map
- **PLATFORMS** @android @ios @web
- **GIVEN** Sunshine on the platform's reference device, launched with `First-run hint` dismissed, the map at map zoom 12 over Interlaken
- **WHEN** the person waits 6 s, then pans, pinches to map zoom 15, tries to rotate and tilt the map with two fingers, and taps the map once
- **THEN** at every moment the map screen shows only the crosshair, the sun line, the search pill, the Settings button, the overlay toggle, the information panel, the location button and the attribution card or its `info` button; no zoom buttons, no compass or north arrow, no scale bar and no logo or attribution text of a map provider or map library appear anywhere on the map

### Requirement: UI-50 Map attribution: card
The attribution card MUST be the top card, holding the two lines of ABOUT-1 in Small Ink, 16 pt per text line, its links underlined Ink. A line that does not fit SHALL break right after the `|` of its separator, and a part that still does not fit wraps between words. Line breaks are checked exactly, heights and positions within ±0.5 pt.

#### Scenario: 360 × 800 pt: three lines, 64 pt, y 144–208 at launch
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the stored setting "First-run hint" is "dismissed"
- **WHEN** the app is launched
- **THEN** "attribution" spans x 8 to 352 and y 144 to 208 pt within 0.5 pt
- **AND** the text of "attribution" is shown on 3 lines
- **AND** line 1 of "attribution" is "Map data: © OpenStreetMap contributors, SRTM |"
- **AND** line 2 of "attribution" is "Map style: © OpenTopoMap (CC-BY-SA)"
- **AND** line 3 of "attribution" is "Elevation: © Mapterhorn and its sources"
- **AND** the text of "attribution" is set in "Atkinson Hyperlegible Next" at 12 pt with weight 600

#### Scenario: Inner width 254 pt: four lines and 80 pt
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 732 × 800 pt with the insets top 0, bottom 0, left 48 and right 0
- **AND** the stored setting "First-run hint" is "dismissed"
- **WHEN** the app is launched
- **THEN** "attribution" spans x 56 to 334 and y 64 to 144 pt within 0.5 pt
- **AND** the text of "attribution" is shown on 4 lines
- **AND** line 1 of "attribution" is "Map data: © OpenStreetMap contributors,"
- **AND** line 2 of "attribution" is "SRTM |"
- **AND** line 3 of "attribution" is "Map style: © OpenTopoMap (CC-BY-SA)"
- **AND** line 4 of "attribution" is "Elevation: © Mapterhorn and its sources"

#### Scenario: A compact window 536 pt wide: the first line fits whole and the card is 48 pt tall
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 536 × 900 pt
- **AND** the stored setting "First-run hint" is "dismissed"
- **WHEN** the app is launched
- **THEN** "attribution" spans x 8 to 528 and y 120 to 168 pt within 0.5 pt
- **AND** the text of "attribution" is shown on 2 lines
- **AND** line 1 of "attribution" is "Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)"
- **AND** line 2 of "attribution" is "Elevation: © Mapterhorn and its sources"

### Requirement: UI-50 Map attribution: when the card and the button are shown
The card MUST be shown as ABOUT-1 specifies, unless the first-run hint is shown, which holds the same lines; taps on the card and its links SHALL NOT collapse it; time spent on pages counts towards the 5 s; after `Got it` the attribution is collapsed. The attribution button MUST be shown only while the card is collapsed and no first-run hint is shown; a tap shows the card again, expanded, collapsing 5 s after the tap. Web: the card is shown at every page load.

#### Scenario: At a launch of the app the card is shown expanded
- **PLATFORMS** @android @ios
- **GIVEN** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **AND** the clock advances by 6.0 s
- **WHEN** the user closes the app
- **AND** the app is launched
- **THEN** "attribution" is shown
- **AND** "attribution-button" is not shown

#### Scenario: On the website the card is shown expanded at every page load
- **PLATFORMS** @web
- **GIVEN** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **AND** the clock advances by 6.0 s
- **AND** "attribution" is not shown
- **WHEN** the page is reloaded
- **THEN** "attribution" is shown
- **AND** "attribution-button" is not shown

#### Scenario: Taps on the card and on its links do not collapse it; 5 s after it was shown it collapses
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **WHEN** the user taps "attribution"
- **AND** the user taps the link "OpenStreetMap" in "attribution"
- **THEN** the link "https://www.openstreetmap.org/copyright" was opened outside the app
- **AND** "attribution" is still shown after 4.9 s
- **AND** "attribution" disappears within 0.2 s
- **AND** "attribution-button" is shown

#### Scenario: The first map gesture collapses the card to its button
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **WHEN** the user drags the map by 50 pt right and 0 pt down
- **THEN** "attribution" is not shown
- **AND** "attribution-button" is shown

#### Scenario: The button shows the card again, which collapses 5 s after the tap
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **AND** the clock advances by 10.0 s
- **WHEN** the user taps "attribution-button"
- **THEN** "attribution" is shown
- **AND** "attribution-button" is not shown
- **AND** "attribution" is still shown after 4.9 s
- **AND** "attribution" disappears within 0.2 s
- **AND** "attribution-button" is shown

#### Scenario: No button while the first-run hint holds the lines; after Got it the attribution is collapsed
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the clock advances by 10.0 s
- **AND** "first-run-hint" is shown
- **AND** "attribution-button" is not shown
- **AND** "attribution" is not shown
- **WHEN** the user taps "first-run-hint-got-it"
- **THEN** "first-run-hint" is not shown
- **AND** "attribution" is not shown
- **AND** "attribution-button" is shown

### Requirement: UI-51 State badge
The state badge MUST be a fully rounded pill 28 pt tall, its text in Badge, centred, and as wide as it would be for `Unknown` at the same text size (79.5 pt at the default text size). It SHALL be `Sun` on Sun with Ink text, `Shade` on Shade with Paper text, `Night` on Night with Paper text, `Unknown` on Fog with Ink text and a 1 pt Ink outline, and `…` on Fog with Ink text without outline. Widths from text measurement within ±1 pt; pixel colours within 8 per channel.

#### Scenario: Sun: a Sun pill 79.5 pt wide
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the text of "sun-state" is "Sun"
- **AND** "sun-state" spans x 16 to 95.5 and y 698 to 726 pt within 1 pt
- **AND** the pixel of "sun-state" at 6, 14 pt has the colour "#FFC400" within 8 per channel
- **AND** the text of "sun-state" is set in "Atkinson Hyperlegible Next" at 14 pt with weight 700

#### Scenario: Shade: a Shade pill of the same width
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 30.0° at every azimuth
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the text of "sun-state" is "Shade"
- **AND** "sun-state" is 79.5 pt wide and 28 pt tall within 1 pt
- **AND** the pixel of "sun-state" at 6, 14 pt has the colour "#3A6496" within 8 per channel

#### Scenario: Night: a Night pill of the same width
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the current time is "2025-12-21 02:00"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the text of "sun-state" is "Night"
- **AND** "sun-state" is 79.5 pt wide and 28 pt tall within 1 pt
- **AND** the pixel of "sun-state" at 6, 14 pt has the colour "#0E1B2C" within 8 per channel

#### Scenario: Unknown: a Fog pill with an Ink outline
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "tiles.mapterhorn.com" fails every request with a network error
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the text of "sun-state" is "Unknown"
- **AND** "sun-state" is 79.5 pt wide and 28 pt tall within 1 pt
- **AND** the pixel of "sun-state" at 6, 14 pt has the colour "#E1E6EB" within 8 per channel
- **AND** the pixel of "sun-state" at 0.25, 14 pt has the colour "#14202B" within 16 per channel

#### Scenario: Not computed yet: a Fog pill without an outline
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "tiles.mapterhorn.com" answers every request after 60 s
- **WHEN** the app is launched
- **THEN** the text of "sun-state" is "…"
- **AND** "sun-state" is 79.5 pt wide and 28 pt tall within 1 pt
- **AND** the pixel of "sun-state" at 6, 14 pt has the colour "#E1E6EB" within 8 per channel
- **AND** the pixel of "sun-state" at 0.25, 14 pt has the colour "#E1E6EB" within 16 per channel

### Requirement: UI-26 Page frame
Each page MUST fill the window with Paper, behind the system bars, its content inside the safe area. Its top bar MUST be 64 pt tall with 4 pt padding left and right and a 1 pt Rule line below, holding the back arrow `arrow_back` (48 × 48 pt, described `Back`) and the title in Title Ink, fixed while the content scrolls. The content SHALL have 16 pt padding and a width of min(600 pt, w − L − R − 32 pt), centred on windows wider than 632 pt. Positions are checked within ±0.5 pt.

#### Scenario: 360 × 800 pt: the Settings page's frame
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** "settings-page" spans x 0 to 360 and y 0 to 800 pt within 0.5 pt
- **AND** the pixel of "settings-page" at 180, 4 pt has the colour "#FFFFFF" within 2 per channel
- **AND** the touch box of "settings-back" spans x 4 to 52 and y 32 to 80 pt within 0.5 pt
- **AND** "settings-back" shows the icon "arrow_back"
- **AND** the accessible name of "settings-back" is "Back"
- **AND** the text of "settings-title" is "Settings"
- **AND** the text of "settings-title" is set in "Atkinson Hyperlegible Next" at 23 pt with weight 700
- **AND** the pixel at 180, 88.25 pt has the colour "#C5CDD5" within 8 per channel
- **AND** "setting-coordinates" spans x 16 to 344 pt within 0.5 pt

#### Scenario: 1280 × 800 pt: the content is 600 pt wide and centred, the back arrow at the window's left end
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 1280 × 800 pt
- **AND** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** "setting-coordinates" spans x 340 to 940 pt within 0.5 pt
- **AND** the touch box of "settings-back" spans x 4 to 52 and y 8 to 56 pt within 0.5 pt

#### Scenario: The top bar stays fixed while the content scrolls
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user scrolls "settings-page" by 300 pt
- **THEN** the scroll position of "settings-page" is 300 pt within 0.5 pt
- **AND** the touch box of "settings-back" spans x 4 to 52 and y 32 to 80 pt within 0.5 pt
- **AND** "settings-title" is shown

#### Scenario: The Custom resolution page's top bar
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the stored setting "Shade resolution" is "Custom"
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "setting-custom-resolution"
- **THEN** the touch box of "custom-resolution-back" spans x 4 to 52 and y 32 to 80 pt within 0.5 pt
- **AND** the accessible name of "custom-resolution-back" is "Back"
- **AND** the text of "custom-resolution-title" is "Custom resolution"
- **AND** "custom-sun-shade-cell" spans x 16 to 344 pt within 0.5 pt

#### Scenario: The Offline page's top bar
- **PLATFORMS** @android @ios
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "settings-offline-maps"
- **THEN** the touch box of "offline-back" spans x 4 to 52 and y 32 to 80 pt within 0.5 pt
- **AND** the accessible name of "offline-back" is "Back"
- **AND** the text of "offline-title" is "Offline maps"
- **AND** the text of "offline-title" is set in "Atkinson Hyperlegible Next" at 23 pt with weight 700

### Requirement: UI-27 Settings page structure
Below the top bar the Settings page MUST show, in the apps, first `Offline maps` without a section heading, then the sections `Display`, `Map`, `Calculation`, `Storage`, `Debug` and `About`, each starting with its name in Heading Ink. Choice entries SHALL show the label in Body Ink over the value in Secondary Slate; switch entries a label and a switch; link entries `chevron_right`; notes Secondary Slate; buttons outlined and left-aligned; About lines Body Ink.

#### Scenario: The apps' Settings page lists Offline maps, then the six sections in order
- **PLATFORMS** @android @ios
- **GIVEN** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** the screen reader reads the children of "settings-page" in the order "settings-offline-maps, settings-section-display, setting-coordinates, setting-keep-screen-on, settings-section-map, setting-start-at, setting-overlay-opacity, settings-section-calculation, setting-shade-resolution, settings-section-storage, setting-browsed-limit, setting-browsed-limit-note, clear-browsed-button, setting-reuse-searches, setting-reuse-searches-note, clear-saved-button, settings-section-debug, debug-switch-timings, debug-switch-tiles, debug-switch-day-state, debug-switch-agreement, settings-section-about, about-version, about-licence, about-map-attribution, about-elevation-attribution, about-search-attribution, about-icons, about-font"

#### Scenario: The website's Settings page starts with Display and lists the sections in order
- **PLATFORMS** @web
- **GIVEN** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** the screen reader reads the children of "settings-page" in the order "settings-section-display, setting-coordinates, setting-keep-screen-on, settings-section-map, setting-start-at, setting-overlay-opacity, settings-section-calculation, setting-shade-resolution, settings-section-storage, setting-reuse-searches, setting-reuse-searches-note, clear-saved-button, settings-section-debug, debug-switch-timings, debug-switch-tiles, debug-switch-day-state, debug-switch-agreement, settings-section-about, about-version, about-licence, about-map-attribution, about-elevation-attribution, about-search-attribution, about-icons, about-font"
- **AND** "settings-offline-maps" is not shown

#### Scenario: Section headings, choice entries, notes and buttons use their roles
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** the text of "settings-section-display" is "Display"
- **AND** the text of "settings-section-display" is set in "Atkinson Hyperlegible Next" at 16 pt with weight 700
- **AND** the accessible role of "settings-section-display" is "heading"
- **AND** the text of "setting-coordinates" is "Coordinates Decimal"
- **AND** "setting-coordinates" spans x 16 to 344 pt within 0.5 pt
- **AND** the text of "setting-reuse-searches-note" is "A search repeated within this time is answered without a request."
- **AND** the text of "setting-reuse-searches-note" is set in "Atkinson Hyperlegible Next" at 14 pt with weight 400
- **AND** the text of "clear-saved-button" is "Clear saved places"
- **AND** the text of "clear-saved-button" is set in "Atkinson Hyperlegible Next" at 15 pt with weight 600

#### Scenario: A switch entry toggles from a tap anywhere on its row
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **AND** "debug-switch-timings" is not selected
- **WHEN** the user taps "debug-switch-timings" at -100 pt right of its centre
- **THEN** "debug-switch-timings" is selected
- **AND** the text of "debug-switch-timings" is "Timings"
- **AND** the accessible role of "debug-switch-timings" is "switch"

#### Scenario: The slider entry shows its label and value, the link entry its chevron
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Shade resolution" is "Custom"
- **AND** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** the text of "setting-overlay-opacity-value" is "60 %"
- **AND** the text of "setting-overlay-opacity" contains "Overlay opacity"
- **AND** the text of "setting-custom-resolution" is "Custom resolution"
- **AND** "setting-custom-resolution" shows the icon "chevron_right"

#### Scenario: The Offline maps entry shows its icon, label, line and chevron
- **PLATFORMS** @android @ios
- **GIVEN** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** the text of "settings-offline-maps" is "Offline maps Download areas to use without a connection"
- **AND** "settings-offline-maps" shows the icon "download_for_offline"
- **AND** "settings-offline-maps" shows the icon "chevron_right"

#### Scenario: About lines are Body text, a link line opens its address
- **PLATFORMS** @android @ios @web
- **GIVEN** the app's version name is "1.2.3"
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "about-version"
- **THEN** the text of "about-version" is "Sunshine 1.2.3"
- **AND** the text of "about-version" is set in "Atkinson Hyperlegible Next" at 16 pt with weight 400
- **AND** no link was opened
- **WHEN** the user taps "about-search-attribution"
- **THEN** the link "https://photon.komoot.io/" was opened outside the app

### Requirement: UI-28 Choice dialog
The choice dialog of a choice entry MUST be titled with the entry's label and list one row per option, each at least 48 pt tall, with a radio button, a 16 pt gap and the option's text in Body Ink. The dialog SHALL have a `Cancel` text button and look as UI-38 specifies for dialogs.

#### Scenario: The Coordinates dialog lists its three options with the selected one marked
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "setting-coordinates"
- **THEN** the text of "choice-dialog" contains "Coordinates"
- **AND** the text of "choice-option-decimal" is "Decimal"
- **AND** the text of "choice-option-degrees-minutes-seconds" is "Degrees, minutes, seconds"
- **AND** the text of "choice-option-swiss-grid-lv95" is "Swiss grid LV95"
- **AND** "choice-option-decimal" is selected
- **AND** "choice-option-swiss-grid-lv95" is not selected
- **AND** the accessible role of "choice-option-decimal" is "radio button"
- **AND** the text of "choice-option-decimal" is set in "Atkinson Hyperlegible Next" at 16 pt with weight 400
- **AND** the text of "choice-dialog-cancel" is "Cancel"

#### Scenario: The Browsed tiles limit dialog lists its options
- **PLATFORMS** @android @ios
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "setting-browsed-limit"
- **THEN** the text of "choice-dialog" contains "Browsed tiles limit"
- **AND** "choice-option-512-mib" is selected
- **AND** the text of "choice-option-2048-mib" is "2048 MiB"

### Requirement: UI-29 Custom resolution page
Below the top bar the Custom resolution page MUST show two slider entries 16 pt apart, `Sun & shade cell` then `Sun & shade step`, each with its label in Body Ink at the left and its value in Secondary Slate at the right end of a row, and below it a full-width slider with one stop per allowed value (1 to 8 pt; 5, 10, 15, 20, 30 min).

#### Scenario: The two slider entries in order with their values
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the stored setting "Shade resolution" is "Custom"
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "setting-custom-resolution"
- **THEN** the screen reader reads the children of "custom-resolution-page" in the order "custom-sun-shade-cell-value, custom-sun-shade-cell, custom-sun-shade-step-value, custom-sun-shade-step"
- **AND** the text of "custom-sun-shade-cell-value" is "2 pt"
- **AND** the text of "custom-sun-shade-step-value" is "5 min"
- **AND** the text of "custom-sun-shade-cell-value" is set in "Atkinson Hyperlegible Next" at 14 pt with weight 400
- **AND** "custom-sun-shade-cell" spans x 16 to 344 pt within 0.5 pt
- **AND** "custom-sun-shade-step" spans x 16 to 344 pt within 0.5 pt
- **AND** the accessible role of "custom-sun-shade-cell" is "adjustable"

#### Scenario: Each slider has a stop for every allowed value
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Shade resolution" is "Custom"
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "setting-custom-resolution"
- **WHEN** the user moves the slider "custom-sun-shade-cell" to "1 pt"
- **THEN** the text of "custom-sun-shade-cell-value" is "1 pt"
- **WHEN** the user moves the slider "custom-sun-shade-cell" to "8 pt"
- **THEN** the text of "custom-sun-shade-cell-value" is "8 pt"
- **WHEN** the user moves the slider "custom-sun-shade-step" to "20 min"
- **THEN** the text of "custom-sun-shade-step-value" is "20 min"
- **WHEN** the user moves the slider "custom-sun-shade-step" to "30 min"
- **THEN** the text of "custom-sun-shade-step-value" is "30 min"

### Requirement: UI-30 Offline page (apps only)
Below the top bar the Offline page MUST show, 16 pt apart: the primary button `Download visible area`; its line in Secondary Slate; `Regions` in Heading Ink; the empty list's line in Body Ink, or the region entries, each with its name in Body Ink over its status in Secondary Slate and the `delete` button, 48 × 48 pt; the storage lines in Body Ink; the limit sentence in Secondary Slate. The delete confirmation SHALL have no title and the text buttons `Cancel` and `Delete`, in this order.

#### Scenario: The items of an empty Offline page in order and in their roles
- **PLATFORMS** @android @ios
- **GIVEN** the stored last view is 46.5935, 7.9091 at zoom 11
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "settings-offline-maps"
- **THEN** the screen reader reads the children of "offline-page" in the order "download-button, download-info, regions-heading, no-regions, storage-map, storage-elevation, storage-limit-note"
- **AND** the text of "download-button" is "Download visible area"
- **AND** the text of "download-button" is set in "Atkinson Hyperlegible Next" at 15 pt with weight 600
- **AND** the text of "download-info" is set in "Atkinson Hyperlegible Next" at 14 pt with weight 400
- **AND** the text of "regions-heading" is "Regions"
- **AND** the text of "regions-heading" is set in "Atkinson Hyperlegible Next" at 16 pt with weight 700
- **AND** the text of "no-regions" is "No offline regions yet"
- **AND** the text of "no-regions" is set in "Atkinson Hyperlegible Next" at 16 pt with weight 400
- **AND** the text of "storage-map" is set in "Atkinson Hyperlegible Next" at 16 pt with weight 400
- **AND** the text of "storage-limit-note" is set in "Atkinson Hyperlegible Next" at 14 pt with weight 400

#### Scenario: A region entry and its delete confirmation
- **PLATFORMS** @android @ios
- **GIVEN** the stored last view is 46.5935, 7.9091 at zoom 11
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **AND** the user taps "download-button"
- **AND** "region-1" is shown
- **WHEN** the user taps "region-1-delete"
- **THEN** the text of "region-1-name" is "46.5935° N, 7.9091° E"
- **AND** the text of "region-1-name" is set in "Atkinson Hyperlegible Next" at 16 pt with weight 400
- **AND** the text of "region-1-status" is set in "Atkinson Hyperlegible Next" at 14 pt with weight 400
- **AND** "region-1-delete" shows the icon "delete"
- **AND** the accessible name of "region-1-delete" is "Delete region"
- **AND** "delete-dialog" is shown
- **AND** the text of "delete-dialog-text" is "Delete the offline region 46.5935° N, 7.9091° E?"
- **AND** the text of "delete-dialog-text" is set in "Atkinson Hyperlegible Next" at 16 pt with weight 400
- **AND** the screen reader reads the children of "delete-dialog" in the order "delete-dialog-text, delete-dialog-cancel, delete-dialog-confirm"
- **AND** the text of "delete-dialog-cancel" is "Cancel"
- **AND** the text of "delete-dialog-confirm" is "Delete"

### Requirement: UI-31 Search page
The Search page's top bar MUST be 64 pt tall with a 1 pt Rule line below, holding the back arrow 4 pt from the left edge and the search field up to 8 pt from the right edge, with 8 pt above and below it, and, while the field is not empty, its clear button `close`, 48 × 48 pt, at its right end. The keyboard SHALL be outside the safe area. Below come the notice, `No places found`, the result list, each entry with its title, second line and distance, and the attribution line at the list's end.

#### Scenario: 400 × 850 pt: the top bar of the Search page
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "eiger"
- **THEN** the touch box of "search-back" spans x 4 to 52 and y 8 to 56 pt within 0.5 pt
- **AND** "search-back" shows the icon "arrow_back"
- **AND** "search-field" spans y 8 to 56 pt within 0.5 pt
- **AND** the touch box of "search-clear" spans x 344 to 392 and y 8 to 56 pt within 0.5 pt
- **AND** "search-clear" shows the icon "close"
- **AND** the pixel at 200, 64.25 pt has the colour "#C5CDD5" within 8 per channel
- **AND** the text of "search-field" is set in "Atkinson Hyperlegible Next" at 16 pt with weight 400

#### Scenario: The clear button is shown only while the field is not empty
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **WHEN** the user taps "coordinates-label"
- **THEN** "search-clear" is not shown
- **WHEN** the user types "e"
- **THEN** "search-clear" is shown
- **WHEN** the user taps "search-clear"
- **THEN** "search-clear" is not shown
- **AND** the text field "search-field" is empty

#### Scenario: A result entry with its title, second line, distance and the attribution line
- **PLATFORMS** @android @ios @web
- **GIVEN** Photon's answer for "eiger" holds the result "name=Eiger; osm_type=N; osm_id=31664302; osm_key=natural; osm_value=peak; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.5776321; lon=8.0054694"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "eiger"
- **AND** the app settles
- **THEN** 1 entries "search-result" are shown
- **AND** the text of "search-result-1-title" is "Eiger"
- **AND** the text of "search-result-1-title" is set in "Atkinson Hyperlegible Next" at 16 pt with weight 600
- **AND** the text of "search-result-1-line" is "peak · Grindelwald, Bern/Berne, CH"
- **AND** the text of "search-result-1-line" is set in "Atkinson Hyperlegible Next" at 14 pt with weight 400
- **AND** the text of "search-result-1-distance" is "16 km"
- **AND** the text of "search-result-1-distance" is set in "Atkinson Hyperlegible Next" at 14 pt with weight 600
- **AND** "search-result-1-distance" does not overlap "search-result-1-title"
- **AND** "search-result-1-distance" does not overlap "search-result-1-line"
- **AND** the text of "search-attribution" is "Search: Photon by komoot, © OpenStreetMap contributors"
- **AND** the text of "search-attribution" is set in "Atkinson Hyperlegible Next" at 12 pt with weight 600

#### Scenario: The notice and No places found in Secondary
- **PLATFORMS** @android @ios @web
- **GIVEN** the device is offline
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "nowhere"
- **THEN** the text of "search-notice" is "Offline · showing saved places"
- **AND** the text of "search-notice" is set in "Atkinson Hyperlegible Next" at 14 pt with weight 400
- **AND** the text of "search-none-found" is "No places found"
- **AND** the text of "search-none-found" is set in "Atkinson Hyperlegible Next" at 14 pt with weight 400

#### Scenario: Nothing on the page hides behind the keyboard
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user sets the text of "search-field" to "46.5935, 7.9091"
- **THEN** the keyboard is shown
- **AND** "search-result-1" lies inside the safe area
- **AND** "search-field" lies inside the safe area

### Requirement: UI-32 Light appearance only
The app MUST always use the light appearance of section 4.4, whatever the device's dark mode setting: no dark theme, and no colour taken from the wallpaper or another system palette. Where the platform draws status bar or navigation bar icons over the app, they MUST always be dark, also while the device's dark mode is on. Pixel colours are checked within 2 per channel.

#### Scenario: Under dark mode the map screen keeps its light colours
- **PLATFORMS** @android @ios @web
- **GIVEN** dark mode is on
- **WHEN** the app is launched
- **THEN** the pixel of "settings-button" at 4, 24 pt has the colour "#FFFFFF" within 2 per channel
- **AND** the pixel of "sun-panel" at 200, 6 pt has the colour "#FFFFFF" within 2 per channel
- **AND** the pixel of "now-button" at 4, 20 pt has the colour "#EEF1F4" within 2 per channel
- **AND** the pixel of "overlay-option-off" at 10, 10 pt has the colour "#FFC400" within 2 per channel

#### Scenario: Under dark mode the Settings page stays Paper
- **PLATFORMS** @android @ios @web
- **GIVEN** dark mode is on
- **AND** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** the pixel of "settings-page" at 180, 4 pt has the colour "#FFFFFF" within 2 per channel

#### Scenario: Manual check: dark status bar icons and no wallpaper colours on Android
- **PLATFORMS** @android
- **GIVEN** the Android reference phone with dark theme on, a strongly coloured wallpaper and the system's wallpaper colours (Material You) switched on
- **WHEN** the person opens Sunshine, looks at the status bar and the navigation bar over the map, opens the Settings page and opens the `Coordinates` dialog
- **THEN** the status bar and navigation bar icons are dark over the map and over the page; the map screen, the page and the dialog show white (#FFFFFF) surfaces, the dark ink text and the yellow #FFC400 selected toggle segment, with no colour of the wallpaper and no dark surface anywhere

#### Scenario: Manual check: dark status bar icons on iOS
- **PLATFORMS** @ios
- **GIVEN** the reference iPhone with Dark Mode on
- **WHEN** the person opens Sunshine, looks at the status bar and the home indicator over the map, and opens the Settings page
- **THEN** the clock, battery and signal icons of the status bar and the home indicator are dark, and the map screen and the page show white (#FFFFFF) surfaces with dark ink text

### Requirement: UI-33 Interface colours
The app's surfaces, texts, icons and controls MUST use only the tokens Paper #FFFFFF, Ink #14202B, Slate #4A5866, Outline #5B6875, Rule #C5CDD5, Mist #EEF1F4, Sun #FFC400, Shade #3A6496, Night #0E1B2C, Fog #E1E6EB, Hatch #66717D, Here #D42A20 and Stale #8A949E, each for the uses UI-33 lists. Pixel colours are checked within 2 per channel.

#### Scenario: Surfaces and fills of the map screen use their tokens
- **PLATFORMS** @android @ios @web
- **GIVEN** the device is offline
- **WHEN** the app is launched
- **THEN** the pixel of "settings-button" at 4, 24 pt has the colour "#FFFFFF" within 2 per channel
- **AND** the pixel of "now-button" at 4, 20 pt has the colour "#EEF1F4" within 2 per channel
- **AND** the pixel of "overlay-option-off" at 10, 10 pt has the colour "#FFC400" within 2 per channel
- **AND** the pixel of "overlay-option-sun-shade" at 10, 10 pt has the colour "#FFFFFF" within 2 per channel
- **AND** the pixel of "offline-notice" at 4, 15 pt has the colour "#14202B" within 2 per channel
- **AND** the pixel of "map" at 60, 500 pt has the colour "#E1E6EB" within 2 per channel

#### Scenario: The search field is a Mist fill
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **WHEN** the user taps "coordinates-label"
- **THEN** the pixel of "search-field" at 4, 24 pt has the colour "#EEF1F4" within 2 per channel

### Requirement: UI-34 Map and data colours
The map's background where no tile is shown MUST be Fog; the overlay's shade Shade and its unknown hatching Hatch at the chosen `Overlay opacity`, sun untinted; the strip opaque Sun, Shade, Night, Hatch on Fog, and Fog when not computed; the position dot a Here disc 14 pt across in a 3 pt Paper ring, its accuracy circle Here at 12 % with a 1 pt outline at 40 %, both Stale for an old position. Pixel colours over white tiles are checked within 2 per channel, 3 where layers blend.

#### Scenario: Overlay opacity 60 %: a shade cell over a white map pixel is #89A2C0
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 02:00"
- **AND** the stored last view is 46.8182, 8.2275 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **WHEN** the app settles
- **THEN** the pixel at 100, 600 pt has the colour "#89A2C0" within 2 per channel
- **AND** the pixel of "legend-shade" at 8, 9 pt has the colour "#3A6496" within 2 per channel

#### Scenario: Overlay opacity 30 %: a shade cell over a white map pixel is #C4D1E0
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Overlay opacity" is "30 %"
- **AND** the current time is "2025-12-21 02:00"
- **AND** the stored last view is 46.8182, 8.2275 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **WHEN** the app settles
- **THEN** the pixel at 100, 600 pt has the colour "#C4D1E0" within 2 per channel

#### Scenario: Overlay opacity 60 %: unknown cells carry Hatch stripes at 60 %, white between them
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "tiles.mapterhorn.com" fails every request with a network error
- **AND** the current time is "2025-12-21 02:00"
- **AND** the stored last view is 46.8182, 8.2275 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **WHEN** the app settles
- **THEN** the overlay is drawn "unknown" at -100 pt right and 175 pt down from the crosshair
- **AND** the overlay is drawn "unknown" at 100 pt right and 100 pt down from the crosshair

#### Scenario: Sun on the overlay is not tinted
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.8182, 8.2275 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **WHEN** the app settles
- **THEN** the overlay is drawn "sun" at -100 pt right and 175 pt down from the crosshair
- **AND** the pixel at 100, 600 pt has the colour "#FFFFFF" within 2 per channel

#### Scenario: The tape strip is opaque Sun where the step is sun
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the strip state at "12:15" is "sun"
- **AND** the pixel at 220, 754 pt has the colour "#FFC400" within 2 per channel

#### Scenario: The tape strip is opaque Shade where the step is terrain shade
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 30.0° at every azimuth
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the strip state at "12:15" is "shade"
- **AND** the pixel at 220, 754 pt has the colour "#3A6496" within 2 per channel

#### Scenario: The tape strip is opaque Night where the step is night
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the current time is "2025-12-21 02:00"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the strip state at "02:15" is "night"
- **AND** the pixel at 220, 754 pt has the colour "#0E1B2C" within 2 per channel

#### Scenario: The tape strip is Fog where the step is not computed yet
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "tiles.mapterhorn.com" answers every request after 60 s
- **WHEN** the app is launched
- **THEN** the strip state at "12:15" is "not computed"
- **AND** the pixel at 220, 754 pt has the colour "#E1E6EB" within 2 per channel

#### Scenario: The tape strip shows unknown steps with the hatching
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "tiles.mapterhorn.com" fails every request with a network error
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the strip state at "12:15" is "unknown"
- **AND** the strip state at "02:00" is "night"

#### Scenario: A fresh position: a Here dot and a Here accuracy circle at 12 %
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.8182, 8.2275 at zoom 12
- **AND** location access is "precise"
- **AND** the app is launched
- **WHEN** the device reports the position 46.8182, 8.2375 with an accuracy of 1000 m
- **THEN** the position dot is "fresh"
- **AND** the pixel at 258.25, 425 pt has the colour "#D42A20" within 2 per channel
- **AND** the pixel at 288.25, 425 pt has the colour "#FAE5E4" within 3 per channel

#### Scenario: An old position: a Stale dot and a Stale accuracy circle at 12 %
- **PLATFORMS** @android @ios
- **GIVEN** the stored last view is 46.8182, 8.2275 at zoom 12
- **AND** location access is "precise"
- **AND** the device's last known position is 46.8182, 8.2375 with an accuracy of 1000 m
- **WHEN** the app is launched
- **THEN** the position dot is "old"
- **AND** the pixel at 258.25, 425 pt has the colour "#8A949E" within 2 per channel
- **AND** the pixel at 288.25, 425 pt has the colour "#F1F2F3" within 3 per channel

### Requirement: UI-35 Unknown hatching
Wherever the app shows unknown graphically it MUST use one hatching: diagonal Hatch stripes rising to the right, each 2 pt wide along a horizontal line and repeating every 8 pt, so that a point at (x, y) pt from the pattern's origin lies on a stripe when (⌊x⌋ + ⌊y⌋) mod 8 < 2. The origin SHALL be the overlay's north-west corner, on the strip the top-left corner of the day's first step, and a swatch's own top-left corner. Pixel colours are checked within 8 per channel.

#### Scenario: The legend's Unknown swatch is hatched from its own top-left corner
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **THEN** "legend-unknown" is shown
- **AND** the pixel of "legend-unknown" at 8.25, 1.25 pt has the colour "#66717D" within 8 per channel
- **AND** the pixel of "legend-unknown" at 7.25, 2.25 pt has the colour "#66717D" within 8 per channel
- **AND** the pixel of "legend-unknown" at 12.25, 1.25 pt has the colour "#E1E6EB" within 8 per channel
- **AND** the pixel of "legend-unknown" at 3.25, 4.25 pt has the colour "#E1E6EB" within 8 per channel

#### Scenario: Unknown cells of the overlay carry the hatching, clear between the stripes
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "tiles.mapterhorn.com" fails every request with a network error
- **AND** the current time is "2025-12-21 02:00"
- **AND** the stored last view is 46.8182, 8.2275 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **WHEN** the app settles
- **THEN** the overlay is drawn "unknown" at -60 pt right and 120 pt down from the crosshair

### Requirement: UI-36 Typography
Every text MUST use Atkinson Hyperlegible Next, the debug box Atkinson Hyperlegible Mono, shipped with each implementation (Web: from the site's own origin), never a system font, in the roles Title 23/700, Headline 19/600, Heading 16/700, Body 16/400, Label 15/600 (700 for the selected segment), Secondary 14/400, Value 14/600, Badge 14/700, Small 12/600, Mono 12/500. The fonts MUST hold every character of the texts; a missing glyph SHALL come from the fallback font, the text unaltered.

#### Scenario: The map screen's texts use their roles
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the device is offline
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the text of "sunshine-headline" is set in "Atkinson Hyperlegible Next" at 19 pt with weight 600
- **AND** the text of "coordinates-label" is set in "Atkinson Hyperlegible Next" at 15 pt with weight 600
- **AND** the text of "date-button" is set in "Atkinson Hyperlegible Next" at 15 pt with weight 600
- **AND** the text of "now-button" is set in "Atkinson Hyperlegible Next" at 15 pt with weight 600
- **AND** the text of "overlay-option-off" is set in "Atkinson Hyperlegible Next" at 15 pt with weight 700
- **AND** the text of "overlay-option-sun-shade" is set in "Atkinson Hyperlegible Next" at 15 pt with weight 600
- **AND** the text of "details-toggle" is set in "Atkinson Hyperlegible Next" at 15 pt with weight 600
- **AND** the text of "tape-progress" is set in "Atkinson Hyperlegible Next" at 14 pt with weight 600
- **AND** the text of "offline-notice" is set in "Atkinson Hyperlegible Next" at 14 pt with weight 600
- **AND** the text of "sun-state" is set in "Atkinson Hyperlegible Next" at 14 pt with weight 700
- **AND** the text of "attribution" is set in "Atkinson Hyperlegible Next" at 12 pt with weight 600

#### Scenario: The first-run hint's text, Got it and the Settings page's texts use their roles
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the text of "first-run-hint-got-it" is set in "Atkinson Hyperlegible Next" at 15 pt with weight 600
- **WHEN** the user taps "settings-button"
- **THEN** the text of "settings-title" is set in "Atkinson Hyperlegible Next" at 23 pt with weight 700
- **AND** the text of "settings-section-map" is set in "Atkinson Hyperlegible Next" at 16 pt with weight 700
- **AND** the text of "about-licence" is set in "Atkinson Hyperlegible Next" at 16 pt with weight 400
- **AND** the text of "setting-reuse-searches-note" is set in "Atkinson Hyperlegible Next" at 14 pt with weight 400

#### Scenario: The Mono role of the debug box
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Tiles" is "on"
- **WHEN** the app is launched
- **THEN** the text of "debug-box" is set in "Atkinson Hyperlegible Mono" at 12 pt with weight 500

#### Scenario: Prime and double prime come from the fallback font and the text is unaltered
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Coordinates" is "Degrees, minutes, seconds"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "coordinates-label" is "46°41′10.7″ N, 7°51′47.5″ E"
- **AND** the text of "coordinates-label" is set in "Atkinson Hyperlegible Next" at 15 pt with weight 600

#### Scenario: The website loads its fonts from its own origin
- **PLATFORMS** @web
- **GIVEN** the app is launched
- **WHEN** the app settles
- **THEN** every request went to a server of NET-3
- **AND** no request was sent to "fonts.googleapis.com"
- **AND** no request was sent to "fonts.gstatic.com"

#### Scenario: Manual check: the shipped fonts hold every character of the texts
- **PLATFORMS** @android @ios @web
- **GIVEN** the font files of Atkinson Hyperlegible Next and Atkinson Hyperlegible Mono that the platform's build ships (the APK's assets, the iOS bundle, the website's own files) and a font inspection tool such as `fc-query` or `ttx`
- **WHEN** the person lists the code points each file covers
- **THEN** both files are the full fonts, not subsets, and each covers U+2212 −, U+2026 …, U+00B7 ·, U+00A9 ©, U+00B0 °, U+2019 ’, U+2013 – and U+00D7 ×, besides the ASCII letters, digits and punctuation; Atkinson Hyperlegible Next covers the weights 200 to 800

### Requirement: UI-37 Icons
Every icon MUST be Material Symbols Rounded, weight 500, fill 0, grade 0, 24 × 24 pt unless stated, shipped with each implementation (Web: from its own origin): `settings`, `location_searching` (idle, waiting), `my_location` (ready), `search` and `info` at 20 pt, `arrow_back`, `close`, `delete`, `expand_more` or `expand_less`, `chevron_right`, `download_for_offline`. While waiting the location button's icon SHALL pulse from 100 % to 30 % opacity and back, 500 ms each way.

#### Scenario: The map screen's icons
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **WHEN** the clock advances by 5.5 s
- **THEN** "settings-button" shows the icon "settings"
- **AND** "location-button" shows the icon "location_searching"
- **AND** "coordinates-search-icon" shows the icon "search"
- **AND** "coordinates-search-icon" is 20 pt wide and 20 pt tall within 0.5 pt
- **AND** "attribution-button" shows the icon "info"
- **AND** "details-toggle" shows the icon "expand_more"

#### Scenario: A ready location button shows my_location
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **WHEN** the device reports the position 46.6863, 7.8632 with an accuracy of 10 m
- **THEN** "location-button" shows the icon "my_location"
- **AND** the icon of "location-button" does not pulse

#### Scenario: The waiting pulse goes from 100 % to 30 % and back in 500 ms each way
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **WHEN** the user taps "location-button"
- **THEN** "location-button" shows the icon "location_searching"
- **AND** the icon of "location-button" is drawn at 100 % opacity
- **WHEN** the clock advances by 0.5 s
- **THEN** the icon of "location-button" is drawn at 30 % opacity
- **WHEN** the clock advances by 0.5 s
- **THEN** the icon of "location-button" is drawn at 100 % opacity
- **AND** the icon of "location-button" pulses

#### Scenario: The website loads its icons from its own origin
- **PLATFORMS** @web
- **GIVEN** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "e"
- **THEN** "search-clear" shows the icon "close"
- **AND** every request went to a server of NET-3
- **AND** no request was sent to "fonts.gstatic.com"

### Requirement: UI-38 Controls
Controls MUST look as UI-38 lists: the selected toggle segment Sun at weight 700, the other Paper; chips Paper with a 1.5 pt Ink outline, 40 pt tall, 48 pt to touch; `Now` Mist; primary buttons Sun with an Ink outline; outlined buttons Paper with an Ink outline, 48 pt tall; disabled buttons Mist with Slate text; the search field Mist. A pressed control SHALL show Mist at 50 % over its fill; the focused element a 2 pt Ink ring 2 pt outside it inside a 2 pt Paper ring.

#### Scenario: The toggle marks the selected segment by its Sun fill and weight 700
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **THEN** "overlay-option-sun-shade" is selected
- **AND** the pixel of "overlay-option-sun-shade" at 10, 10 pt has the colour "#FFC400" within 2 per channel
- **AND** the pixel of "overlay-option-off" at 10, 10 pt has the colour "#FFFFFF" within 2 per channel
- **AND** the text of "overlay-option-sun-shade" is set in "Atkinson Hyperlegible Next" at 15 pt with weight 700
- **AND** the text of "overlay-option-off" is set in "Atkinson Hyperlegible Next" at 15 pt with weight 600

#### Scenario: The chips and Now are 40 pt tall and 48 pt to touch
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** "date-button" spans x 16 to 140.1 pt within 1 pt
- **AND** "date-button" spans y 646 to 686 pt within 0.5 pt
- **AND** the touch box of "date-button" spans x 16 to 140.1 and y 642 to 690 pt within 1 pt
- **AND** the touch box of "now-button" spans x 330.2 to 384 and y 642 to 690 pt within 1 pt
- **AND** the pixel of "date-button" at 0.75, 20 pt has the colour "#14202B" within 8 per channel
- **AND** the pixel of "date-button" at 6, 20 pt has the colour "#FFFFFF" within 2 per channel
- **AND** the pixel of "now-button" at 4, 20 pt has the colour "#EEF1F4" within 2 per channel

#### Scenario: Got it is a small primary button 40 pt tall and 48 pt to touch
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **WHEN** the app is launched
- **THEN** "first-run-hint-got-it" spans y 256 to 296 pt within 0.5 pt
- **AND** the touch box of "first-run-hint-got-it" spans x 277.3 to 340 and y 252 to 300 pt within 1 pt
- **AND** the pixel of "first-run-hint-got-it" at 6, 20 pt has the colour "#FFC400" within 2 per channel
- **AND** the pixel of "first-run-hint-got-it" at 0.75, 20 pt has the colour "#14202B" within 8 per channel

#### Scenario: An outlined button is Paper with an Ink outline
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** the pixel of "clear-saved-button" at 8, 24 pt has the colour "#FFFFFF" within 2 per channel
- **AND** the pixel of "clear-saved-button" at 0.75, 24 pt has the colour "#14202B" within 8 per channel

#### Scenario: The primary button Download visible area and its disabled look
- **PLATFORMS** @android @ios
- **GIVEN** the stored last view is 46.5935, 7.9091 at zoom 11
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **AND** the pixel of "download-button" at 8, 26 pt has the colour "#FFC400" within 2 per channel
- **WHEN** the user taps "download-button"
- **THEN** "download-button" is disabled
- **AND** the pixel of "download-button" at 8, 26 pt has the colour "#EEF1F4" within 2 per channel

#### Scenario: The focused element shows the focus ring
- **PLATFORMS** @web
- **GIVEN** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "e"
- **WHEN** the user presses the key "Tab"
- **THEN** "search-clear" has the keyboard focus
- **AND** "search-clear" shows the focus ring

#### Scenario: Manual check: pressed states and the colours of switches, sliders and radio buttons
- **PLATFORMS** @android @ios @web
- **GIVEN** Sunshine on the platform's reference device, on the Settings page
- **WHEN** the person presses and holds the `Clear saved places` button, then looks at the `Timings` switch off and on, the `Overlay opacity` slider and the radio buttons of the `Coordinates` dialog
- **THEN** while held, the button is covered by a light grey-blue veil (#EEF1F4 at 50 %); the switch off shows a white track with a grey #5B6875 edge and thumb, on a dark #14202B track with a yellow #FFC400 thumb; the slider shows a 4 pt dark active track, a thinner grey inactive track and a dark thumb 20 pt across; the selected radio button is a dark ring with a dark dot and the others grey rings, wherever the platform lets the app set these colours

### Requirement: UI-52 Motion and reduced motion
The app MUST move things only in answer to the user: details expand and collapse in 200 ms, a tap to centre and a double-tap zoom take 300 ms (±50 ms), page transitions end within 100 ms, the waiting pulse takes 1 s per cycle; under reduce motion all of them SHALL happen at once, the pulse a steady 60 % opacity. Everything else happens at once: cards, notices, a chosen search result, a tap of the location button; nothing animates at launch; drags follow the finger.

#### Scenario: A tap to centre is animated over 300 ms
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps the map at 100 pt right and 0 pt down from the crosshair
- **AND** the app settles
- **THEN** the last camera move was animated over 300 ms within 50 ms

#### Scenario: A double-tap zoom is animated over 300 ms
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user double-taps the map at 100 pt right and 0 pt down from the crosshair
- **AND** the app settles
- **THEN** the last camera move was animated over 300 ms within 50 ms
- **AND** the map zoom is 13 within 0.01

#### Scenario: Under reduce motion a tap to centre and a double-tap zoom happen at once
- **PLATFORMS** @android @ios @web
- **GIVEN** reduce motion is on
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps the map at 100 pt right and 0 pt down from the crosshair
- **THEN** the last camera move happened at once
- **AND** the map centre is 46.6863, 7.8804 within 0.0001°
- **WHEN** the user double-taps the map at 0 pt right and 0 pt down from the crosshair
- **THEN** the last camera move happened at once
- **AND** the map zoom is 13 within 0.01

#### Scenario: The details expand within 200 ms
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 400 × 1000 pt
- **AND** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the app is launched
- **AND** the app settles
- **AND** "sun-panel" spans y 780 to 1000 pt within 0.5 pt
- **WHEN** the user taps "details-toggle"
- **AND** the clock advances by 0.2 s
- **THEN** "sun-panel" spans y 560 to 1000 pt within 0.5 pt

#### Scenario: Under reduce motion the details expand at once and the pulse is a steady 60 %
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 400 × 1000 pt
- **AND** the horizon of every location is a complete 10.0° at every azimuth
- **AND** reduce motion is on
- **AND** location access is "precise"
- **AND** the app is launched
- **AND** the app settles
- **WHEN** the user taps "details-toggle"
- **THEN** "sun-panel" spans y 560 to 1000 pt within 0.5 pt
- **WHEN** the user taps "location-button"
- **THEN** the icon of "location-button" does not pulse
- **AND** the icon of "location-button" is drawn at 60 % opacity

#### Scenario: Cards, the status card and a chosen search result appear at once
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **THEN** "overlay-status-card" is shown
- **WHEN** the user taps "coordinates-label"
- **AND** the user sets the text of "search-field" to "46.5935, 7.9091"
- **AND** the user taps "search-result-1"
- **THEN** the last camera move happened at once
- **AND** the map centre is 46.5935, 7.9091 within 0.0001°

#### Scenario: A tap of the ready location button shows the map at the position at once
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** location access is "precise"
- **AND** the app is launched
- **AND** the device reports the position 46.5935, 7.9091 with an accuracy of 10 m
- **WHEN** the user taps "location-button"
- **THEN** the last camera move happened at once
- **AND** the map centre is 46.5935, 7.9091 within 0.0001°

#### Scenario: A drag follows the finger, also under reduce motion
- **PLATFORMS** @android @ios @web
- **GIVEN** reduce motion is on
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user drags the map by 100 pt right and 0 pt down
- **THEN** the map centre is 46.6863, 7.8460 within 0.0001°

### Requirement: UI-39 Never blocked
Loading data or computing MUST NOT block input on any screen: while tiles load, horizons or overlays compute, or a search request runs, the map SHALL stay draggable and zoomable, and the toggle, panel, tape and buttons stay usable. The app MUST NOT show a modal loading screen, a spinner over the content, or a dialog that waits for a computation.

#### Scenario: While a horizon waits for its tiles the map, the toggle, the tape and the buttons work
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "tiles.mapterhorn.com" answers every request after 60 s
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the text of "sunshine-headline" is "Sunshine …"
- **WHEN** the user drags the map by 100 pt right and 0 pt down
- **THEN** the map centre is 46.6863, 7.8460 within 0.0001°
- **WHEN** the user pinches the map by 1 zoom levels
- **THEN** the map zoom is 13 within 0.01
- **WHEN** the user taps "overlay-option-sun-shade"
- **THEN** "overlay-option-sun-shade" is selected
- **WHEN** the user taps "time-tape" at 70 pt right of its centre
- **THEN** the text of "selected-time" is "13:00"
- **WHEN** the user taps "settings-button"
- **THEN** "settings-page" is shown

#### Scenario: While a search request runs the field and the back arrow work
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "photon.komoot.io" answers every request after 30 s
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "eiger"
- **AND** the clock advances by 0.4 s
- **AND** the text of "search-notice" is "Searching…"
- **WHEN** the user types " nordwand"
- **THEN** the text of "search-field" is "eiger nordwand"
- **WHEN** the user taps "search-back"
- **THEN** "map-screen" is shown

### Requirement: UI-40 Loading shown in place
A value being loaded or computed MUST be visibly marked as incomplete in place: `…` in the headline and `Altitude`; the badge `…` or `Night`; the strip's steps without a state in Fog and its progress; the status card's computing notice; the previous overlay kept; Fog where a map tile is not loaded; the dotted or dashed sun line; `Searching…`; the regions' downloading or waiting statuses. A value of another location or time MUST NOT be shown in place of a loading one.

#### Scenario: While the horizon and the altitude load, every value says so in place
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "tiles.mapterhorn.com" answers every request after 60 s
- **AND** the stored setting "Details" is "expanded"
- **WHEN** the app is launched
- **THEN** the text of "sunshine-headline" is "Sunshine …"
- **AND** the text of "details-altitude" is "Altitude …"
- **AND** the text of "sun-state" is "…"
- **AND** the strip state at "12:00" is "not computed"
- **AND** the text of "tape-progress" is "0 %"
- **AND** the sun line is "dotted"

#### Scenario: After a move, the new location's values load without showing the previous ones
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **AND** the text of "details-altitude" is "Altitude 500 m"
- **AND** the server "tiles.mapterhorn.com" answers every request after 60 s
- **WHEN** the map is centred on 46.5935, 7.9091 at zoom 12
- **THEN** the text of "details-altitude" is "Altitude …"
- **AND** the text of "sunshine-headline" is "Sunshine …"

#### Scenario: While the overlay computes, the status card says so
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "tiles.mapterhorn.com" answers every request after 60 s
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **THEN** the text of "overlay-notice" is "Computing sun and shade …"

#### Scenario: Map tiles not loaded yet leave Fog
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "tile.opentopomap.org" answers every request after 60 s
- **WHEN** the app is launched
- **THEN** the pixel of "map" at 60, 500 pt has the colour "#E1E6EB" within 2 per channel

#### Scenario: A search request in progress shows Searching…
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "photon.komoot.io" answers every request after 30 s
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "eiger"
- **AND** the clock advances by 0.4 s
- **THEN** the text of "search-notice" is "Searching…"

### Requirement: UI-41 Unknown shown as unknown
Where data is missing, the network is off or a server fails, a value MUST NOT be replaced by a default such as flat ground, 0 m or sun. It MUST be shown as unknown, or bounded where its feature gives a bound: the text `unknown` in the headline and `Altitude`, the badge `Unknown`, the hatching on the overlay and the strip, or a dotted sun line.

#### Scenario: Failing elevation tiles make every value unknown
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "tiles.mapterhorn.com" fails every request with a network error
- **AND** the stored setting "Details" is "expanded"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the text of "sunshine-headline" is "Sunshine unknown"
- **AND** the text of "details-altitude" is "Altitude unknown"
- **AND** the text of "sun-state" is "Unknown"
- **AND** the strip state at "12:00" is "unknown"
- **AND** the sun line is "dotted"

#### Scenario: Offline without stored tiles, values are unknown, not defaults
- **PLATFORMS** @android @ios @web
- **GIVEN** the device is offline
- **AND** the stored setting "Details" is "expanded"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the text of "sunshine-headline" is "Sunshine unknown"
- **AND** the text of "details-altitude" is "Altitude unknown"
- **AND** the text of "sun-state" is "Unknown"

### Requirement: UI-42 Empty states
Empty lists and absent values MUST be stated in words: no offline region, no place found, no sun period on the selected day, an event absent on the selected day. While the search field is empty and the device is online, the Search page SHALL show no list, no notice and no attribution line.

#### Scenario: A day without sun says none this day
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 80.0° at every azimuth
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the text of "sunshine-headline" is "Sunshine none this day"

#### Scenario: Absent events are stated in words
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 78.2232, 15.6267 at zoom 10
- **AND** the stored setting "Details" is "expanded"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the text of "details-sunrise" is "Sunrise none this day"
- **AND** the text of "details-sunset" is "Sunset none this day"
- **AND** the text of "details-whole-day" is "Sun below the horizon all day"

#### Scenario: No place found is stated in words
- **PLATFORMS** @android @ios @web
- **GIVEN** Photon's answer for "xyzzy" holds no result
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "xyzzy"
- **AND** the app settles
- **THEN** the text of "search-none-found" is "No places found"
- **AND** "search-result-1" is not shown

#### Scenario: An empty search field online shows nothing below the top bar
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **WHEN** the user taps "coordinates-label"
- **THEN** "search-result-1" is not shown
- **AND** "search-notice" is not shown
- **AND** "search-none-found" is not shown
- **AND** "search-attribution" is not shown

#### Scenario: No offline region is stated in words
- **PLATFORMS** @android @ios
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "settings-offline-maps"
- **THEN** the text of "no-regions" is "No offline regions yet"

### Requirement: UI-43 Errors
Errors MUST be shown as inline texts next to what they concern, never in an error dialog: the Search page's notice when a search fails; the Settings page's result line when browsed tiles or saved places could not be cleared; a region's incomplete status, waiting for network or for storage; the location notices.

#### Scenario: A failed search is a notice on the Search page
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "photon.komoot.io" answers every request with status 503
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "eiger"
- **AND** the app settles
- **THEN** "search-page" is shown
- **AND** the text of "search-notice" is "Search unavailable · showing saved places"
- **AND** the text of "search-none-found" is "No places found"

#### Scenario: A region without network says so in its status line
- **PLATFORMS** @android @ios
- **GIVEN** the stored last view is 46.5935, 7.9091 at zoom 11
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **AND** the device is offline
- **WHEN** the user taps "download-button"
- **THEN** "offline-page" is shown
- **AND** the text of "region-1-status" contains "waiting for network"

#### Scenario: A refused location access is a notice on the map screen
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "refused for good"
- **AND** the app is launched
- **WHEN** the user taps "location-button"
- **THEN** the text of "location-notice" contains "Location access is off for Sunshine."
- **AND** "map-screen" is shown

### Requirement: UI-44 Offline notices
The offline notice MUST sit in the top column below the status card (compact) or in the left column below row 1 (wide). It SHALL be as wide as its text, at most the column, its text wrapping, with Ink fill, 10 pt corners, the floating shadow, padding 6 pt above and below and 12 pt left and right, and text in Value Paper; it is not styled as an error. Web: the slowed notice takes the same place and look. Widths from text measurement within ±1 pt, other positions within ±0.5 pt.

#### Scenario: 360 × 800 pt, Off: the offline notice is 294.1 × 30 pt at x 8–302.1, y 144–174
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the device is offline
- **WHEN** the app is launched
- **THEN** the text of "offline-notice" is "You are offline. Map tiles may be missing."
- **AND** "offline-notice" spans x 8 to 302.1 pt within 1 pt
- **AND** "offline-notice" spans y 144 to 174 pt within 0.5 pt
- **AND** the text of "offline-notice" is shown on 1 lines
- **AND** the text of "offline-notice" is set in "Atkinson Hyperlegible Next" at 14 pt with weight 600
- **AND** the pixel of "offline-notice" at 4, 15 pt has the colour "#14202B" within 2 per channel

#### Scenario: 732 × 412 pt with L 48: the text wraps onto two lines and the notice is 48 pt tall
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 732 × 412 pt with the insets top 0, bottom 0, left 48 and right 0
- **AND** the device is offline
- **WHEN** the app is launched
- **THEN** the text of "offline-notice" is shown on 2 lines
- **AND** "offline-notice" spans y 64 to 112 pt within 0.5 pt
- **AND** "offline-notice" lies inside the safe area

#### Scenario: On the website the slowed notice takes the offline notice's place below row 1
- **PLATFORMS** @web
- **GIVEN** the window is 1280 × 800 pt
- **AND** the app is launched
- **WHEN** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **THEN** "slowed-notice" is shown within 5 s
- **AND** the text of "slowed-notice" is "Loading slowed to spare the free map servers."
- **AND** "slowed-notice" spans y 64 to 94 pt within 0.5 pt
- **AND** the pixel of "slowed-notice" at 4, 15 pt has the colour "#14202B" within 2 per channel
- **AND** the text of "slowed-notice" is set in "Atkinson Hyperlegible Next" at 14 pt with weight 600

### Requirement: UI-45 Touch targets
Every element that reacts to a tap MUST be at least 48 × 48 pt to touch, and at least 48 pt tall when it spans the full width: buttons, toggle segments, the pill, the chips, `Now`, the details toggle, the tape, `Got it`, the notices' actions, page entries, dialog rows, About lines, search results, the clear and delete buttons. The target MAY exceed the visible bounds; links inside a line of text SHALL have no minimum. Touch boxes are checked within ±0.5 pt, ±1 pt where a width comes from text.

#### Scenario: The map screen's touch targets are at least 48 pt
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **AND** the app settles
- **WHEN** the clock advances by 5.5 s
- **THEN** the touch box of "settings-button" spans x 304 to 352 and y 32 to 80 pt within 0.5 pt
- **AND** the touch box of "location-button" spans x 304 to 352 and y 490 to 538 pt within 0.5 pt
- **AND** the touch box of "attribution-button" spans x 8 to 56 and y 490 to 538 pt within 0.5 pt
- **AND** the touch box of "coordinates-label" spans x 8 to 296 and y 32 to 80 pt within 0.5 pt
- **AND** the touch box of "date-button" spans x 16 to 140.1 and y 558 to 606 pt within 1 pt
- **AND** the touch box of "now-button" spans x 290.2 to 344 and y 558 to 606 pt within 1 pt
- **AND** "time-tape" spans y 654 to 710 pt within 0.5 pt

#### Scenario: The Search page's clear button is 48 × 48 pt to touch
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "e"
- **THEN** the touch box of "search-clear" spans x 344 to 392 and y 8 to 56 pt within 0.5 pt

### Requirement: UI-46 Descriptions for screen readers: names and roles
Elements without visible text MUST carry these descriptions: `Settings`, `My location` in every state, `Map attribution`, `Search places` for the search icon, `Show details` or `Hide details`, `Timeline` with its time and the actions `Earlier` and `Later`, `Back`, `Clear`, `Delete region`; elements with visible text SHALL be read by it. The toggle MUST be one group with a single choice; switches and radio buttons announce their state; the chips and the details toggle are buttons.

#### Scenario: The map screen's buttons carry their descriptions
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "First-run hint" is "dismissed"
- **AND** location access is "precise"
- **AND** the app is launched
- **AND** the clock advances by 5.5 s
- **THEN** the accessible name of "settings-button" is "Settings"
- **AND** the accessible name of "location-button" is "My location"
- **AND** the accessible name of "attribution-button" is "Map attribution"
- **AND** the accessible name of "coordinates-search-icon" is "Search places"
- **AND** the accessible name of "details-toggle" is "Show details"
- **AND** the accessible role of "date-button" is "button"
- **AND** the accessible role of "selected-time" is "button"
- **AND** the accessible role of "details-toggle" is "button"
- **WHEN** the user taps "details-toggle"
- **THEN** the accessible name of "details-toggle" is "Hide details"
- **WHEN** the user taps "location-button"
- **THEN** the accessible name of "location-button" is "My location"
- **WHEN** the device reports the position 46.6863, 7.8632 with an accuracy of 10 m
- **THEN** the accessible name of "location-button" is "My location"

#### Scenario: The time tape is the Timeline with its time and the actions Earlier and Later
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **THEN** the accessible name of "time-tape" is "Timeline"
- **AND** the accessible value of "time-tape" is "12:00"
- **AND** "time-tape" offers the accessible action "Earlier"
- **AND** "time-tape" offers the accessible action "Later"
- **WHEN** the screen reader performs the action "Later" on "time-tape"
- **THEN** the accessible value of "time-tape" is "12:05"

#### Scenario: The overlay toggle is one group with a single choice
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **THEN** the accessible role of "overlay-toggle" is "radio group"
- **AND** the accessible role of "overlay-option-off" is "radio button"
- **AND** the accessible name of "overlay-option-off" is "Off"
- **AND** the accessible name of "overlay-option-sun-shade" is "Sun & shade"
- **AND** "overlay-option-off" is selected
- **AND** "overlay-option-sun-shade" is not selected

#### Scenario: Back arrows, the clear button and switches carry their descriptions and states
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **AND** the accessible name of "settings-back" is "Back"
- **AND** the accessible role of "debug-switch-tiles" is "switch"
- **AND** "debug-switch-tiles" is not selected
- **AND** the user taps "settings-back"
- **WHEN** the user taps "coordinates-label"
- **AND** the user types "e"
- **THEN** the accessible name of "search-back" is "Back"
- **AND** the accessible name of "search-clear" is "Clear"

#### Scenario: The details are read row by row, each cell as its label and value
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the screen reader reads the children of "details" in the order "details-altitude, details-day-length, details-azimuth, details-elevation, details-sunrise, details-sunset, details-civil-dawn, details-civil-dusk, details-time-zone"
- **AND** the accessible name of "details-altitude" is "Altitude 500 m"
- **AND** the accessible name of "details-time-zone" is "Time zone Europe/Zurich"

#### Scenario: The crosshair, the sun line and the overlay are not announced
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 02:00"
- **AND** the stored last view is 46.8182, 8.2275 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **WHEN** the app settles
- **THEN** "crosshair" is hidden from screen readers
- **AND** "sun-line" is hidden from screen readers
- **AND** "overlay-layer" is hidden from screen readers

### Requirement: UI-46 Descriptions for screen readers: status messages and zoom actions
Status messages MUST be announced politely, after the current speech and without moving the focus: the offline notice and the website's request-limit notice, the status card's notice, the location notices, `Added to the list below.`, the Search page's notices and changes of its results count, and the results of `Clear browsed tiles` and `Clear saved places`. The map MUST offer the actions `Zoom in` and `Zoom out`, one zoom level about the map's centre, within the limits of MAP-1.

#### Scenario: The map screen's notices are announced politely
- **PLATFORMS** @android @ios @web
- **GIVEN** the device is offline
- **AND** location access is "refused for good"
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **WHEN** the user taps "location-button"
- **THEN** "offline-notice" is announced politely
- **AND** "overlay-notice" is announced politely
- **AND** "location-notice" is announced politely

#### Scenario: The Search page's notices and results count are announced politely
- **PLATFORMS** @android @ios @web
- **GIVEN** the device is offline
- **AND** the app is launched
- **WHEN** the user taps "coordinates-label"
- **AND** the user types "eiger"
- **THEN** "search-notice" is announced politely
- **AND** "search-results" is announced politely

#### Scenario: The results of Clear saved places are announced politely
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "clear-saved-button"
- **THEN** "clear-saved-message" is announced politely

#### Scenario: The Offline page's line and the result of Clear browsed tiles are announced politely
- **PLATFORMS** @android @ios
- **GIVEN** the stored last view is 46.5935, 7.9091 at zoom 11
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the app settles
- **AND** the user taps "clear-browsed-button"
- **AND** "clear-browsed-message" is announced politely
- **WHEN** the user taps "settings-offline-maps"
- **AND** the user taps "download-button"
- **THEN** the text of "download-info" is "Added to the list below."
- **AND** "download-info" is announced politely

#### Scenario: The website's request-limit notice is announced politely
- **PLATFORMS** @web
- **GIVEN** the window is 1280 × 800 pt
- **AND** the app is launched
- **AND** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **AND** the user drags the map by -620 pt right and 0 pt down
- **WHEN** "slowed-notice" is shown within 5 s
- **THEN** "slowed-notice" is announced politely

#### Scenario: The map offers Zoom in and Zoom out within the zoom limits
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **THEN** "map" offers the accessible action "Zoom in"
- **AND** "map" offers the accessible action "Zoom out"
- **WHEN** the screen reader performs the action "Zoom in" on "map"
- **AND** the app settles
- **THEN** the map zoom is 13 within 0.01
- **AND** the map centre is 46.6863, 7.8632 within 0.0001°
- **WHEN** the screen reader performs the action "Zoom out" on "map"
- **AND** the screen reader performs the action "Zoom out" on "map"
- **AND** the app settles
- **THEN** the map zoom is 11 within 0.01
- **WHEN** the map is centred on 46.6863, 7.8632 at zoom 17
- **AND** the screen reader performs the action "Zoom in" on "map"
- **AND** the app settles
- **THEN** the map zoom is 17 within 0.01

#### Scenario: Manual check: a real screen reader reads the map screen
- **PLATFORMS** @android @ios @web
- **GIVEN** the platform's reference device with its screen reader on (TalkBack, VoiceOver; web: VoiceOver with Safari or NVDA with Chrome), Sunshine at Interlaken with the details expanded and the device offline
- **WHEN** the person swipes through the map screen element by element, then switches `Sun & shade` on
- **THEN** the screen reader reads `Search places` with the coordinates, `Settings`, the toggle as one group with `Off` selected, `Timeline` with the time and its actions `Earlier` and `Later`, `Show details` or `Hide details` as a button, and each detail as its label and value such as `Altitude unknown`; it never reads the crosshair, the sun line or the overlay; `You are offline. Map tiles may be missing.` and `Zoom in to see sun and shade` are announced once each without moving the focus

### Requirement: UI-47 Text size
Texts MUST follow the platform's text size setting, line heights 1.3 times the font size rounded to whole pt. Elements holding text SHALL grow: the pill wraps the coordinates after the comma, the toggle's labels wrap and it grows, chips and rows grow, the date/time row takes more lines; what does not fit scrolls; no text is cut off but the debug box's lower lines. The tape MUST be 40 pt plus Small's line height; non-text sizes stay. Web: WCAG 1.4.12 text spacing cuts off nothing. Sizes ±0.5 pt.

#### Scenario: At 200 % text size the pill and the toggle wrap and grow, the tape grows, the buttons and the crosshair keep their size
- **PLATFORMS** @android @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the text size is 200 %
- **WHEN** the app is launched
- **THEN** the text of "coordinates-label" is shown on 2 lines
- **AND** line 1 of "coordinates-label" is "46.8182° N,"
- **AND** line 2 of "coordinates-label" is "8.2275° E"
- **AND** the text of "overlay-option-sun-shade" is shown on 2 lines
- **AND** "overlay-toggle" is 344 pt wide and 86 pt tall within 0.5 pt
- **AND** "time-tape" is 328 pt wide and 71 pt tall within 0.5 pt
- **AND** "settings-button" is 48 pt wide and 48 pt tall within 0.5 pt
- **AND** "crosshair" spans x 164 to 196 and y 384 to 416 pt within 0.5 pt
- **AND** "sun-panel" can be scrolled

#### Scenario: At the largest text sizes texts wrap and no size in pt of a non-text element changes
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the text size is 200 %
- **WHEN** the app is launched
- **THEN** the text of "coordinates-label" is shown on 2 lines
- **AND** the text of "overlay-option-sun-shade" is shown on 2 lines
- **AND** the text of "coordinates-label" is "46.8182° N, 8.2275° E"
- **AND** "settings-button" is 48 pt wide and 48 pt tall within 0.5 pt
- **AND** "location-button" is 48 pt wide and 48 pt tall within 0.5 pt
- **AND** "crosshair" spans x 164 to 196 and y 384 to 416 pt within 0.5 pt
- **AND** "time-tape" spans x 16 to 344 pt within 0.5 pt

#### Scenario: At 200 % text size the tape keeps 70 pt per hour
- **PLATFORMS** @android @ios @web
- **GIVEN** the text size is 200 %
- **AND** the app is launched
- **WHEN** the user taps "time-tape" at 70 pt right of its centre
- **THEN** the text of "selected-time" is "13:00"

#### Scenario: On the website the text spacing of WCAG 1.4.12 cuts off and overlaps no text
- **PLATFORMS** @web
- **GIVEN** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **AND** the user style sheet sets the text spacing of WCAG 1.4.12
- **AND** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the text of "coordinates-label" is "46.8182° N, 8.2275° E"
- **AND** "coordinates-label" does not overlap "settings-button"
- **AND** "date-button" does not overlap "selected-time"
- **AND** "selected-time" does not overlap "now-button"
- **AND** "sun-state" does not overlap "sunshine-headline"
- **AND** "sunshine-headline" does not overlap "time-tape"
- **AND** "overlay-option-off" does not overlap "overlay-option-sun-shade"
- **AND** the text of "first-run-hint-got-it" is "Got it"

### Requirement: UI-48 Language and direction
Every text the app shows MUST be English and the same on every device, whatever the device's language; numbers, dates, times and sizes are formatted independently of the device's locale. The layout MUST NOT be mirrored for right-to-left languages. Dialogs supplied by the platform MAY use the device's language for their own texts.

#### Scenario: A German-speaking device shows the English texts and formats
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's language and region are "de-CH"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the text of "now-button" is "Now"
- **AND** the text of "date-button" is "Sunday 21 Dec"
- **AND** the text of "selected-time" is "12:00"
- **AND** the text of "coordinates-label" is "46.6863° N, 7.8632° E"
- **AND** the text of "details-altitude" is "Altitude 500 m"
- **AND** the text of "details-toggle" is "Details"
- **AND** the text of "overlay-option-sun-shade" is "Sun & shade"

#### Scenario: A right-to-left language does not mirror the layout
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's language and region are "ar-EG"
- **AND** the window is 360 × 800 pt with the insets top 24, bottom 34, left 0 and right 0
- **WHEN** the app is launched
- **THEN** "coordinates-label" spans x 8 to 296 pt within 0.5 pt
- **AND** "settings-button" spans x 304 to 352 pt within 0.5 pt
- **AND** "overlay-option-off" spans x 9.5 to 179.5 pt within 0.5 pt
- **AND** "date-button" spans x 16 to 140.1 pt within 1 pt
- **AND** the text of "now-button" is "Now"

### Requirement: UI-53 Contrast
Text in the roles Body, Secondary, Label and Value, and Small text, MUST have a contrast ratio of at least 7:1 against its background (WCAG 2 relative luminance), as the pairs of UI-33 give. The only exceptions SHALL be `Delete` in the delete confirmation (Here on Paper, 5.06:1), the search field's placeholder and disabled buttons' labels (Slate on Mist, 6.43:1) and the state badge (6.10:1, 17.33:1, 10.34:1, 13.15:1).

#### Scenario: Text colours on their backgrounds meet 7:1
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** the pixel of "settings-page" at 180, 4 pt has the colour "#FFFFFF" within 2 per channel
- **AND** the pixel of "clear-saved-button" at 8, 24 pt has the colour "#FFFFFF" within 2 per channel

#### Scenario: Manual check: the contrast of texts and their backgrounds
- **PLATFORMS** @android @ios @web
- **GIVEN** screenshots from the platform's reference device of the map screen (with the details expanded, `Sun & shade` on and the device offline), the Settings page, the Search page with an entry and its placeholder, and, in the apps, the Offline page with a region and its delete confirmation
- **WHEN** the person samples the colour of the glyphs and of the background of every text with a colour picker and computes the WCAG 2 contrast ratio
- **THEN** every text in the roles Body, Secondary, Label, Value and Small is #14202B or #4A5866 on #FFFFFF, #EEF1F4 or #E1E6EB, or #FFFFFF on #14202B, at least 7:1; the only lower ratios are `Delete` in #D42A20 on white (5.06:1), the placeholder `Search places or coordinates` and disabled button labels in #4A5866 on #EEF1F4 (6.43:1), and the state badge's texts (#FFFFFF on #3A6496 6.10:1, on #0E1B2C 17.33:1; #14202B on #FFC400 10.34:1, on #E1E6EB 13.15:1)

### Requirement: UI-49 Test ids: map screen
Every element of the map screen that a test may touch or read MUST carry its test id of UI-49 in kebab case, addressable on every platform, unique per screen; a repeated element carries its 1-based position and its parts append their name. Ids SHALL NOT change with the language, the state or the content.

#### Scenario: The map screen's ids at the first launch
- **PLATFORMS** @android @ios @web
- **WHEN** the app is launched
- **THEN** "map-screen" is shown
- **AND** "map" is shown
- **AND** "crosshair" is shown
- **AND** "sun-line" is shown
- **AND** "settings-button" is shown
- **AND** "location-button" is shown
- **AND** "coordinates-label" is shown
- **AND** "coordinates-search-icon" is shown
- **AND** "overlay-toggle" is shown
- **AND** "overlay-option-off" is shown
- **AND** "overlay-option-sun-shade" is shown
- **AND** "first-run-hint" is shown
- **AND** "first-run-hint-got-it" is shown
- **AND** "sun-panel" is shown
- **AND** "date-button" is shown
- **AND** "selected-time" is shown
- **AND** "now-button" is shown
- **AND** "sun-state" is shown
- **AND** "sunshine-headline" is shown
- **AND** "time-tape" is shown
- **AND** "time-tape-strip" is shown
- **AND** "time-tape-needle" is shown
- **AND** "tape-progress" is shown
- **AND** "details-toggle" is shown

#### Scenario: The ids of the details
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 400 × 1000 pt
- **AND** the stored setting "Details" is "expanded"
- **WHEN** the app is launched
- **THEN** "details" is shown
- **AND** "details-altitude" is shown
- **AND** "details-day-length" is shown
- **AND** "details-azimuth" is shown
- **AND** "details-elevation" is shown
- **AND** "details-sunrise" is shown
- **AND** "details-sunset" is shown
- **AND** "details-civil-dawn" is shown
- **AND** "details-civil-dusk" is shown
- **AND** "details-time-zone" is shown

#### Scenario: The ids of the overlay and its status card
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 02:00"
- **AND** the stored last view is 46.8182, 8.2275 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **WHEN** the app settles
- **THEN** "overlay-layer" is shown
- **AND** "overlay-status-card" is shown
- **AND** "overlay-legend" is shown
- **AND** "legend-shade" is shown
- **AND** "legend-unknown" is shown
- **WHEN** the map is centred on 46.8182, 8.2275 at zoom 10
- **THEN** "overlay-notice" is shown

#### Scenario: The ids of the attribution, the offline notice, the debug box and the position dot
- **PLATFORMS** @android @ios @web
- **GIVEN** the device is offline
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the stored setting "Timings" is "on"
- **AND** location access is "precise"
- **AND** the app is launched
- **AND** "attribution" is shown
- **WHEN** the clock advances by 5.5 s
- **AND** the device reports the position 46.8182, 8.2375 with an accuracy of 1000 m
- **THEN** "attribution-button" is shown
- **AND** "offline-notice" is shown
- **AND** "debug-box" is shown
- **AND** "position-dot" is shown
- **AND** "position-accuracy" is shown

#### Scenario: The ids of a location notice and its action
- **PLATFORMS** @android @ios
- **GIVEN** location access is "refused for good"
- **AND** the app is launched
- **WHEN** the user taps "location-button"
- **THEN** "location-notice" is shown
- **AND** "location-notice-action" is shown

#### Scenario: The id of a location notice on the website, which has no action
- **PLATFORMS** @web
- **GIVEN** location access is "refused for good"
- **AND** the app is launched
- **WHEN** the user taps "location-button"
- **THEN** "location-notice" is shown
- **AND** "location-notice-action" is not shown

#### Scenario: The ids of the date and clock dialogs
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **WHEN** the user taps "date-button"
- **THEN** "date-dialog" is shown
- **AND** "date-dialog-ok" is shown
- **AND** "date-dialog-cancel" is shown
- **WHEN** the user taps "date-dialog-cancel"
- **AND** the user taps "selected-time"
- **THEN** "time-dialog" is shown
- **AND** "time-dialog-ok" is shown
- **AND** "time-dialog-cancel" is shown

#### Scenario: The ids do not change with the device's language
- **PLATFORMS** @android @ios @web
- **GIVEN** the device's language and region are "de-CH"
- **WHEN** the app is launched
- **THEN** "settings-button" is shown
- **AND** "now-button" is shown
- **AND** "overlay-option-sun-shade" is shown
- **AND** "first-run-hint-got-it" is shown

### Requirement: UI-49 Test ids: pages
Every element of the Settings, Custom resolution, Offline (apps only) and Search pages that a test may touch or read MUST carry its test id of UI-49, such as `settings-page`, `setting-coordinates`, `choice-option-<option text in kebab case>`, `custom-sun-shade-cell`, `region-<n>-delete` and `search-result-<n>-distance`. Links inside the attribution lines SHALL have no ids; tests find them by their text.

#### Scenario: The Settings page's ids in the apps
- **PLATFORMS** @android @ios
- **GIVEN** the stored setting "Start at" is "My location"
- **AND** the stored setting "Shade resolution" is "Custom"
- **AND** the app is launched
- **WHEN** the user taps "settings-button"
- **AND** the app settles
- **AND** the user taps "clear-browsed-button"
- **AND** the user taps "clear-saved-button"
- **THEN** "settings-page" is shown
- **AND** "settings-back" is shown
- **AND** "settings-title" is shown
- **AND** "settings-offline-maps" is shown
- **AND** "settings-section-display" is shown
- **AND** "settings-section-map" is shown
- **AND** "settings-section-calculation" is shown
- **AND** "settings-section-storage" is shown
- **AND** "settings-section-debug" is shown
- **AND** "settings-section-about" is shown
- **AND** "setting-coordinates" is shown
- **AND** "setting-keep-screen-on" is shown
- **AND** "setting-start-at" is shown
- **AND** "setting-start-at-note" is shown
- **AND** "setting-overlay-opacity" is shown
- **AND** "setting-overlay-opacity-value" is shown
- **AND** "setting-shade-resolution" is shown
- **AND** "setting-custom-resolution" is shown
- **AND** "setting-browsed-limit" is shown
- **AND** "setting-browsed-limit-note" is shown
- **AND** "clear-browsed-button" is shown
- **AND** "clear-browsed-message" is shown
- **AND** "setting-reuse-searches" is shown
- **AND** "setting-reuse-searches-note" is shown
- **AND** "clear-saved-button" is shown
- **AND** "clear-saved-message" is shown
- **AND** "debug-switch-timings" is shown
- **AND** "debug-switch-tiles" is shown
- **AND** "debug-switch-day-state" is shown
- **AND** "debug-switch-agreement" is shown
- **AND** "about-version" is shown
- **AND** "about-licence" is shown
- **AND** "about-map-attribution" is shown
- **AND** "about-elevation-attribution" is shown
- **AND** "about-search-attribution" is shown
- **AND** "about-icons" is shown
- **AND** "about-font" is shown

#### Scenario: The Settings page's ids on the website
- **PLATFORMS** @web
- **GIVEN** the stored setting "Start at" is "My location"
- **AND** the app is launched
- **WHEN** the user taps "settings-button"
- **AND** the user taps "clear-saved-button"
- **THEN** "settings-page" is shown
- **AND** "settings-back" is shown
- **AND** "settings-title" is shown
- **AND** "settings-section-display" is shown
- **AND** "setting-coordinates" is shown
- **AND** "setting-start-at" is shown
- **AND** "setting-start-at-note" is shown
- **AND** "setting-overlay-opacity" is shown
- **AND** "setting-overlay-opacity-value" is shown
- **AND** "setting-shade-resolution" is shown
- **AND** "setting-reuse-searches" is shown
- **AND** "setting-reuse-searches-note" is shown
- **AND** "clear-saved-button" is shown
- **AND** "clear-saved-message" is shown
- **AND** "debug-switch-timings" is shown
- **AND** "about-version" is shown
- **AND** "about-font" is shown
- **AND** "setting-browsed-limit" is not shown
- **AND** "clear-browsed-button" is not shown

#### Scenario: The ids of a choice dialog
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "setting-reuse-searches"
- **THEN** "choice-dialog" is shown
- **AND** "choice-option-1-hour" is shown
- **AND** "choice-option-30-days" is shown
- **AND** "choice-option-365-days" is shown
- **AND** "choice-dialog-cancel" is shown

#### Scenario: The Custom resolution page's ids
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Shade resolution" is "Custom"
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "setting-custom-resolution"
- **THEN** "custom-resolution-page" is shown
- **AND** "custom-resolution-back" is shown
- **AND** "custom-resolution-title" is shown
- **AND** "custom-sun-shade-cell" is shown
- **AND** "custom-sun-shade-step" is shown
- **AND** "custom-sun-shade-cell-value" is shown
- **AND** "custom-sun-shade-step-value" is shown

#### Scenario: The Offline page's ids
- **PLATFORMS** @android @ios
- **GIVEN** the stored last view is 46.5935, 7.9091 at zoom 11
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "settings-offline-maps"
- **THEN** "offline-page" is shown
- **AND** "offline-back" is shown
- **AND** "offline-title" is shown
- **AND** "download-button" is shown
- **AND** "download-info" is shown
- **AND** "regions-heading" is shown
- **AND** "no-regions" is shown
- **AND** "storage-map" is shown
- **AND** "storage-elevation" is shown
- **AND** "storage-limit-note" is shown
- **WHEN** the user taps "download-button"
- **THEN** 1 entries "region" are shown
- **AND** "region-1-name" is shown
- **AND** "region-1-status" is shown
- **AND** "region-1-delete" is shown
- **WHEN** the user taps "region-1-delete"
- **THEN** "delete-dialog" is shown
- **AND** "delete-dialog-text" is shown
- **AND** "delete-dialog-confirm" is shown
- **AND** "delete-dialog-cancel" is shown

#### Scenario: The Search page's ids
- **PLATFORMS** @android @ios @web
- **GIVEN** Photon's answer for "eiger" holds the result "name=Eiger; osm_type=N; osm_id=31664302; osm_key=natural; osm_value=peak; city=Grindelwald; state=Bern/Berne; countrycode=CH; lat=46.5776321; lon=8.0054694"
- **AND** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user types "eiger"
- **AND** the app settles
- **THEN** "search-page" is shown
- **AND** "search-back" is shown
- **AND** "search-field" is shown
- **AND** "search-clear" is shown
- **AND** "search-results" is shown
- **AND** 1 entries "search-result" are shown
- **AND** "search-result-1-title" is shown
- **AND** "search-result-1-line" is shown
- **AND** "search-result-1-distance" is shown
- **AND** "search-attribution" is shown
- **WHEN** the device is offline
- **AND** the user types "x"
- **THEN** "search-notice" is shown
- **AND** "search-none-found" is shown

### Requirement: UI-54 Drawn states readable by tests
For UI tests only, each implementation MUST expose under the elements' test ids, without showing them to the user: the state of each step of the time tape's strip (`sun`, `shade`, `night`, `unknown` or `not computed`) with the step's time; the sun line's style, azimuth in degrees and length in pt; the state badge's state; and whether the position dot's position is fresh or old.

#### Scenario: The strip, the sun line and the badge expose their drawn states
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the current time is "2025-12-21 12:25"
- **AND** the app is launched
- **WHEN** the app settles
- **THEN** the time tape strip has 288 steps
- **AND** the strip states from "00:00" to "08:00" are "night"
- **AND** the strip state at "12:00" is "sun"
- **AND** the strip states from "18:00" to "23:55" are "night"
- **AND** the sun line is "solid"
- **AND** the sun line points to 180.0° within 1.0°
- **AND** the sun line is 120 pt long within 0.5 pt
- **AND** the state badge shows the state "sun"
- **AND** the text of "sun-state" is "Sun"

#### Scenario: The position dot exposes whether its position is fresh or old
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **AND** the device reports the position 46.8182, 8.2375 with an accuracy of 50 m
- **AND** the position dot is "fresh"
- **WHEN** the clock advances by 32 s
- **THEN** the position dot is "old"
