## ADDED Requirements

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
- **AND** the pixel of "overlay-toggle" at 172, 0.5 pt has the colour "#14202B" within 8 per channel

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
The sun line MUST start at the crosshair's centre and point towards the sun's azimuth, north up. Its nominal length SHALL be 30 % of the map's shorter side; it MUST end 8 pt before the first floating element it would reach within its nominal length plus 8 pt, but MUST NOT be shorter than 40 pt, passing under an element that begins less than 48 pt from the centre. Lengths that follow from the rules alone are checked within ±0.5 pt, or ±1 pt where the sun's azimuth tolerance (±0.2°, DOM-20) moves the end.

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
The date/time row MUST hold the date chip, 8 pt, the time chip, free space of at least 8 pt, and `Now` at the right end. When they do not fit on one line, `Now` SHALL move to a second line at its right end; when the two chips still do not fit, the time chip moves to the second line too, at its left. The row grows by 48 pt per line and stays at the top of the panel while the rest scrolls. Widths from text measurement are checked within ±1 pt, other positions within ±0.5 pt, line placement exactly.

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
