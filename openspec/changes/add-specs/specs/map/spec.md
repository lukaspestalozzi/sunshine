## ADDED Requirements

### Requirement: MAP-1 Base map: map and gestures
The app MUST open to a full-screen interactive map of OpenTopoMap tiles (DOM-6, DOM-7). The user MUST be able to pan by dragging and to zoom by pinching and by double-tapping. Fractional zooms between the limits SHALL be allowed.

#### Scenario: The map fills the window and shows OpenTopoMap tiles
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 400 × 850 pt
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** "map" spans x 0 to 400 and y 0 to 850 pt within 0.5 pt
- **AND** every request to "tile.opentopomap.org" matches "https://tile.opentopomap.org/<z>/<x>/<y>.png"
- **AND** the request "https://tile.opentopomap.org/13/4274/2891.png" was sent

#### Scenario: Dragging the map pans it
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 12
- **WHEN** the user drags the map by 100 pt right and 0 pt down
- **AND** the app settles
- **THEN** the map centre is 46.6863, 7.8460 within 0.0001°
- **AND** the map zoom is 12 within 0.01

#### Scenario: Pinching zooms the map, also to a fractional zoom
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 12
- **WHEN** the user pinches the map by 0.5 zoom levels
- **AND** the app settles
- **THEN** the map zoom is 12.5 within 0.01
- **WHEN** the user pinches the map by -1.5 zoom levels
- **AND** the app settles
- **THEN** the map zoom is 11 within 0.01
- **AND** the map centre is 46.6863, 7.8632 within 0.0001°

### Requirement: MAP-1 Base map: double tap
A double tap MUST zoom in by one level about the tapped point: the geographic point under the tap keeps its place on the screen. It SHALL be animated as UI-52 specifies: 300 ms (±50 ms), at once under the platform's reduce-motion setting.

#### Scenario: A double tap 100 pt right of the crosshair zooms in about that point
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 12
- **WHEN** the user double-taps the map at 100 pt right and 0 pt down from the crosshair
- **AND** the app settles
- **THEN** the map zoom is 13 within 0.01
- **AND** the map centre is 46.6863, 7.8718 within 0.0001°
- **AND** the last camera move was animated over 300 ms within 50 ms

#### Scenario: The point under the double tap stays 100 pt right of the crosshair
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 12
- **WHEN** the user double-taps the map at 100 pt right and 0 pt down from the crosshair
- **AND** the app settles
- **AND** the user taps the map at 100 pt right and 0 pt down from the crosshair
- **AND** the app settles
- **THEN** the map centre is 46.6863, 7.8804 within 0.0001°
- **AND** the map zoom is 13 within 0.01

#### Scenario: Under reduce motion the double-tap zoom happens at once
- **PLATFORMS** @android @ios @web
- **GIVEN** reduce motion is on
- **AND** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 12
- **WHEN** the user double-taps the map at 100 pt right and 0 pt down from the crosshair
- **AND** the app settles
- **THEN** the map zoom is 13 within 0.01
- **AND** the last camera move happened at once

### Requirement: MAP-1 Base map: zoom limits
The map zoom MUST stay between 5 and 17 inclusive: a gesture that would pass a limit SHALL stop there (±0.01).

#### Scenario: Pinching beyond zoom 17 stops at 17
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 16
- **WHEN** the user pinches the map by 3 zoom levels
- **AND** the app settles
- **THEN** the map zoom is 17 within 0.01

#### Scenario: Pinching below zoom 5 stops at 5
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 6
- **WHEN** the user pinches the map by -3 zoom levels
- **AND** the app settles
- **THEN** the map zoom is 5 within 0.01

#### Scenario: A double tap at zoom 17 stays at zoom 17
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 17
- **WHEN** the user double-taps the map at 0 pt right and 0 pt down from the crosshair
- **AND** the app settles
- **THEN** the map zoom is 17 within 0.01

