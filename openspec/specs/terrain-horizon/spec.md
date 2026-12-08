# terrain-horizon Specification

## Purpose

The terrain horizon profile of a location, with its bounds where data is missing, and when it is computed (spec/SPEC.md 3.5).

## Requirements

### Requirement: HOR-1 Horizon profile
For a location, the horizon profile MUST give, for every azimuth on a 0.25° grid (0°, 0.25°, …, 359.75°; 1440 azimuths), the horizon angle: the largest elevation angle (HOR-3) of the terrain (HOR-4) seen from the observer's eye (HOR-2). Between grid azimuths the angle SHALL be the linear interpolation of the two neighbouring grid values, wrapping from 359.75° to 0°. Proven by the cases ref-43, ref-44 and ref-45.

#### Scenario: Flat terrain gives sun from just after sunrise to just before sunset
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at 500.0 m
- **AND** the device's time zone is "Europe/Zurich"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the times in "sunshine-headline" are "08:14, 16:40" within 2 min

#### Scenario: Case ref-43 proves HOR-1
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-43`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-44 proves HOR-1
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-44`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-45 proves HOR-1
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-45`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

### Requirement: HOR-2 Observer's eye
The eye MUST be 1.7 m above the ground elevation at the location, interpolated bilinearly at zoom 14 as in ELEV-5, with the fallback of ELEV-4 (REF-46). Proven by the cases ref-45 and ref-46.

#### Scenario: The eye stands on the zoom-14 ground
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at 500.0 m
- **AND** every elevation tile of zoom 14 is served as a flat tile at 300.0 m
- **AND** the current time is "2025-12-21 08:50"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude 500 m"
- **AND** the text of "sun-state" is "Shade"
- **AND** the times in "sunshine-headline" are "09:11, 15:42" within 3 min

#### Scenario: Case ref-45 proves HOR-2
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-45`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-46 proves HOR-2
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-46`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

### Requirement: HOR-3 Elevation angle of terrain
A terrain point of height h at ground distance d from the observer, along the great circle leaving the observer in azimuth A (DOM-3), MUST appear at the elevation angle α = atan((h − h_eye − d² · (1 − k) / (2R)) / d) of DOM-24, with h_eye the eye's height (HOR-2), R = 6371 km and k = 0.13. Proven by the cases ref-43, ref-44, ref-45 and ref-56.

#### Scenario: Terrain 1.5 km away and 198 m above the eye hides the low sun
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at 500.0 m
- **AND** every elevation tile of zoom 14 is served as a flat tile at 300.0 m
- **AND** the current time is "2025-12-21 09:05"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "sun-state" is "Shade"
- **WHEN** the user taps "selected-time"
- **AND** the user sets the clock dialog to "09:20"
- **AND** the user taps "time-dialog-ok"
- **THEN** the text of "sun-state" is "Sun"

#### Scenario: Case ref-43 proves HOR-3
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-43`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-44 proves HOR-3
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-44`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-45 proves HOR-3
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-45`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-56 proves HOR-3
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-56`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

### Requirement: HOR-4 Terrain considered and its resolution
The terrain MUST be considered from 5 m to 150 km from the observer, its height at distance d being the bilinear interpolation of zoom 14 for 5 m ≤ d < 1.5 km, zoom 12 for 1.5 km ≤ d < 6 km, zoom 11 for 6 km ≤ d < 25 km and zoom 10 for 25 km ≤ d ≤ 150 km, with the fallback of ELEV-4. Evaluating α at points at most half a pixel apart SHALL be the accepted approximation. Proven by the cases ref-45 and ref-56.

#### Scenario: Only the tiles of the four distance bands of Interlaken are read
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-INT" are served
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** an elevation tile of zoom 14 was requested
- **AND** an elevation tile of zoom 12 was requested
- **AND** an elevation tile of zoom 11 was requested
- **AND** an elevation tile of zoom 10 was requested
- **AND** the text of "sunshine-headline" is not "Sunshine unknown"

#### Scenario: Terrain from 6 km on is read at zoom 11
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at 500.0 m
- **AND** every elevation tile of zoom 11 is served as a flat tile at 2000.0 m
- **AND** the current time is "2025-12-21 10:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "sun-state" is "Shade"
- **WHEN** the user taps "selected-time"
- **AND** the user sets the clock dialog to "11:00"
- **AND** the user taps "time-dialog-ok"
- **THEN** the text of "sun-state" is "Sun"

#### Scenario: Case ref-45 proves HOR-4
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-45`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-56 proves HOR-4
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-56`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

### Requirement: HOR-5 Accuracy of the profile
Where all terrain data is available, each grid azimuth's angle MUST be within ±0.05° of the value defined by HOR-1 to HOR-4. The profile MUST be exact wherever it can decide the sun's visibility on some day of the year; where the sun never reaches, a profile MAY stop early, and the sunshine of section 3.6 SHALL then be the same as with the full profile. Proven by the cases ref-43, ref-44 and ref-45.

#### Scenario: Case ref-43 proves HOR-5
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-43`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-44 proves HOR-5
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-44`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-45 proves HOR-5
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-45`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

