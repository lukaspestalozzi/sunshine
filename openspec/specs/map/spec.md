# map Specification

## Purpose

The map of spec section 3.1 (MAP-1 to MAP-14): the base map with its gestures and zoom limits, its orientation, the start view and the view kept while the app runs, tap to centre, the search pill with the coordinate formats, missing map tiles, the offline notice and the first-run hint.

## Requirements

### Requirement: MAP-1 Base map
The app MUST open to a full-screen interactive map of OpenTopoMap tiles (DOM-6, DOM-7).
The user MUST be able to pan by dragging and to zoom by pinching and by double-tapping.
A double tap MUST zoom in by one level about the tapped point: the geographic point under the tap keeps its place on the screen. It is animated as UI-52 specifies.

#### Scenario: A double tap zooms in by one level about the tapped point
@android @ios @web
- GIVEN the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- WHEN the user double-taps the map at 100 pt right of the crosshair
- THEN the map zoom is 13 (±0.02)
- AND the map centre is 46.6863° N, 7.8718° E (±0.0002°)

#### Scenario: The map fills the window and shows OpenTopoMap tiles
@android @ios @web
- GIVEN the window is 402 × 874 pt
- AND the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- THEN `#map` is 402 × 874 pt
- AND at least 1 map tile request of zoom 13 has been sent
- AND every request to `tile.opentopomap.org` has an address of the form `https://tile.opentopomap.org/<z>/<x>/<y>.png`

#### Scenario: A drag pans the map with the finger
@android @ios @web
- GIVEN the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- WHEN the user drags the map 100 pt left
- THEN the map centre is 46.6863° N, 7.88037° E (±0.0002°)
- AND the map zoom is 12 (±0.01)

#### Scenario: A pinch zooms the map, also to a fractional zoom
@android @ios @web
- GIVEN the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- WHEN the user pinches the map to zoom in by 1 level
- THEN the map zoom is 13 (±0.02)
- WHEN the user pinches the map to zoom out by 0.5 levels
- THEN the map zoom is 12.5 (±0.03)

### Requirement: MAP-1 Base map – zoom limits
The map zoom MUST stay between 5 and 17 inclusive: a gesture that would pass a limit stops there (±0.01). Fractional zooms between the limits are allowed.

#### Scenario: A pinch past the upper limit stops at zoom 17
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 16.5
- WHEN the user pinches the map to zoom in by 2 levels
- THEN the map zoom is 17 (±0.01)

#### Scenario: A double tap at the upper limit stops at zoom 17
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 16.5
- WHEN the user double-taps the map at the crosshair
- THEN the map zoom is 17 (±0.01)
- WHEN the user double-taps the map at the crosshair
- THEN the map zoom is 17 (±0.01)

#### Scenario: A pinch past the lower limit stops at zoom 5
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 5.5
- WHEN the user pinches the map to zoom out by 2 levels
- THEN the map zoom is 5 (±0.01)

### Requirement: MAP-4 Map orientation
The map MUST always be shown north-up and flat (bearing 0°, no tilt). Rotation and tilt gestures MUST have no effect.

#### Scenario: Rotation and tilt gestures leave the map north-up and flat
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN the map is north-up and flat
- WHEN the user tries to rotate the map with two fingers
- THEN the map is north-up and flat
- WHEN the user tries to tilt the map with two fingers
- THEN the map is north-up and flat

#### Scenario: The map stays north-up and flat through pinches and drags
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN the map is north-up and flat
- WHEN the user pinches the map to zoom in by 1 level
- AND the user drags the map 100 pt up
- THEN the map is north-up and flat

#### Scenario: Two-finger rotation and tilt leave the website's map north-up and flat
@web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user tries to rotate the map with two fingers
- THEN the map is north-up and flat
- WHEN the user tries to tilt the map with two fingers
- THEN the map is north-up and flat

#### Scenario: Mouse rotation and tilt leave the map north-up and flat
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user tries to rotate the map with the mouse
- THEN the map is north-up and flat
- WHEN the user tries to tilt the map with the mouse
- THEN the map is north-up and flat

