## ADDED Requirements

### Requirement: APPLE-1 Devices and identity
The app MUST run on iOS 26 and newer, on iPhone and iPad, in portrait and landscape, in every window size that the iPad's multitasking gives.

#### Scenario: Journey: An iPad turned and in half its width
@ios
- GIVEN the window is 820 × 1180 pt
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#coordinates-text` shows `46.6863° N, 7.8632° E`
- AND `#details-altitude` shows `Altitude 500 m`
- AND `#overlay-toggle` is fully visible
- AND every floating element lies inside the safe area, at least 0 pt from its edges
- AND no floating element lies within 0 pt of the crosshair's box
- WHEN the app's iPad window is about 410 × 1180 pt
- THEN the compact layout is shown
- AND `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND every floating element lies inside the safe area, at least 0 pt from its edges
- AND no floating element lies within 0 pt of the crosshair's box
- WHEN the app's iPad window is about 820 × 1180 pt
- THEN `#map-screen` is 738 pt wide or more
- AND `#coordinates-label` is fully visible
- WHEN the device is rotated to landscape
- THEN the wide layout is shown
- AND every floating element lies inside the safe area, at least 0 pt from its edges
- AND no floating element lies within 0 pt of the crosshair's box
- WHEN the app's iPad window is about 590 × 820 pt
- THEN `#map-screen` is 649 pt wide or less
- AND `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND `#sun-panel` is shown
- AND every floating element lies inside the safe area, at least 0 pt from its edges
- AND no floating element lies within 0 pt of the crosshair's box

### Requirement: APPLE-1 Devices and identity – identity
The app MUST be named `Sunshine`; its bundle identifier is `com.sunshine.app` where that is free, else the one the product owner names. Signing, channel and version 1.0.0 are decided as on Android.

#### Scenario: Journey: An iPhone set to German and the 12-hour clock
@ios
- GIVEN the device's language is `German (Germany)`
- AND the device's 12-hour clock is on
- AND the current time is 2025-12-21 15:30
- AND the terrain is a plain at 2500 m
- AND the stored settings are:
  | setting     | value           |
  | Details     | expanded        |
  | Coordinates | Swiss grid LV95 |
- AND the app is launched showing Interlaken at map zoom 12
- THEN the installed app's name is `Sunshine`
- AND the installed app's bundle identifier is `com.sunshine.app`
- AND the installed app runs on `iOS 26` and newer
- AND `#date-button` shows `Sunday 21 Dec`
- AND `#selected-time` shows `15:30`
- AND `#coordinates-text` shows `2'632'479, 1'170'652`
- AND `#details-altitude` shows `Altitude 2500 m`
- AND `#details-time-zone` shows `Time zone Europe/Zurich`
- AND `#first-run-hint-text` shows `Drag the map or tap a point to place the crosshair. Drag the timeline to change the time.`
- AND `#now-button` shows `Now`
- WHEN the user taps `#selected-time`
- THEN the clock dialog is open at 15:30
- AND `#time-dialog-cancel` shows `Cancel`
- AND `#time-dialog-ok` shows `OK`
- WHEN the user picks 21:45 in the clock dialog
- AND the user taps `#time-dialog-cancel`
- THEN no dialog is shown
- AND `#selected-time` shows `15:30`
- WHEN the user taps `#selected-time`
- AND the user picks 21:45 in the clock dialog
- AND the user taps `#time-dialog-ok`
- THEN `#selected-time` shows `21:45`

### Requirement: APPLE-2 Location
The app MUST ask only for access while in use. The purpose text is `Sunshine shows where you are on the map and can move the map there.`

#### Scenario: Journey: What the iPhone asks about location
@ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN the location permission dialog is not shown
- WHEN the user taps `#location-button`
- THEN the location permission dialog is shown with the text `Sunshine shows where you are on the map and can move the map there.`
- AND the location permission dialog offers precise and approximate access
- AND the app has not asked for location access in the background
- WHEN the user allows access once in the location permission dialog
- THEN the location button is waiting
- WHEN the device reports the position 46.6900° N, 7.8700° E
- THEN the position dot is fresh at 46.6900° N, 7.8700° E
- AND the location button is ready
- WHEN the app is closed
- AND the app's location access is not decided
- AND the app is launched
- THEN `#position-dot` is not shown
- AND the app is not receiving position updates
- AND the location permission dialog is not shown
- WHEN the user taps `#location-button`
- THEN the location permission dialog is shown with the text `Sunshine shows where you are on the map and can move the map there.`
- WHEN the user allows approximate access in the location permission dialog
- THEN `#location-notice` shows `Approximate location only. Allow precise location for your exact position.`
- WHEN 2 s pass
- AND the device reports the position 46.6900° N, 7.8700° E with an accuracy of 2 km
- THEN the position dot is fresh at 46.6900° N, 7.8700° E (±0.04°)
- AND the accuracy circle has a radius of 2 km
- AND the app has not asked for location access in the background

