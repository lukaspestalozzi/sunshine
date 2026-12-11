# screens-and-navigation Specification

## Purpose

The screens of Sunshine and how the user moves between them: the map screen and its pages, the map state kept across page visits, rotations and recreation by the platform, the launch and the page transitions (spec section 4.1, UI-1 to UI-9).

## Requirements

### Requirement: UI-1 Screens
The app MUST consist of exactly these screens: the map screen, shown at every launch; the Settings page; the Custom resolution page, a sub-page of the Settings page; the Search page. Each page MUST fill the whole window and replace the map screen while it is shown; it is not a sheet, popup or side panel.

#### Scenario: The map screen is shown at launch
@android @ios @web
- GIVEN the app is launched
- THEN `#map-screen` is shown
- AND `#settings-page` is not shown
- AND `#search-page` is not shown

#### Scenario: The Settings page fills the window in place of the map screen
@android @ios @web
- GIVEN the window is 402 × 874 pt
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-page` is shown
- AND `#settings-page` is 402 × 874 pt
- AND `#map-screen` is not shown

#### Scenario: The Custom resolution page fills the window in place of the Settings page
@android @ios @web
- GIVEN the window is 402 × 874 pt
- AND the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-custom-resolution`
- THEN `#custom-resolution-page` is shown
- AND `#custom-resolution-page` is 402 × 874 pt
- AND `#settings-page` is not shown
- AND `#map-screen` is not shown

#### Scenario: The Search page fills the window in place of the map screen
@android @ios @web
- GIVEN the window is 402 × 874 pt
- AND the app is launched
- WHEN the user taps `#coordinates-label`
- THEN `#search-page` is shown
- AND `#search-page` is 402 × 874 pt
- AND `#map-screen` is not shown

### Requirement: UI-1 Screens – Offline page of the apps
In the apps, the app MUST also have the Offline page, a sub-page of the Settings page; like every page, it MUST fill the whole window and replace the map screen while it is shown.

#### Scenario: The Offline page fills the window in place of the Settings page
@android @ios
- GIVEN the window is 402 × 874 pt
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#offline-page` is shown
- AND `#offline-page` is 402 × 874 pt
- AND `#settings-page` is not shown
- AND `#map-screen` is not shown