### Requirement: MAP-5 Start view
At launch the map MUST show the view chosen with `Start at` (SET-8), its centre within ±0.0001° and its zoom within ±0.01, also after the move of `My location`.
`Last view` (default): the last view (DOM-14, MAP-6); while none is stored, the Alps overview.
`Alps overview`: the Alps overview (DOM-4).

#### Scenario: A fresh install opens at the Alps overview
@android @ios @web
- GIVEN the app is launched
- THEN the map centre is the Alps overview
- AND the map zoom is 10 (±0.01)

#### Scenario: Last view opens at the stored last view
@android @ios @web
- GIVEN the app is launched showing 46.6863° N, 7.8632° E at map zoom 12.4
- THEN the map centre is 46.6863° N, 7.8632° E
- AND the map zoom is 12.4 (±0.01)

#### Scenario: Alps overview opens at the Alps overview despite a stored last view
@android @ios @web
- GIVEN the stored settings are:
  | setting   | value                     |
  | Start at  | Alps overview             |
  | Last view | Interlaken at map zoom 12 |
- AND the app is launched
- THEN the map centre is the Alps overview
- AND the map zoom is 10 (±0.01)

### Requirement: MAP-5 Start view – my location
`My location`: the map MUST first show the last view, as for `Last view`. Then the map MUST move once, keeping the zoom, so that its centre is the first fresh position (LOC-12) received after launch, unless the user has moved the map before that position arrives: any map gesture, a tap to centre or a chosen search result. A tap of the location button that only starts waiting (LOC-14) is no such move.

#### Scenario: My location moves the map once to the first fresh position
@android @ios @web
- GIVEN the stored settings are:
  | setting   | value                     |
  | Start at  | My location               |
  | Last view | Interlaken at map zoom 12 |
- AND the app's location access is precise
- AND the app is launched
- THEN the map centre is Interlaken
- WHEN the device reports the position Lauterbrunnen
- THEN the map centre is Lauterbrunnen
- AND the map zoom is 12 (±0.01)
- WHEN the device reports the position Grindelwald
- THEN the map centre is Lauterbrunnen

#### Scenario: A drag before the first position keeps the map where the user moved it
@android @ios @web
- GIVEN the stored settings are:
  | setting   | value                                    |
  | Start at  | My location                              |
  | Last view | 46.6863° N, 7.8632° E at map zoom 12     |
- AND the app's location access is precise
- AND the app is launched
- WHEN the user drags the map 100 pt left
- AND the device reports the position Lauterbrunnen
- THEN the map centre is 46.6863° N, 7.88037° E (±0.0002°)

#### Scenario: A chosen search result before the first position keeps the map at the result
@android @ios @web
- GIVEN the stored settings are:
  | setting   | value                     |
  | Start at  | My location               |
  | Last view | Interlaken at map zoom 12 |
- AND the app's location access is precise
- AND every search is answered with these places:
  | osm       | lat     | lon    | name          |
  | N31664302 | 46.5935 | 7.9091 | Lauterbrunnen |
- AND the app is launched
- WHEN the user searches for `lauterbrunnen`
- AND the user taps `#search-result-1`
- THEN the map centre is Lauterbrunnen
- WHEN the device reports the position Grindelwald
- THEN the map centre is Lauterbrunnen

#### Scenario: A tap of the location button that starts waiting does not stop the move
@android @ios @web
- GIVEN the stored settings are:
  | setting   | value                     |
  | Start at  | My location               |
  | Last view | Interlaken at map zoom 12 |
- AND the app's location access is precise
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN the location button is waiting
- WHEN the device reports the position Lauterbrunnen
- THEN the map centre is Lauterbrunnen
- AND the location button is ready

### Requirement: MAP-5 Start view – my location without a position
Without location access, with location switched off on the device, or while no fresh position arrives, the map MUST stay at the last view, without a notice and without a permission dialog. The move MUST happen at most once per launch; a screen rotation neither repeats nor prevents it.

