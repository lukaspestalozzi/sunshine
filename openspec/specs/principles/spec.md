# principles Specification

## Purpose

The principles of section 1.1 of `spec/SPEC.md` (PRIN-1 to PRIN-7): what "sun" means, honest results, input that is never blocked, the light use of the free servers, privacy, one product on three platforms, and English text with formats that ignore the device's locale. The rules of sections 2 to 6 prove them in detail; each requirement here shows its principle directly.

## Requirements

### Requirement: PRIN-1 Clear sky, bare ground
"Sun" MUST mean the sun's direct light under a clear sky, blocked only by terrain. Clouds, weather, buildings and trees MUST NOT be considered.

#### Scenario: A horizon below the sun leaves the crosshair in sun
@android @ios @web
- GIVEN the sun at the crosshair is at the azimuth 180° and the geometric elevation 20°
- AND the horizon at Interlaken is complete at 10° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN the state badge is sun
- AND `#sun-state` shows `Sun`
- AND the sun line is solid

#### Scenario: A horizon above the sun puts the crosshair in shade
@android @ios @web
- GIVEN the sun at the crosshair is at the azimuth 180° and the geometric elevation 20°
- AND the horizon at Interlaken is complete at 30° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN the state badge is shade
- AND `#sun-state` shows `Shade`
- AND the sun line is dashed

#### Scenario: A plain is in sun everywhere at midday, from map and elevation tiles alone
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows sun in the whole visible area
- AND the state badge is sun
- AND at least 1 elevation tile request has been sent
- AND no search request has been sent

### Requirement: PRIN-2 Honest results
A value that is missing MUST be shown as unknown, and a value that is being computed MUST be shown as loading. Missing data MUST never be replaced by a default, and a result of another place or time MUST never be shown in place of one that is loading. Partial results MUST never look complete.

#### Scenario: Missing elevation data shows as unknown, not as a default
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude unknown`
- AND `#sunshine-headline` shows `Sunshine unknown`
- AND the state badge is unknown
- AND the sun line is dotted

#### Scenario: A value that is being computed shows as loading until it is known
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude …`
- AND `#sunshine-headline` shows `Sunshine …`
- AND the state badge is not computed
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#details-altitude` shows `Altitude 500 m`
- AND the state badge is sun

#### Scenario: The results of the place before are not shown while the new place loads
@android @ios @web
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 10
- THEN `#details-altitude` shows `Altitude 500 m`
- AND the state badge is sun
- WHEN every elevation tile is not answered
- AND the user pans the map to Bristen
- THEN `#details-altitude` shows `Altitude …`
- AND `#sunshine-headline` shows `Sunshine …`
- AND the state badge is not computed
- AND the sun line is dotted

#### Scenario: The state of the time before is not shown while the selected time loads
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user selects the time 02:00
- THEN the state badge is night
- AND `#sun-state` shows `Night`
- WHEN the user selects the time 12:00
- THEN the state badge is not computed
- AND `#sun-state` shows `…`
- AND the strip step at 02:00 is night
- AND the strip step at 12:00 is not computed

#### Scenario: Sun periods from incomplete terrain are unknown
@android @ios @web
- GIVEN the terrain around Interlaken is:
  | part       | from  | to    | azimuths   | height |
  | ground     |       |       |            | 500 m  |
  | no heights | 20 km | 25 km | 0°–359.75° |        |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine unknown`

#### Scenario: A day that is computed in part shows its progress below 100 %
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- THEN the strip step at 12:00 is not computed
- AND `#tape-progress` shows `<p> %` where:
  | placeholder | value      |
  | p           | at most 99 |

### Requirement: PRIN-3 Never in the way
Input MUST never be blocked. There MUST be no loading screen, no spinner over content and no dialog that waits for a computation. Long work MUST run in the background while the map stays responsive.

#### Scenario: The map and the controls answer while the horizon and the overlay are loading
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- THEN `#overlay-notice` shows `Computing sun and shade …`
- AND no dialog is shown
- AND `#coordinates-label` is fully visible
- WHEN the user taps the map at 100 pt right of the crosshair
- THEN the map centre is 46.6863° N, 7.880366° E (±0.0002°)
- WHEN the user selects the time 08:05
- THEN `#selected-time` shows `08:05`
- WHEN the user taps `#settings-button`
- THEN `#settings-page` is shown
- AND no dialog is shown

#### Scenario: A search that is still running blocks neither the field nor the way back
@android @ios @web
- GIVEN every search is not answered
- AND the app is launched
- WHEN the user searches for `eiger`
- THEN `#search-notice` shows `Searching…`
- AND no dialog is shown
- WHEN the user types `n`
- THEN `#search-field` shows `eigern`
- WHEN the user taps `#search-back`
- THEN `#map-screen` is shown
- AND `#search-page` is not shown

### Requirement: PRIN-4 Light on free servers
The data MUST come from free public servers. The app MUST request only what it needs and MUST stay within the limits of section 5.

#### Scenario: A launch asks the map and the elevation server for tiles and nothing else
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN every request to `tile.opentopomap.org` has an address of the form `https://tile.opentopomap.org/<z>/<x>/<y>.png`
- AND every request to `tiles.mapterhorn.com` has an address of the form `https://tiles.mapterhorn.com/<z>/<x>/<y>.webp`
- AND at least 1 map tile request has been sent
- AND at least 1 elevation tile request has been sent
- AND no search request has been sent

