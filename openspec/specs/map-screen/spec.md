# map-screen Specification

## Purpose

The map screen of Sunshine: the map and its gestures, the crosshair and the selected location, the camera moving and at rest, the start view, the floating elements and their layout, the first-run hint and the attribution card. It implements the rules VIEW-6 to VIEW-13 of section 3.2 of `spec/SPEC.md`.

## Requirements

### Requirement: VIEW-6 Map
The map MUST be OpenTopoMap (SRC-1), full screen, edge to edge, always north up and flat; rotation and tilt gestures MUST do nothing.

#### Scenario: The map draws tiles that it requests from OpenTopoMap
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN at least 1 map tile request has been sent
- AND every request to `tile.opentopomap.org` has an address of the form `https://tile.opentopomap.org/<z>/<x>/<y>.png`
- AND the map shows no pixel of the colour #E1E6EB
- AND the map is north-up and flat

#### Scenario: The map fills the whole window, under the system bars too
@android @web
- GIVEN the app is launched
- THEN `#map` is 400 × 850 pt

#### Scenario: The map fills the whole screen of an iPhone
@ios
- GIVEN the window is 402 × 874 pt
- AND the app is launched
- THEN `#map` is 402 × 874 pt

#### Scenario: The map of the website fills the window under its insets
@web
- GIVEN the window is 400 × 850 pt with the insets T 47 pt and B 34 pt
- AND the app is launched
- THEN `#map` is 400 × 850 pt

#### Scenario: A two-finger rotation does nothing
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user tries to rotate the map with two fingers
- THEN the map is north-up and flat
- AND the map centre is Interlaken
- AND the map zoom is 12

#### Scenario: A two-finger tilt does nothing
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user tries to tilt the map with two fingers
- THEN the map is north-up and flat
- AND the map centre is Interlaken
- AND the map zoom is 12

#### Scenario: The mouse gestures for rotating and tilting leave the map north up and flat
@web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user tries to rotate the map with the mouse
- AND the user tries to tilt the map with the mouse
- THEN the map is north-up and flat

### Requirement: VIEW-6 Map – gestures
Drag MUST pan and pinch MUST zoom, between map zoom 5 and 17. A double tap MUST zoom in by one level about the tapped point. A single tap MUST centre the map on the tapped point without changing the zoom.

#### Scenario: A drag to the left pans the map by the dragged distance
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user drags the map 100 pt left
- THEN the map centre is 46.6863° N, 7.880366° E (±0.0002°)
- AND the map zoom is 12

#### Scenario: A drag upwards pans the map by the dragged distance
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user drags the map 100 pt up
- THEN the map centre is 46.674523° N, 7.8632° E (±0.0002°)
- AND the map zoom is 12

#### Scenario: A pinch zooms the map in and out
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user pinches the map to zoom in by 1 level
- THEN the map zoom is 13
- AND the map centre is Interlaken (±0.0002°)
- WHEN the user pinches the map to zoom out by 2 levels
- THEN the map zoom is 11
- AND the map centre is Interlaken (±0.0002°)

#### Scenario: A pinch does not zoom in beyond map zoom 17
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 16
- WHEN the user pinches the map to zoom in by 2 levels
- THEN the map zoom is 17

#### Scenario: A pinch does not zoom out below map zoom 5
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 6
- WHEN the user pinches the map to zoom out by 2 levels
- THEN the map zoom is 5

#### Scenario: A double tap zooms in by one level about the tapped point
@android @ios @web
- GIVEN the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- WHEN the user double-taps the map at 100 pt right of the crosshair
- THEN the map zoom is 13 (±0.01)
- AND the map centre is 46.6863° N, 7.871783° E (±0.0002°)

#### Scenario: A double tap off both axes keeps the tapped point in place
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user double-taps the map at (80, -40) pt from the crosshair
- THEN the map zoom is 13
- AND the map centre is 46.688655° N, 7.870067° E (±0.0002°)

#### Scenario: A double tap at map zoom 17 does not zoom further
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 17
- WHEN the user double-taps the map at the crosshair
- THEN the map zoom is 17

#### Scenario: A single tap centres the map on the tapped point
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps the map at 100 pt right of the crosshair
- THEN the map centre is 46.6863° N, 7.880366° E (±0.0002°)
- AND the map zoom is 12

#### Scenario: A single tap off both axes centres the map on the tapped point
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps the map at (80, -40) pt from the crosshair
- THEN the map centre is 46.691010° N, 7.876933° E (±0.0002°)
- AND the map zoom is 12

### Requirement: VIEW-6 Map – tiles
While a map tile loads, an enlarged tile of a lower zoom MAY stand in. A map tile that is not available MUST stay blank in the colour Fog.

#### Scenario: Map tiles whose requests fail stay blank in Fog
@android @ios @web
- GIVEN every map tile fails with a network error
- AND the sun at the crosshair is at the azimuth 180° and the geometric elevation 20°
- AND the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- THEN the pixel at 60 pt left of the crosshair is #E1E6EB
- AND the pixel at 60 pt right of the crosshair is #E1E6EB

#### Scenario: Map tiles that are not published stay blank in Fog
@android @ios @web
- GIVEN every map tile is answered with HTTP 404
- AND the sun at the crosshair is at the azimuth 180° and the geometric elevation 20°
- AND the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- THEN the pixel at 60 pt left of the crosshair is #E1E6EB
- AND the pixel at 60 pt right of the crosshair is #E1E6EB

#### Scenario: A map tile whose request fails stays blank in Fog, also where a tile of a lower zoom is loaded
@android @ios @web
- GIVEN every map tile of zoom 14 fails with a network error
- AND the sun at the crosshair is at the azimuth 180° and the geometric elevation 20°
- AND the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- THEN the map shows no pixel of the colour #E1E6EB
- WHEN the user pinches the map to zoom in by 1 level
- THEN the map zoom is 13
- AND the pixel at 60 pt left of the crosshair is #E1E6EB
- AND the pixel at 60 pt right of the crosshair is #E1E6EB

### Requirement: VIEW-6 Map – without network
Everything that needs no network MUST keep working without it.

#### Scenario: Offline, the map's gestures, the time, the sun's times and the pages keep working
@android @ios @web
- GIVEN the device is offline
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-sunrise` shows `Sunrise <t>` where:
  | placeholder | value    |
  | t           | any time |
- WHEN the user drags the map 100 pt left
- THEN the map centre is 46.6863° N, 7.880366° E (±0.0002°)
- WHEN the user pinches the map to zoom in by 1 level
- THEN the map zoom is 13
- WHEN the user selects the time 09:30
- THEN `#selected-time` shows `09:30`
- WHEN the user taps `#settings-button`
- THEN `#settings-page` is shown