#### Scenario: Without location access the map stays at the last view without asking
@android @ios @web
- GIVEN the stored settings are:
  | setting   | value                     |
  | Start at  | My location               |
  | Last view | Interlaken at map zoom 12 |
- AND the app is launched
- AND the device reports the position Lauterbrunnen
- THEN the map centre is Interlaken
- AND no dialog is shown
- AND the location permission dialog is not shown
- AND `#location-notice` is not shown

#### Scenario: With access refused for good the map stays at the last view without a notice
@android @ios @web
- GIVEN the stored settings are:
  | setting   | value                     |
  | Start at  | My location               |
  | Last view | Interlaken at map zoom 12 |
- AND the app's location access is refused for good
- AND the app is launched
- AND the device reports the position Lauterbrunnen
- THEN the map centre is Interlaken
- AND no dialog is shown
- AND `#location-notice` is not shown

#### Scenario: With location switched off the map stays at the last view without a notice
@android @ios @web
- GIVEN the stored settings are:
  | setting   | value                     |
  | Start at  | My location               |
  | Last view | Interlaken at map zoom 12 |
- AND the app's location access is precise
- AND location is switched off on the device
- AND the app is launched
- THEN the map centre is Interlaken
- AND no dialog is shown
- AND `#location-notice` is not shown

#### Scenario: An old last known position does not move the map
@android @ios @web
- GIVEN the stored settings are:
  | setting   | value                     |
  | Start at  | My location               |
  | Last view | Interlaken at map zoom 12 |
- AND the app's location access is precise
- AND the device's last known position is Lauterbrunnen, received 10 s ago
- AND the app is launched
- WHEN 2 min pass
- THEN the map centre is Interlaken
- AND `#location-notice` is not shown

#### Scenario: A rotation neither prevents nor repeats the move
@android @ios @web
- GIVEN the stored settings are:
  | setting   | value                     |
  | Start at  | My location               |
  | Last view | Interlaken at map zoom 12 |
- AND the app's location access is precise
- AND the app is launched
- WHEN the device is rotated to landscape
- AND the device reports the position Lauterbrunnen
- THEN the map centre is Lauterbrunnen
- WHEN the device is rotated to portrait
- AND the device reports the position Grindelwald
- THEN the map centre is Lauterbrunnen
- AND the map zoom is 12 (±0.01)

### Requirement: MAP-6 View kept while the app runs
The last view (DOM-14) MUST be stored at the latest when the app goes to the background and when the map is left for a page, and kept across restarts and updates (STORE-1). While the app runs, the map MUST keep its centre and zoom as UI-3, UI-6 and UI-7 specify; a chosen search result sets the view (SRCH-27).

#### Scenario: The view is kept across closing and launching the app
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12.4
- WHEN the user pans the map to Lauterbrunnen
- AND the app goes to the background
- AND the app is closed
- AND the app is launched
- THEN the map centre is Lauterbrunnen (±0.0002°)
- AND the map zoom is 12.4 (±0.02)

#### Scenario: The view is stored when the app goes to the background
@android @ios
- GIVEN the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- WHEN the user drags the map 100 pt left
- AND the app goes to the background
- AND the app's process ends
- AND the app is launched
- THEN the map centre is 46.6863° N, 7.88037° E (±0.0003°)
- AND the map zoom is 12 (±0.02)

#### Scenario: The view is stored when the map is left for a page
@android @ios
- GIVEN the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- WHEN the user drags the map 100 pt left
- AND the user taps `#settings-button`
- AND the app's process ends
- AND the app is launched
- THEN the map centre is 46.6863° N, 7.88037° E (±0.0003°)
- AND the map zoom is 12 (±0.02)

#### Scenario: The view is kept across a page visit and a rotation
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12.4
- WHEN the user taps `#settings-button`
- AND the user goes back
- THEN the map centre is Interlaken (±0.0002°)
- AND the map zoom is 12.4 (±0.02)
- WHEN the device is rotated to landscape
- THEN the map centre is Interlaken (±0.0002°)
- AND the map zoom is 12.4 (±0.02)

