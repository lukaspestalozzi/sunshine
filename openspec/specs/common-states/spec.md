# common-states Specification

## Purpose

The states common to all screens of the Sunshine app: input never blocked by loading or computing, loading marked in place, unknown values shown as unknown, empty states and errors stated in words inline, and the offline and slowed notices (spec section 4.5: UI-39 to UI-44).

## Requirements

### Requirement: UI-39 Never blocked
Loading data or computing MUST NOT block input on any screen: while tiles load, horizons or overlays compute, or a search request runs, the map stays draggable and zoomable, and the toggle, panel, tape and buttons stay usable. The app MUST NOT show a modal loading screen, a spinner over the content, or a dialog that waits for a computation.

#### Scenario: The map, the tape and the toggle stay usable while elevation tiles load
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine …`
- AND no dialog is shown
- WHEN the user drags the map 100 pt left
- THEN the map centre is 46.6863° N, 7.880366° E
- WHEN the user double-taps the map at the crosshair
- THEN the map zoom is 13
- WHEN the user drags the time tape until the needle is at 13:00
- THEN `#selected-time` shows `13:00`
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#overlay-option-sun-shade` is selected
- AND `#overlay-notice` shows `Computing sun and shade …`

#### Scenario: The panel's buttons and the pages stay usable while the overlay computes
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#overlay-notice` shows `Computing sun and shade …`
- WHEN the user taps `#details-toggle`
- THEN `#details` is shown
- WHEN the user taps `#settings-button`
- THEN `#settings-page` is shown
- AND no dialog is shown
- WHEN the user goes back
- THEN `#map-screen` is shown
- AND `#overlay-notice` shows `Computing sun and shade …`

#### Scenario: The Search page stays usable while a search request runs
@android @ios @web
- GIVEN every search is not answered
- AND the app is launched
- WHEN the user searches for `eiger`
- THEN `#search-notice` shows `Searching…`
- AND no dialog is shown
- WHEN the user taps `#search-clear`
- THEN `#search-notice` is not shown
- WHEN the user taps `#search-back`
- THEN `#map-screen` is shown

### Requirement: UI-40 Loading shown in place
A value that is being loaded or computed MUST be visibly marked as incomplete, in place, as its feature specifies. A value of another location or time MUST NOT be shown in place of a value that is loading. Partial results MUST never be presented as complete.

#### Scenario: Values of the previous location are not shown while the new ones load
@android @ios @web
- GIVEN the stored settings are:
  | setting        | value     |
  | Details        | expanded  |
  | First-run hint | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`
- AND `#tape-progress` shows `100 %`
- WHEN every elevation tile is not answered
- AND the user pans the map to Bern
- THEN `#details-altitude` shows `Altitude …`
- AND `#sunshine-headline` shows `Sunshine …`
- AND `#tape-progress` shows `0 %`
- AND the strip step at 12:00 is not computed
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#details-altitude` shows `Altitude 500 m`
- AND `#tape-progress` shows `100 %`

### Requirement: UI-40 Loading shown in place – information panel
The information panel MUST mark a value being loaded or computed with the loading text `…` of the headline and `Altitude` (PSUN-9, ELEV-7); the badge `…`, or `Night` (SUN-6); the strip's steps without a state in Fog (TIME-14) and its progress (TIME-17); and the dotted or dashed sun line (SUN-9).

#### Scenario: The panel marks the values being determined by day
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine …`
- AND `#details-altitude` shows `Altitude …`
- AND `#sun-state` shows `…`
- AND `#tape-progress` shows `0 %`
- AND the strip step at 12:00 is not computed
- AND the pixel at the time tape at 11:00 is #E1E6EB
- AND the sun line is dotted

#### Scenario: The panel marks the values being determined at night
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the current time is 2025-12-21 02:00
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine …`
- AND `#sun-state` shows `Night`
- AND the sun line is dashed
- AND the strip step at 02:00 is night

### Requirement: UI-40 Loading shown in place – map and overlay
The map MUST mark what is being loaded or computed with the status card's computing notice (SHADE-10); an earlier overlay shown while the new one is computed, parts that no overlay covers left untinted (SHADE-11); and Fog, or the stand-in of MAP-11, where a tile is not yet loaded (UI-34).

#### Scenario: The status card shows the computing notice and the map stays untinted until the overlay is ready
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#overlay-notice` shows `Computing sun and shade …`
- AND the pixel at 100 pt left of the crosshair is #FFFFFF
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#overlay-notice` is not shown
- AND the overlay shows shade around 100 pt left of the crosshair

#### Scenario: An earlier overlay stays while the new one is computed
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows shade around 100 pt left of the crosshair
- WHEN every elevation tile is not answered
- AND the user drags the map 300 pt left
- THEN `#overlay-notice` shows `Computing sun and shade …`
- AND the overlay shows shade around 150 pt left of the crosshair
- AND the pixel at 100 pt right of the crosshair is #FFFFFF
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#overlay-notice` is not shown
- AND the overlay shows shade around 100 pt right of the crosshair