### Requirement: VIEW-7 Crosshair and selected location
A crosshair MUST mark the centre of the whole map view, system bars included. Its position MUST be the selected location. It MUST change only when the camera moves: by a gesture, a tap, centring on the user's position, the start view or a chosen search result.

#### Scenario: The crosshair marks the centre of the whole map view
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN `#crosshair` is shown
- WHEN the user taps the map at the centre of `#map`
- THEN the map centre is Interlaken (±0.0002°)
- WHEN the user taps the map at the centre of `#crosshair`
- THEN the map centre is Interlaken (±0.0002°)
- AND the map zoom is 12

#### Scenario: The insets of the website's window do not move the crosshair from the window's centre
@web
- GIVEN the window is 400 × 850 pt with the insets T 100 pt and B 40 pt
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#map` is 400 × 850 pt
- WHEN the user taps the map at the centre of `#map`
- THEN the map centre is Interlaken (±0.0002°)
- WHEN the user taps the map at the centre of `#crosshair`
- THEN the map centre is Interlaken (±0.0002°)

#### Scenario: The coordinates and the altitude are those of the crosshair's position
@android @ios @web
- GIVEN the terrain around Interlaken is:
  | part   | from | to     | azimuths | height |
  | ground |      |        |          | 500 m  |
  | band   | 1 km | 200 km |          | 1500 m |
- AND the stored settings are:
  | setting        | value     |
  | Details        | expanded  |
  | First-run hint | dismissed |
- AND the app is launched showing Interlaken at map zoom 10
- THEN `#coordinates-text` shows `46.6863° N, 7.8632° E`
- AND `#details-altitude` shows `Altitude 500 m`
- WHEN the user taps the map at 50 pt above the crosshair
- THEN `#details-altitude` shows `Altitude 1500 m`

#### Scenario: A drag changes the selected location
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 16
- WHEN the user drags the map 103 pt left
- THEN `#coordinates-text` shows `46.6863° N, 7.8643° E`

#### Scenario: A tap changes the selected location
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 16
- WHEN the user taps the map at 103 pt right of the crosshair
- THEN `#coordinates-text` shows `46.6863° N, 7.8643° E`

#### Scenario: Centring on the user's position changes the selected location, a reported position alone does not
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the device reports the position Lauterbrunnen
- THEN `#coordinates-text` shows `46.6863° N, 7.8632° E`
- AND the map centre is Interlaken
- WHEN the user taps `#location-button`
- THEN `#coordinates-text` shows `46.5935° N, 7.9091° E`
- AND the map centre is Lauterbrunnen

#### Scenario: The start view sets the selected location
@android @ios @web
- GIVEN the stored settings are:
  | setting   | value                                |
  | Start at  | Alps overview                        |
  | Last view | 46.6863° N, 7.8632° E at map zoom 12 |
- AND the app is launched
- THEN `#coordinates-text` shows `46.8182° N, 8.2275° E`
- AND the map centre is the Alps overview

#### Scenario: A chosen search result changes the selected location
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 14
- WHEN the user searches for `46.5935, 7.9091`
- AND the user taps `#search-result-1`
- THEN `#coordinates-text` shows `46.5935° N, 7.9091° E`
- AND the map centre is Lauterbrunnen

#### Scenario: The selected location stays when the date, the time, the overlay or the details change
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 10
- WHEN the user selects the date 2025-06-21
- AND the user selects the time 09:30
- AND the user taps `#overlay-option-sun-shade`
- AND the user drags the time tape 50 pt left
- AND the user taps `#details-toggle`
- THEN `#coordinates-text` shows `46.6863° N, 7.8632° E`
- AND the map centre is Interlaken
- AND the map zoom is 10

### Requirement: VIEW-8 Moving and at rest
The camera MUST be at rest when nothing moves it any more, at the latest 300 ms after its last move. The horizon, the sun periods, the time strip and the overlay MUST start only at rest; no elevation tile is requested for them while the camera moves.

#### Scenario: The horizon of the new location is computed once a drag has come to rest
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 11
- AND 10 s pass
- WHEN the user drags the map 150 pt left
- THEN at least 1 horizon computation has started between 11 s and 12 s
- AND at least 1 elevation tile request of zoom 14 has been sent between 11 s and 12 s
- AND `#sunshine-headline` shows `Sunshine <from>–<to>` where:
  | placeholder | value    |
  | from        | any time |
  | to          | any time |

#### Scenario: The overlay of the new area is computed once a drag has come to rest
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
  | Sun & shade cell | 8 pt   |
  | Sun & shade step | 30 min |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- AND 10 s pass
- WHEN the user drags the map 100 pt left
- THEN at least 1 Sun & shade computation has started between 11 s and 12 s

#### Scenario: No horizon starts and no elevation tile is requested for it while the finger moves the map
@android @web
- GIVEN the app is launched showing Interlaken at map zoom 11
- AND 10 s pass
- WHEN the user starts dragging the map at the crosshair
- AND the user moves the finger 160 pt left
- THEN no horizon computation has started between 2 s and 11 s
- AND no elevation tile requests of zoom 14 have been sent between 2 s and 11 s
- AND no elevation tile requests of zoom 10 to 11 have been sent between 2 s and 11 s
- AND `#sunshine-headline` shows `Sunshine …`
- WHEN the user lifts the finger
- THEN at least 1 horizon computation has started between 11 s and 12 s
- AND at least 1 elevation tile request of zoom 14 has been sent between 11 s and 12 s

#### Scenario: The camera is at rest 300 ms after its last move, also while the finger stays down
@android @web
- GIVEN the app is launched showing Interlaken at map zoom 11
- AND 10 s pass
- WHEN the user starts dragging the map at the crosshair
- AND the user moves the finger 160 pt left
- THEN no horizon computation has started between 2 s and 11 s
- WHEN 300 ms pass
- THEN at least 1 horizon computation has started between 11 s and 11.3 s
- AND `#sunshine-headline` shows `Sunshine <from>–<to>` where:
  | placeholder | value    |
  | from        | any time |
  | to          | any time |

#### Scenario: The time strip does not start for the new location while the finger moves the map
@android @web
- GIVEN the horizon at Interlaken is complete at 85° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN the strip step at 12:00 is shade
- WHEN the user starts dragging the map at the crosshair
- AND the user moves the finger 100 pt left
- THEN no strip step is sun
- WHEN the user lifts the finger
- THEN the strip step at 12:00 is sun

