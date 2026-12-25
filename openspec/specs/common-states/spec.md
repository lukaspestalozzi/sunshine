# common-states Specification

## Purpose

The common states and the persistence of section 3.10 of `spec/SPEC.md` (STATE-1 to STATE-4): how loading, unknown, empty and error show, the offline notice and the website's slowed notice, what every launch resets, and what persists across restarts and updates.

## Requirements

### Requirement: STATE-1 Loading, unknown, empty, error
Loading MUST show in place: `…` in the headline, the altitude and the badge; steps not computed yet and the progress on the tape; the computing notice; the previous overlay until the new one is ready; a dotted sun line; `Searching…`.

#### Scenario: The headline, the altitude, the badge, the tape and the sun line show loading
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine …`
- AND `#details-altitude` shows `Altitude …`
- AND `#sun-state` shows `…`
- AND the sun line is dotted
- AND the sun symbol's fill is fog
- AND the strip step at 12:00 is not computed
- AND `#tape-progress` shows `<p> %` where:
  | placeholder | value      |
  | p           | at most 99 |

#### Scenario: The values take the place of the loading marks when the tiles arrive
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#sunshine-headline` shows `Sunshine <from>–<to>` where:
  | placeholder | value    |
  | from        | any time |
  | to          | any time |
- AND `#details-altitude` shows `Altitude 500 m`
- AND `#sun-state` shows `Sun`
- AND the sun line is solid
- AND no strip step is not computed
- AND `#tape-progress` shows `100 %`

#### Scenario: The previous overlay stays under the computing notice until the new one is ready
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND every elevation tile is not answered
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- THEN the overlay shows shade in the whole visible area
- AND `#overlay-notice` is not shown
- WHEN the user selects the time 12:00
- THEN `#overlay-notice` shows `Computing sun and shade …`
- AND the overlay shows shade in the whole visible area
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#overlay-notice` is not shown
- AND the overlay shows sun in the whole visible area

#### Scenario: Searching… shows on the notice line while the search request runs
@android @ios @web
- GIVEN every search is not answered
- AND the app is launched
- WHEN the user searches for `eiger`
- THEN `#search-notice` shows `Searching…`
- WHEN the held requests to `photon.komoot.io` are answered
- THEN `#search-notice` is not shown

### Requirement: STATE-1 Loading, unknown, empty, error – a download's status
Apps: the loading of a region download MUST show in place, as the download's status.

#### Scenario: A region whose download is not finished shows that as its status
@android @ios
- GIVEN the device is offline
- AND the device has stored the offline region of Interlaken at map zoom 17, incomplete at 40 %
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `Incomplete (40 %) · waiting for network`
- AND no dialog is shown

### Requirement: STATE-1 Loading, unknown, empty, error – unknown
Unknown MUST show as `unknown`, the `Unknown` badge, hatching or a dotted sun line (PRIN-2).

#### Scenario: A place without elevation data reads unknown in the panel and on the tape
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
- AND the sun symbol's fill is hatched
- AND the strip step at 12:00 is unknown

#### Scenario: Overlay cells without elevation data are hatched
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows unknown in the whole visible area
- AND `#overlay-notice` is not shown

### Requirement: STATE-1 Loading, unknown, empty, error – empty and absent
An empty list or an absent value MUST be said in words.

#### Scenario: A search without results says No places found
@android @ios @web
- GIVEN the app is launched
- WHEN the user searches for `eiger`
- THEN `#search-none-found` shows `No places found`
- AND `#search-result-1` is not shown

#### Scenario: An empty list of offline regions says No offline regions yet
@android @ios
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#no-regions` shows `No offline regions yet`
- AND `#region-1` is not shown

#### Scenario: Sun events and sun periods that do not occur are said in words
@android @ios @web
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing 78.2232° N, 15.6267° E at map zoom 12
- THEN `#details-sunrise` shows `Sunrise none this day`
- AND `#details-sunset` shows `Sunset none this day`
- AND `#details-civil-dawn` shows `Civil dawn none this day`
- AND `#details-civil-dusk` shows `Civil dusk none this day`
- AND `#details-whole-day` shows `Sun below the horizon all day`
- AND `#sunshine-headline` shows `Sunshine none this day`

