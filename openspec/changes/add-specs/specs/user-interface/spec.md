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