### Requirement: MAP-4 Map orientation
The map MUST always be shown north-up and flat (bearing 0°, no tilt). Rotation and tilt gestures MUST have no effect.

#### Scenario: A rotation gesture does not rotate the map
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 12
- **WHEN** the user rotates the map with two fingers by 45°
- **AND** the app settles
- **THEN** the map is north-up and flat

#### Scenario: A tilt gesture does not tilt the map
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 12
- **WHEN** the user tilts the map with two fingers by 30°
- **AND** the app settles
- **THEN** the map is north-up and flat

### Requirement: MAP-5 Start view: Last view and Alps overview
At launch the map MUST show the view chosen with `Start at` (SET-8), its centre within ±0.0001° and its zoom within ±0.01: with `Last view` (default) the stored last view (DOM-14, MAP-6), or the Alps overview while none is stored; with `Alps overview` the Alps overview (DOM-4).

#### Scenario: Last view is the default and shows the stored last view
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.5935, 7.9091 at zoom 13.5
- **WHEN** the app is launched
- **THEN** the map centre is 46.5935, 7.9091 within 0.0001°
- **AND** the map zoom is 13.5 within 0.01

#### Scenario: Without a stored last view the map starts at the Alps overview
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Start at" is "Last view"
- **WHEN** the app is launched
- **THEN** the map centre is 46.8182, 8.2275 within 0.0001°
- **AND** the map zoom is 10 within 0.01

#### Scenario: Alps overview is shown whatever the last view
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Start at" is "Alps overview"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 13.5
- **WHEN** the app is launched
- **THEN** the map centre is 46.8182, 8.2275 within 0.0001°
- **AND** the map zoom is 10 within 0.01

### Requirement: MAP-5 Start view: My location
With `My location` the map MUST first show the last view, then move once, keeping the zoom, so that its centre is the first fresh position (LOC-12) received after launch, unless the user moved the map before (any gesture, tap to centre or chosen search result). Without access, with location off, or without a fresh position it SHALL stay at the last view, without notice or dialog. At most one move per launch, none after a rotation.

#### Scenario: The map moves to the first fresh position, keeping the zoom
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Start at" is "My location"
- **AND** location access is "precise"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **THEN** the map centre is 46.6863, 7.8632 within 0.0001°
- **WHEN** the device reports the position 46.5935, 7.9091 with an accuracy of 10 m
- **AND** the app settles
- **THEN** the map centre is 46.5935, 7.9091 within 0.0001°
- **AND** the map zoom is 12 within 0.01

#### Scenario: The map moves at most once per launch
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Start at" is "My location"
- **AND** location access is "precise"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the device reports the position 46.5935, 7.9091 with an accuracy of 10 m
- **AND** the app settles
- **AND** the device reports the position 46.6242, 8.0414 with an accuracy of 10 m
- **AND** the app settles
- **THEN** the map centre is 46.5935, 7.9091 within 0.0001°

#### Scenario: A map gesture before the first position cancels the move
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Start at" is "My location"
- **AND** location access is "precise"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user drags the map by 100 pt right and 0 pt down
- **AND** the device reports the position 46.5935, 7.9091 with an accuracy of 10 m
- **AND** the app settles
- **THEN** the map centre is 46.6863, 7.8460 within 0.0001°

#### Scenario: Without location access the map stays at the last view without a dialog
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Start at" is "My location"
- **AND** location access is "not allowed"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the device reports the position 46.5935, 7.9091 with an accuracy of 10 m
- **AND** the app settles
- **THEN** the map centre is 46.6863, 7.8632 within 0.0001°
- **AND** the location dialog was not shown
- **AND** "location-notice" is not shown

#### Scenario: With location switched off the map stays at the last view without a notice
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Start at" is "My location"
- **AND** location access is "precise"
- **AND** location is switched off on the device
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the map centre is 46.6863, 7.8632 within 0.0001°
- **AND** "location-notice" is not shown
- **AND** the location dialog was not shown