#### Scenario: The overlay does not start while the finger moves the map
@android @web
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
  | Sun & shade cell | 8 pt   |
  | Sun & shade step | 30 min |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- AND 10 s pass
- WHEN the user starts dragging the map at the crosshair
- AND the user moves the finger 100 pt left
- THEN no Sun & shade computation has started between 2 s and 11 s
- WHEN the user lifts the finger
- THEN at least 1 Sun & shade computation has started between 11 s and 12 s

### Requirement: VIEW-8 Moving and at rest – following while the camera moves
While the camera moves, the coordinates, the sun's position, the sun line and the altitude MUST follow every frame.

#### Scenario: The coordinates follow the finger during a drag
@android @web
- GIVEN the app is launched showing Interlaken at map zoom 16
- WHEN the user starts dragging the map at the crosshair
- AND the user moves the finger 113 pt left
- THEN `#coordinates-text` shows `46.6863° N, 7.8643° E`
- AND the map centre is 46.6863° N, 7.864305° E (±0.00002°)

#### Scenario: The altitude follows the finger during a drag
@android @web
- GIVEN the terrain around Interlaken is:
  | part   | from | to     | azimuths | height |
  | ground |      |        |          | 500 m  |
  | band   | 1 km | 200 km |          | 1500 m |
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 10
- THEN `#details-altitude` shows `Altitude 500 m`
- WHEN the user starts dragging the map at the crosshair
- AND the user moves the finger 300 pt down
- THEN `#details-altitude` shows `Altitude 1500 m`

#### Scenario: Manual check: the coordinates and the altitude follow the finger during a drag on iOS
@ios
- GIVEN an iPhone with the app showing the map in the Alps at map zoom 12, online, with the details expanded
- WHEN the user drags the map slowly across a valley and a ridge without lifting the finger
- THEN the coordinates in the search pill and the altitude in the details change with every frame of the drag, not only after the finger is lifted

### Requirement: VIEW-9 Start view
The setting `Start at` MUST choose the view at launch. `Last view` (default): the centre and zoom of the last view, stored at the latest when the app goes to the background or opens a page, and kept across restarts and updates; the Alps overview if there is none or it is invalid. `Alps overview`: 46.8182° N, 8.2275° E at map zoom 10.

#### Scenario: Without a last view the first launch shows the Alps overview, and Start at is Last view
@android @ios @web
- GIVEN the app is launched
- THEN the map centre is the Alps overview
- AND the map zoom is 10
- WHEN the user taps `#settings-button`
- THEN `#setting-start-at` shows `Start at Last view`

#### Scenario: The view that the app had when it went to the background is the next launch's view
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- AND the user pinches the map to zoom in by 1 level
- AND the user pans the map to Lauterbrunnen
- WHEN the app goes to the background
- AND the app is closed
- AND the app is launched
- THEN the map centre is Lauterbrunnen
- AND the map zoom is 13
- AND the map has drawn no frame with another camera since the launch

#### Scenario: The last view is stored by the time the app is in the background, before a force stop
@android
- GIVEN the app is launched showing Interlaken at map zoom 12
- AND the user pans the map to Lauterbrunnen
- WHEN the app goes to the background
- AND the user force-stops the app
- AND the app is launched
- THEN the map centre is Lauterbrunnen
- AND the map zoom is 12

#### Scenario: The last view is stored when a page opens, before the process ends
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- AND the user pans the map to Lauterbrunnen
- AND the user taps `#settings-button`
- WHEN the app's process ends
- AND the app is launched
- THEN the map centre is Lauterbrunnen
- AND the map zoom is 12

#### Scenario: The view that the website had when a page opened is the next page load's view
@web
- GIVEN the app is launched showing Interlaken at map zoom 12
- AND the user pans the map to Lauterbrunnen
- AND the user taps `#settings-button`
- WHEN the user reloads the page
- THEN the map centre is Lauterbrunnen
- AND the map zoom is 12

#### Scenario: The last view is kept across an update of the app
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- AND the user pans the map to Lauterbrunnen
- WHEN the app goes to the background
- AND the app is closed
- AND the app is updated to a newer version
- AND the app is launched
- THEN the map centre is Lauterbrunnen
- AND the map zoom is 12

#### Scenario: A last view that cannot be read gives the Alps overview
@android @ios @web
- GIVEN the stored settings are:
  | setting   | value      |
  | Last view | unreadable |
- AND the app is launched
- THEN the map centre is the Alps overview
- AND the map zoom is 10

#### Scenario: A last view with a map zoom that the map does not have gives the Alps overview
@android @ios @web
- GIVEN the stored settings are:
  | setting   | value                                |
  | Last view | 46.6863° N, 7.8632° E at map zoom 25 |
- AND the app is launched
- THEN the map centre is the Alps overview
- AND the map zoom is 10

#### Scenario: Alps overview, chosen in Settings, is the view of the next launch
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- AND the user taps `#settings-button`
- AND the user chooses `Alps overview` for `Start at`
- AND the user taps `#settings-back`
- THEN the map centre is Interlaken
- AND the map zoom is 12
- WHEN the app is closed
- AND the app is launched
- THEN the map centre is the Alps overview
- AND the map zoom is 10
- AND `#coordinates-text` shows `46.8182° N, 8.2275° E`
- AND the map has drawn no frame with another camera since the launch

### Requirement: VIEW-9 Start view – My location
`My location` MUST show the last view, then make one move, keeping the zoom, to the first fresh position after launch, unless the user has moved the map before. Without permission, with location off or without a fix, the map MUST stay where it is, silently.

#### Scenario: My location shows the last view, then moves once to the first position after the launch
@android @ios @web
- GIVEN the app's location access is precise
- AND the stored settings are:
  | setting   | value                                |
  | Start at  | My location                          |
  | Last view | 46.6863° N, 7.8632° E at map zoom 14 |
- AND the app is launched
- THEN the map centre is Interlaken
- AND the map zoom is 14
- WHEN the device reports the position Lauterbrunnen
- THEN the map centre is Lauterbrunnen
- AND the map zoom is 14
- WHEN 2 s pass
- AND the device reports the position Grindelwald
- THEN the map centre is Lauterbrunnen
- AND the map zoom is 14

#### Scenario: A position from before the launch does not move the map
@android @ios @web
- GIVEN the app's location access is precise
- AND the device's last known position is Grindelwald, received 1 h ago
- AND the stored settings are:
  | setting   | value                                |
  | Start at  | My location                          |
  | Last view | 46.6863° N, 7.8632° E at map zoom 14 |