#### Scenario: The view survives the platform ending the app without following Start at
@android @ios
- GIVEN the stored settings are:
  | setting  | value         |
  | Start at | Alps overview |
- AND the app is launched
- AND the user pans the map to Interlaken
- WHEN the app goes to the background
- AND the platform ends the app in the background
- AND the app returns to the foreground
- THEN the map centre is Interlaken
- AND the map zoom is 10 (±0.01)

### Requirement: MAP-8 Tap to centre
A single tap on the map MUST move the camera so that the tapped point becomes the map centre, with the zoom unchanged, animated as UI-52 specifies. It counts as a move by the user for `My location` (MAP-5). A double tap MUST NOT centre; it zooms (MAP-1).

#### Scenario: A tap centres the map on the tapped point
@android @ios @web
- GIVEN the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- WHEN the user taps the map at 100 pt right of the crosshair
- THEN the map centre is 46.6863° N, 7.88037° E (±0.0002°)
- AND the map zoom is 12 (±0.01)

#### Scenario: A tap centres the map at a fractional zoom and keeps the zoom
@android @ios @web
- GIVEN the app is launched showing 46.6863° N, 7.8632° E at map zoom 12.4
- WHEN the user taps the map at the map position 46.6863° N, 7.8700° E
- THEN the map centre is 46.6863° N, 7.8700° E
- AND the map zoom is 12.4 (±0.01)

#### Scenario: A double tap zooms and does not centre the tapped point
@android @ios @web
- GIVEN the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- WHEN the user double-taps the map at 100 pt right of the crosshair
- THEN the map centre is 46.6863° N, 7.8718° E (±0.0002°)
- AND the map zoom is 13 (±0.02)

#### Scenario: A tap to centre before the first position keeps the map from moving to it
@android @ios @web
- GIVEN the stored settings are:
  | setting   | value                                |
  | Start at  | My location                          |
  | Last view | 46.6863° N, 7.8632° E at map zoom 12 |
- AND the app's location access is precise
- AND the app is launched
- WHEN the user taps the map at 100 pt right of the crosshair
- AND the device reports the position Lauterbrunnen
- THEN the map centre is 46.6863° N, 7.88037° E (±0.0002°)

### Requirement: MAP-9 Search pill with the coordinates
The search pill MUST show the selected location's coordinates after the search icon (SRCH-1), in the format chosen with `Coordinates` (MAP-10), and MUST update them continuously, at every displayed frame, while the map moves. A tap on it MUST open the search page (SRCH-1). Its place, wrapping and look are in UI-12, UI-14 and UI-17.

#### Scenario: The pill shows the crosshair's coordinates after the search icon
@android @ios @web
- GIVEN the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- THEN `#coordinates-text` shows `46.6863° N, 7.8632° E` with each number ±0.0001
- AND `#coordinates-search-icon` lies left of `#coordinates-text`

#### Scenario: The coordinates follow the map while the finger still drags it
@android @web
- GIVEN the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- WHEN the user starts dragging the map at the crosshair
- AND the user moves the finger 110 pt left
- THEN `#coordinates-text` shows `46.6863° N, 7.8804° E` with each number ±0.0002
- WHEN the user lifts the finger
- THEN the map centre is 46.6863° N, 7.88037° E (±0.0002°)

#### Scenario: The pill uses the format chosen with Coordinates
@android @ios @web
- GIVEN the stored settings are:
  | setting     | value                     |
  | Coordinates | Degrees, minutes, seconds |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#coordinates-text` shows `46°41′10.7″ N, 7°51′47.5″ E` with each number ±0.4

#### Scenario: A tap on the pill opens the search page
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#coordinates-label`
- THEN `#search-page` is shown