### Requirement: STATE-1 Loading, unknown, empty, error – errors
An error MUST appear as text next to what it concerns, never as an error dialog.

#### Scenario: A failed search shows as text on the notice line
@android @ios @web
- GIVEN every search is answered with HTTP 500
- AND the app is launched
- WHEN the user searches for `eiger`
- THEN `#search-notice` shows `Search unavailable · showing saved places`
- AND no dialog is shown

#### Scenario: A failed elevation tile shows in the panel without a dialog
@android @ios @web
- GIVEN every elevation tile fails with a network error
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude unknown`
- AND `#sunshine-headline` shows `Sunshine unknown`
- AND no dialog is shown

#### Scenario: A failed clearing of the saved places shows on the line of its button
@android @ios @web
- GIVEN the app has saved the answer to `eiger` for the rounded crosshair 46.8, 8.2, received 1 day ago, with these places:
  | osm       | lat      | lon     | name  |
  | N31664302 | 46.57763 | 8.00547 | Eiger |
- AND removing the saved places fails
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#clear-saved-button`
- THEN `#clear-saved-message` shows `Saved places could not be cleared. Try again.`
- AND no dialog is shown

### Requirement: STATE-2 Offline notice
While offline, the map screen MUST show `You are offline. Map tiles may be missing.`, which MUST NOT be styled as an error and MUST block nothing.

#### Scenario: The notice shows when the device goes offline
@android @ios @web
- GIVEN the app is launched
- THEN `#offline-notice` is not shown
- WHEN the device goes offline
- THEN `#offline-notice` shows `You are offline. Map tiles may be missing.`

#### Scenario: The notice is plain text on Paper, without the red of an error and without a dialog
@android @web
- GIVEN the device is offline
- AND the app is launched
- THEN `#offline-notice` shows `You are offline. Map tiles may be missing.`
- AND the background of `#offline-notice` is #FFFFFF
- AND the contrast of the foreground of `#offline-notice` against its background is at least 7:1
- AND no dialog is shown

#### Scenario: The notice covers no control, and the map and the search work under it
@android @web
- GIVEN the device is offline
- AND the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- THEN the floating elements are at least 0 pt apart and do not overlap
- AND no floating element lies within 0 pt of the crosshair's box
- WHEN the user taps the map at 100 pt right of the crosshair
- THEN the map centre is 46.6863° N, 7.880366° E (±0.0002°)
- AND `#offline-notice` is shown
- WHEN the user taps `#coordinates-label`
- THEN `#search-page` is shown
- AND `#search-field` has the keyboard focus

### Requirement: STATE-2 Offline notice – no working internet
Apps: offline MUST mean no working internet.

#### Scenario: A connection without internet access counts as offline in the apps
@android @ios
- GIVEN the device is connected to a network without internet access
- AND the app is launched
- THEN `#offline-notice` shows `You are offline. Map tiles may be missing.`
- WHEN the device goes online
- AND 5 s pass
- THEN `#offline-notice` is not shown

### Requirement: STATE-2 Offline notice – what the browser reports
Web: offline MUST mean what the browser reports.

#### Scenario: The website goes by the browser's online state
@web
- GIVEN the device is connected to a network without internet access
- AND the app is launched
- THEN `#offline-notice` is not shown
- WHEN the device goes offline
- THEN `#offline-notice` shows `You are offline. Map tiles may be missing.`

### Requirement: STATE-2 Offline notice – the network's return
Within 5 s of the network's return the notice MUST disappear and the visible tiles that failed MUST be requested again, without user action, within the limits of section 5.

#### Scenario: The notice disappears within 5 s of the network's return
@android @ios @web
- GIVEN the device is offline
- AND the app is launched
- THEN `#offline-notice` is shown
- WHEN the device goes online
- AND 5 s pass
- THEN `#offline-notice` is not shown

#### Scenario: Blank map tiles are loaded within 5 s of the network's return, without user action
@android @web
- GIVEN the device is offline
- AND the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- THEN the pixel at 100 pt left of the crosshair is #E1E6EB
- WHEN the device goes online
- AND 5 s pass
- THEN the map shows no pixel of the colour #E1E6EB
- AND the pixel at 100 pt left of the crosshair is #FFFFFF
- AND at most 20 requests to `tile.opentopomap.org` were in progress at the same time