- AND the app is launched
- THEN the map centre is Interlaken
- WHEN the device reports the position Lauterbrunnen
- THEN the map centre is Lauterbrunnen
- AND the map zoom is 14

#### Scenario: My location does not move the map after the user has moved it
@android @ios @web
- GIVEN the app's location access is precise
- AND the stored settings are:
  | setting   | value                                |
  | Start at  | My location                          |
  | Last view | 46.6863° N, 7.8632° E at map zoom 14 |
- AND the app is launched
- WHEN the user pans the map to Mürren
- AND the device reports the position Lauterbrunnen
- THEN the map centre is Mürren
- AND the map zoom is 14

#### Scenario: Without location access the map stays at the last view, silently
@android @ios @web
- GIVEN the app's location access is refused for good
- AND the stored settings are:
  | setting   | value                                |
  | Start at  | My location                          |
  | Last view | 46.6863° N, 7.8632° E at map zoom 14 |
- AND the app is launched
- WHEN 10 s pass
- THEN the map centre is Interlaken
- AND the map zoom is 14
- AND `#location-notice` is not shown
- AND no dialog is shown

#### Scenario: With location access not decided the launch asks nothing and the map stays
@android @ios @web
- GIVEN the stored settings are:
  | setting   | value                                |
  | Start at  | My location                          |
  | Last view | 46.6863° N, 7.8632° E at map zoom 14 |
- AND the app is launched
- WHEN 10 s pass
- THEN the location permission dialog is not shown
- AND the map centre is Interlaken
- AND the map zoom is 14
- AND `#location-notice` is not shown

#### Scenario: With location switched off the map stays at the last view, silently
@android @ios @web
- GIVEN the app's location access is precise
- AND location is switched off on the device
- AND the stored settings are:
  | setting   | value                                |
  | Start at  | My location                          |
  | Last view | 46.6863° N, 7.8632° E at map zoom 14 |
- AND the app is launched
- WHEN 10 s pass
- THEN the map centre is Interlaken
- AND the map zoom is 14
- AND `#location-notice` is not shown
- AND no dialog is shown

#### Scenario: Without a fix the map stays at the last view, silently
@android @ios @web
- GIVEN the app's location access is precise
- AND the stored settings are:
  | setting   | value                                |
  | Start at  | My location                          |
  | Last view | 46.6863° N, 7.8632° E at map zoom 14 |
- AND the app is launched
- WHEN 60 s pass
- THEN the map centre is Interlaken
- AND the map zoom is 14
- AND `#location-notice` is not shown
- AND no dialog is shown

### Requirement: VIEW-10 Floating elements
Controls MUST float over the map, inside the safe area: the search pill, which shows the crosshair's coordinates in the `Coordinates` format, updated every frame and never cut off, with the Settings button beside it; the information panel (3.4); the location button (3.6) and the attribution button, always.

#### Scenario: The search pill, the Settings button, the panel and the two buttons float inside the safe area
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- WHEN 6 s pass
- THEN `#coordinates-label` is fully visible
- AND `#coordinates-text` shows `46.6863° N, 7.8632° E`
- AND `#settings-button` is fully visible
- AND `#sun-panel` is shown
- AND `#location-button` is fully visible
- AND `#attribution-button` is fully visible
- AND every floating element lies inside the safe area, at least 0 pt from its edges

#### Scenario: The floating elements stay inside the safe area in landscape
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the device is rotated to landscape
- THEN `#coordinates-label` is fully visible
- AND `#settings-button` is fully visible
- AND `#location-button` is fully visible
- AND every floating element lies inside the safe area, at least 0 pt from its edges

#### Scenario: The floating elements stay inside the insets of the website's window
@web
- GIVEN the window is 400 × 850 pt with the insets T 47 pt and B 34 pt and L 20 pt and R 20 pt
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#coordinates-label` is fully visible
- AND `#settings-button` is fully visible
- AND `#location-button` is fully visible
- AND every floating element lies inside the safe area, at least 0 pt from its edges

#### Scenario: The search pill shows the coordinates as Swiss grid LV95 when that format is chosen
@android @ios @web
- GIVEN the stored settings are:
  | setting     | value           |
  | Coordinates | Swiss grid LV95 |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#coordinates-text` shows `2'632'479, 1'170'652`

#### Scenario: The search pill shows the coordinates in degrees, minutes and seconds when that format is chosen
@android @ios @web
- GIVEN the stored settings are:
  | setting     | value                     |
  | Coordinates | Degrees, minutes, seconds |
- AND the app is launched
- THEN `#coordinates-text` shows `46°49′05.5″ N, 8°13′39.0″ E`

#### Scenario: The coordinates are shown whole on a small phone
@android @ios @web
- GIVEN the stored settings are:
  | setting     | value                     |
  | Coordinates | Degrees, minutes, seconds |
- AND the window is 375 × 667 pt
- AND the app is launched
- THEN `#coordinates-text` shows `46°49′05.5″ N, 8°13′39.0″ E`
- AND `#coordinates-text` is fully visible
- AND `#settings-button` is fully visible

#### Scenario: The search pill's coordinates change with every move of the finger
@android @web
- GIVEN the app is launched showing Interlaken at map zoom 16
- WHEN the user starts dragging the map at the crosshair
- AND the user moves the finger 113 pt left
- THEN `#coordinates-text` shows `46.6863° N, 7.8643° E`
- WHEN the user moves the finger 103 pt right
- THEN `#coordinates-text` shows `46.6863° N, 7.8632° E`

### Requirement: VIEW-10 Floating elements – overlay toggle and status card
The overlay toggle `Off | Sun & shade` MUST float over the map, inside the safe area, and below it, while `Sun & shade` is selected and the overlay has a notice, a status card with that notice.

#### Scenario: The status card with its notice stands below the overlay toggle while Sun & shade is selected
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 10
- THEN `#overlay-toggle` is fully visible
- AND `#overlay-option-off` shows `Off`
- AND `#overlay-option-sun-shade` shows `Sun & shade`
- AND `#overlay-status-card` is not shown
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#overlay-status-card` is shown
- AND `#overlay-status-card` lies below `#overlay-toggle`
- AND `#overlay-notice` shows `Zoom in to see sun and shade`
- AND every floating element lies inside the safe area, at least 0 pt from its edges
- WHEN the user taps `#overlay-option-off`
- THEN `#overlay-status-card` is not shown