### Requirement: HOR-6 Incomplete horizon: lower bound
A ray point is missing when a height it needs lies in an unavailable tile. At an azimuth whose ray has missing points the horizon MUST be incomplete unless HOR-7 makes it complete; its angle is then a lower bound: the largest α of all available points up to 150 km, beyond the missing points included, the ray continuing past them. The app MUST NOT assume flat terrain, 0 m or any default height for missing data. Proven by the cases ref-47, ref-48 and ref-49.

#### Scenario: Terrain beyond the gap raises the lower bound
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at 500.0 m
- **AND** every elevation tile of zoom 11 is answered with status 503
- **AND** every elevation tile of zoom 10 is served as a flat tile at 3000.0 m
- **AND** the current time is "2025-12-21 08:40"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "sun-state" is "Shade"
- **AND** the strip state at "09:30" is "unknown"
- **AND** the text of "sunshine-headline" is "Sunshine unknown"

#### Scenario: Missing terrain is not taken as flat
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at 500.0 m
- **AND** every elevation tile of zoom 11 is answered with status 503
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "sunshine-headline" is "Sunshine unknown"
- **AND** the text of "sun-state" is "Unknown"
- **AND** the sun line is "dotted"

#### Scenario: Case ref-47 proves HOR-6
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-47`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-48 proves HOR-6
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-48`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-49 proves HOR-6
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-49`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

### Requirement: HOR-7 Incomplete horizon: upper bound
An incomplete azimuth MUST also have an upper bound: atan(max over d_gap ≤ d ≤ 150 km of (H − h_eye − d² × (1 − k) / (2R)) / d), with d_gap the nearest missing point and H = 4810 m for latitudes 35° N to 72° N and longitudes 25° W to 35° E, bounds included, else 8849 m. When it is at or below the lower bound the azimuth SHALL be complete and exact; a complete azimuth's upper bound equals its angle. Proven by the cases ref-47, ref-48, ref-49, ref-51-horizon, ref-51-point and ref-52.

#### Scenario: Above the upper bound of missing far terrain the sun is known
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at 500.0 m
- **AND** every elevation tile of zoom 10 is answered with status 503
- **AND** the current time is "2025-12-21 10:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "sun-state" is "Sun"
- **AND** the strip state at "09:15" is "unknown"
- **AND** the strip state at "12:00" is "sun"
- **AND** the text of "sunshine-headline" is "Sunshine unknown"

#### Scenario: An upper bound below the lower bound makes the horizon complete
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at 500.0 m
- **AND** every elevation tile of zoom 10 is answered with status 503
- **AND** every elevation tile of zoom 11 is served as a flat tile at 3000.0 m
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "sunshine-headline" is "Sunshine none this day"
- **AND** the text of "sun-state" is "Shade"
- **AND** the strip state at "12:00" is "shade"

#### Scenario: Case ref-47 proves HOR-7
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-47`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-48 proves HOR-7
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-48`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-49 proves HOR-7
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-49`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-51-horizon proves HOR-7
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-51-horizon`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-51-point proves HOR-7
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-51-point`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-52 proves HOR-7
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-52`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

### Requirement: HOR-8 Unknown ground height
When the ground height at the location (HOR-2) cannot be obtained, there MUST be no profile; the sunshine at every instant and the sun periods of every day at that location SHALL then be unknown (DOM-26, PSUN-7).

#### Scenario: Without the eye's ground height everything is unknown
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at 500.0 m
- **AND** every elevation tile of zoom 14 is answered with status 503
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "sunshine-headline" is "Sunshine unknown"
- **AND** the text of "sun-state" is "Unknown"
- **AND** the strip states from "08:15" to "16:35" are "unknown"
- **WHEN** the user taps "date-button"
- **AND** the user picks the date "2025-06-21" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **AND** the app settles
- **THEN** the text of "sunshine-headline" is "Sunshine unknown"

### Requirement: HOR-9 Horizon limits
The horizon MUST be derived from the elevation data alone, a height field of the bare ground (PROD-6): overhangs, holes and arches in rock, trees and buildings SHALL NOT be part of it.

#### Scenario: The horizon is that of the elevation tiles alone
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at 500.0 m
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the times in "sunshine-headline" are "08:14, 16:40" within 2 min
- **AND** every request went to a server of NET-3
- **AND** no request was sent to "photon.komoot.io"

### Requirement: HOR-10 When the horizon is computed
The crosshair's horizon MUST be computed once the camera rests at a location (DOM-12), and again when it rests at another location (other than one of the 4 most recently computed, whose profiles SHOULD be reused) and when the network returns while the profile is incomplete or the ground height was unknown. It MUST NOT be computed again when only the zoom, date or time changes, the network is lost, or it returns to a complete profile; no terrain data is then read again.

#### Scenario: The horizon is computed only after the camera rests
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 10
- **AND** the app settles
- **AND** the recorded requests are cleared
- **WHEN** the user drags the map by 150 pt right and 0 pt down and keeps the finger down
- **THEN** no elevation tile of zoom 14 was requested
- **WHEN** the user lifts the finger
- **AND** the app settles
- **THEN** an elevation tile of zoom 14 was requested

#### Scenario: Resting at another location computes its horizon
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at 500.0 m
- **AND** the elevation tile "14/8551/5789" is answered with status 503
- **AND** the current time is "2025-12-21 12:00"
- **AND** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 12
- **AND** the app settles
- **AND** the times in "sunshine-headline" are "08:14, 16:40" within 2 min
- **WHEN** the map is centred on 46.5935, 7.9091 at zoom 12
- **AND** the app settles
- **THEN** the text of "sunshine-headline" is "Sunshine unknown"
- **WHEN** the map is centred on 46.6863, 7.8632 at zoom 12
- **AND** the app settles
- **THEN** the times in "sunshine-headline" are "08:14, 16:40" within 2 min

#### Scenario: A zoom, a time and a date change read no terrain again
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **AND** the recorded requests are cleared
- **WHEN** the user pinches the map by 1 zoom levels
- **AND** the app settles
- **AND** the user drags "time-tape" by -70 pt right
- **AND** the app settles
- **AND** the user taps "date-button"
- **AND** the user picks the date "2025-06-21" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **AND** the app settles
- **THEN** no elevation tile was read
- **AND** the text of "sunshine-headline" is not "Sunshine …"

#### Scenario: Losing the network does not compute the horizon again
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **AND** the recorded requests are cleared
- **WHEN** the device is offline
- **AND** the app settles
- **THEN** no elevation tile was read
- **AND** the times in "sunshine-headline" are "08:14, 16:40" within 2 min

#### Scenario: The network returning to a complete profile computes nothing again
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **AND** the device is offline
- **AND** the app settles
- **AND** the recorded requests are cleared
- **WHEN** the device is online
- **AND** the app settles
- **THEN** no request was sent to "tiles.mapterhorn.com"
- **AND** the times in "sunshine-headline" are "08:14, 16:40" within 2 min

#### Scenario: The network returning to an incomplete profile computes it again
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at 500.0 m
- **AND** every elevation tile of zoom 10 is answered with status 503
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **AND** the text of "sunshine-headline" is "Sunshine unknown"
- **AND** the device is offline
- **AND** every elevation tile of zoom 10 is served as a flat tile at 500.0 m
- **WHEN** the device is online
- **AND** the app settles
- **THEN** an elevation tile of zoom 10 was requested
- **AND** the times in "sunshine-headline" are "08:14, 16:40" within 2 min

#### Scenario: The network returning after an unknown ground height computes it again
- **PLATFORMS** @android @ios @web
- **GIVEN** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the device is offline
- **AND** the app is launched
- **AND** the app settles
- **AND** the text of "sunshine-headline" is "Sunshine unknown"
- **WHEN** the device is online
- **AND** the app settles
- **THEN** the times in "sunshine-headline" are "08:14, 16:40" within 2 min

### Requirement: HOR-12 Performance
Computing a horizon MUST meet the budgets of PERF-5, on the website too, where the browser's cache counts as stored (DOM-10): from the camera's rest at the reference places, at most 300 ms with all tiles held and 2 s with the tiles stored (up to 53 tiles); a horizon with some tiles unavailable MUST NOT take longer than the same horizon with all tiles.

#### Scenario: A horizon with unavailable tiles takes no longer than with all tiles
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-INT" are served
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **THEN** "the horizon at the crosshair with the elevation tiles of zoom 10 unavailable" takes at most 1.0 times as long as "the horizon at the crosshair"

#### Scenario: Manual check: horizon times with held and stored tiles on Android
- **PLATFORMS** @android
- **GIVEN** the release build on the Android reference phone, online, `Timings` switched on in Settings › Debug, `Off`, the map at Interlaken 46.6863° N, 7.8632° E at zoom 12 with its horizon computed once
- **WHEN** the person pans the map by 20 pt and lets it rest, three times, reading the line `Horizon <t> (tiles <t>)` after each rest; then closes the app from the recent apps, starts it again at the same view and reads the line, three times
- **THEN** the median of the three held-tile readings is at most 300 ms, and the median of the three readings after the restart (tiles stored) is at most 2 s

#### Scenario: Manual check: horizon times with held and stored tiles on iOS
- **PLATFORMS** @ios
- **GIVEN** the release build on the iOS reference iPhone, online, `Timings` switched on in Settings › Debug, `Off`, the map at Interlaken 46.6863° N, 7.8632° E at zoom 12 with its horizon computed once
- **WHEN** the person pans the map by 20 pt and lets it rest, three times, reading the line `Horizon <t> (tiles <t>)` after each rest; then closes the app from the app switcher, starts it again at the same view and reads the line, three times
- **THEN** the median of the three held-tile readings is at most 300 ms, and the median of the three readings after the restart (tiles stored) is at most 2 s

#### Scenario: Manual check: horizon times with held and cached tiles on the website
- **PLATFORMS** @web
- **GIVEN** the published website in the reference browser on the reference laptop, online, `Timings` switched on in Settings › Debug, `Off`, the map at Interlaken 46.6863° N, 7.8632° E at zoom 12 with its horizon computed once
- **WHEN** the person pans the map by 20 pt and lets it rest, three times, reading the line `Horizon <t> (tiles <t>)` after each rest; then reloads the page at the same view (the tiles now in the browser's cache) and reads the line, three times
- **THEN** the median of the three held-tile readings is at most 300 ms, and the median of the three readings after the reload is at most 2 s