#### Scenario: The map shows Fog where a tile is not yet loaded
@android @ios @web
- GIVEN every map tile is not answered
- AND the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- THEN the pixel at 100 pt left of the crosshair is #E1E6EB

### Requirement: UI-40 Loading shown in place – search page
The Search page MUST mark a search request in progress with the searching notice (SRCH-6).

#### Scenario: Searching… is shown in place while the request runs
@android @ios @web
- GIVEN every search is not answered
- AND the app is launched
- WHEN the user searches for `eiger`
- THEN `#search-notice` shows `Searching…`
- AND `#search-none-found` is not shown
- AND `#search-attribution` is not shown
- WHEN the held requests to `photon.komoot.io` are answered
- THEN `#search-notice` is not shown
- AND `#search-none-found` shows `No places found`

### Requirement: UI-40 Loading shown in place – offline regions (apps only)
In the apps, the Offline page MUST mark regions being loaded with their downloading or waiting statuses (OFF-18), and the Settings page MUST show `Clear browsed tiles` disabled, without a line below it, until the regions' state is known (OFF-25).

#### Scenario: Region statuses mark the downloads in progress on Android
@android
- GIVEN every map tile is not answered
- AND every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- THEN `#region-1-status` shows `Downloading 0 %`
- WHEN the user goes back
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN `#region-1-status` shows `Waiting`
- AND `#region-2-status` shows `Downloading 0 %`

#### Scenario: Region statuses mark the downloads in progress on iOS
@ios
- GIVEN the device has 4096 MiB of free storage
- AND every map tile is not answered
- AND every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN `#region-1-status` shows `Downloading 0 %`
- WHEN the user goes back
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN `#region-1-status` shows `Waiting`
- AND `#region-2-status` shows `Downloading 0 %`

### Requirement: UI-41 Unknown shown as unknown
Where data is missing, the network is off or a server fails, a value MUST NOT be replaced by a default such as flat ground, 0 m or "sun". It MUST be shown as unknown, or bounded where its feature gives a bound (DOM-25): the text `unknown` (headline, `Altitude`: PSUN-9, ELEV-7), the state badge `Unknown` (SUN-6), the hatching of UI-35 (overlay, tape strip) or a dotted sun line (SUN-9).

#### Scenario: Failing elevation tiles make the values unknown
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude unknown`
- AND `#sunshine-headline` shows `Sunshine unknown`
- AND `#sun-state` shows `Unknown`
- AND the sun line is dotted
- AND the strip step at 12:00 is unknown

#### Scenario: Offline the values are unknown and the map is blank
@android @ios @web
- GIVEN the device is offline
- AND the stored settings are:
  | setting        | value     |
  | Details        | expanded  |
  | First-run hint | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude unknown`
- AND `#sunshine-headline` shows `Sunshine unknown`
- AND `#sun-state` shows `Unknown`
- AND the sun line is dotted
- AND the strip step at 12:00 is unknown
- AND the pixel at 100 pt left of the crosshair is #E1E6EB

#### Scenario: A gap in the terrain is not filled with flat ground
@android @ios @web
- GIVEN the terrain around Interlaken is:
  | part       | from  | to    | azimuths   | height |
  | ground     |       |       |            | 500 m  |
  | no heights | 20 km | 25 km | 0°–359.75° |        |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine unknown`

#### Scenario: Overlay cells without ground heights are hatched, not sun
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows unknown around 100 pt left of the crosshair
- AND the overlay shows unknown around 100 pt right of the crosshair

### Requirement: UI-42 Empty states
Empty lists and absent values MUST be stated in words: no place found (SRCH-6), no sun period on the selected day (PSUN-9), an event absent on the selected day (SUN-8). While the search field is empty and the device is online, the Search page MUST show no list, no notice and no attribution line (SRCH-3, SRCH-6).

#### Scenario: The Search page shows nothing while the field is empty
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#coordinates-label`
- THEN `#search-field` has the keyboard focus
- AND `#search-results` is not shown
- AND `#search-notice` is not shown
- AND `#search-none-found` is not shown
- AND `#search-attribution` is not shown

#### Scenario: No place found is stated in words
@android @ios @web
- GIVEN the app is launched
- WHEN the user searches for `xyzzy`
- THEN `#search-none-found` shows `No places found`
- AND `#search-result-1` is not shown
- AND `#search-attribution` is not shown

#### Scenario: No sun period and absent events are stated in words
@android @ios @web
- GIVEN the device's time zone is `Europe/Oslo`
- AND the horizon at Longyearbyen is complete at 0° in every direction
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Longyearbyen at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine none this day`
- AND `#details-civil-dawn` shows `Civil dawn none this day`
- AND `#details-sunrise` shows `Sunrise none this day`
- AND `#details-sunset` shows `Sunset none this day`
- AND `#details-civil-dusk` shows `Civil dusk none this day`
- AND `#details-whole-day` shows `Sun below the horizon all day`

### Requirement: UI-42 Empty states – offline regions (apps only)
In the apps, an empty list of offline regions MUST be stated in words (OFF-5).

#### Scenario: The Offline page states that there is no region
@android @ios
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#no-regions` shows `No offline regions yet`
- AND `#region-1` is not shown