### Requirement: VIEW-10 Floating elements – notices, top card and debug box
These MUST also float over the map, inside the safe area: the offline notice (STATE-2); a top card: the first-run hint (VIEW-12), or else the attribution card (VIEW-13); the debug box, while a debug switch is on (CFG-4).

#### Scenario: The offline notice floats inside the safe area while the device is offline
@android @ios @web
- GIVEN the device is offline
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#offline-notice` is fully visible
- AND every floating element lies inside the safe area, at least 0 pt from its edges

#### Scenario: The top card is the first-run hint, or else the attribution card
@android @ios @web
- GIVEN the app is launched
- THEN `#first-run-hint` is shown
- AND `#attribution` is not shown
- AND every floating element lies inside the safe area, at least 0 pt from its edges
- WHEN the user taps `#first-run-hint-got-it`
- AND the app is closed
- AND the app is launched
- THEN `#attribution` is shown
- AND `#first-run-hint` is not shown
- AND every floating element lies inside the safe area, at least 0 pt from its edges

#### Scenario: The debug box shows only while a debug switch is on
@android @ios @web
- GIVEN the app is launched
- THEN `#debug-box` is not shown
- WHEN the user taps `#settings-button`
- AND the user turns `#debug-switch-timings` on
- AND the user taps `#settings-back`
- THEN `#debug-box` is shown
- AND every floating element lies inside the safe area, at least 0 pt from its edges
- WHEN the user taps `#settings-button`
- AND the user turns `#debug-switch-timings` off
- AND the user taps `#settings-back`
- THEN `#debug-box` is not shown

### Requirement: VIEW-10 Floating elements – slowed notice of the website
Web: the slowed notice MUST also float over the map, inside the safe area.

#### Scenario: The slowed notice floats inside the safe area while the website holds map tiles back
@web
- GIVEN the window is 4000 × 3000 pt
- AND the app is launched showing Interlaken at map zoom 12
- WHEN 2 s pass
- THEN `#slowed-notice` is fully visible
- AND every floating element lies inside the safe area, at least 0 pt from its edges

### Requirement: VIEW-10 Floating elements – nothing else on the map
There MUST be no zoom buttons, compass, scale bar or provider logo. Short notices, such as those of the location button, MUST appear above the panel and never block the map.

#### Scenario: The map screen holds no control besides its floating elements
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN the screen holds no control other than `#map`, `#coordinates-label`, `#settings-button`, `#overlay-toggle`, `#first-run-hint`, `#attribution`, `#sun-panel`, `#location-button` and `#attribution-button`

#### Scenario: Nothing but the floating elements, the crosshair and the sun line is drawn over the map
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
  | Sun & shade cell | 8 pt   |
  | Sun & shade step | 30 min |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows sun in the whole visible area

#### Scenario: A location notice appears above the panel and does not block the map
@android @ios @web
- GIVEN the app's location access is refused for good
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN `#location-notice` is shown
- AND `#location-notice` lies above `#sun-panel`
- AND no dialog is shown
- WHEN the user drags the map 100 pt left
- THEN the map centre is 46.6863° N, 7.880366° E (±0.0002°)

### Requirement: VIEW-11 Layout
On narrow portrait windows the controls MUST stand in a column at the top, and the information panel MUST be docked to the bottom edge. On other windows they MUST stand in two columns, one on each side of the crosshair. The crosshair and a margin around it MUST be kept clear.

#### Scenario: A phone in portrait shows the controls in a column at the top and the panel docked to the bottom
@android @ios @web
- GIVEN the app is launched
- THEN the compact layout is shown
- AND `#first-run-hint` lies above `#crosshair`
- AND `#sun-panel` lies below `#crosshair`
- AND no floating element lies within 0 pt of the crosshair's box
- AND the floating elements are at least 0 pt apart and do not overlap

#### Scenario: A phone in landscape shows two columns, one on each side of the crosshair
@android @ios @web
- GIVEN the app is launched
- WHEN the device is rotated to landscape
- THEN the wide layout is shown
- AND no floating element lies within 0 pt of the crosshair's box
- AND the floating elements are at least 0 pt apart and do not overlap

#### Scenario: A wide portrait window shows two columns, one on each side of the crosshair
@android @ios @web
- GIVEN the window is 820 × 1180 pt
- AND the app is launched
- THEN the wide layout is shown
- AND no floating element lies within 0 pt of the crosshair's box
- AND the floating elements are at least 0 pt apart and do not overlap

#### Scenario: The crosshair stays clear with the status card, the offline notice and the debug box shown
@android @ios @web
- GIVEN the device is offline
- AND the stored settings are:
  | setting         | value     |
  | First-run hint  | dismissed |
  | Timings         | on        |
  | Tiles           | on        |
  | Day state       | on        |
  | Agreement check | on        |
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the compact layout is shown
- AND no floating element lies within 0 pt of the crosshair's box
- AND the floating elements are at least 0 pt apart and do not overlap
- WHEN the device is rotated to landscape
- THEN the wide layout is shown
- AND no floating element lies within 0 pt of the crosshair's box
- AND the floating elements are at least 0 pt apart and do not overlap

### Requirement: VIEW-11 Layout – giving way
When room runs short, elements MUST give way in this order: the debug lines, then the top card scrolls, the status card scrolls, the top card hides (not an attribution card that the button opened, VIEW-13), the status card hides. The search pill, the overlay toggle and the offline notice MUST never give way; only in a very low window may they come close to the crosshair. A hidden card MUST keep its state.

#### Scenario: The search pill, the overlay toggle and the offline notice stay whole on a small phone in landscape
@android @ios @web
- GIVEN the device is offline
- AND the stored settings are:
  | setting         | value     |
  | First-run hint  | dismissed |
  | Timings         | on        |
  | Tiles           | on        |
  | Day state       | on        |
  | Agreement check | on        |
- AND the window is 667 × 375 pt
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND `#offline-notice` is fully visible
- AND no floating element lies within 0 pt of the crosshair's box
- AND the floating elements are at least 0 pt apart and do not overlap

#### Scenario: The search pill, the overlay toggle and the offline notice stay whole in a very low window
@android @web
- GIVEN the device is offline
- AND the stored settings are:
  | setting         | value     |
  | First-run hint  | dismissed |
  | Timings         | on        |
  | Tiles           | on        |
  | Day state       | on        |
  | Agreement check | on        |