### Requirement: STATE-2 Offline notice – slowed notice of the website
Web: `Loading slowed to spare the free map servers.` MUST show while the website's own request limits (NETW-4) have held a needed request back for 2 s or more; the offline notice MUST win over it.

#### Scenario: The slowed notice shows while map tiles are held back and goes when they are sent
@web
- GIVEN the window is 2560 × 1440 pt
- AND the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#slowed-notice` is not shown
- WHEN the user drags the map 1200 pt left
- AND the user drags the map 1200 pt left
- AND the user drags the map 1200 pt left
- AND the user drags the map 1200 pt left
- AND 2 s pass
- THEN `#slowed-notice` shows `Loading slowed to spare the free map servers.`
- AND at most 150 requests to `tile.opentopomap.org` were sent in any 10 s window
- WHEN 20 s pass
- THEN `#slowed-notice` is not shown

#### Scenario: The offline notice wins over the slowed notice
@web
- GIVEN the window is 2560 × 1440 pt
- AND the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- AND the user drags the map 1200 pt left
- AND the user drags the map 1200 pt left
- AND the user drags the map 1200 pt left
- AND the user drags the map 1200 pt left
- AND 2 s pass
- THEN `#slowed-notice` shows `Loading slowed to spare the free map servers.`
- WHEN the device goes offline
- THEN `#offline-notice` shows `You are offline. Map tiles may be missing.`
- AND `#slowed-notice` is not shown

### Requirement: STATE-2 Offline notice – journey
Apps: on a device without working internet the map screen MUST show `You are offline. Map tiles may be missing.`, which MUST block nothing. Within 5 s of the network's return the notice MUST disappear and the visible tiles that failed MUST be requested again, without user action. A failing or pausing server, full storage and an interrupted download MUST show as text in place, never as an error dialog.

#### Scenario: Journey: A bad connection
@android @ios
- GIVEN the device is offline
- AND the device's storage is low
- AND the device has stored the offline region of Rjukan at map zoom 17, incomplete at 40 %
- AND the app is launched
- THEN `#offline-notice` shows `You are offline. Map tiles may be missing.`
- AND the pixel at 100 pt left of the crosshair is #E1E6EB
- AND `#sunshine-headline` shows `Sunshine unknown`
- AND the sun line is dotted
- AND the hatching around 24 pt right of the time tape's needle is #66717D on #E1E6EB
- WHEN the user taps `#details-toggle`
- THEN `#details-altitude` shows `Altitude unknown`
- WHEN the device goes online
- AND 5 s pass
- THEN `#offline-notice` is not shown
- AND the pixel at 100 pt left of the crosshair is #FFFFFF
- AND `#details-altitude` shows `Altitude 500 m`
- WHEN 5 s pass
- THEN `#sunshine-headline` shows `Sunshine <from>–<to>` where:
  | placeholder | value    |
  | from        | any time |
  | to          | any time |
- WHEN the device is connected to a network without internet access
- AND the user pans the map to 47.0000° N, 8.2275° E
- THEN `#offline-notice` shows `You are offline. Map tiles may be missing.`
- WHEN the device goes online
- AND 5 s pass
- THEN `#offline-notice` is not shown
- WHEN every elevation tile is answered with HTTP 500
- AND the user pans the map to Interlaken
- THEN `#details-altitude` shows `Altitude unknown`
- AND `#sunshine-headline` shows `Sunshine unknown`
- AND no dialog is shown
- WHEN every elevation tile is answered normally again
- AND the next request to `tiles.mapterhorn.com` is answered with HTTP 429 and the header `Retry-After: 30`
- AND the user pans the map to Lauterbrunnen
- AND the user pans the map to Grindelwald
- AND the clock reaches 47.9 s
- THEN `#details-altitude` shows `Altitude …`
- AND no requests to `tiles.mapterhorn.com` have been sent between 19 s and 47.9 s
- WHEN the clock reaches 51 s
- THEN `#details-altitude` shows `Altitude 500 m`
- WHEN the device's storage is full
- AND the user pans the map to Bristen
- THEN `#details-altitude` shows `Altitude 500 m`
- AND the pixel at 100 pt left of the crosshair is #FFFFFF
- AND the device has not stored the elevation tile `12/2146/1444`
- AND no dialog is shown
- WHEN the device's storage is low
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `Incomplete (40 %) · waiting for storage`
- WHEN the device's storage is sufficient
- AND 30 s pass
- THEN `#region-1-status` shows `Downloading <p> %` where:
  | placeholder | value       |
  | p           | at least 41 |