#### Scenario: No second move after a rotation
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Start at" is "My location"
- **AND** location access is "precise"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the device reports the position 46.5935, 7.9091 with an accuracy of 10 m
- **AND** the app settles
- **WHEN** the user drags the map by 100 pt right and 0 pt down
- **AND** the device is rotated to 850 × 400 pt with the insets top 0, bottom 0, left 0 and right 0
- **AND** the device reports the position 46.6242, 8.0414 with an accuracy of 10 m
- **AND** the app settles
- **THEN** the map centre is 46.5935, 7.8919 within 0.0001°

### Requirement: MAP-6 View kept while the app runs
The last view (DOM-14) MUST be stored at the latest when the app goes to the background and when the map is left for a page, once per such event and not on every camera move, and kept across restarts and updates (STORE-1). While the app runs, the map MUST keep its centre and zoom as UI-3, UI-6 and UI-7 specify.

#### Scenario: Going to the background stores the last view
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the map is centred on 46.5935, 7.9091 at zoom 13
- **WHEN** the app goes to the background
- **THEN** the last view is stored as 46.5935, 7.9091 at zoom 13

#### Scenario: Leaving the map for a page stores the last view
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the map is centred on 46.5935, 7.9091 at zoom 13
- **WHEN** the user taps "settings-button"
- **THEN** "settings-page" is shown
- **AND** the last view is stored as 46.5935, 7.9091 at zoom 13

#### Scenario: A camera move alone stores no last view
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is freshly installed
- **AND** the app is launched
- **WHEN** the user drags the map by 100 pt right and 0 pt down
- **AND** the app settles
- **THEN** no last view is stored

#### Scenario: The view is kept across a visit to a page
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the map is centred on 46.5935, 7.9091 at zoom 13
- **WHEN** the user taps "settings-button"
- **AND** the user goes back
- **THEN** the map centre is 46.5935, 7.9091 within 0.0001°
- **AND** the map zoom is 13 within 0.01

#### Scenario: The stored view is shown after a restart
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the map is centred on 46.5935, 7.9091 at zoom 13
- **AND** the app goes to the background
- **AND** the user closes the app
- **WHEN** the app is launched
- **THEN** the map centre is 46.5935, 7.9091 within 0.0001°
- **AND** the map zoom is 13 within 0.01

### Requirement: MAP-8 Tap to centre
A single tap on the map MUST move the camera so that the tapped point becomes the map centre, with the zoom unchanged, animated as UI-52 specifies. It SHALL count as a move by the user for `My location` (MAP-5). A double tap MUST NOT centre; it zooms (MAP-1).

#### Scenario: A tap 100 pt below the crosshair centres that point
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 12
- **WHEN** the user taps the map at 0 pt right and 100 pt down from the crosshair
- **AND** the app settles
- **THEN** the map centre is 46.6745, 7.8632 within 0.0001°
- **AND** the map zoom is 12 within 0.01
- **AND** the last camera move was animated over 300 ms within 50 ms

#### Scenario: Under reduce motion the tap centres at once
- **PLATFORMS** @android @ios @web
- **GIVEN** reduce motion is on
- **AND** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 12
- **WHEN** the user taps the map at 100 pt right and 0 pt down from the crosshair
- **AND** the app settles
- **THEN** the map centre is 46.6863, 7.8804 within 0.0001°
- **AND** the last camera move happened at once

#### Scenario: A tap to centre counts as a move for My location
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Start at" is "My location"
- **AND** location access is "precise"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps the map at 100 pt right and 0 pt down from the crosshair
- **AND** the app settles
- **AND** the device reports the position 46.5935, 7.9091 with an accuracy of 10 m
- **AND** the app settles
- **THEN** the map centre is 46.6863, 7.8804 within 0.0001°