- AND the window is 850 × 320 pt
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND `#offline-notice` is fully visible
- AND no floating element lies within 0 pt of the crosshair's box
- AND the floating elements are at least 0 pt apart and do not overlap
- AND no text on the screen is truncated or cut off

### Requirement: VIEW-11 Layout – text
Text MUST wrap and MUST never be cut off.

#### Scenario: The first-run hint's text wraps in a phone's window
@android @ios @web
- GIVEN the app is launched
- THEN `#first-run-hint-text` shows `Drag the map or tap a point to place the crosshair. Drag the timeline to change the time.`
- AND `#first-run-hint-text` is 24 pt tall or more

#### Scenario: No text of the map screen is cut off on a small phone
@android @web
- GIVEN the device is offline
- AND the stored settings are:
  | setting     | value                     |
  | Coordinates | Degrees, minutes, seconds |
- AND the window is 320 × 568 pt
- AND the app is launched showing Interlaken at map zoom 10
- THEN no text on the screen is truncated or cut off
- WHEN the user taps `#overlay-option-sun-shade`
- THEN no text on the screen is truncated or cut off
- WHEN the device is rotated to landscape
- THEN no text on the screen is truncated or cut off

#### Scenario: Manual check: no text of the map screen is cut off on a small iPhone
@ios
- GIVEN an iPhone with a 375 × 667 pt screen, offline, with `Coordinates` set to `Degrees, minutes, seconds` and the first-run hint not dismissed
- WHEN the user looks at the map screen in portrait and in landscape, with `Off` and with `Sun & shade` selected
- THEN every text is shown whole: it wraps where it does not fit on one line, and none is truncated, clipped or ends in an ellipsis

### Requirement: VIEW-11 Layout – journey
Apps: on narrow portrait windows the controls MUST stand in a column at the top and the information panel MUST be docked to the bottom edge; on other windows they MUST stand in two columns, one on each side of the crosshair. The crosshair and a margin around it MUST be kept clear. The search pill, the overlay toggle and the offline notice MUST never give way; only in a very low window may they come close to the crosshair.

#### Scenario: Journey: Every screen on a small phone in portrait
@android @ios
- GIVEN the device is offline
- AND the window is 375 × 667 pt
- AND the stored settings are:
  | setting          | value     |
  | First-run hint   | dismissed |
  | Shade resolution | Custom    |
  | Timings          | on        |
  | Tiles            | on        |
  | Day state        | on        |
  | Agreement check  | on        |
- AND the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the compact layout is shown
- AND `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND `#offline-notice` is fully visible
- AND no floating element lies within 0 pt of the crosshair's box
- AND the floating elements are at least 0 pt apart and do not overlap
- AND `#settings-button` is at least 48 × 48 pt to touch
- AND `#coordinates-label` is at least 48 × 48 pt to touch
- AND `#overlay-option-sun-shade` is at least 48 × 48 pt to touch
- AND `#now-button` is at least 48 × 48 pt to touch
- AND the bundled typeface `Atkinson Hyperlegible Next` has a glyph for every character of `46°49′05.5″ N, 8°13′39.0″ E 2'632'479, 1'170'652`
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
- AND `#region-1-delete` is at least 48 × 48 pt to touch
- WHEN the user taps `#region-1-delete`
- THEN `#delete-dialog-confirm` is fully visible
- AND `#delete-dialog-cancel` is fully visible
- WHEN the user taps `#delete-dialog-cancel`
- AND the user taps `#offline-back`
- AND the user taps `#setting-custom-resolution`
- THEN `#custom-resolution-title` is fully visible
- WHEN the user taps `#custom-resolution-back`
- AND the user taps `#settings-back`
- AND the user taps `#coordinates-label`
- THEN the on-screen keyboard is shown
- AND `#search-field` is fully visible
- WHEN the user types `eig`
- THEN `#search-clear` is at least 48 × 48 pt to touch

#### Scenario: Journey: Every screen on a small phone in landscape
@android @ios
- GIVEN the device is offline
- AND the window is 667 × 375 pt
- AND the stored settings are:
  | setting          | value     |
  | First-run hint   | dismissed |
  | Shade resolution | Custom    |
  | Timings          | on        |
  | Tiles            | on        |
  | Day state        | on        |
  | Agreement check  | on        |
- AND the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the wide layout is shown
- AND `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND `#offline-notice` is fully visible
- AND no floating element lies within 0 pt of the crosshair's box
- AND the floating elements are at least 0 pt apart and do not overlap
- WHEN 6 s pass
- AND the user taps `#attribution-button`
- THEN `#attribution` is shown
- AND `#overlay-toggle` is fully visible
- AND `#offline-notice` is fully visible
- WHEN the user taps `#attribution-button`
- AND the user taps `#date-button`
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
- AND the user taps `#settings-back`
- AND the user taps `#coordinates-label`
- THEN the on-screen keyboard is shown
- AND `#search-field` is fully visible

#### Scenario: Journey: Every screen at the largest text size
@android @ios
- GIVEN the device is offline
- AND the text size is 200 %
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
- THEN `#details-time-zone` is fully visible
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

#### Scenario: Journey: Every screen in a wide window
@android @ios
- GIVEN the device is offline
- AND the window is 820 × 1180 pt
- AND the stored settings are:
  | setting          | value     |
  | First-run hint   | dismissed |
  | Shade resolution | Custom    |
  | Timings          | on        |
  | Tiles            | on        |
  | Day state        | on        |
  | Agreement check  | on        |
- AND the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the wide layout is shown
- AND `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND `#offline-notice` is fully visible
- AND no floating element lies within 0 pt of the crosshair's box
- AND the floating elements are at least 0 pt apart and do not overlap
- AND the contrast of the foreground of `#offline-notice` against its background is at least 7:1
- AND the contrast of the foreground of `#sunshine-headline` against its background is at least 7:1
- WHEN 6 s pass
- THEN `#overlay-status-card` is fully visible
- AND `#debug-box` is fully visible
- WHEN the user taps `#attribution-button`
- THEN `OpenStreetMap` is at least 24 × 24 pt to touch
- WHEN the device is rotated to landscape
- THEN the wide layout is shown
- AND no floating element lies within 0 pt of the crosshair's box
- AND the floating elements are at least 0 pt apart and do not overlap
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
- AND the contrast of the foreground of `#delete-dialog-confirm` against its background is at least 5:1
- WHEN the user taps `#delete-dialog-cancel`
- AND the user taps `#offline-back`
- AND the user taps `#setting-custom-resolution`
- THEN `#custom-resolution-title` is fully visible
- WHEN the user taps `#custom-resolution-back`
- AND the user taps `#settings-back`
- AND the user taps `#coordinates-label`
- THEN the on-screen keyboard is shown
- AND `#search-field` is fully visible