- WHEN the device goes offline
- THEN `#region-1-status` shows `Incomplete (<p> %) · waiting for network` where:
  | placeholder | value       |
  | p           | at least 41 |
- WHEN the device goes online
- AND 5 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |

### Requirement: STATE-3 What a launch resets
The selected time (now), the overlay (`Off`), the location button (idle) and the attribution card (expanded) MUST start fresh at every launch.

#### Scenario: A launch starts at the current time with the overlay Off
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 10
- AND the user taps `#overlay-option-sun-shade`
- AND the user selects the date 2025-06-21
- AND the user selects the time 08:05
- AND the app is closed
- AND 10 min pass
- WHEN the app is launched
- THEN `#date-button` shows `Sunday 21 Dec`
- AND `#selected-time` shows `12:10`
- AND `#overlay-option-off` is selected
- AND `#overlay-status-card` is not shown

#### Scenario: A launch starts with the location button idle and the attribution card expanded
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- AND the device reports the position Interlaken
- AND 6 s pass
- THEN the location button is ready
- AND `#attribution` is not shown
- WHEN the app is closed
- AND the app is launched
- THEN the location button is idle
- AND `#attribution` is shown
- AND `#attribution-map` shows `Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)`

### Requirement: STATE-4 What persists
The settings, the custom resolution, the debug switches, the last view, whether the details are expanded and whether the first-run hint was dismissed MUST persist across restarts and updates, and MUST be read before the first map frame.

#### Scenario: Settings chosen in the app are there after a restart
@android @ios @web
- GIVEN the app is launched
- AND the user taps `#settings-button`
- AND the user chooses `Degrees, minutes, seconds` for `Coordinates`
- AND the user chooses `Alps overview` for `Start at`
- AND the user chooses `Fast` for `Shade resolution`
- AND the user turns `#setting-keep-screen-on` on
- AND the user moves the slider `#setting-overlay-opacity` to `80 %`
- WHEN the app is closed
- AND the app is launched
- THEN `#coordinates-text` shows `46°49′05.5″ N, 8°13′39.0″ E`
- WHEN the user taps `#settings-button`
- THEN `#setting-coordinates` shows `Coordinates Degrees, minutes, seconds`
- AND `#setting-start-at` shows `Start at Alps overview`
- AND `#setting-shade-resolution` shows `Shade resolution Fast`
- AND `#setting-keep-screen-on` is on
- AND `#setting-overlay-opacity-value` shows `80 %`

#### Scenario: A debug switch, the expanded details and the dismissed hint are there after a restart
@android @ios @web
- GIVEN the app is launched
- AND the user taps `#first-run-hint-got-it`
- AND the user taps `#details-toggle`
- AND the user taps `#settings-button`
- AND the user turns `#debug-switch-tiles` on
- WHEN the app is closed
- AND the app is launched
- THEN `#first-run-hint` is not shown
- AND `#details` is shown
- AND `#debug-box` is shown
- WHEN the user taps `#settings-button`
- THEN `#debug-switch-tiles` is on
- AND `#debug-switch-timings` is off

#### Scenario: The custom resolution is there after a restart
@android @ios @web
- GIVEN the app is launched
- AND the user taps `#settings-button`
- AND the user chooses `Custom` for `Shade resolution`
- AND the user taps `#setting-custom-resolution`
- AND the user moves the slider `#custom-sun-shade-cell` to `4 pt`
- AND the user moves the slider `#custom-sun-shade-step` to `15 min`
- AND the user taps `#custom-resolution-back`
- WHEN the app is closed
- AND the app is launched
- AND the user taps `#settings-button`
- THEN `#setting-shade-resolution` shows `Shade resolution Custom`
- WHEN the user taps `#setting-custom-resolution`
- THEN `#custom-sun-shade-cell-value` shows `4 pt`
- AND `#custom-sun-shade-step-value` shows `15 min`