### Requirement: MAP-10 Coordinate formats
The coordinates MUST be written with the locale-independent rules of DOM-32. `Decimal` (default): latitude, then longitude, separated by a comma and a space (`, `). Each is the absolute value rounded half away from zero to 4 decimals, all 4 shown, then `°`, a space and the hemisphere letter `N`/`S` (latitude) or `E`/`W` (longitude). The letter comes from the rounded value; a value that rounds to zero gets `N` or `E`.

#### Scenario: Decimal coordinates by default, whatever the device's language
@android @ios @web
- GIVEN the device's language is `German (Switzerland)`
- AND the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- THEN `#coordinates-text` shows `46.6863° N, 7.8632° E` with each number ±0.0001

#### Scenario: Southern and western values show their absolute value with S and W
@android @ios @web
- GIVEN the app is launched showing 22.9068° S, 43.1729° W at map zoom 12
- THEN `#coordinates-text` shows `22.9068° S, 43.1729° W` with each number ±0.0001

#### Scenario: Halves of southern and western values round away from zero
@android @ios @web
- GIVEN the app is launched
- WHEN the user searches for `-22.90685, -43.17295`
- THEN `#search-result-1-title` shows `22.9069° S, 43.1730° W`

#### Scenario: Values that round to zero get N and E
@android @ios @web
- GIVEN the app is launched
- WHEN the user searches for `-0.00004, -0.00004`
- THEN `#search-result-1-title` shows `0.0000° N, 0.0000° E`

### Requirement: MAP-10 Coordinate formats – degrees, minutes, seconds
`Degrees, minutes, seconds` MUST write each value rounded half away from zero to whole tenths of an arcsecond, as whole degrees, `°`, minutes as two digits, `′`, seconds as two digits, a dot and one decimal, `″`, a space and the hemisphere letter. Seconds that round to 60.0 carry into the minutes, and minutes that reach 60 into the degrees. A value that rounds to zero gets `N` or `E`.

#### Scenario: The Alps overview in degrees, minutes and seconds
@android @ios @web
- GIVEN the stored settings are:
  | setting     | value                     |
  | Coordinates | Degrees, minutes, seconds |
- AND the app is launched
- THEN `#coordinates-text` shows `46°49′05.5″ N, 8°13′39.0″ E` with each number ±0.4

#### Scenario: Seconds that round to 60.0 carry into the minutes and the degrees
@android @ios @web
- GIVEN the app is launched
- WHEN the user searches for `46°59′59.96″ N, 7°59′59.96″ E`
- THEN `#search-result-1-title` shows `47°00′00.0″ N, 8°00′00.0″ E`

#### Scenario: Degrees, minutes and seconds that round to zero get N and E
@android @ios @web
- GIVEN the app is launched
- WHEN the user searches for `0°00′00.04″ S, 0°00′00.04″ W`
- THEN `#search-result-1-title` shows `0°00′00.0″ N, 0°00′00.0″ E`

#### Scenario: Degrees, minutes and seconds text of Interlaken
@android @ios @web
- GIVEN the case `ref-77`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: MAP-10 Coordinate formats – Swiss grid LV95
`Swiss grid LV95` MUST write easting E and northing N in whole metres, rounded half up, each with `'` as thousands separator, written `E, N`. They MUST be computed with swisstopo's approximate formulas for WGS84 → LV95 (REF-72), with φ, λ the latitude and longitude in decimal degrees.

#### Scenario: Interlaken in LV95 with apostrophes, whatever the device's language
@android @ios @web
- GIVEN the device's language is `German (Switzerland)`
- AND the stored settings are:
  | setting     | value           |
  | Coordinates | Swiss grid LV95 |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#coordinates-text` shows `2'632'<e>, 1'170'<n>` where:
  | placeholder | value | tolerance |
  | e           | 479   | ±8        |
  | n           | 652   | ±11       |