#### Scenario: Journey: Every screen with the screen reader on
@android @ios
- GIVEN the device is offline
- AND the device's screen reader is on
- AND the stored settings are:
  | setting          | value     |
  | First-run hint   | dismissed |
  | Shade resolution | Custom    |
  | Timings          | on        |
  | Tiles            | on        |
  | Day state        | on        |
  | Agreement check  | on        |
- AND the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the compact layout is shown
- AND `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND `#offline-notice` is fully visible
- AND no floating element lies within 0 pt of the crosshair's box
- AND the floating elements are at least 0 pt apart and do not overlap
- AND the screen holds no control other than `#map`, `#coordinates-label`, `#settings-button`, `#overlay-toggle`, `#attribution`, `#sun-panel`, `#location-button` and `#attribution-button`
- AND the accessible name of `#settings-button` is `Settings`
- AND the accessible name of `#location-button` is `My location`
- AND the accessible name of `#attribution-button` is `Map information`
- AND the accessible name of `#coordinates-label` is `Search places`
- AND the accessible name of `#details-toggle` is `Show details`
- AND `#details` is not shown
- AND `#map` offers the accessibility actions `Zoom in` and `Zoom out`
- AND `#time-tape` is announced as an adjustable control
- AND the accessible name of `#time-tape` is `Timeline`
- WHEN the user performs the accessibility action `Later` on `#time-tape`
- THEN the accessible value of `#time-tape` is `12:05`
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
- AND the accessible name of `#settings-back` is `Back`
- WHEN the user taps `#setting-coordinates`
- THEN `#choice-dialog-cancel` is fully visible
- WHEN the user taps `#choice-dialog-cancel`
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` is fully visible
- AND the screen holds no control other than `#offline-back`, `#download-button` and `#region-1-delete`
- AND the accessible name of `#offline-back` is `Back`
- AND the accessible name of `#region-1-delete` is `Delete region`
- WHEN the user taps `#region-1-delete`
- THEN `#delete-dialog-confirm` is fully visible
- AND `#delete-dialog-cancel` is fully visible
- WHEN the user taps `#delete-dialog-cancel`
- AND the user taps `#offline-back`
- AND the user taps `#setting-custom-resolution`
- THEN `#custom-resolution-title` is fully visible
- AND `#custom-sun-shade-cell` is announced as a slider
- WHEN the user taps `#custom-resolution-back`
- AND the user taps `#settings-back`
- AND the user taps `#coordinates-label`
- THEN the on-screen keyboard is shown
- AND `#search-field` is fully visible
- WHEN the user types `eig`
- THEN the accessible name of `#search-back` is `Back`
- AND the accessible name of `#search-clear` is `Clear`

### Requirement: VIEW-11 Layout – journey on Android
Android: text MUST wrap and MUST never be cut off, on every screen and at every font scale that the system offers.

#### Scenario: Journey: No text is cut at the largest text size on Android
@android
- GIVEN the device is offline
- AND the text size is 200 %
- AND the stored settings are:
  | setting          | value     |
  | First-run hint   | dismissed |
  | Shade resolution | Custom    |
  | Timings          | on        |
  | Tiles            | on        |
  | Day state        | on        |
  | Agreement check  | on        |
- AND the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN no text on the screen is truncated or cut off
- AND the text of `#coordinates-text` is set in `Atkinson Hyperlegible Next` at least 24 pt
- AND the text of `#sunshine-headline` is set in `Atkinson Hyperlegible Next` at least 24 pt
- AND the text of `#tape-progress` is set in `Atkinson Hyperlegible Next` at least 24 pt
- WHEN the user taps `#settings-button`
- THEN no text on the screen is truncated or cut off
- AND the text of `#settings-title` is set in `Atkinson Hyperlegible Next` at least 24 pt
- AND the text of `#setting-coordinates` is set in `Atkinson Hyperlegible Next` at least 24 pt
- WHEN the user taps `#settings-offline-maps`
- THEN no text on the screen is truncated or cut off
- WHEN the user taps `#offline-back`
- AND the user taps `#setting-custom-resolution`
- THEN no text on the screen is truncated or cut off
- WHEN the user taps `#custom-resolution-back`
- AND the user scrolls `#settings-page` until `#about-version` is in view
- THEN `#about-version` is fully visible
- AND no text on the screen is truncated or cut off
- WHEN the user taps `#settings-back`
- AND the user searches for `eiger`
- THEN `#search-none-found` shows `No places found`
- AND no text on the screen is truncated or cut off

### Requirement: VIEW-12 First-run hint
From the first launch until the user taps `Got it`, the top card MUST show `Drag the map or tap a point to place the crosshair. Drag the timeline to change the time.`, the attribution lines and `Got it`. It MUST NOT be modal. It MUST hide while `Sun & shade` is selected and return with `Off`. `Got it` MUST dismiss it for good.

#### Scenario: The first launch shows the hint with its text, the attribution lines and Got it
@android @ios @web
- GIVEN the app is launched
- THEN `#first-run-hint` is shown
- AND `#first-run-hint-text` shows `Drag the map or tap a point to place the crosshair. Drag the timeline to change the time.`
- AND `#attribution-map` shows `Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)`
- AND `#attribution-elevation` shows `Elevation: © Mapterhorn and its sources`
- AND `#first-run-hint-got-it` shows `Got it`

#### Scenario: The hint stays at later launches until Got it is tapped
@android @ios @web
- GIVEN the app is launched
- AND the app is closed
- WHEN the app is launched
- THEN `#first-run-hint` is shown
- AND `#first-run-hint-got-it` shows `Got it`

#### Scenario: The hint is not modal
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN `#first-run-hint` is shown
- AND no dialog is shown
- WHEN the user drags the map 100 pt left
- THEN the map centre is 46.6863° N, 7.880366° E (±0.0002°)
- AND `#first-run-hint` is shown
- WHEN the user selects the time 09:30
- THEN `#selected-time` shows `09:30`
- AND `#first-run-hint` is shown
- WHEN the user taps `#settings-button`
- THEN `#settings-page` is shown

#### Scenario: The hint hides while Sun & shade is selected and returns with Off
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#first-run-hint` is not shown
- WHEN the user taps `#overlay-option-off`
- THEN `#first-run-hint` is shown
- AND `#first-run-hint-got-it` shows `Got it`