#### Scenario: A double tap does not centre the tapped point
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 12
- **WHEN** the user double-taps the map at 100 pt right and 0 pt down from the crosshair
- **AND** the app settles
- **THEN** the map centre is 46.6863, 7.8718 within 0.0001°

### Requirement: MAP-9 Search pill with the coordinates
The search pill MUST show the selected location's coordinates after the search icon (SRCH-1), in the format chosen with `Coordinates` (MAP-10), and MUST update them continuously, at every displayed frame, while the map moves. A tap on it SHALL open the search page (SRCH-1).

#### Scenario: The pill shows the coordinates of the crosshair
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "coordinates-label" is "46.6863° N, 7.8632° E"
- **AND** "coordinates-search-icon" is shown

#### Scenario: The coordinates follow the map while the finger is down
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 12
- **WHEN** the user drags the map by 100 pt right and 0 pt down and keeps the finger down
- **THEN** the text of "coordinates-label" is "46.6863° N, 7.8460° E"
- **WHEN** the user lifts the finger
- **THEN** the text of "coordinates-label" is "46.6863° N, 7.8460° E"

#### Scenario: A tap on the pill opens the search page
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **WHEN** the user taps "coordinates-label"
- **THEN** "search-page" is shown

### Requirement: MAP-10 Coordinate formats: Decimal
In `Decimal` (default) the coordinates MUST be the latitude, then the longitude, separated by a comma and a space; each the absolute value rounded half away from zero to 4 decimals, all 4 shown, then `°`, a space and the hemisphere letter `N`/`S` or `E`/`W`, taken from the rounded value; a value that rounds to zero SHALL get `N` or `E` (DOM-32).

#### Scenario: Interlaken in the decimal format
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Coordinates" is "Decimal"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "coordinates-label" is "46.6863° N, 7.8632° E"

#### Scenario: Southern and western values get S and W
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is -33.8568, -151.2153 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "coordinates-label" is "33.8568° S, 151.2153° W"

#### Scenario: Values that round to zero get N and E
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is -0.00004, -0.00004 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "coordinates-label" is "0.0000° N, 0.0000° E"

### Requirement: MAP-10 Coordinate formats: degrees, minutes, seconds
In `Degrees, minutes, seconds` each value MUST be rounded half away from zero to whole tenths of an arcsecond and written as whole degrees, `°`, two-digit minutes, `′`, two-digit seconds, a dot and one decimal, `″`, a space and the hemisphere letter. Seconds that round to 60.0 SHALL carry into the minutes, and minutes that reach 60 into the degrees (REF-77). Proven by the case ref-77.

#### Scenario: The Alps overview in degrees, minutes and seconds
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Coordinates" is "Degrees, minutes, seconds"
- **WHEN** the app is launched
- **THEN** the text of "coordinates-label" is "46°49′05.5″ N, 8°13′39.0″ E"

#### Scenario: Interlaken in degrees, minutes and seconds
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Coordinates" is "Degrees, minutes, seconds"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "coordinates-label" is "46°41′10.7″ N, 7°51′47.5″ E"

#### Scenario: Seconds that round to 60.0 carry into the minutes and the degrees
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Coordinates" is "Degrees, minutes, seconds"
- **AND** the stored last view is 46.99999, 7.99999 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "coordinates-label" is "47°00′00.0″ N, 8°00′00.0″ E"

#### Scenario: Case ref-77 proves MAP-10
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-77`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

### Requirement: MAP-10 Coordinate formats: Swiss grid LV95
In `Swiss grid LV95` the coordinates MUST be easting and northing in whole metres, rounded half up, each with `'` as thousands separator, written `E, N`, e.g. `2'632'479, 1'170'652`, computed with swisstopo's approximate WGS84 → LV95 formulas of MAP-10 (REF-72, REF-73). Proven by the cases ref-72, ref-73-lv95 and ref-73-text.