#### Scenario: LV95 text with apostrophes as thousands separators
@android @ios @web
- GIVEN the case `ref-73-text`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: MAP-10 Coordinate formats – LV95 formulas
LV95 MUST be computed as follows: φ′ = (3600 · φ − 169 028.66) / 10 000 and λ′ = (3600 · λ − 26 782.5) / 10 000; E = 2 600 072.37 + 211 455.93 λ′ − 10 938.51 λ′φ′ − 0.36 λ′φ′² − 44.54 λ′³; N = 1 200 147.07 + 308 807.95 φ′ + 3 745.25 λ′² + 76.63 φ′² − 194.56 λ′²φ′ + 119.79 φ′³.

#### Scenario: swisstopo's worked example converts to LV95
@android @ios @web
- GIVEN the case `ref-72`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Interlaken converts to LV95
@android @ios @web
- GIVEN the case `ref-73-lv95`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: MAP-10 Coordinate formats – LV95 area of use
LV95 MUST be shown only within its area of use (DOM-1, REF-76); outside it the coordinates MUST be shown in the `Decimal` format.

#### Scenario: Outside the area of use LV95 falls back to Decimal
@android @ios @web
- GIVEN the stored settings are:
  | setting     | value           |
  | Coordinates | Swiss grid LV95 |
- AND the app is launched showing 47.4211° N, 10.9853° E at map zoom 12
- THEN `#coordinates-text` shows `47.4211° N, 10.9853° E` with each number ±0.0001

#### Scenario: Just south of the area of use LV95 falls back to Decimal
@android @ios @web
- GIVEN the stored settings are:
  | setting     | value           |
  | Coordinates | Swiss grid LV95 |
- AND the app is launched showing 45.8090° N, 8.0000° E at map zoom 17
- THEN `#coordinates-text` shows `45.8090° N, 8.0000° E` with each number ±0.0001

#### Scenario: LV95 exists only inside its area of use, bounds included
@android @ios @web
- GIVEN the case `ref-76`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: MAP-11 Missing map tiles
A map tile that is neither stored on the device (apps only; OFF-1) nor loadable (no network, a server error or a timeout) MUST leave its area blank, in the map background colour (UI-34), and so MUST a tile that is not stored and has failed (NET-9), also while it is requested again (NET-10).

#### Scenario: Map tiles that fail with a server error leave their area blank in Fog
@android @ios @web
- GIVEN every map tile is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 12
- THEN the pixel at 100 pt right of the crosshair is #E1E6EB
- AND the map shows no pixel of the colour #FFFFFF
- WHEN 5 s pass
- THEN the pixel at 100 pt right of the crosshair is #E1E6EB
- AND the map shows no pixel of the colour #FFFFFF

### Requirement: MAP-11 Missing map tiles – no substitute imagery
While a tile loads and has not failed, the map MAY show an enlarged tile of a lower tile zoom in its place; apart from that, the app MUST NOT show substitute imagery that could be mistaken for map data.

#### Scenario: A failed tile is blank although a tile of a lower zoom is loaded
@android @ios @web
- GIVEN every map tile of zoom 13 is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 11
- THEN the pixel at 100 pt right of the crosshair is #FFFFFF
- WHEN the user pinches the map to zoom in by 1 level
- THEN the pixel at 100 pt right of the crosshair is #E1E6EB
- AND the map shows no pixel of the colour #FFFFFF
- WHEN 5 s pass
- THEN the pixel at 100 pt right of the crosshair is #E1E6EB
- AND the map shows no pixel of the colour #FFFFFF

### Requirement: MAP-11 Missing map tiles – stored tiles (apps only)
Stored tiles MUST be shown without network (apps only).

#### Scenario: A stored map tile is shown offline and a tile not stored is blank
@android @ios
- GIVEN the device has stored the map tile `12/2137/1445`, received 1 day ago
- AND the device is offline
- AND the app is launched showing Interlaken at map zoom 11
- THEN the pixel at 50 pt left of the crosshair is #FFFFFF
- AND the pixel at 150 pt right of the crosshair is #E1E6EB

### Requirement: MAP-11 Missing map tiles – the screen keeps working
The crosshair, the coordinates, the buttons and the panel MUST keep working, and every computation that needs no network goes on.