#### Scenario: Got it dismisses the hint for good
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#first-run-hint-got-it`
- THEN `#first-run-hint` is not shown
- WHEN the user taps `#overlay-option-sun-shade`
- AND the user taps `#overlay-option-off`
- THEN `#first-run-hint` is not shown
- WHEN the app is closed
- AND the app is launched
- THEN `#first-run-hint` is not shown
- AND `#attribution` is shown

### Requirement: VIEW-13 Attribution
The attribution card MUST show the two lines of SRC-2 with their links, and the legend: a row `Shade` with a swatch of Shade (LOOK-1), and a row `Unknown` with the hatching (LOOK-3). It MUST be expanded at every launch and collapse at the first gesture or tap on the map, or after 5 s, whichever comes first; taps on the card or its links MUST NOT collapse it.

#### Scenario: The attribution card shows the two lines of SRC-2
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN `#attribution` is shown
- AND `#attribution-map` shows `Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)`
- AND `#attribution-elevation` shows `Elevation: © Mapterhorn and its sources`

#### Scenario: The attribution card holds the legend of Shade and Unknown, also with the overlay Off
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN `#attribution` is shown
- AND `#overlay-option-off` is selected
- AND `#overlay-legend` is shown
- AND `#legend-shade` shows `Shade`
- AND `#legend-shade-swatch` is shown
- AND `#legend-unknown` shows `Unknown`
- AND `#legend-unknown-swatch` is shown
- AND `#overlay-status-card` is not shown

#### Scenario: The links of the attribution card open their addresses and do not collapse the card
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN the user taps `OpenStreetMap` in `#attribution-map`
- THEN the address `https://www.openstreetmap.org/copyright` is opened outside the app
- WHEN the user taps `OpenTopoMap` in `#attribution-map`
- THEN the address `https://opentopomap.org` is opened outside the app
- WHEN the user taps `CC-BY-SA` in `#attribution-map`
- THEN the address `https://creativecommons.org/licenses/by-sa/3.0/` is opened outside the app
- WHEN the user taps `Mapterhorn` in `#attribution-elevation`
- THEN the address `https://mapterhorn.com/attribution/` is opened outside the app
- AND `#attribution` is shown

#### Scenario: The attribution card collapses 5 s after the launch
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN the clock reaches 4 s
- THEN `#attribution` is shown
- WHEN the clock reaches 6 s
- THEN `#attribution` is not shown

#### Scenario: The attribution card is expanded again at the next launch
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- AND the clock reaches 6 s
- THEN `#attribution` is not shown
- WHEN the app is closed
- AND the app is launched
- THEN `#attribution` is shown

#### Scenario: A drag on the map collapses the attribution card before the 5 s are over
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN `#attribution` is shown
- WHEN the user drags the map 50 pt left
- THEN `#attribution` is not shown

#### Scenario: A tap on the map collapses the attribution card before the 5 s are over
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN `#attribution` is shown
- WHEN the user taps the map at 60 pt right of the crosshair
- THEN `#attribution` is not shown

#### Scenario: A tap on the card does not collapse it
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN the user taps `#attribution`
- THEN `#attribution` is shown
- WHEN the clock reaches 4 s
- THEN `#attribution` is shown

#### Scenario: A tap on a control that is not the map does not collapse the card
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN the user taps `#details-toggle`
- THEN `#attribution` is shown

### Requirement: VIEW-13 Attribution – attribution button
The attribution button, an information symbol named `Map information`, MUST always be shown. A tap MUST open the card where it is not shown and close it where it is shown, and the card MUST then stay as it is until the next tap; no gesture and no time collapses it. While the first-run hint shows, the open card MUST stand in its place. A card that the button opened MUST NOT hide for lack of room; it scrolls (VIEW-11). After `Got it` (VIEW-12) the card MUST be collapsed.

#### Scenario: The attribution button is shown while the card is open and after it has collapsed
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN `#attribution` is shown
- AND `#attribution-button` is shown
- WHEN 6 s pass
- THEN `#attribution` is not shown
- AND `#attribution-button` is shown

#### Scenario: The attribution button opens the collapsed card, which stays open until the next tap
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- AND 6 s pass
- THEN `#attribution` is not shown
- WHEN the user taps `#attribution-button`
- THEN `#attribution` is shown
- AND `#attribution-map` shows `Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)`
- WHEN 60 s pass
- THEN `#attribution` is shown
- WHEN the user drags the map 50 pt left
- THEN `#attribution` is shown
- WHEN the user taps the map at 60 pt right of the crosshair
- THEN `#attribution` is shown
- WHEN the user taps `#attribution-button`
- THEN `#attribution` is not shown
- AND `#attribution-button` is shown

#### Scenario: A tap on the attribution button closes the card that is expanded at launch
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN `#attribution` is shown
- WHEN the user taps `#attribution-button`
- THEN `#attribution` is not shown
- WHEN the user taps `#attribution-button`
- THEN `#attribution` is shown
- WHEN 10 s pass
- THEN `#attribution` is shown

#### Scenario: While the first-run hint shows, the attribution button opens the card in its place
@android @ios @web
- GIVEN the app is launched
- THEN `#first-run-hint` is shown
- AND `#attribution-button` is shown
- WHEN the user taps `#attribution-button`
- THEN `#attribution` is shown
- AND `#first-run-hint` is not shown
- WHEN the user taps `#attribution-button`
- THEN `#attribution` is not shown
- AND `#first-run-hint` is shown

#### Scenario: A card that the button opened does not hide in a low window
@android @web
- GIVEN the device is offline
- AND the stored settings are:
  | setting         | value     |
  | First-run hint  | dismissed |
  | Timings         | on        |
  | Tiles           | on        |
  | Day state       | on        |
  | Agreement check | on        |
- AND the window is 850 × 320 pt
- AND the app is launched showing Interlaken at map zoom 10
- AND the user taps `#overlay-option-sun-shade`
- AND 6 s pass
- WHEN the user taps `#attribution-button`
- THEN `#attribution` is shown
- AND `#overlay-toggle` is fully visible
- AND `#offline-notice` is fully visible
- AND the floating elements are at least 0 pt apart and do not overlap
- AND no text on the screen is truncated or cut off

#### Scenario: After Got it the attribution card is collapsed, and its button opens it
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#first-run-hint-got-it`
- THEN `#attribution` is not shown
- AND `#attribution-button` is shown
- WHEN the user taps `#attribution-button`
- THEN `#attribution` is shown
- AND `#attribution-elevation` shows `Elevation: © Mapterhorn and its sources`