#### Scenario: A change of time or date at the same place sends no request
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- AND 2 s pass
- WHEN the user selects the time 08:05
- AND the user selects the date 2025-06-21
- AND 10 s pass
- THEN no request to `tiles.mapterhorn.com` has been sent between 3 s and 13 s
- AND no request to `tile.opentopomap.org` has been sent between 3 s and 13 s

#### Scenario: Tile requests stay within the limits while the answers are slow
@android @ios @web
- GIVEN every elevation tile is answered after 2 s
- AND every map tile is answered after 2 s
- AND the app is launched showing Interlaken at map zoom 12
- WHEN 60 s pass
- THEN at least 6 elevation tile requests have been sent
- AND at most 5 requests to `tiles.mapterhorn.com` were in progress at the same time
- AND at most 20 requests to `tile.opentopomap.org` were in progress at the same time
- AND the state badge is sun

### Requirement: PRIN-4 Light on free servers – what the apps keep
Apps: the app MUST keep what it fetched.

#### Scenario: Tiles fetched at one launch are kept and not requested again at the next
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- AND the app is closed
- WHEN the app is launched
- THEN the device has stored the elevation tile `12/2137/1445`
- AND the device has stored the map tile `13/4274/2891`
- AND exactly 1 request for the elevation tile `12/2137/1445` has been sent
- AND exactly 1 request for the map tile `13/4274/2891` has been sent

### Requirement: PRIN-5 Private
There MUST be no tracking, no accounts and no analytics. The user's position MUST never leave the device.

#### Scenario: The user's position is in no request, also when the map is centred on it
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched
- WHEN the device reports the position Interlaken
- AND the user taps `#location-button`
- THEN the map centre is Interlaken
- WHEN the user searches for `eiger`
- THEN exactly 1 search request has been sent
- AND no request contained the coordinates of Interlaken

#### Scenario: Ordinary use sends requests to the three data servers and to no other host
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- AND the user taps `#search-back`
- AND the user taps `#settings-button`
- THEN `#settings-page` is shown
- AND at least 1 request to `tile.opentopomap.org` has been sent
- AND at least 1 request to `tiles.mapterhorn.com` has been sent
- AND exactly 1 request to `photon.komoot.io` has been sent

### Requirement: PRIN-6 One product
The three implementations MUST behave, read and look the same. Native controls, such as date pickers and permission dialogs, MUST follow each platform's conventions.

#### Scenario: The first screen reads and looks the same on every platform
@android @ios @web
- GIVEN the app is launched
- THEN `#first-run-hint-text` shows `Drag the map or tap a point to place the crosshair. Drag the timeline to change the time.`
- AND `#first-run-hint-got-it` shows `Got it`
- AND `#overlay-option-off` shows `Off`
- AND `#overlay-option-sun-shade` shows `Sun & shade`
- AND `#coordinates-text` shows `46.8182° N, 8.2275° E`
- AND `#date-button` shows `Sunday 21 Dec`
- AND `#selected-time` shows `12:00`
- AND `#now-button` shows `Now`
- AND the background of `#sun-panel` is #FFFFFF
- AND the compact layout is shown

#### Scenario: A date is picked in the platform's date dialog and confirmed with its OK
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#date-button`
- THEN the date dialog is open at 2025-12-21
- WHEN the user picks 2025-06-21 in the date dialog
- AND the user taps `OK`
- THEN `#date-button` shows `Saturday 21 Jun`
- AND `#selected-time` shows `12:00`
- AND no dialog is shown

#### Scenario: A first tap on the location button opens the platform's permission dialog
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#location-button`
- THEN the location permission dialog is shown

#### Scenario: Manual check: native controls follow the platform's conventions
@android @ios @web
- GIVEN the app on a device of the platform, freshly installed
- WHEN the user taps the date chip, then the time chip, then the location button
- THEN each control that the platform draws (in the apps the date picker, the clock picker and the permission dialog; on the web the browser's permission prompt) looks and works as it does in the platform's other apps

### Requirement: PRIN-7 English
All text MUST be English and the same on every device. Formats MUST ignore the device's locale.

#### Scenario: A German device with a 12-hour clock shows English text and the same formats
@android @ios @web
- GIVEN the device's language is `German (Germany)`
- AND the device's 12-hour clock is on
- AND the current time is 2025-12-21 15:30
- AND the terrain is a plain at 2500 m
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#date-button` shows `Sunday 21 Dec`
- AND `#selected-time` shows `15:30`
- AND `#coordinates-text` shows `46.6863° N, 7.8632° E`
- AND `#details-altitude` shows `Altitude 2500 m`
- AND `#details-time-zone` shows `Time zone Europe/Zurich`
- AND `#first-run-hint-text` shows `Drag the map or tap a point to place the crosshair. Drag the timeline to change the time.`
- AND `#now-button` shows `Now`

#### Scenario: Swiss coordinates keep their apostrophes on a German device
@android @ios @web
- GIVEN the device's language is `German (Germany)`
- AND the stored settings are:
  | setting     | value           |
  | Coordinates | Swiss grid LV95 |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#coordinates-text` shows `2'632'479, 1'170'652`

#### Scenario: A French device shows the Settings page in English with the same percent format
@android @ios @web
- GIVEN the device's language is `French (France)`
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-title` shows `Settings`
- AND `#settings-section-display` shows `Display`
- AND `#setting-coordinates` shows `Coordinates Decimal`
- AND `#setting-start-at` shows `Start at Last view`
- AND `#setting-shade-resolution` shows `Shade resolution Normal`
- AND `#setting-overlay-opacity-value` shows `60 %`