#### Scenario: Offline without map tiles the crosshair, coordinates, buttons and panel keep working
@android @ios @web
- GIVEN the device is offline
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- THEN the pixel at 100 pt right of the crosshair is #E1E6EB
- AND `#crosshair` is shown
- AND `#coordinates-text` shows `46.6863° N, 7.8632° E` with each number ±0.0001
- AND `#details-azimuth` shows `Azimuth 173° S` with each number ±1
- WHEN the user drags the map 100 pt left
- THEN `#coordinates-text` shows `46.6863° N, 7.8804° E` with each number ±0.0002
- WHEN the user selects the time 15:00
- THEN `#selected-time` shows `15:00`
- WHEN the user taps `#settings-button`
- THEN `#settings-page` is shown

### Requirement: MAP-11 Missing map tiles – website
Web: the website MUST handle missing map tiles as WEB-3 specifies.

#### Scenario: Web: offline, a map tile that the browser has not cached is blank
@web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the device goes offline
- AND the user pans the map to Lauterbrunnen
- THEN the pixel at 100 pt right of the crosshair is #E1E6EB

### Requirement: MAP-12 Offline notice
While the device is offline (DOM-29), the map screen MUST show the non-blocking notice `You are offline. Map tiles may be missing.`, placed and styled as UI-44 specifies. When the connection returns, the notice MUST disappear within 5 s, and within the same 5 s, without any user action, the tiles of the visible area that could not be loaded MUST be requested again, unless a request limit or a server's pause holds them back (NET-5, WEB-22, NET-11).

#### Scenario: The offline notice is shown while the device is offline and does not block the map
@android @ios @web
- GIVEN the device is offline
- AND the first-run hint has been dismissed
- AND the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- THEN `#offline-notice` shows `You are offline. Map tiles may be missing.`
- AND `#offline-notice` lies below `#overlay-toggle`
- WHEN the user drags the map 100 pt left
- THEN the map centre is 46.6863° N, 7.88037° E (±0.0002°)
- AND `#offline-notice` is shown

#### Scenario: The offline notice appears when the device goes offline
@android @ios @web
- GIVEN the app is launched
- THEN `#offline-notice` is not shown
- WHEN the device goes offline
- THEN `#offline-notice` shows `You are offline. Map tiles may be missing.`

#### Scenario: When the network returns the notice goes and the missing tiles load within 5 s
@android @ios @web
- GIVEN the device is offline
- AND the app is launched showing Interlaken at map zoom 12
- WHEN 30 s pass
- AND the device goes online
- AND 5 s pass
- THEN `#offline-notice` is not shown
- AND at least 1 map tile request has been sent between 31 s and 36 s
- AND the pixel at 100 pt right of the crosshair is #FFFFFF

### Requirement: MAP-12 Offline notice – slowed notice of the website
Web: in the same place and style the website MUST show the notice `Loading slowed to spare the free map servers.` while its own request limits have held a needed request back for 2 s or longer (WEB-22). The two notices MUST never be shown together: the offline notice wins.

#### Scenario: Web: the slowed notice is shown while the limits hold map tiles back, and the offline notice wins
@web
- GIVEN the window is 2560 × 1600 pt
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user pinches the map to zoom out by 1 level
- AND the user pinches the map to zoom out by 1 level
- AND the clock reaches 6 s
- THEN `#slowed-notice` shows `Loading slowed to spare the free map servers.`
- AND `#slowed-notice` lies below `#coordinates-label`
- AND `#offline-notice` is not shown
- WHEN the device goes offline
- THEN `#offline-notice` shows `You are offline. Map tiles may be missing.`
- AND `#slowed-notice` is not shown

### Requirement: MAP-14 First-run hint
From the first launch after installing until it is dismissed, the map screen MUST show the first-run hint at every launch, as the top card in place of the attribution card (ABOUT-1), laid out as UI-20 specifies. It holds the text `Drag the map or tap a point to place the crosshair. Drag the timeline to change the time.`, the two attribution lines of ABOUT-1 with their links, and the button `Got it`.