#### Scenario: Interlaken in the Swiss grid
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Coordinates" is "Swiss grid LV95"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "coordinates-label" is "2'632'479, 1'170'652"

#### Scenario: Case ref-72 proves MAP-10
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-72`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-73-lv95 proves MAP-10
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-73-lv95`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-73-text proves MAP-10
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-73-text`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

### Requirement: MAP-10 Coordinate formats: LV95 area of use
LV95 MUST be shown only within its area of use, 45.81° to 47.81° N and 5.95° to 10.50° E, bounds included (DOM-1, REF-76); outside it the coordinates MUST be shown in the `Decimal` format. Proven by the case ref-76.

#### Scenario: Outside the area of use the Swiss grid falls back to decimal
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Coordinates" is "Swiss grid LV95"
- **AND** the stored last view is 59.8787, 8.5942 at zoom 12
- **WHEN** the app is launched
- **THEN** the text of "coordinates-label" is "59.8787° N, 8.5942° E"

#### Scenario: Leaving the area of use while panning switches to decimal
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Coordinates" is "Swiss grid LV95"
- **AND** the app is launched
- **AND** the map is centred on 47.8, 8.0 at zoom 12
- **WHEN** the user drags the map by 0 pt right and 100 pt down
- **AND** the app settles
- **THEN** the text of "coordinates-label" contains "° N, 8.0000° E"

#### Scenario: Case ref-76 proves MAP-10
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-76`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

### Requirement: MAP-11 Missing map tiles
A map tile that is neither stored (apps only; OFF-1) nor loadable MUST leave its area blank in the map background colour Fog (UI-34), without substitute imagery. Stored tiles MUST be shown without network (apps only). The crosshair, the coordinates, the buttons and the panel MUST keep working, and every computation that needs no network SHALL go on. Web: as WEB-3 specifies.

#### Scenario: A failed map tile leaves its area in the background colour
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "tile.opentopomap.org" answers every request with status 503
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the pixel at 60, 325 pt has the colour "#E1E6EB" within 2 per channel

#### Scenario: Without map tiles the coordinates and the sun values keep working
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "tile.opentopomap.org" answers every request with status 503
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user drags the map by 100 pt right and 0 pt down
- **AND** the app settles
- **THEN** the text of "coordinates-label" is "46.6863° N, 7.8460° E"
- **AND** the text of "details-altitude" is "Altitude 500 m"
- **AND** the state badge shows the state "sun"
- **AND** the sun line is "solid"

#### Scenario: A stored map tile is shown without network
- **PLATFORMS** @android @ios
- **GIVEN** the map tile "13/4274/2891" is stored, received 60 s ago with the headers "Cache-Control: max-age=604800"
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the device is offline
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the pixel at 60, 325 pt has the colour "#FFFFFF" within 2 per channel

#### Scenario: On the website a map tile not cached is blank offline
- **PLATFORMS** @web
- **GIVEN** the app is freshly installed
- **AND** the stored setting "First-run hint" is "dismissed"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the device is offline
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the pixel at 60, 325 pt has the colour "#E1E6EB" within 2 per channel
- **AND** the text of "coordinates-label" is "46.6863° N, 7.8632° E"

### Requirement: MAP-12 Offline notice
While the device is offline (DOM-29) the map screen MUST show the non-blocking notice `You are offline. Map tiles may be missing.` (UI-44). When the connection returns, the notice MUST disappear within 5 s, and the tiles of the visible area that could not be loaded MUST be loaded again without any user action.

#### Scenario: Offline the notice is shown
- **PLATFORMS** @android @ios @web
- **GIVEN** the device is offline
- **WHEN** the app is launched
- **THEN** "offline-notice" is shown
- **AND** the text of "offline-notice" is "You are offline. Map tiles may be missing."