#### Scenario: The last view is shown again after a restart, from the first map frame
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- AND the user pans the map to Lauterbrunnen
- AND the app goes to the background
- AND the app is closed
- WHEN the app is launched
- THEN the map centre is Lauterbrunnen
- AND the map zoom is 12
- AND the map has drawn no frame with another camera since the launch

#### Scenario: Stored values are there after an update of the app
@android
- GIVEN the stored settings are:
  | setting        | value                        |
  | Coordinates    | Degrees, minutes, seconds    |
  | Last view      | Lauterbrunnen at map zoom 13 |
  | Details        | expanded                     |
  | First-run hint | dismissed                    |
  | Timings        | on                           |
- AND the app is launched
- AND the app is closed
- WHEN the app is updated to a newer version
- AND the app is launched
- THEN the map centre is Lauterbrunnen
- AND the map zoom is 13
- AND `#details` is shown
- AND `#first-run-hint` is not shown
- AND `#debug-box` is shown
- WHEN the user taps `#settings-button`
- THEN `#setting-coordinates` shows `Coordinates Degrees, minutes, seconds`

### Requirement: STATE-4 What persists – missing, invalid and unreadable values
A missing or invalid value MUST fall back to its default, each value on its own; storage that cannot be read MUST give all defaults. Stored values MUST never prevent the app from starting.

#### Scenario: An invalid and an unreadable value fall back alone, and the valid ones stay
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value      |
  | Coordinates      | Furlongs   |
  | Overlay opacity  | unreadable |
  | Shade resolution | Fast       |
  | Details          | expanded   |
- AND the app is launched
- THEN `#map-screen` is shown
- AND `#details` is shown
- WHEN the user taps `#settings-button`
- THEN `#setting-coordinates` shows `Coordinates Decimal`
- AND `#setting-overlay-opacity-value` shows `60 %`
- AND `#setting-shade-resolution` shows `Shade resolution Fast`
- AND `#setting-start-at` shows `Start at Last view`

#### Scenario: An unreadable last view and an unreadable custom cell fall back, and the custom step stays
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value      |
  | Last view        | unreadable |
  | Shade resolution | Custom     |
  | Sun & shade cell | unreadable |
  | Sun & shade step | 15 min     |
- AND the app is launched
- THEN the map centre is the Alps overview
- AND the map zoom is 10
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-custom-resolution`
- THEN `#custom-sun-shade-cell-value` shows `2 pt`
- AND `#custom-sun-shade-step-value` shows `15 min`

#### Scenario: Storage that cannot be read gives every default, and the app starts
@android @ios @web
- GIVEN the stored settings cannot be read as a whole
- AND the app is launched
- THEN `#map-screen` is shown
- AND the map centre is the Alps overview
- AND the map zoom is 10
- AND `#first-run-hint` is shown
- AND `#details` is not shown
- AND `#debug-box` is not shown
- WHEN the user taps `#settings-button`
- THEN `#setting-coordinates` shows `Coordinates Decimal`
- AND `#setting-start-at` shows `Start at Last view`
- AND `#setting-shade-resolution` shows `Shade resolution Normal`
- AND `#setting-overlay-opacity-value` shows `60 %`
- AND `#setting-keep-screen-on` is off

### Requirement: STATE-4 What persists – storage of the website
Web: the stored values MUST live in the site's storage; where the browser refuses storage, the website MUST work without saving.

#### Scenario: Stored values survive a reload and go when the site's data is cleared
@web
- GIVEN the app is launched
- AND the user taps `#first-run-hint-got-it`
- WHEN the user reloads the page
- THEN `#first-run-hint` is not shown
- WHEN the app is closed
- AND the user clears the app's data
- AND the app is launched
- THEN `#first-run-hint` is shown

#### Scenario: Without storage the website works and saves nothing
@web
- GIVEN the browser refuses storage for the site
- AND the app is launched
- WHEN the user taps `#first-run-hint-got-it`
- AND the user taps `#settings-button`
- AND the user chooses `Degrees, minutes, seconds` for `Coordinates`
- AND the user taps `#settings-back`
- THEN `#first-run-hint` is not shown
- AND `#coordinates-text` shows `46°49′05.5″ N, 8°13′39.0″ E`
- WHEN the user reloads the page
- THEN `#first-run-hint` is shown
- AND `#coordinates-text` shows `46.8182° N, 8.2275° E`