#### Scenario: The hint holds its text, the attribution lines and Got it in place of the attribution card
@android @ios @web
- GIVEN the app is launched
- THEN `#first-run-hint` shows `Drag the map or tap a point to place the crosshair. Drag the timeline to change the time. Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap <licence> Elevation: © Mapterhorn and its sources Got it` where:
  | placeholder | value    |
  | licence     | any text |
- AND `#first-run-hint-got-it` shows `Got it`
- AND `#attribution` is not shown
- AND `#attribution-button` is not shown

#### Scenario: The hint's attribution lines carry their links
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `OpenStreetMap` in `#first-run-hint`
- THEN the address `https://www.openstreetmap.org/copyright` is opened outside the app
- WHEN the user taps `OpenTopoMap` in `#first-run-hint`
- THEN the address `https://opentopomap.org` is opened outside the app
- WHEN the user taps `CC-BY-SA` in `#first-run-hint`
- THEN the address `https://creativecommons.org/licenses/by-sa/3.0/` is opened outside the app
- WHEN the user taps `Mapterhorn` in `#first-run-hint`
- THEN the address `https://mapterhorn.com/attribution/` is opened outside the app

#### Scenario: The hint is shown at every launch until it is dismissed
@android @ios @web
- GIVEN the app is launched
- THEN `#first-run-hint` is shown
- WHEN the app is closed
- AND the app is launched
- THEN `#first-run-hint` is shown
- AND `#attribution` is not shown

#### Scenario: After the app's data is cleared the hint is shown again
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN `#first-run-hint` is not shown
- WHEN the app is closed
- AND the user clears the app's data
- AND the app is launched
- THEN `#first-run-hint` is shown

### Requirement: MAP-14 First-run hint – not modal
It is not modal: the map, the toggle and the panel MUST stay usable while it is shown, and map gestures do not hide it. While `Sun & shade` is selected, the hint MUST be hidden and the attribution follows ABOUT-1; the hint MUST be shown again when `Off` is selected, until `Got it` is tapped.

#### Scenario: The map and the panel stay usable and map gestures do not hide the hint
@android @ios @web
- GIVEN the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- WHEN the user drags the map 100 pt left
- THEN the map centre is 46.6863° N, 7.88037° E (±0.0002°)
- AND `#first-run-hint` is shown
- WHEN the user taps `#details-toggle`
- THEN `#details` is shown
- AND `#first-run-hint` is shown

#### Scenario: After a pan, Sun & shade hides the hint for the attribution button and Off shows it again
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 10
- THEN `#first-run-hint` is shown
- WHEN the user drags the map 100 pt left
- AND the user taps `#overlay-option-sun-shade`
- THEN `#overlay-option-sun-shade` is selected
- AND `#first-run-hint` is not shown
- AND `#attribution-button` is shown
- AND `#attribution` is not shown
- WHEN the user taps `#overlay-option-off`
- THEN `#first-run-hint` is shown
- AND `#attribution-button` is not shown

### Requirement: MAP-14 First-run hint – dismissed for good
`Got it` MUST dismiss it for good: it MUST NOT be shown again, also after restarts and updates (STORE-1).

#### Scenario: Got it dismisses the hint for good
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#first-run-hint-got-it`
- THEN `#first-run-hint` is not shown
- AND `#attribution-button` is shown
- WHEN the user taps `#overlay-option-sun-shade`
- AND the user taps `#overlay-option-off`
- THEN `#first-run-hint` is not shown
- WHEN the app is closed
- AND the app is launched
- THEN `#first-run-hint` is not shown
- AND `#attribution` is shown

#### Scenario: A dismissed hint stays dismissed after the process ends
@android @ios
- GIVEN the app is launched
- WHEN the user taps `#first-run-hint-got-it`
- AND the app's process ends
- AND the app is launched
- THEN `#first-run-hint` is not shown