#### Scenario: The notice does not block the map
- **PLATFORMS** @android @ios @web
- **GIVEN** the device is offline
- **AND** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 12
- **WHEN** the user drags the map by 100 pt right and 0 pt down
- **AND** the app settles
- **THEN** the text of "coordinates-label" is "46.6863° N, 7.8460° E"
- **AND** "offline-notice" is shown

#### Scenario: When the network returns the notice goes and the missing tiles load
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the device is offline
- **AND** the app is launched
- **AND** the app settles
- **AND** the recorded requests are cleared
- **WHEN** the device is online
- **THEN** "offline-notice" disappears within 5 s
- **WHEN** the app settles
- **THEN** the request "https://tile.opentopomap.org/13/4274/2891.png" was sent

#### Scenario: A network without internet access counts as offline in the apps
- **PLATFORMS** @android @ios
- **GIVEN** the device is connected to a network without internet access
- **WHEN** the app is launched
- **THEN** "offline-notice" is shown

#### Scenario: Online the notice is not shown
- **PLATFORMS** @android @ios @web
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** "offline-notice" is not shown

### Requirement: MAP-12 Offline notice: the website's slowed notice
Web: in the place and style of the offline notice, the website MUST show the notice `Loading slowed to spare the free map servers.` while its own request limits (WEB-22) have held a needed request back for more than 2 s. The two notices SHALL never be shown together: the offline notice wins.

#### Scenario: Requests held back by the request limits show the slowed notice
- **PLATFORMS** @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 16.5
- **AND** the app is launched
- **WHEN** the user pinches the map by -1 zoom levels
- **AND** the user pinches the map by -1 zoom levels
- **AND** the user pinches the map by -1 zoom levels
- **AND** the user pinches the map by -1 zoom levels
- **AND** the user pinches the map by -1 zoom levels
- **AND** the user pinches the map by -1 zoom levels
- **AND** the user pinches the map by -1 zoom levels
- **AND** the user pinches the map by -1 zoom levels
- **AND** the user pinches the map by -1 zoom levels
- **AND** the user pinches the map by -1 zoom levels
- **AND** the user pinches the map by -1 zoom levels
- **AND** the user pinches the map by 1 zoom levels
- **AND** the user pinches the map by 1 zoom levels
- **AND** the user pinches the map by 1 zoom levels
- **AND** the user pinches the map by 1 zoom levels
- **AND** the user pinches the map by 1 zoom levels
- **AND** the user pinches the map by 1 zoom levels
- **AND** the user pinches the map by 1 zoom levels
- **AND** the user pinches the map by 1 zoom levels
- **AND** the user pinches the map by 1 zoom levels
- **AND** the user pinches the map by 1 zoom levels
- **AND** the user pinches the map by 1 zoom levels
- **THEN** "slowed-notice" is shown within 4 s
- **AND** the text of "slowed-notice" is "Loading slowed to spare the free map servers."
- **AND** "offline-notice" is not shown

#### Scenario: The offline notice wins over the slowed notice
- **PLATFORMS** @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 16.5
- **AND** the app is launched
- **AND** the user pinches the map by -1 zoom levels
- **AND** the user pinches the map by -1 zoom levels
- **AND** the user pinches the map by -1 zoom levels
- **AND** the user pinches the map by -1 zoom levels
- **AND** the user pinches the map by -1 zoom levels
- **AND** the user pinches the map by -1 zoom levels
- **AND** the user pinches the map by -1 zoom levels
- **AND** the user pinches the map by -1 zoom levels
- **AND** the user pinches the map by -1 zoom levels
- **AND** the user pinches the map by -1 zoom levels
- **AND** the user pinches the map by -1 zoom levels
- **AND** the user pinches the map by 1 zoom levels
- **AND** the user pinches the map by 1 zoom levels
- **AND** the user pinches the map by 1 zoom levels
- **AND** the user pinches the map by 1 zoom levels
- **AND** the user pinches the map by 1 zoom levels
- **AND** the user pinches the map by 1 zoom levels
- **AND** the user pinches the map by 1 zoom levels
- **AND** the user pinches the map by 1 zoom levels
- **AND** the user pinches the map by 1 zoom levels
- **AND** the user pinches the map by 1 zoom levels
- **AND** the user pinches the map by 1 zoom levels
- **AND** "slowed-notice" is shown within 4 s
- **WHEN** the device is offline
- **THEN** "offline-notice" is shown
- **AND** "slowed-notice" is not shown