### Requirement: UI-43 Errors
Errors MUST be shown as inline texts next to what they concern, never in an error dialog: the Search page's notice when a search fails (SRCH-6); the Settings page's result line when saved places (SRCH-29) could not be cleared; and the location notices (LOC-8, UI-22).

#### Scenario: A failed search is reported by the notice line, not a dialog
@android @ios @web
- GIVEN every search is answered with HTTP 500
- AND the app is launched
- WHEN the user searches for `eiger`
- THEN `#search-notice` shows `Search unavailable · showing saved places`
- AND `#search-none-found` shows `No places found`
- AND `#search-notice` lies below `#search-field`
- AND no dialog is shown

#### Scenario: Saved places that could not be cleared are reported below the button
@android @ios @web
- GIVEN the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
  | osm       | lat        | lon       | key     | value | name  | city        | state      | countrycode |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger | Grindelwald | Bern/Berne | CH          |
- AND removing the saved places fails
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#clear-saved-button`
- THEN `#clear-saved-message` shows `Saved places could not be cleared. Try again.`
- AND `#clear-saved-message` lies below `#clear-saved-button`
- AND `#clear-saved-button` is enabled
- AND no dialog is shown

#### Scenario: Refused location access is reported by a notice, not a dialog
@android @ios @web
- GIVEN the app's location access is refused for good
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN `#location-notice` is shown
- AND no dialog is shown
- AND the location button is idle

### Requirement: UI-43 Errors – Settings and Offline pages (apps only)
In the apps, the Settings page MUST show its result line inline when browsed tiles could not be cleared (OFF-24), and a region's incomplete status, waiting for network or for storage (OFF-18), MUST be shown inline in its entry, never in an error dialog.

#### Scenario: Browsed tiles that could not be cleared are reported below the button
@android @ios
- GIVEN removing some browsed tiles fails
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#clear-browsed-button`
- THEN `#clear-browsed-message` shows `Browsed tiles could not be cleared`
- AND `#clear-browsed-message` lies below `#clear-browsed-button`
- AND no dialog is shown

#### Scenario: A region waiting for the network says so in its entry on Android
@android
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND the device goes offline
- THEN `#region-1-status` shows `Incomplete (<p> %) · waiting for network` where:
  | placeholder | value            |
  | p           | any whole number |
- AND no dialog is shown

#### Scenario: A region waiting for the network says so in its entry on iOS
@ios
- GIVEN the device has 4096 MiB of free storage
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the device goes offline
- THEN `#region-1-status` shows `Incomplete (<p> %) · waiting for network` where:
  | placeholder | value            |
  | p           | any whole number |
- AND no dialog is shown

### Requirement: UI-44 Offline notices
The offline notice (MAP-12) MUST sit in the top column below the status card (compact layout, UI-14) or in the left column below row 1 (wide layout, UI-17). It is as wide as its text, at most the column, and its text wraps; Paper text on an Ink surface (UI-12). It MUST NOT be styled as an error.

#### Scenario: In the compact layout the offline notice sits below the status card
@android @ios @web
- GIVEN the device is offline
- AND the first-run hint has been dismissed
- AND the app is launched
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the compact layout is shown
- AND `#offline-notice` shows `You are offline. Map tiles may be missing.`
- AND `#offline-notice` lies below `#overlay-status-card`
- AND `#offline-notice` and `#overlay-toggle` share their left edge
- AND `#attribution` lies below `#offline-notice`
- AND the background of `#offline-notice` is #14202B
- AND the foreground of `#offline-notice` is #FFFFFF

#### Scenario: In the compact layout without a status card the offline notice follows the toggle
@android @ios @web
- GIVEN the device is offline
- AND the first-run hint has been dismissed
- AND the app is launched
- THEN `#offline-notice` lies below `#overlay-toggle`
- AND `#overlay-status-card` is not shown
- AND `#offline-notice` and `#overlay-toggle` share their left edge

#### Scenario: In the wide layout the offline notice sits below row 1 in the left column
@android @ios @web
- GIVEN the device is offline
- AND the first-run hint has been dismissed
- AND the app is launched
- WHEN the device is rotated to landscape
- THEN the wide layout is shown
- AND `#offline-notice` shows `You are offline. Map tiles may be missing.`
- AND `#offline-notice` lies below `#coordinates-label`
- AND `#offline-notice` and `#coordinates-label` share their left edge
- AND `#offline-notice` lies left of `#overlay-toggle`
- AND the background of `#offline-notice` is #14202B
- AND the foreground of `#offline-notice` is #FFFFFF

### Requirement: UI-44 Offline notices – slowed notice of the website
Web: the slowed notice (MAP-12, WEB-22) MUST take the same place and look as the offline notice.

#### Scenario: The slowed notice sits below row 1 in the left column with the offline notice's look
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
- AND `#offline-notice` is not shown
- AND the wide layout is shown
- AND `#slowed-notice` lies below `#coordinates-label`
- AND `#slowed-notice` and `#coordinates-label` share their left edge
- AND the background of `#slowed-notice` is #14202B
- AND the foreground of `#slowed-notice` is #FFFFFF