### Requirement: UI-1 Screens – dialogs, notices and cards
Besides these screens the app MUST show only dialogs (the date and clock dialogs, the Settings choice dialogs, the region delete confirmation and the platform's permission dialogs) and transient notices; the attribution card and the first-run hint MUST be cards on the map screen. There MUST be no splash screen, onboarding page, menu, tab bar or navigation drawer.

#### Scenario: The first launch shows the map screen with the first-run hint as a card
@android @ios @web
- GIVEN the app is launched
- THEN `#map-screen` is shown
- AND `#first-run-hint` is shown
- AND the screen holds no control other than `#map`, `#coordinates-label`, `#settings-button`, `#location-button`, `#overlay-toggle`, `#first-run-hint` and `#sun-panel`

#### Scenario: A later launch shows the map screen with the attribution card as a card
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN `#map-screen` is shown
- AND `#attribution` is shown
- AND the screen holds no control other than `#map`, `#coordinates-label`, `#settings-button`, `#location-button`, `#overlay-toggle`, `#attribution` and `#sun-panel`

### Requirement: UI-1 Screens – links
A link MUST open the device's browser outside the app and leave the app's screen as it is.

#### Scenario: A link of the attribution card opens outside the app and the map screen stays
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN the user taps `Mapterhorn` in `#attribution`
- THEN the address `https://mapterhorn.com/attribution/` is opened outside the app
- AND `#map-screen` is shown
- AND `#attribution` is shown

#### Scenario: An About line opens its address outside the app and the Settings page stays
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#about-licence`
- THEN the address `https://www.apache.org/licenses/LICENSE-2.0` is opened outside the app
- AND `#settings-page` is shown

### Requirement: UI-1 Screens – links of the website
Web: a link MUST open in another browser tab and leave the website's own tab as it is.

#### Scenario: On the website a link of the first-run hint opens in another tab
@web
- GIVEN the app is launched
- WHEN the user taps `OpenStreetMap` in `#first-run-hint`
- THEN the address `https://www.openstreetmap.org/copyright` is opened outside the app
- AND `#map-screen` is shown
- AND `#first-run-hint` is shown

### Requirement: UI-2 Moving between screens
The user MUST move between screens only as UI-2's table lists. On the map screen, a tap of the Settings button MUST open the Settings page, and a tap of the search pill MUST open the Search page. On every page the back arrow of its top bar and the platform's back navigation MUST do the same thing.

#### Scenario: The Settings button opens the Settings page
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-page` is shown
- AND `#settings-title` shows `Settings`

#### Scenario: The search pill opens the Search page
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#coordinates-label`
- THEN `#search-page` is shown
- AND `#map-screen` is not shown

### Requirement: UI-2 Moving between screens – back on the map screen
On the map screen, the platform back MUST leave the app as the platform leaves an app; it MUST NOT lead to another screen of the app.

#### Scenario: The back on the map screen opens no page
@android @ios @web
- GIVEN the app is launched
- WHEN the user goes back
- THEN `#settings-page` is not shown
- AND `#search-page` is not shown

### Requirement: UI-2 Moving between screens – back on the map screen of Android
Android: on the map screen, the platform back MUST send the app to the background.

#### Scenario: On Android the back on the map screen sends the app to the background
@android
- GIVEN the app is launched
- WHEN the user goes back
- THEN the app is not in the foreground

### Requirement: UI-2 Moving between screens – Settings page
On the Settings page, back MUST return to the map screen, and a tap of `Custom resolution` MUST open the Custom resolution page.

#### Scenario: The platform back on the Settings page returns to the map screen
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user goes back
- THEN `#map-screen` is shown
- AND `#settings-page` is not shown

#### Scenario: The back arrow of the Settings page returns to the map screen
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-back`
- THEN `#map-screen` is shown
- AND `#settings-page` is not shown

#### Scenario: Custom resolution on the Settings page opens its page
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-custom-resolution`
- THEN `#custom-resolution-page` is shown
- AND `#custom-resolution-title` shows `Custom resolution`

### Requirement: UI-2 Moving between screens – Custom resolution page
On the Custom resolution page, back MUST store the page's values and make them take effect, and then show the Settings page.

#### Scenario: The platform back on the Custom resolution page applies its values and returns to the Settings page
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the strip has 288 steps of 5 min
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-custom-resolution`
- AND the user moves the slider `#custom-sun-shade-step` to `10 min`
- AND the user goes back
- THEN `#settings-page` is shown
- WHEN the user goes back
- THEN `#map-screen` is shown
- AND the strip has 144 steps of 10 min

#### Scenario: The back arrow of the Custom resolution page stores its values
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-custom-resolution`
- AND the user moves the slider `#custom-sun-shade-cell` to `5 pt`
- AND the user taps `#custom-resolution-back`
- THEN `#settings-page` is shown
- WHEN the app is closed
- AND the app is launched
- AND the user taps `#settings-button`
- AND the user taps `#setting-custom-resolution`
- THEN `#custom-sun-shade-cell-value` shows `5 pt`

### Requirement: UI-2 Moving between screens – Offline page of the apps
In the apps, a tap of `Offline maps` on the Settings page MUST open the Offline page, and back on the Offline page MUST return to the Settings page.

#### Scenario: The platform back on the Offline page returns to the Settings page
@android @ios
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#offline-page` is shown
- WHEN the user goes back
- THEN `#settings-page` is shown
- AND `#offline-page` is not shown

#### Scenario: The back arrow of the Offline page returns to the Settings page
@android @ios
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#offline-back`
- THEN `#settings-page` is shown
- AND `#offline-page` is not shown

### Requirement: UI-2 Moving between screens – Search page
On the Search page, back MUST return to the map screen with the search field emptied, and choosing a result MUST return to the map screen at the chosen place (SRCH-27) with the search field emptied.

#### Scenario: The platform back on the Search page returns to the map screen and drops the typed text
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#coordinates-label`
- AND the user types `eig`
- AND the user goes back
- THEN `#map-screen` is shown
- AND `#search-page` is not shown
- WHEN 2 s pass
- THEN no search requests have been sent

#### Scenario: The back arrow of the Search page returns to the map screen
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#coordinates-label`
- AND the user taps `#search-back`
- THEN `#map-screen` is shown
- AND `#search-page` is not shown

#### Scenario: Choosing a result returns to the map screen at the chosen place with the field emptied
@android @ios @web
- GIVEN every search is answered with these places:
  | osm       | lat        | lon       | key     | value | name  | city        | state      | countrycode |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger | Grindelwald | Bern/Berne | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eig`
- AND the user taps `#search-result-1`
- THEN `#map-screen` is shown
- AND `#search-page` is not shown
- AND the map centre is 46.5776321° N, 8.0054694° E
- WHEN the user taps `#coordinates-label`
- THEN `#search-clear` is not shown
- AND `#search-result-1` is not shown

### Requirement: UI-3 Map state kept across page visits
When the map screen is shown again after a page, it MUST show the state it was left in, apart from what a changed setting or a chosen search result changes: the camera (centre ±0.0001°, zoom ±0.01), the selected time, the overlay selection, the location button's state (waiting included), the details' state and the first-run hint's state.

#### Scenario: The camera is kept across a visit of the Settings page
@android @ios @web
- GIVEN the stored settings are:
  | setting  | value         |
  | Start at | Alps overview |
- AND the app is launched
- WHEN the user pans the map to Interlaken
- AND the user double-taps the map at the crosshair
- THEN the map zoom is 11 (±0.02)
- AND the map centre is Interlaken (±0.0002°)
- WHEN the user taps `#settings-button`
- AND the user goes back
- THEN the map centre is Interlaken (±0.0003°)
- AND the map zoom is 11 (±0.03)

#### Scenario: The selected time and the overlay selection are kept across a visit of the Search page
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- AND the user selects the time 15:30
- AND the user taps `#coordinates-label`
- AND the user goes back
- THEN `#selected-time` shows `15:30`
- AND `#overlay-option-sun-shade` is selected
- AND `#overlay-option-off` is not selected

#### Scenario: Expanded details and the first-run hint are kept across a page visit
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#details-toggle`
- AND the user taps `#settings-button`
- AND the user goes back
- THEN `#details` is shown
- AND `#first-run-hint` is shown

#### Scenario: A dismissed first-run hint stays dismissed after a page visit
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#first-run-hint-got-it`
- AND the user taps `#settings-button`
- AND the user goes back
- THEN `#first-run-hint` is not shown
- AND `#attribution-button` is shown

#### Scenario: A waiting location button is still waiting after a page visit
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN the location button is waiting
- WHEN the user taps `#settings-button`
- AND the user goes back
- THEN the location button is waiting
- WHEN the device reports the position 46.6863° N, 7.8632° E
- THEN the location button is ready

### Requirement: UI-3 Map state kept across page visits – attribution card
When the map screen is shown again after a page, a collapsed attribution card MUST stay collapsed, and an expanded card MUST collapse 5 s after it was shown, time spent on pages included.

#### Scenario: A collapsed attribution card stays collapsed after a page visit
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN 5 s pass
- THEN `#attribution` is not shown
- WHEN the user taps `#settings-button`
- AND the user goes back
- THEN `#attribution` is not shown
- AND `#attribution-button` is shown

#### Scenario: An expanded attribution card collapses 5 s after launch across a short page visit
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the clock reaches 4 s
- AND the user goes back
- THEN `#attribution` is shown
- WHEN the clock reaches 5.5 s
- THEN `#attribution` is not shown
- AND `#attribution-button` is shown

#### Scenario: Time on a page counts towards the attribution card's 5 s
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the clock reaches 6 s
- AND the user goes back
- THEN `#attribution` is not shown
- AND `#attribution-button` is shown

### Requirement: UI-3 Map state kept across page visits – complete overlay
An overlay that was complete when the map screen was left MUST be shown again without being computed again, and without a computing notice in the status card (SHADE-10).

#### Scenario: A complete overlay is shown again without a computing notice after a page visit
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
- THEN the overlay shows shade in the whole visible area
- AND `#overlay-status-card` shows `Shade Unknown`
- WHEN every elevation tile is not answered
- AND the user taps `#settings-button`
- AND the user goes back
- THEN `#overlay-status-card` shows `Shade Unknown`
- AND the overlay shows shade in the whole visible area

#### Scenario: A complete overlay is not computed again after a page visit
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
- AND the user goes back
- THEN `#overlay-status-card` shows `Shade Unknown`
- AND no Sun & shade computations have started between 2 s and 2 s

### Requirement: UI-4 The area a page works on
The Search page MUST work on the map area visible when the search pill was tapped: its centre (the crosshair), its zoom and the map's width and height in pt. It MUST NOT follow later changes of the map; a rotation while the Search page is open does not change the area. The Search page's ranking, distances and fitted zoom MUST use this area.

#### Scenario: Distances on the Search page are measured from the crosshair of the page's area
@android @ios @web
- GIVEN every search is answered with these places:
  | osm       | lat        | lon       | key     | value | name  | city        | state      | countrycode |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger | Grindelwald | Bern/Berne | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#coordinates-label`
- AND the device is rotated to landscape
- AND the user types `eig` in `#search-field`
- AND 1 s passes
- THEN the search results are:
  | title | line                               | distance |
  | Eiger | peak · Grindelwald, Bern/Berne, CH | 16 km    |

#### Scenario: The fitted zoom uses the map size of the page's area, not the size after a rotation
@android @web
- GIVEN the window is 400 × 800 pt
- AND every search is answered with these places:
  | osm     | lat  | lon | key   | value  | name   | extent               |
  | R123456 | 46.0 | 8.0 | place | region | Ossola | 7.5, 46.5, 8.5, 45.5 |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#coordinates-label`
- AND the device is rotated to landscape
- AND the user types `oss` in `#search-field`
- AND 1 s passes
- AND the user taps `#search-result-1`
- THEN the map centre is 46.0000° N, 8.0000° E
- AND the map zoom is 8.14 (±0.01)

### Requirement: UI-4 The area a page works on – Offline page of the apps
In the apps, the Offline page MUST work on the map area visible when the Settings page was opened: its centre, its zoom and the map's width and height in pt. It MUST NOT follow later changes of the map; a rotation while the Settings or Offline page is open does not change the area. The Offline page's estimate and download (OFF-6, OFF-8) MUST use this area.

#### Scenario: A rotation on the Settings page does not widen the Offline page's area
@android @ios
- GIVEN the app is launched showing 0.0000° N, 179.9000° E at map zoom 11
- WHEN the user taps `#settings-button`
- AND the device is rotated to landscape
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` is enabled
- AND `#download-info` shows `<w> × <h> km, <m> map tiles and <d> elevation tiles, about <t> min` where:
  | placeholder | value            |
  | w           | any number       |
  | h           | any number       |
  | m           | any whole number |
  | d           | any whole number |
  | t           | any whole number |

#### Scenario: An area taken in landscape stays the Offline page's area after a rotation
@android @ios
- GIVEN the device is rotated to landscape
- AND the app is launched showing 0.0000° N, 179.9000° E at map zoom 11
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` is disabled
- AND `#download-info` shows `Areas across the 180° meridian cannot be downloaded`
- WHEN the device is rotated to portrait
- THEN `#download-button` is disabled
- AND `#download-info` shows `Areas across the 180° meridian cannot be downloaded`

### Requirement: UI-6 Rotation and window size changes
A rotation of the device or a change of the window's size MUST NOT change the screen shown, the camera's centre and zoom, the selected time, the overlay selection, the location button's state, or the states of the details, the first-run hint and the attribution card.

#### Scenario: A rotation keeps the camera, the selected time and the overlay selection
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- AND the user selects the time 15:30
- AND the device is rotated to landscape
- THEN `#map-screen` is shown
- AND the map centre is Interlaken
- AND the map zoom is 10
- AND `#selected-time` shows `15:30`
- AND `#overlay-option-sun-shade` is selected

#### Scenario: A rotation keeps expanded details and the first-run hint
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#details-toggle`
- AND the device is rotated to landscape
- THEN `#details` is shown
- AND `#first-run-hint` is shown
- AND the accessible name of `#details-toggle` is `Hide details`

#### Scenario: A change of the window's size keeps the camera and the selected time
@android @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user selects the time 15:30
- AND the window is 1280 × 800 pt
- THEN `#map-screen` is shown
- AND the map centre is Interlaken
- AND the map zoom is 12
- AND `#selected-time` shows `15:30`

#### Scenario: A rotation keeps a waiting location button waiting
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched
- WHEN the user taps `#location-button`
- AND the device is rotated to landscape
- THEN the location button is waiting

#### Scenario: A rotation keeps the attribution card expanded until its 5 s and then collapsed
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN the device is rotated to landscape
- THEN `#attribution` is shown
- WHEN the clock reaches 5.5 s
- THEN `#attribution` is not shown
- WHEN the device is rotated to portrait
- THEN `#attribution` is not shown
- AND `#attribution-button` is shown

### Requirement: UI-6 Rotation and window size changes – pages and dialogs
A rotation or a change of the window's size MUST NOT change the area of an open Search page, the search field's text and the results shown for it, values on the Custom resolution page not yet stored, an open date, clock or Settings choice dialog with what is selected in it, or a status line shown on a page (SRCH-29).

#### Scenario: A rotation keeps the Search page with its text and its results
@android @ios @web
- GIVEN every search is answered with these places:
  | osm       | lat        | lon       | key     | value | name  | city        | state      | countrycode |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger | Grindelwald | Bern/Berne | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eig`
- AND the device is rotated to landscape
- THEN `#search-page` is shown
- AND `#search-clear` is shown
- AND the search results are:
  | title | line                               | distance |
  | Eiger | peak · Grindelwald, Bern/Berne, CH | 16 km    |

#### Scenario: A rotation keeps a value not yet stored on the Custom resolution page
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-custom-resolution`
- AND the user moves the slider `#custom-sun-shade-cell` to `5 pt`
- AND the device is rotated to landscape
- THEN `#custom-resolution-page` is shown
- AND `#custom-sun-shade-cell-value` shows `5 pt`

#### Scenario: A rotation keeps an open choice dialog with its marked option
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-shade-resolution`
- AND the device is rotated to landscape
- THEN the choice dialog `Shade resolution` lists the options `Fast`, `Normal`, `Detailed` and `Custom`, with `Normal` marked

#### Scenario: A rotation keeps an open date dialog with the date picked in it
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#date-button`
- AND the user picks 2025-12-25 in the date dialog
- AND the device is rotated to landscape
- THEN the date dialog is open at 2025-12-25

#### Scenario: A rotation keeps an open clock dialog with the time picked in it
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#selected-time`
- AND the user picks 14:45 in the clock dialog
- AND the device is rotated to landscape
- THEN the clock dialog is open at 14:45

#### Scenario: A rotation keeps the result line of Clear saved places
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#clear-saved-button`
- THEN `#clear-saved-message` shows `Saved places cleared`
- WHEN the device is rotated to landscape
- THEN `#clear-saved-message` shows `Saved places cleared`

### Requirement: UI-6 Rotation and window size changes – Offline page of the apps
In the apps, a rotation or a change of the window's size MUST NOT change the area of an open Offline page (UI-4), an open region delete confirmation, or a status line shown on a page (OFF-12, OFF-24).

#### Scenario: On Android a rotation keeps the line of a started download and an open delete confirmation
@android
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND the user taps `#region-1-delete`
- AND the device is rotated to landscape
- THEN `#delete-dialog-text` shows `Delete the offline region 46.6863° N, 7.8632° E?` with each number ±0.0001
- WHEN the user taps `#delete-dialog-cancel`
- THEN `#download-info` shows `Added to the list below.`
- AND `#download-button` is disabled

#### Scenario: On iOS a rotation keeps the line of a started download and an open delete confirmation
@ios
- GIVEN the device has 4096 MiB of free storage
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user taps `#region-1-delete`
- AND the device is rotated to landscape
- THEN `#delete-dialog-text` shows `Delete the offline region 46.6863° N, 7.8632° E?` with each number ±0.0001
- WHEN the user taps `#delete-dialog-cancel`
- THEN `#download-info` shows `Added to the list below.`
- AND `#download-button` is disabled

#### Scenario: A rotation keeps the result line of Clear browsed tiles
@android @ios
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#clear-browsed-button`
- THEN `#clear-browsed-message` shows `Browsed tiles cleared`
- WHEN the device is rotated to landscape
- THEN `#clear-browsed-message` shows `Browsed tiles cleared`

### Requirement: UI-6 Rotation and window size changes – scroll position
A rotation or a change of the window's size MUST NOT change the scroll position of the page shown: its offset MUST be kept as far as the new size allows, and a rotation back MUST show the same view again.

#### Scenario: A rotation keeps the Settings page's scroll offset
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user scrolls `#settings-page` down by 300 pt
- AND the device is rotated to landscape
- THEN `#settings-page` is scrolled by 300 pt
- WHEN the device is rotated to portrait
- THEN `#settings-page` is scrolled by 300 pt

#### Scenario: A rotation there and back shows the end of the Settings page again
@android @ios @web
- GIVEN the device is rotated to landscape
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user scrolls `#settings-page` until `#about-font` is in view
- AND the device is rotated to portrait
- AND the device is rotated to landscape
- THEN `#about-font` is fully visible

### Requirement: UI-6 Rotation and window size changes – layout and overlay
After a rotation or a change of the window's size, the layout MUST follow the window's size at once, choosing the compact or the wide layout again (UI-13), and the overlay MUST follow the visible area as after any other camera change (SHADE-11).

#### Scenario: A rotation switches between the compact and the wide layout
@android @ios @web
- GIVEN the app is launched
- THEN the compact layout is shown
- WHEN the device is rotated to landscape
- THEN the wide layout is shown
- WHEN the device is rotated to portrait
- THEN the compact layout is shown

#### Scenario: The overlay covers the new visible area after a rotation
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
- AND the device is rotated to landscape
- THEN `#overlay-status-card` shows `Shade Unknown`
- AND the overlay shows shade in the whole visible area

### Requirement: UI-7 Recreation after the platform ended the app (apps only)
When the platform ends the app in the background and recreates it at the user's return, the app MUST show the screen that was shown, with the camera, the selected time and the overlay selection as they were, an open Offline or Search page with the area it was opened with (UI-4), and an open choice dialog of the Settings page.

#### Scenario: The map screen comes back with its camera, its selected time and its overlay selection
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- AND the user selects the time 15:30
- AND the app goes to the background
- AND the platform ends the app in the background
- AND the app returns to the foreground
- THEN `#map-screen` is shown
- AND the map centre is Interlaken
- AND the map zoom is 10
- AND `#selected-time` shows `15:30`
- AND `#overlay-option-sun-shade` is selected

#### Scenario: An open Search page comes back with the area it was opened with
@android @ios
- GIVEN every search is answered with these places:
  | osm       | lat        | lon       | key     | value | name  | city        | state      | countrycode |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger | Grindelwald | Bern/Berne | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#coordinates-label`
- AND the app goes to the background
- AND the platform ends the app in the background
- AND the app returns to the foreground
- THEN `#search-page` is shown
- WHEN the user types `eig` in `#search-field`
- AND 1 s passes
- THEN `#search-result-1-distance` shows `16 km`

#### Scenario: An open Offline page comes back with the area it was opened with
@android @ios
- GIVEN the device is rotated to landscape
- AND the app is launched showing 0.0000° N, 179.9000° E at map zoom 11
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the app goes to the background
- AND the platform ends the app in the background
- AND the app returns to the foreground
- THEN `#offline-page` is shown
- AND `#download-button` is disabled
- AND `#download-info` shows `Areas across the 180° meridian cannot be downloaded`

#### Scenario: An open choice dialog of the Settings page comes back
@android @ios
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-coordinates`
- AND the app goes to the background
- AND the platform ends the app in the background
- AND the app returns to the foreground
- THEN the choice dialog `Coordinates` lists the options `Decimal`, `Degrees, minutes, seconds` and `Swiss grid LV95`, with `Decimal` marked

### Requirement: UI-7 Recreation after the platform ended the app (apps only) – search field, values and location button
After a recreation by the platform, the search field MUST be empty, focused and shown with the keyboard; the Custom resolution page MUST show the stored values, values not yet stored being lost; the location button MUST be idle. Overlays MAY be computed again.

#### Scenario: After a recreation the search field is empty and focused with the keyboard
@android @ios
- GIVEN the app is launched
- WHEN the user taps `#coordinates-label`
- AND the user types `eig`
- AND the app goes to the background
- AND the platform ends the app in the background
- AND the app returns to the foreground
- THEN `#search-page` is shown
- AND `#search-field` has the keyboard focus
- AND the on-screen keyboard is shown
- AND `#search-clear` is not shown

#### Scenario: After a recreation the Custom resolution page shows the stored values
@android @ios
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
  | Sun & shade cell | 6 pt   |
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-custom-resolution`
- AND the user moves the slider `#custom-sun-shade-cell` to `3 pt`
- AND the app goes to the background
- AND the platform ends the app in the background
- AND the app returns to the foreground
- THEN `#custom-resolution-page` is shown
- AND `#custom-sun-shade-cell-value` shows `6 pt`

#### Scenario: After a recreation a waiting location button is idle
@android @ios
- GIVEN the app's location access is precise
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN the location button is waiting
- WHEN the app goes to the background
- AND the platform ends the app in the background
- AND the app returns to the foreground
- THEN the location button is idle

### Requirement: UI-7 Recreation after the platform ended the app (apps only) – not a launch
A recreation by the platform MUST NOT count as a launch: the camera MUST NOT follow `Start at`, the selected time MUST NOT be reset to the current time, and the attribution card MUST NOT be shown again.

#### Scenario: A recreation neither moves the camera to the start view nor shows the attribution card again
@android @ios
- GIVEN the stored settings are:
  | setting        | value         |
  | Start at       | Alps overview |
  | First-run hint | dismissed     |
- AND the app is launched
- WHEN the user pans the map to Interlaken
- AND the user selects the time 15:30
- THEN `#attribution` is not shown
- WHEN the app goes to the background
- AND the platform ends the app in the background
- AND the app returns to the foreground
- THEN the map centre is Interlaken
- AND `#selected-time` shows `15:30`
- AND `#attribution` is not shown
- AND `#attribution-button` is shown

### Requirement: UI-8 Launch
Every launch by the user MUST start on the map screen and MUST NOT open a page, also after the user closed the app or the platform ended it without restoring it.

#### Scenario: A launch after the app was closed on the Settings page starts on the map screen
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the app is closed
- AND the app is launched
- THEN `#map-screen` is shown
- AND `#settings-page` is not shown

#### Scenario: A launch after the app's process ended on the Search page starts on the map screen
@android @ios
- GIVEN the app is launched
- WHEN the user taps `#coordinates-label`
- AND the app's process ends
- AND the app is launched
- THEN `#map-screen` is shown
- AND `#search-page` is not shown

#### Scenario: A reload on the Custom resolution page starts on the map screen
@web
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-custom-resolution`
- AND the user reloads the page
- THEN `#map-screen` is shown
- AND `#custom-resolution-page` is not shown

### Requirement: UI-8 Launch – state at launch
At launch the camera MUST follow `Start at` (MAP-5), the selected time MUST be the current time (TIME-4), the overlay toggle MUST show `Off`, the details' and the first-run hint's states MUST be as stored, the attribution card MUST be shown expanded or, while it is not dismissed, the first-run hint, which holds the attribution lines; the app MUST NOT run any animation at launch (UI-52).

#### Scenario: A launch starts from the stored states and the current time
@android @ios @web
- GIVEN the current time is 2025-12-21 09:41:50
- AND the stored settings are:
  | setting        | value         |
  | Start at       | Alps overview |
  | Details        | expanded      |
  | First-run hint | dismissed     |
- AND the app is launched
- THEN the map centre is the Alps overview
- AND the map zoom is 10
- AND `#selected-time` shows `09:41`
- AND `#overlay-option-off` is selected
- AND `#details` is shown
- AND `#attribution` is shown
- AND `#first-run-hint` is not shown

#### Scenario: A second launch resets the selected time and the overlay toggle
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- AND the user selects the time 15:30
- AND the app is closed
- AND 3 min pass
- AND the app is launched
- THEN `#selected-time` shows `12:03`
- AND `#overlay-option-off` is selected
- AND `#overlay-status-card` is not shown
- AND `#attribution` is shown

#### Scenario: While the hint is not dismissed a launch shows it with the attribution lines
@android @ios @web
- GIVEN the app is launched
- THEN `#first-run-hint` is shown
- AND `#attribution` is not shown
- AND `#attribution-button` is not shown
- WHEN the user taps `Mapterhorn` in `#first-run-hint`
- THEN the address `https://mapterhorn.com/attribution/` is opened outside the app

#### Scenario: The first map frame of a launch shows the start view
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- THEN the map has drawn no frame with another camera since the launch
- AND the map centre is Interlaken
- AND the map zoom is 12

### Requirement: UI-9 Page transitions
Opening a page and returning to the map screen SHOULD each be complete within 100 ms of the tap, with the map at zoom 12; this MUST be checked on the reference phone of PERF-1. Page transitions MUST use the platform's default style, shortened where needed to end within this budget (UI-52).

#### Scenario: Manual check: a page opens and closes within 100 ms on the reference phone
@android @ios @web
- GIVEN the reference phone of PERF-1 (web: the Android reference phone's browser), the map at map zoom 12 over Interlaken
- WHEN the user opens the Settings page with the Settings button and returns with its back arrow, three times, and does the same with the search pill and the Search page
- THEN the median time from each tap to the end of its transition is at most 100 ms, and each transition has the platform's default style

### Requirement: UI-9 Page transitions – return without waiting
On return the map SHOULD already be at its previous camera. A return MUST NOT wait for any computation: the first map frame MUST show the previous camera and the map tiles already loaded, and computations MUST continue behind it.

#### Scenario: A return to the map screen does not wait for a pending altitude
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude …`
- WHEN the user taps `#settings-button`
- AND the user goes back
- THEN `#map-screen` is shown
- AND the map centre is Interlaken (±0.0002°)
- AND the map zoom is 12 (±0.02)
- AND `#details-altitude` shows `Altitude …`
- WHEN the held requests to `tiles.mapterhorn.com` are answered
- THEN `#details-altitude` shows `Altitude 500 m`

#### Scenario: The map tiles already loaded are shown again on return
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN the map shows no pixel of the colour #E1E6EB
- WHEN every map tile is not answered
- AND the user taps `#settings-button`
- AND the user goes back
- THEN `#map-screen` is shown
- AND the map shows no pixel of the colour #E1E6EB

#### Scenario: The first map frame of a return shows the previous camera
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user goes back
- THEN the map has drawn no frame with another camera since the return
- AND the map centre is Interlaken
- AND `#details-altitude` shows `Altitude …`