### Requirement: NETW-2 Identification – iOS
iOS: every request MUST carry the User-Agent `Sunshine/<version> (iOS; <bundle id>)`, replacing any that a library sets.

#### Scenario: Journey: A download over a restart and a power loss of the iPhone
@ios
- GIVEN the stored settings are:
  | setting        | value           |
  | Coordinates    | Swiss grid LV95 |
  | Details        | expanded        |
  | First-run hint | dismissed       |
- AND the device has stored the offline region of Interlaken at map zoom 17, incomplete at 0 %
- AND the app is launched showing Rjukan at map zoom 10
- WHEN 15 s pass
- AND the device restarts
- AND 1 min passes
- THEN no requests to `tile.opentopomap.org` have been sent between 17 s and 76 s
- AND no requests to `tiles.mapterhorn.com` have been sent between 17 s and 76 s
- WHEN the app is launched
- THEN the map centre is Rjukan
- AND the map zoom is 10
- WHEN 5 min pass
- AND the user searches for `eiger`
- THEN at least 1 map tile request of zoom 15 to 17 has been sent
- AND exactly 1 request to `photon.komoot.io` has been sent
- AND every request to `tile.opentopomap.org` carried the header `User-Agent: Sunshine/<version> (iOS; <bundle id>)`
- AND every request to `tiles.mapterhorn.com` carried the header `User-Agent: Sunshine/<version> (iOS; <bundle id>)`
- AND every request to `photon.komoot.io` carried the header `User-Agent: Sunshine/<version> (iOS; <bundle id>)`
- WHEN the user taps `#search-back`
- AND the device loses power while the app stores the elevation tile `12/2146/1444`
- AND the user searches for `46.7694, 8.6918`
- AND the user taps `#search-result-1`
- THEN the device has not stored the elevation tile `12/2146/1444`
- WHEN the app is launched
- AND the user searches for `46.7694, 8.6918`
- AND the user taps `#search-result-1`
- THEN exactly 2 requests for the elevation tile `12/2146/1444` have been sent
- AND `#details-altitude` shows `Altitude 500 m`
- AND the device has stored the elevation tile `12/2146/1444`
- WHEN the user taps `#settings-button`
- THEN `#setting-coordinates` shows `Coordinates Swiss grid LV95`
- WHEN the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |

### Requirement: APPLE-3 Platform behaviour – Dynamic Type
Every Dynamic Type size MUST be supported.

#### Scenario: Journey: Every screen at the iPhone's largest text size
@ios
- GIVEN the device is offline
- AND the text size is 310 %
- AND the stored settings are:
  | setting          | value     |
  | First-run hint   | dismissed |
  | Shade resolution | Custom    |
  | Timings          | on        |
  | Tiles            | on        |
  | Day state        | on        |
  | Agreement check  | on        |
  | Details          | expanded  |
- AND the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the compact layout is shown
- AND `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND `#offline-notice` is fully visible
- AND no floating element lies within 0 pt of the crosshair's box
- AND the floating elements are at least 0 pt apart and do not overlap
- WHEN the user scrolls `#sun-panel` until `#details-time-zone` is in view
- THEN `#details-time-zone` shows `Time zone Europe/Zurich`
- AND `#date-button` is fully visible
- WHEN the user taps `#date-button`
- THEN `#date-dialog-ok` is fully visible
- AND `#date-dialog-cancel` is fully visible
- WHEN the user taps `#date-dialog-cancel`
- AND the user taps `#selected-time`
- THEN `#time-dialog-ok` is fully visible
- AND `#time-dialog-cancel` is fully visible
- WHEN the user taps `#time-dialog-cancel`
- AND the user taps `#settings-button`
- THEN `#settings-title` is fully visible
- WHEN the user taps `#setting-coordinates`
- THEN `#choice-dialog-cancel` is fully visible
- WHEN the user taps `#choice-dialog-cancel`
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` is fully visible
- WHEN the user taps `#region-1-delete`
- THEN `#delete-dialog-confirm` is fully visible
- AND `#delete-dialog-cancel` is fully visible
- WHEN the user taps `#delete-dialog-cancel`
- AND the user taps `#offline-back`
- AND the user taps `#setting-custom-resolution`
- THEN `#custom-resolution-title` is fully visible
- WHEN the user scrolls `#custom-resolution-page` until `#custom-sun-shade-step` is in view
- THEN `#custom-sun-shade-step-value` is fully visible
- WHEN the user taps `#custom-resolution-back`
- AND the user scrolls `#settings-page` until `#about-version` is in view
- THEN `#about-version` is fully visible
- WHEN the user taps `#settings-back`
- AND the user taps `#coordinates-label`
- THEN the on-screen keyboard is shown
- AND `#search-field` is fully visible