#### Scenario: A network without internet access shows no offline notice on the website
- **PLATFORMS** @web
- **GIVEN** the device is connected to a network without internet access
- **WHEN** the app is launched
- **THEN** "offline-notice" is not shown

### Requirement: MAP-14 First-run hint
From the first launch after installing until dismissed, the map screen MUST show the first-run hint at every launch, as the top card in place of the attribution card (UI-20), holding `Drag the map or tap a point to place the crosshair. Drag the timeline to change the time.`, the two attribution lines of ABOUT-1 and the button `Got it`. It is not modal: the map, the toggle and the panel MUST stay usable, and map gestures SHALL NOT hide it.

#### Scenario: The first launch shows the hint with its text, the attribution lines and Got it
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is freshly installed
- **WHEN** the app is launched
- **THEN** "first-run-hint" is shown
- **AND** the text of "first-run-hint" contains "Drag the map or tap a point to place the crosshair. Drag the timeline to change the time."
- **AND** the text of "first-run-hint" contains "Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)"
- **AND** the text of "first-run-hint" contains "Elevation: © Mapterhorn and its sources"
- **AND** the text of "first-run-hint-got-it" is "Got it"
- **AND** "attribution" is not shown
- **AND** "attribution-button" is not shown

#### Scenario: The hint is shown at every launch until it is dismissed
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is freshly installed
- **AND** the app is launched
- **AND** the user closes the app
- **WHEN** the app is launched
- **THEN** "first-run-hint" is shown

#### Scenario: Map gestures do not hide the hint and the map stays usable
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is freshly installed
- **AND** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 12
- **WHEN** the user drags the map by 100 pt right and 0 pt down
- **AND** the app settles
- **THEN** "first-run-hint" is shown
- **AND** the text of "coordinates-label" is "46.6863° N, 7.8460° E"

#### Scenario: The panel stays usable while the hint is shown
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is freshly installed
- **AND** the app is launched
- **WHEN** the user taps "details-toggle"
- **THEN** "details" is shown
- **AND** "first-run-hint" is shown

### Requirement: MAP-14 First-run hint: Sun & shade and Got it
While `Sun & shade` is selected the hint MUST be hidden and the attribution SHALL follow ABOUT-1; the hint MUST be shown again when `Off` is selected, until `Got it` is tapped. `Got it` MUST dismiss it for good: it MUST NOT be shown again, also after restarts and updates (STORE-1).

#### Scenario: Pan, select Sun & shade, then Off
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is freshly installed
- **AND** the app is launched
- **AND** "first-run-hint" is shown
- **WHEN** the user drags the map by 100 pt right and 0 pt down
- **AND** the user taps "overlay-option-sun-shade"
- **THEN** "first-run-hint" is not shown
- **AND** "attribution-button" is shown
- **AND** "attribution" is not shown
- **WHEN** the user taps "overlay-option-off"
- **THEN** "first-run-hint" is shown

#### Scenario: Got it dismisses the hint for good
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is freshly installed
- **AND** the app is launched
- **WHEN** the user taps "first-run-hint-got-it"
- **THEN** "first-run-hint" is not shown
- **AND** the setting "First-run hint" is stored as "dismissed"
- **WHEN** the user closes the app
- **AND** the app is launched
- **THEN** "first-run-hint" is not shown
- **AND** "attribution" is shown

#### Scenario: A dismissed hint is not shown again after Off is selected
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the user taps "overlay-option-off"
- **THEN** "first-run-hint" is not shown
