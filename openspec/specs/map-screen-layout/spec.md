# map-screen-layout Specification

## Purpose

The layout of Sunshine's map screen: edge to edge drawing and the safe area, the stacking order, the floating elements, the compact and the wide layout, the crosshair and the sun line, the information panel and the time tape's look, the first-run hint, the debug box, transient notices, the layout properties, the map attribution and the state badge (spec section 4.2, UI-10 to UI-25, UI-50 and UI-51).

## Requirements

### Requirement: UI-10 Edge to edge and safe area
The map MUST fill the whole window, including the areas behind the status bar, the navigation bar or home indicator, and display cutouts.

#### Scenario: The map fills the whole window behind the system bars
@android @ios @web
- GIVEN the window is 402 × 874 pt
- AND the app is launched
- THEN `#map` is 402 × 874 pt

#### Scenario: On the website the map fills the window behind its insets
@web
- GIVEN the window is 400 × 850 pt with the insets T 47 pt and B 34 pt
- AND the app is launched
- THEN `#map` is 400 × 850 pt

### Requirement: UI-10 Edge to edge and safe area – floating elements
Every floating element (UI-12) MUST lie inside the safe area (the window minus the system bars, cutouts and an on-screen keyboard), its visible bounds at least 8 pt from the safe area's edges and its touch box inside it. The one exception: in the compact layout the information panel's background MUST reach the window's bottom and side edges, behind the system bars, while its content stays inside the safe area.

#### Scenario: Floating elements keep 8 pt inside the safe area in portrait
@android @ios @web
- GIVEN the device is offline
- AND the app is launched
- THEN the compact layout is shown
- AND every floating element lies inside the safe area, at least 8 pt from its edges

#### Scenario: Floating elements keep 8 pt inside the safe area in landscape
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the device is rotated to landscape
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the wide layout is shown
- AND every floating element lies inside the safe area, at least 8 pt from its edges

#### Scenario: On the website the window's insets bound the floating elements and the panel reaches the edges
@web
- GIVEN the window is 400 × 850 pt with the insets T 47 pt and B 34 pt and L 20 pt and R 20 pt
- AND the app is launched
- THEN the compact layout is shown
- AND every floating element lies inside the safe area, at least 8 pt from its edges

### Requirement: UI-10 Edge to edge and safe area – crosshair
The crosshair MUST sit at the centre of the whole map, which is the camera's centre, not at the centre of the safe area.

#### Scenario: The crosshair sits at the centre of the window, not of the safe area
@web
- GIVEN the window is 400 × 850 pt with the insets L 100 pt
- AND the app is launched showing Interlaken at map zoom 12
- THEN the pixel at the crosshair is #14202B (±8 per channel)
- AND the map centre is Interlaken

#### Scenario: The crosshair sits at the centre of the map in landscape
@android @ios @web
- GIVEN the device is rotated to landscape
- AND the app is launched showing Interlaken at map zoom 12
- THEN the pixel at the crosshair is #14202B (±8 per channel)
- AND the map centre is Interlaken

### Requirement: UI-11 Stacking order
From bottom to top, the map screen MUST draw: the map tiles; the sun-and-shade overlay; the position dot with its accuracy circle; the sun line; the crosshair; the floating elements (UI-12); transient notices (UI-22); dialogs.

#### Scenario: The overlay is drawn over the map tiles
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
- THEN the pixel at (-8, 8) pt from the crosshair is #89A2C0 (±2 per channel)

#### Scenario: The position dot is drawn over the overlay
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Custom    |
  | Sun & shade cell | 8 pt      |
  | Sun & shade step | 30 min    |
  | First-run hint   | dismissed |
- AND the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- AND the user taps `#location-button`
- AND the device reports the position 46.6863° N, 7.8804° E
- THEN the position dot is fresh at 46.6863° N, 7.8804° E
- AND the pixel at 100 pt right of the crosshair is #D42A20 (±8 per channel)

#### Scenario: The crosshair is drawn over the position dot and the sun line
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the device reports the position 46.6863° N, 7.8632° E
- THEN the position dot is fresh at 46.6863° N, 7.8632° E
- AND the pixel at the crosshair is #14202B (±8 per channel)

#### Scenario: A transient notice is drawn over every other element
@android @ios @web
- GIVEN the app's location access is refused for good
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN `#location-notice` is fully visible

### Requirement: UI-11 Stacking order – touches
Floating elements MUST block touches only within their own touch boxes (UI-45); drags and taps outside them reach the map. A drag inside the information panel MUST scroll its content or operate the time tape, and MUST NOT move the map.

#### Scenario: A tap beside the floating elements reaches the map
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps the map at 100 pt right of the crosshair
- THEN the map centre is 46.6863° N, 7.8804° E (±0.0002°)

#### Scenario: A drag inside the information panel does not move the map
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user drags `#sun-panel` 100 pt up
- THEN the map centre is Interlaken
- AND the map zoom is 12

#### Scenario: A drag on the time tape changes the time and does not move the map
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user drags the time tape 70 pt left
- THEN `#selected-time` shows `13:00`
- AND the map centre is Interlaken
- AND the map zoom is 12

### Requirement: UI-12 Floating elements
The floating elements of the map screen MUST be opaque, on Paper surfaces unless stated: nothing over the map is translucent except the overlay and the accuracy circle (UI-34). Each MUST stand out from the map by a shadow or an outline; a shadow is not part of an element's size or touch box.

#### Scenario: Floating elements stay opaque Paper over a shaded overlay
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
- AND 5 s pass
- THEN the background of `#coordinates-label` is #FFFFFF
- AND the background of `#settings-button` is #FFFFFF
- AND the background of `#location-button` is #FFFFFF
- AND the background of `#attribution-button` is #FFFFFF
- AND the background of `#overlay-status-card` is #FFFFFF
- AND the background of `#sun-panel` is #FFFFFF

### Requirement: UI-12 Floating elements – sizes
The Settings button and the location button MUST be 48 × 48 pt; the attribution button MUST be a circle centred in a 48 × 48 pt touch box; the search pill MUST take the rest of row 1 beside the Settings button and be at least 48 pt tall; the overlay toggle MUST be the column's width and at least 48 pt tall; the attribution card and the first-run hint MUST be the column's width; the status card MUST be as wide as its content, at most the column.

#### Scenario: The map screen's buttons are 48 × 48 pt
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN 5 s pass
- THEN `#settings-button` is 48 × 48 pt
- AND `#location-button` is 48 × 48 pt
- AND `#attribution-button` is at least 48 × 48 pt to touch

#### Scenario: The pill, the toggle and the first-run hint take the column's width
@android @ios @web
- GIVEN the app is launched
- THEN `#coordinates-label` lies left of `#settings-button`
- AND `#overlay-toggle` and `#coordinates-label` share their left edge
- AND `#overlay-toggle` and `#settings-button` share their right edge
- AND `#first-run-hint` and `#coordinates-label` share their left edge
- AND `#first-run-hint` and `#settings-button` share their right edge

#### Scenario: The attribution card takes the column's width in the wide layout
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the device is rotated to landscape
- AND the app is launched
- THEN the wide layout is shown
- AND `#attribution` and `#coordinates-label` share their left edge
- AND `#attribution` and `#settings-button` share their right edge

#### Scenario: The search pill and the overlay toggle are at least 48 pt tall
@android @ios @web
- GIVEN the app is launched
- THEN `#coordinates-label` is 48 pt tall or more
- AND `#overlay-toggle` is 48 pt tall or more
- WHEN the device is rotated to landscape
- THEN `#coordinates-label` is 48 pt tall or more
- AND `#overlay-toggle` is 48 pt tall or more

### Requirement: UI-12 Floating elements – information panel and notices
The information panel MUST span the window's full width, docked to its bottom edge, in the compact layout, and be a floating card of the left column's width in the wide layout. Transient notices MUST be as wide as their content, at most the safe area's width less its margins.

#### Scenario: In the compact layout the panel spans the window's width at its bottom
@android @ios @web
- GIVEN the app is launched
- THEN the compact layout is shown
- AND `#sun-panel` is fully visible

#### Scenario: In the wide layout the panel is a card of the left column's width
@android @ios @web
- GIVEN the device is rotated to landscape
- AND the app is launched
- THEN the wide layout is shown
- AND `#sun-panel` and `#coordinates-label` share their left edge
- AND `#sun-panel` and `#settings-button` share their right edge
- AND every floating element lies inside the safe area, at least 8 pt from its edges

#### Scenario: A transient notice is shown whole on the map screen
@android @ios @web
- GIVEN the app's location access is refused for good
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN `#location-notice` is fully visible

### Requirement: UI-12 Floating elements – contents
The search pill MUST show the search icon, then the coordinates (MAP-9, MAP-10), vertically centred; the Settings and location buttons an icon in Ink; the attribution button `info` in Ink; the overlay toggle two segments; the status card the notice, if any, then the legend; the debug box one line per value in the debug typeface; transient notices their text in Paper on an Ink surface, the action a text button in Sun.

#### Scenario: The search pill shows the search icon before the coordinates
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN `#coordinates-search-icon` lies left of `#coordinates-text`
- AND `#coordinates-text` shows `46.6863° N, 7.8632° E` with each number ±0.0001

#### Scenario: The buttons show their icons in Ink
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN 5 s pass
- THEN `#settings-button` shows the symbol `settings`
- AND the foreground of `#settings-button` is #14202B
- AND `#location-button` shows the symbol `location_searching`
- AND the foreground of `#location-button` is #14202B
- AND `#attribution-button` shows the symbol `info`
- AND the foreground of `#attribution-button` is #14202B

#### Scenario: The toggle holds two segments and the status card its notice above the legend
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#overlay-option-off` lies left of `#overlay-option-sun-shade`
- AND `#overlay-notice` shows `Zoom in to see sun and shade`
- AND `#overlay-notice` lies above `#overlay-legend`

#### Scenario: The debug box is set in the debug typeface
@android @web
- GIVEN the stored settings are:
  | setting | value |
  | Timings | on    |
- AND the app is launched
- THEN the text of `#debug-box` is set in `Atkinson Hyperlegible Mono`

#### Scenario: A location notice shows Paper text on an Ink surface
@android @ios @web
- GIVEN the app's location access is refused for good
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN the background of `#location-notice` is #14202B
- AND the foreground of `#location-notice` is #FFFFFF

#### Scenario: The action of a location notice is a text button in Sun
@android @ios
- GIVEN the app's location access is refused for good
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN the foreground of `#location-notice-action` is #FFC400
- WHEN the user taps `#location-notice-action`
- THEN the system settings are opened at the app's page

### Requirement: UI-13 Layouts
The map screen MUST use the compact layout (UI-14) when the window is in portrait (w ≤ h) and w < 600 pt, and in every window in which the room for a column beside the crosshair, w/2 − L − 40 pt on the left or w/2 − R − 40 pt on the right, is less than 240 pt. It MUST use the wide layout (UI-17) in every other window. The layout MUST be chosen again at every change of the window's size (UI-6).

#### Scenario: Portrait windows narrower than 600 pt use the compact layout
@android @web
- GIVEN the window is 360 × 800 pt
- AND the app is launched
- THEN the compact layout is shown
- WHEN the window is 412 × 915 pt
- THEN the compact layout is shown
- WHEN the window is 599 × 960 pt
- THEN the compact layout is shown

#### Scenario: Windows with room for a column on each side use the wide layout
@android @web
- GIVEN the window is 600 × 960 pt
- AND the app is launched
- THEN the wide layout is shown
- WHEN the window is 800 × 360 pt
- THEN the wide layout is shown
- WHEN the window is 1280 × 800 pt
- THEN the wide layout is shown

#### Scenario: Side insets decide the layout of a low landscape window
@web
- GIVEN the window is 640 × 360 pt
- AND the app is launched
- THEN the wide layout is shown
- WHEN the window is 732 × 412 pt with the insets L 48 pt
- THEN the wide layout is shown
- WHEN the window is 640 × 360 pt with the insets L 48 pt
- THEN the compact layout is shown

#### Scenario: The layout is chosen again when the window widens
@android @web
- GIVEN the app is launched
- THEN the compact layout is shown
- WHEN the window is 1280 × 800 pt
- THEN the wide layout is shown

#### Scenario: A tablet window uses the wide layout in portrait and in landscape
@android @ios @web
- GIVEN the window is 820 × 1180 pt
- AND the app is launched
- THEN the wide layout is shown
- WHEN the device is rotated to landscape
- THEN the wide layout is shown

### Requirement: UI-14 Compact layout
In the compact layout the top column MUST lie at the top of the safe area and across its width, its items left-aligned, from top to bottom, each only while its condition holds: row 1, the search pill and then the Settings button at the row's right end; row 2, the overlay toggle; the status card while `Sun & shade` is selected, its legend on one row; the offline notice while the device is offline; the top card; the debug box while a debug switch is on.

#### Scenario: The top column stacks row 1, row 2, the status card, the offline notice and the attribution card
@android @ios @web
- GIVEN the window is 440 × 956 pt
- AND the first-run hint has been dismissed
- AND the device is offline
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#coordinates-label` lies left of `#settings-button`
- AND `#coordinates-label` lies above `#overlay-toggle`
- AND `#overlay-toggle` lies above `#overlay-status-card`
- AND `#overlay-status-card` lies above `#offline-notice`
- AND `#offline-notice` lies above `#attribution`
- AND `#overlay-status-card` and `#coordinates-label` share their left edge
- AND `#offline-notice` and `#coordinates-label` share their left edge
- AND `#legend-shade` lies left of `#legend-unknown`

#### Scenario: The first-run hint is the top card below the offline notice
@android @ios @web
- GIVEN the window is 440 × 956 pt
- AND the device is offline
- AND the app is launched
- THEN `#overlay-toggle` lies above `#offline-notice`
- AND `#offline-notice` lies above `#first-run-hint`
- AND `#first-run-hint` and `#coordinates-label` share their left edge

#### Scenario: The debug box is the last item of the top column
@android @web
- GIVEN the window is 400 × 1600 pt
- AND the stored settings are:
  | setting | value |
  | Timings | on    |
  | Tiles   | on    |
- AND the device is offline
- AND the app is launched
- THEN `#offline-notice` lies above `#first-run-hint`
- AND `#first-run-hint` lies above `#debug-box`
- AND `#debug-box` and `#coordinates-label` share their left edge

### Requirement: UI-14 Compact layout – slowed notice of the website
Web: in the compact layout the slowed notice (MAP-12, WEB-22) MUST take the offline notice's place in the top column, below row 2 and the status card and above the top card.

#### Scenario: On the website the slowed notice sits between the toggle and the first-run hint
@web
- GIVEN the window is 590 × 4000 pt
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user pinches the map to zoom out by 1 level
- AND the user pinches the map to zoom out by 1 level
- AND the user pinches the map to zoom out by 1 level
- AND 2 s pass
- THEN the compact layout is shown
- AND `#overlay-toggle` lies above `#slowed-notice`
- AND `#slowed-notice` lies above `#first-run-hint`
- AND `#slowed-notice` and `#coordinates-label` share their left edge

### Requirement: UI-14 Compact layout – coordinates in row 1
In row 1, coordinates that do not fit on one line MUST wrap after the comma onto a second line, and a half that still does not fit wraps like other text; the pill MUST grow, and the coordinates MUST never be truncated.

#### Scenario: At a large text size the pill grows and keeps its whole coordinates
@android @ios @web
- GIVEN the text size is 200 %
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#coordinates-text` shows `46.6863° N, 7.8632° E` with each number ±0.0001
- AND `#coordinates-text` is fully visible
- AND `#coordinates-label` lies above `#overlay-toggle`

#### Scenario: At a large text size in a narrow window no part of the coordinates is cut off
@android @web
- GIVEN the window is 320 × 800 pt
- AND the text size is 200 %
- AND the stored settings are:
  | setting     | value                     |
  | Coordinates | Degrees, minutes, seconds |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#coordinates-text` shows `46°41′10.7″ N, 7°51′47.5″ E` with each number ±0.5
- AND `#coordinates-text` is fully visible
- AND no text on the screen is truncated or cut off

### Requirement: UI-14 Compact layout – room above the crosshair
The top column MUST end above the crosshair as UI-23 requires. When its items do not fit, they MUST give way in this order, each step taken to its end before the next: (1) the debug box loses its lowest lines, and is not shown when not even one line fits; (2) the top card takes only the room left and scrolls its content, down to one line of it; (3) the status card does the same; (4) the top card is not shown; (5) the status card is not shown.

#### Scenario: The debug box gives way before the first-run hint
@android @ios @web
- GIVEN the stored settings are:
  | setting         | value |
  | Timings         | on    |
  | Tiles           | on    |
  | Day state       | on    |
  | Agreement check | on    |
- AND the app is launched
- THEN `#first-run-hint` is fully visible
- AND the content of `#first-run-hint` does not scroll
- AND no floating element lies within 8 pt of the crosshair's box

#### Scenario: In a very low compact window only row 1 and row 2 stay above the crosshair
@web
- GIVEN the window is 640 × 300 pt with the insets L 48 pt
- AND the stored settings are:
  | setting | value |
  | Timings | on    |
- AND the app is launched
- THEN the compact layout is shown
- AND `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND `#first-run-hint` is not shown
- AND `#debug-box` is not shown

### Requirement: UI-14 Compact layout – kept sizes and states
Row 1, row 2 and the offline notice MUST always keep their size. A top card that is not shown for lack of room MUST keep its state: the hint stays undismissed, and the attribution card collapses by the rule of UI-50.

#### Scenario: A first-run hint hidden for lack of room is shown again when there is room
@web
- GIVEN the window is 640 × 300 pt with the insets L 48 pt
- AND the device is offline
- AND the app is launched
- THEN `#first-run-hint` is not shown
- AND `#offline-notice` is fully visible
- AND `#settings-button` is 48 × 48 pt
- WHEN the window is 400 × 850 pt
- THEN `#first-run-hint` is shown

#### Scenario: An attribution card hidden for lack of room still collapses after its 5 s
@web
- GIVEN the first-run hint has been dismissed
- AND the window is 640 × 300 pt with the insets L 48 pt
- AND the app is launched
- THEN `#attribution` is not shown
- WHEN the clock reaches 6 s
- AND the window is 400 × 850 pt
- THEN `#attribution` is not shown
- AND `#attribution-button` is shown

#### Scenario: At a large text size row 1, row 2 and the offline notice keep their size
@android @ios @web
- GIVEN the window is 375 × 667 pt
- AND the text size is 200 %
- AND the device is offline
- AND the app is launched
- THEN the compact layout is shown
- AND `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND `#offline-notice` is fully visible
- AND `#settings-button` is 48 × 48 pt

### Requirement: UI-14 Compact layout – information panel
In the compact layout the information panel MUST be docked to the window's bottom edge across its full width, as tall as its content, its top clear of the crosshair as UI-23 requires and low enough to leave room for the buttons between the top column and the panel. Where the content is taller, the panel MUST take the room left and its content scroll below the pinned date/time row (UI-18).

#### Scenario: Expanded details scroll below the pinned date/time row in a small window
@android @ios @web
- GIVEN the window is 375 × 667 pt
- AND the stored settings are:
  | setting        | value     |
  | Details        | expanded  |
  | First-run hint | dismissed |
- AND the app is launched
- THEN the compact layout is shown
- AND the content of `#sun-panel` does scroll
- AND no floating element lies within 8 pt of the crosshair's box
- AND `#location-button` lies above `#sun-panel`
- WHEN the user scrolls `#sun-panel` until `#details-time-zone` is in view
- THEN `#details-time-zone` is fully visible
- AND `#date-button` is fully visible
- AND `#now-button` is fully visible

### Requirement: UI-14 Compact layout – buttons above the panel
In the compact layout the location button MUST sit at the column's right edge and, while it is shown (UI-50), the attribution button at its left edge, both just above the panel's top; they move with it.

#### Scenario: The location and attribution buttons sit just above the panel
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN 5 s pass
- THEN `#location-button` lies above `#sun-panel`
- AND `#attribution-button` lies above `#sun-panel`
- AND `#attribution-button` lies left of `#location-button`
- AND `#location-button` and `#settings-button` share their right edge

#### Scenario: The buttons move up with a panel whose details are expanded
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN 5 s pass
- AND the user taps `#details-toggle`
- THEN `#details` is shown
- AND `#location-button` lies above `#sun-panel`
- AND `#attribution-button` lies above `#sun-panel`
- AND the floating elements are at least 8 pt apart and do not overlap

### Requirement: UI-15 Crosshair
The crosshair MUST be drawn at the centre of the map within a 32 × 32 pt box, the crosshair's box: a horizontal and a vertical line through the centre, Ink with a Paper edge, so that it stays visible on every map and overlay. It MUST NOT be a touch target: taps on it reach the map.

#### Scenario: The crosshair's centre is Ink on the map
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN the pixel at the crosshair is #14202B (±8 per channel)

#### Scenario: The crosshair stays Ink over the shaded overlay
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
- THEN the pixel at the crosshair is #14202B (±8 per channel)

#### Scenario: A tap on the crosshair reaches the map
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#attribution` is shown
- WHEN the user taps the map at the crosshair
- THEN `#attribution` is not shown
- AND the map centre is Interlaken (±0.0002°)

#### Scenario: A double tap on the crosshair zooms the map
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user double-taps the map at the crosshair
- THEN the map zoom is 13 (±0.02)
- AND the map centre is Interlaken (±0.0002°)

### Requirement: UI-16 Sun line
The sun line MUST start at the centre of the crosshair and point towards the sun's azimuth, with north up. Its nominal length MUST be between 25 % and 35 % of the map's shorter side. Where a floating element lies in its way within that length, the line MUST end before the element's visible bounds (for the attribution button, its circle), but MUST NOT be shorter than 40 pt: where the element is nearer, the line is 40 pt long and passes under it.

#### Scenario: In the wide layout the sun line has its nominal length towards the sun
@android @ios @web
- GIVEN the window is 874 × 402 pt
- AND the app is launched showing Interlaken at map zoom 12
- THEN the wide layout is shown
- AND the sun line points to the azimuth 173.5°
- AND the sun line is 120.6 pt long (±20.1 pt)

#### Scenario: In the compact layout the sun line is between 40 pt and its nominal length
@android @ios @web
- GIVEN the window is 402 × 874 pt
- AND the app is launched showing Interlaken at map zoom 12
- THEN the compact layout is shown
- AND the sun line points to the azimuth 173.5°
- AND the sun line is 90.35 pt long (±50.35 pt)

### Requirement: UI-16 Sun line – look
The sun line MUST be drawn in Sun with an Ink edge. Its three styles (SUN-9), solid, dashed and dotted, MUST be clearly distinguishable from each other on the map and on the overlay; a pattern starts at the crosshair's centre.

#### Scenario: The sun line is solid in sun and dashed at night
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN the sun line is solid
- WHEN the user selects the time 02:00
- THEN the sun line is dashed
- AND the sun line points to the azimuth 46.9°

#### Scenario: Manual check: the three sun line styles are told apart on the map and on the overlay
@android @ios @web
- GIVEN a device of the platform showing Interlaken at map zoom 12 on 2025-12-21
- WHEN the user looks at the sun line at 12:00 (solid), at 02:00 (dashed) and while dragging the map (dotted), each with `Off` and with `Sun & shade` selected
- THEN each style is told apart from the other two at a glance, the line is Sun with an Ink edge, and each dash or dot pattern starts at the crosshair's centre

### Requirement: UI-17 Wide layout
In the wide layout the map screen MUST place its elements in two columns, one left and one right of the crosshair, each at least 240 pt and at most 360 pt wide, clear of the crosshair as UI-23 requires. The left column MUST hold at its top row 1 as in UI-14, the offline notice, the top card and the debug box, in this order, and at the bottom of the safe area the information panel as a floating card, as tall as its content (UI-18).

#### Scenario: The left column holds row 1, the offline notice, the top card, the debug box and the panel
@android @ios @web
- GIVEN the window is 820 × 1180 pt
- AND the stored settings are:
  | setting        | value     |
  | Timings        | on        |
  | First-run hint | dismissed |
- AND the device is offline
- AND the app is launched showing Interlaken at map zoom 10
- THEN the wide layout is shown
- AND `#coordinates-label` lies left of `#settings-button`
- AND `#coordinates-label` lies above `#offline-notice`
- AND `#offline-notice` lies above `#attribution`
- AND `#attribution` lies above `#debug-box`
- AND `#debug-box` lies above `#sun-panel`
- AND `#offline-notice` and `#coordinates-label` share their left edge
- AND `#sun-panel` and `#coordinates-label` share their left edge
- AND `#sun-panel` lies left of `#overlay-toggle`

#### Scenario: Each column of the wide layout is from 240 pt to 360 pt wide
@android @ios @web
- GIVEN the window is 820 × 1180 pt
- AND the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 10
- THEN the wide layout is shown
- AND `#sun-panel` is 240 pt wide or more
- AND `#sun-panel` is 360 pt wide or less
- AND `#overlay-toggle` is 240 pt wide or more
- AND `#overlay-toggle` is 360 pt wide or less

### Requirement: UI-17 Wide layout – right column
In the wide layout the right column MUST hold at its top the overlay toggle and below it the status card as in UI-14, left-aligned in the column, and at the bottom right of the safe area the location button with the attribution button left of it.

#### Scenario: The right column holds the toggle, the status card and the buttons
@android @ios @web
- GIVEN the window is 820 × 1180 pt
- AND the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- AND 5 s pass
- THEN `#settings-button` lies left of `#overlay-toggle`
- AND `#overlay-toggle` lies above `#overlay-status-card`
- AND `#overlay-status-card` and `#overlay-toggle` share their left edge
- AND `#overlay-status-card` lies above `#location-button`
- AND `#location-button` and `#overlay-toggle` share their right edge
- AND `#attribution-button` lies left of `#location-button`

#### Scenario: A phone in landscape puts the toggle and the location button in the right column
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the device is rotated to landscape
- AND the app is launched
- THEN the wide layout is shown
- AND `#sun-panel` lies left of `#overlay-toggle`
- AND `#overlay-toggle` lies above `#location-button`
- AND `#location-button` and `#overlay-toggle` share their right edge

### Requirement: UI-17 Wide layout – slowed notice of the website
Web: in the wide layout the slowed notice (MAP-12, WEB-22) MUST take the offline notice's place in the left column, below row 1.

#### Scenario: On the website the slowed notice sits below row 1 in the left column
@web
- GIVEN the window is 1600 × 4000 pt
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user pinches the map to zoom out by 1 level
- AND the user pinches the map to zoom out by 1 level
- AND 2 s pass
- THEN the wide layout is shown
- AND `#coordinates-label` lies above `#slowed-notice`
- AND `#slowed-notice` lies above `#first-run-hint`
- AND `#slowed-notice` and `#coordinates-label` share their left edge
- AND `#slowed-notice` lies left of `#overlay-toggle`

### Requirement: UI-17 Wide layout – when the groups meet
Within each column the top group MUST end above the bottom elements, with the spacing of UI-23. In the left column, when they would meet, they MUST give way step by step, each step taken to its end before the next: the debug box loses its lowest lines and is not shown when not one line fits; the top card takes only the room left and scrolls its content, down to one line of it; the panel takes only the room left and its content scrolls below the pinned date/time row; the top card is not shown.

#### Scenario: In a tall wide window the debug box gives way before the hint and the panel
@android @web
- GIVEN the window is 1280 × 800 pt
- AND the stored settings are:
  | setting         | value |
  | Timings         | on    |
  | Tiles           | on    |
  | Day state       | on    |
  | Agreement check | on    |
- AND the app is launched
- THEN the wide layout is shown
- AND the content of `#first-run-hint` does not scroll
- AND the content of `#sun-panel` does not scroll
- AND the floating elements are at least 8 pt apart and do not overlap

#### Scenario: In a low wide window the debug box is not shown
@android @ios @web
- GIVEN the window is 874 × 402 pt
- AND the stored settings are:
  | setting         | value |
  | Timings         | on    |
  | Tiles           | on    |
  | Day state       | on    |
  | Agreement check | on    |
- AND the app is launched
- THEN the wide layout is shown
- AND `#debug-box` is not shown
- AND `#coordinates-label` is fully visible
- AND the floating elements are at least 8 pt apart and do not overlap
- AND no floating element lies within 8 pt of the crosshair's box

### Requirement: UI-17 Wide layout – right column when it is short
In the right column the status card MUST take only the room left and scroll its content, down to one line of its content, and is otherwise not shown.

#### Scenario: In a low wide window the status card keeps clear of the location button
@android @ios @web
- GIVEN the window is 874 × 402 pt
- AND the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the wide layout is shown
- AND `#overlay-toggle` is fully visible
- AND `#location-button` is fully visible
- AND the floating elements are at least 8 pt apart and do not overlap

### Requirement: UI-18 Information panel layout
The information panel MUST hold, from top to bottom across its inner width: the date/time row: the date chip, the time chip and `Now` at its right end; the state badge (UI-51) at the left, the headline beside it; the time tape across the full inner width; the footer row, at its left the details toggle (`Details` with an icon showing whether the details are expanded, one touch target), at its right end the progress `<p> %`, always shown, taking no width from the tape; the details while expanded.

#### Scenario: The panel's parts follow each other in their order
@android @ios @web
- GIVEN the window is 440 × 956 pt
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#date-button` lies left of `#selected-time`
- AND `#selected-time` lies left of `#now-button`
- AND `#date-button` lies above `#sun-state`
- AND `#sun-state` lies left of `#sunshine-headline`
- AND `#sun-state` lies above `#time-tape`
- AND `#time-tape` lies above `#details-toggle`
- AND `#details-toggle` lies left of `#tape-progress`
- AND `#tape-progress` lies below `#time-tape`
- AND `#details-toggle` lies above `#details`
- AND `#tape-progress` shows `100 %`

#### Scenario: The time tape spans the panel's inner width between the rows
@android @ios @web
- GIVEN the window is 440 × 956 pt
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#time-tape` and `#date-button` share their left edge
- AND `#time-tape` and `#now-button` share their right edge
- AND `#details-toggle` and `#time-tape` share their left edge
- AND `#tape-progress` and `#time-tape` share their right edge
- AND `#details` is not shown
- AND `#details-toggle` is at least 48 × 48 pt to touch

### Requirement: UI-18 Information panel layout – date/time row
When the two chips and `Now` do not fit on one line, `Now` MUST move to a second line at its right end; when the two chips still do not fit, the time chip MUST move to the second line too, at its left. The row MUST stay at the top of the panel while the rest of the content scrolls (UI-14, UI-17), visibly separated from content scrolled under it.

#### Scenario: At a large text size Now moves to a second line at the right end
@android @ios @web
- GIVEN the window is 375 × 667 pt
- AND the text size is 200 %
- AND the app is launched
- WHEN the user selects the date 2024-09-25
- THEN `#now-button` lies below `#date-button`
- AND `#now-button` and `#time-tape` share their right edge

#### Scenario: In a narrow window at a large text size the time chip moves to the second line too
@android @web
- GIVEN the window is 320 × 800 pt
- AND the text size is 200 %
- AND the app is launched
- WHEN the user selects the date 2024-09-25
- THEN `#selected-time` lies below `#date-button`
- AND `#now-button` lies below `#date-button`
- AND `#selected-time` lies left of `#now-button`
- AND `#selected-time` and `#date-button` share their left edge

#### Scenario: The date/time row stays at the top while the details scroll
@android @ios @web
- GIVEN the window is 375 × 667 pt
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched
- WHEN the user scrolls `#sun-panel` until `#details-time-zone` is in view
- THEN `#date-button` is fully visible
- AND `#selected-time` is fully visible
- AND `#now-button` is fully visible

### Requirement: UI-18 Information panel layout – headline
The headline MUST wrap under its own first line, not under the badge. It MUST break only at the space after a comma, and after `Sunshine` when `Sunshine` and the first period do not fit on one line together; it MUST NOT break inside a period such as `10:09–14:51`, unless a single period is wider than the line, which then breaks at its own spaces or, failing that, anywhere. It MUST never be cut off.

#### Scenario: A wrapping headline stays beside the badge
@android @ios @web
- GIVEN the device's time zone is `America/New_York`
- AND the current time is 2025-03-09 12:00
- AND the horizon at Interlaken is complete at 0° in every direction
- AND the window is 375 × 667 pt
- AND the text size is 200 %
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine 00:56 UTC-5–13:23` with each time ±1 min
- AND `#sunshine-headline` lies right of `#sun-state`

#### Scenario: A long headline in a 360 pt window is not cut off
@android @web
- GIVEN the device's time zone is `America/New_York`
- AND the current time is 2025-03-09 12:00
- AND the horizon at Interlaken is complete at 0° in every direction
- AND the window is 360 × 800 pt
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine 00:56 UTC-5–13:23` with each time ±1 min
- AND `#sunshine-headline` lies right of `#sun-state`
- AND no text on the screen is truncated or cut off

### Requirement: UI-18 Information panel layout – details
The details MUST be a grid of two columns of equal width, each cell its label over its value: `Altitude` and `Day length`, `Azimuth` and `Elevation`, `Sunrise` and `Sunset`, `Civil dawn` and `Civil dusk`, left before right; then, when there is one, the whole-day text (SUN-8), and last `Time zone` over its identifier, each spanning both columns.

#### Scenario: The detail cells form two columns in their order
@android @ios @web
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` lies left of `#details-day-length`
- AND `#details-azimuth` lies left of `#details-elevation`
- AND `#details-sunrise` lies left of `#details-sunset`
- AND `#details-civil-dawn` lies left of `#details-civil-dusk`
- AND `#details-altitude` lies above `#details-azimuth`
- AND `#details-azimuth` lies above `#details-sunrise`
- AND `#details-sunrise` lies above `#details-civil-dawn`
- AND `#details-civil-dawn` lies above `#details-time-zone`
- AND `#details-day-length` and `#details-elevation` share their left edge
- AND `#details-time-zone` and `#details-altitude` share their left edge
- AND `#details-altitude` shows `Altitude 500 m`
- AND `#details-time-zone` shows `Time zone Europe/Zurich`

#### Scenario: The whole-day text spans the grid above the time zone
@android @ios @web
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Longyearbyen at map zoom 12
- THEN `#details-whole-day` shows `Sun below the horizon all day`
- AND `#details-civil-dawn` lies above `#details-whole-day`
- AND `#details-whole-day` lies above `#details-time-zone`
- AND `#details-whole-day` and `#details-civil-dawn` share their left edge

### Requirement: UI-18 Information panel layout – fit
With the details collapsed, at the default text size, in portrait windows of at least 360 × 800 pt with a bottom inset of at most 34 pt, the panel MUST fit without scrolling with a headline of up to two lines.

#### Scenario: The collapsed panel fits a 360 × 800 window with a long headline
@web
- GIVEN the device's time zone is `America/New_York`
- AND the current time is 2025-03-09 12:00
- AND the horizon at Interlaken is complete at 0° in every direction
- AND the window is 360 × 800 pt with the insets T 24 pt and B 34 pt
- AND the app is launched showing Interlaken at map zoom 12
- THEN the content of `#sun-panel` does not scroll

#### Scenario: The collapsed panel fits the default window
@android @ios @web
- GIVEN the device's time zone is `America/New_York`
- AND the current time is 2025-03-09 12:00
- AND the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN the content of `#sun-panel` does not scroll
- AND `#details-toggle` is fully visible

### Requirement: UI-19 Time tape look
In the time tape (TIME-8, TIME-9) the strip MUST be coloured per step (UI-34, UI-35), with the hour ticks and their labels below it; the needle is a fixed Ink line at the tape's horizontal centre with a Sun marker at its top, drawn over the strip and the ticks and not crossing the hour labels. The strip, ticks and labels move under the needle and are clipped at the tape's ends. Beyond the selected day's first and last step the tape MUST show the panel's surface.

#### Scenario: The strip shows sun and night in their colours
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN the pixel at the time tape at 11:00 is #FFC400
- WHEN the user selects the time 17:30
- THEN the pixel at the time tape at 19:00 is #0E1B2C

#### Scenario: Steps not computed yet are Fog while night is known at once
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- THEN the pixel at the time tape at 11:00 is #E1E6EB
- WHEN the user selects the time 17:30
- THEN the pixel at the time tape at 16:00 is #E1E6EB
- AND the pixel at the time tape at 19:00 is #0E1B2C

#### Scenario: Before the day's first step the tape shows the panel's surface
@android @ios @web
- GIVEN the current time is 2025-12-21 00:30
- AND the app is launched showing Interlaken at map zoom 12
- THEN the pixel at 70 pt left of the time tape's needle is #FFFFFF
- AND the pixel at 61 pt right of the time tape's needle is #0E1B2C

### Requirement: UI-19 Time tape look – scale
The time tape's scale MUST be 70 pt per hour (±1 pt).

#### Scenario: A drag of 140 pt moves the tape by two hours
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user drags the time tape 140 pt left
- THEN `#selected-time` shows `14:00`
- WHEN the user drags the time tape 35 pt right
- THEN `#selected-time` shows `13:30`

### Requirement: UI-20 First-run hint card
The first-run hint MUST be the top card (UI-14, UI-17), as UI-12 specifies. It MUST hold, from top to bottom: the text of MAP-14; the two attribution lines of ABOUT-1 with their links, broken as UI-50 specifies; and a row with the button `Got it` at its right end, a primary button (UI-38).

#### Scenario: The hint holds its text, the attribution lines and Got it in this order
@android @ios @web
- GIVEN the app is launched
- THEN `#first-run-hint` shows `Drag the map or tap a point to place the crosshair. Drag the timeline to change the time. Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap <licence> Elevation: © Mapterhorn and its sources Got it` where:
  | placeholder | value    |
  | licence     | any text |
- AND `#first-run-hint` lies below `#overlay-toggle`

#### Scenario: The hint's links open their addresses
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `OpenTopoMap` in `#first-run-hint`
- THEN the address `https://opentopomap.org` is opened outside the app
- WHEN the user taps `CC-BY-SA` in `#first-run-hint`
- THEN the address `https://creativecommons.org/licenses/by-sa/3.0/` is opened outside the app
- AND `#first-run-hint` is shown

#### Scenario: Got it is a primary button
@android @ios @web
- GIVEN the app is launched
- THEN the background of `#first-run-hint-got-it` is #FFC400
- AND the foreground of `#first-run-hint-got-it` is #14202B
- AND `#first-run-hint-got-it` is announced as a button

### Requirement: UI-21 Debug box
The debug box (DEBUG-2) MUST be the last item of the top column (compact layout) or of the left column's top group (wide layout), as UI-12 specifies. It is as wide as its longest line, at most the column; longer lines wrap. Its height MUST be at most the room UI-14 or UI-17 leaves: lines that do not fit are cut off at the bottom, the box does not scroll, and when not even one line fits the box is not shown.

#### Scenario: The debug box shows one value per line below row 2
@android @ios @web
- GIVEN the window is 440 × 956 pt
- AND the stored settings are:
  | setting        | value     |
  | Timings        | on        |
  | First-run hint | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN 5 s pass
- THEN `#debug-box` lies below `#overlay-toggle`
- AND `#debug-box` and `#coordinates-label` share their left edge
- AND `#debug-box` shows the lines:
  | line                    |
  | Horizon <t> (tiles <u>) |
  | Sun periods <s>         |
  | Grid –                  |
  | Day –                   |

#### Scenario: With all groups on the debug box takes at most the room left
@android @ios @web
- GIVEN the stored settings are:
  | setting         | value     |
  | Timings         | on        |
  | Tiles           | on        |
  | Day state       | on        |
  | Agreement check | on        |
  | First-run hint  | dismissed |
- AND the app is launched
- WHEN 5 s pass
- THEN `#debug-box` is shown
- AND `#debug-box` lies below `#overlay-toggle`
- AND the floating elements are at least 8 pt apart and do not overlap
- AND no floating element lies within 8 pt of the crosshair's box

#### Scenario: The debug box is not shown where not one line fits
@web
- GIVEN the window is 640 × 300 pt with the insets L 48 pt
- AND the stored settings are:
  | setting        | value     |
  | Timings        | on        |
  | First-run hint | dismissed |
- AND the app is launched
- WHEN 5 s pass
- THEN the compact layout is shown
- AND `#debug-box` is not shown
- WHEN the window is 400 × 850 pt
- THEN `#debug-box` is shown

#### Scenario: The debug box with all groups on cannot be scrolled
@android @ios @web
- GIVEN the window is 375 × 667 pt
- AND the text size is 160 %
- AND the stored settings are:
  | setting         | value     |
  | Timings         | on        |
  | Tiles           | on        |
  | Day state       | on        |
  | Agreement check | on        |
  | First-run hint  | dismissed |
- AND the app is launched
- WHEN 5 s pass
- THEN `#debug-box` is shown
- AND `#debug-box` cannot be scrolled

### Requirement: UI-22 Transient notices
The location notices (LOC-8) MUST be drawn above every other element of the map screen except dialogs, horizontally centred in the safe area, above the information panel in the compact layout and at the bottom of the safe area in the wide layout, in front of the panel and the buttons, which they may cover while shown. A notice MUST NOT block the map.

#### Scenario: A location notice sits above the panel in the compact layout
@android @ios @web
- GIVEN the app's location access is refused for good
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN the compact layout is shown
- AND `#location-notice` is fully visible
- AND `#location-notice` lies above `#sun-panel`

#### Scenario: A location notice is in front at the bottom in the wide layout
@android @ios @web
- GIVEN the app's location access is refused for good
- AND the device is rotated to landscape
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN the wide layout is shown
- AND `#location-notice` is fully visible
- AND `#location-notice` lies below `#overlay-toggle`

#### Scenario: A location notice does not block the map
@android @ios @web
- GIVEN the app's location access is refused for good
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN `#location-notice` is shown
- WHEN the user drags the map 100 pt left
- THEN the map centre is 46.6863° N, 7.8804° E (±0.0002°)

### Requirement: UI-23 Layout properties
At the default text size, in every window at least 360 pt wide, floating elements (UI-12) MUST be at least 8 pt apart and MUST NOT overlap, measured between their visible bounds (for the attribution button, its circle; shadows aside), and their touch boxes MUST NOT overlap; only transient notices (UI-22) and dialogs cover other elements.

#### Scenario: Floating elements keep apart in the default window with the hint, the offline notice and the debug box
@android @ios @web
- GIVEN the stored settings are:
  | setting | value |
  | Timings | on    |
- AND the device is offline
- AND the app is launched showing Interlaken at map zoom 10
- THEN the floating elements are at least 8 pt apart and do not overlap

#### Scenario: Floating elements keep apart in the wide layout with the status card
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the device is offline
- AND the device is rotated to landscape
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- AND 5 s pass
- THEN the floating elements are at least 8 pt apart and do not overlap

#### Scenario: Floating elements keep apart in a 360 pt wide window
@android @web
- GIVEN the window is 360 × 800 pt
- AND the device is offline
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the floating elements are at least 8 pt apart and do not overlap

### Requirement: UI-23 Layout properties – column edges
At the default text size, in every window at least 360 pt wide, the items of a column MUST share its edges: each item of the top column (compact layout) or of a column's top group (wide layout) starts at the column's left edge; row 1, with the Settings button at its right end, and the items as wide as the column end at its right edge; and the location button ends at its column's right edge.

#### Scenario: The items of the top column share its edges
@android @ios @web
- GIVEN the window is 440 × 956 pt
- AND the first-run hint has been dismissed
- AND the device is offline
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#overlay-toggle` and `#coordinates-label` share their left edge
- AND `#overlay-status-card` and `#coordinates-label` share their left edge
- AND `#offline-notice` and `#coordinates-label` share their left edge
- AND `#attribution` and `#coordinates-label` share their left edge
- AND `#overlay-toggle` and `#settings-button` share their right edge
- AND `#attribution` and `#settings-button` share their right edge
- AND `#location-button` and `#settings-button` share their right edge

#### Scenario: The items of the wide layout's columns share their edges
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the device is rotated to landscape
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#attribution` and `#coordinates-label` share their left edge
- AND `#attribution` and `#settings-button` share their right edge
- AND `#overlay-status-card` and `#overlay-toggle` share their left edge
- AND `#location-button` and `#overlay-toggle` share their right edge

### Requirement: UI-23 Layout properties – crosshair's box
At the default text size, in every window at least 360 pt wide, floating elements MUST NOT cover the crosshair's box (UI-15) or come within 8 pt of it. Within the box and this margin, nothing but the crosshair, the sun line, and the position dot with its accuracy circle MUST be drawn over the overlay, transient notices and dialogs aside.

#### Scenario: No floating element comes near the crosshair's box in portrait and in landscape
@android @ios @web
- GIVEN the stored settings are:
  | setting | value |
  | Timings | on    |
- AND the device is offline
- AND the app is launched
- THEN no floating element lies within 8 pt of the crosshair's box
- WHEN the device is rotated to landscape
- THEN no floating element lies within 8 pt of the crosshair's box

#### Scenario: No floating element comes near the crosshair's box in a small phone window
@android @ios @web
- GIVEN the window is 375 × 667 pt
- AND the device is offline
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN no floating element lies within 8 pt of the crosshair's box

#### Scenario: Only the overlay shows around the crosshair besides the crosshair and the sun line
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
- THEN the overlay shows shade around 20 pt above the crosshair
- AND the overlay shows shade around 20 pt below the crosshair
- AND the overlay shows shade around 20 pt left of the crosshair
- AND the overlay shows shade around 20 pt right of the crosshair

### Requirement: UI-23 Layout properties – sun line and texts
At the default text size, in every window at least 360 pt wide, the sun line MUST be covered only where it is 40 pt long and passes under an element (UI-16), and by transient notices and dialogs. Texts MUST NOT be truncated or cut off, except the debug box's lower lines (UI-21); what does not fit scrolls or gives way as UI-14, UI-17 and UI-18 specify.

#### Scenario: No text is truncated with the hint, the offline notice and the debug box shown
@android @web
- GIVEN the stored settings are:
  | setting | value |
  | Timings | on    |
- AND the device is offline
- AND the app is launched showing Interlaken at map zoom 12
- THEN no text on the screen is truncated or cut off

#### Scenario: No text is truncated in the wide layout
@android @web
- GIVEN the window is 1280 × 800 pt
- AND the device is offline
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN no text on the screen is truncated or cut off

#### Scenario: The sun line keeps its nominal length where nothing lies in its way
@android @ios @web
- GIVEN the window is 874 × 402 pt
- AND the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- THEN the sun line is 120.6 pt long (±20.1 pt)
- AND `#sunshine-headline` is fully visible

### Requirement: UI-23 Layout properties – low windows
In a window too low for row 1, row 2 and the offline notice to end 8 pt above the crosshair's box, these three MUST keep their size and place, and only they may come nearer to the box, and cover it where the window is lower still.

#### Scenario: In a very low window row 1, row 2 and the offline notice keep their size
@web
- GIVEN the window is 640 × 300 pt with the insets L 48 pt
- AND the device is offline
- AND the app is launched
- THEN the compact layout is shown
- AND `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND `#offline-notice` is fully visible
- AND `#settings-button` is 48 × 48 pt
- AND `#coordinates-label` lies above `#overlay-toggle` at least 8 pt apart
- AND `#overlay-toggle` lies above `#offline-notice` at least 8 pt apart

#### Scenario: In a low square window row 1, row 2 and the offline notice keep their size and place
@android @web
- GIVEN the window is 360 × 360 pt
- AND the device is offline
- AND the app is launched
- THEN the compact layout is shown
- AND `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND `#offline-notice` is fully visible
- AND `#settings-button` is 48 × 48 pt
- AND `#coordinates-label` lies above `#overlay-toggle` at least 8 pt apart
- AND `#overlay-toggle` lies above `#offline-notice` at least 8 pt apart

#### Scenario: Manual check: in a low iPad window row 1, row 2 and the offline notice keep their size
@ios
- GIVEN an iPad with Stage Manager, the app's window resized so that the compact layout is shown and made as low as the platform allows, the device offline, at the default text size
- WHEN the user looks at the top column
- THEN row 1, row 2 and the offline notice are shown whole at their usual size and in their usual order, each 8 pt apart, and only they come near or over the crosshair's box

### Requirement: UI-23 Layout properties – reference window
In a portrait window of 360 × 800 pt with T = 24 pt and B = 34 pt, the top column MUST show whole every combination of its items that can be shown together, the debug box aside, and the panel MUST fit as UI-18 requires.

#### Scenario: The status card, the offline notice and the attribution card fit whole in the reference window
@web
- GIVEN the window is 360 × 800 pt with the insets T 24 pt and B 34 pt
- AND the first-run hint has been dismissed
- AND the device is offline
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#overlay-status-card` is fully visible
- AND the content of `#overlay-status-card` does not scroll
- AND `#offline-notice` is fully visible
- AND `#attribution` is fully visible
- AND the content of `#attribution` does not scroll
- AND the content of `#sun-panel` does not scroll

#### Scenario: The offline notice and the first-run hint fit whole in the reference window
@web
- GIVEN the window is 360 × 800 pt with the insets T 24 pt and B 34 pt
- AND the device is offline
- AND the app is launched
- THEN `#offline-notice` is fully visible
- AND `#first-run-hint` is fully visible
- AND the content of `#first-run-hint` does not scroll
- AND the content of `#sun-panel` does not scroll

#### Scenario: The top column's items fit whole in a larger phone window
@android @ios @web
- GIVEN the window is 440 × 956 pt
- AND the first-run hint has been dismissed
- AND the device is offline
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the content of `#overlay-status-card` does not scroll
- AND the content of `#attribution` does not scroll
- AND `#offline-notice` is fully visible
- AND the content of `#sun-panel` does not scroll

### Requirement: UI-24 Narrow windows
At the default text size, in a compact window 360 pt wide without side insets, the coordinates of 46.6863° N, 7.8632° E MUST fit on one line in each of the three formats (MAP-10), and `Off` and `Sun & shade` MUST each fit on one line of the overlay toggle. In every wide layout, `Off` and `Sun & shade` MUST each fit on one line too.

#### Scenario: In a 360 pt window the toggle labels fit on one line and the decimal coordinates are whole
@android @web
- GIVEN the window is 360 × 800 pt
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#coordinates-text` shows `46.6863° N, 7.8632° E` with each number ±0.0001
- AND no text on the screen is truncated or cut off
- AND `#overlay-option-off` wraps into the lines:
  | line |
  | Off  |
- AND `#overlay-option-sun-shade` wraps into the lines:
  | line        |
  | Sun & shade |

#### Scenario: In a 360 pt window the coordinates in degrees, minutes and seconds are whole
@android @web
- GIVEN the window is 360 × 800 pt
- AND the stored settings are:
  | setting     | value                     |
  | Coordinates | Degrees, minutes, seconds |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#coordinates-text` shows `46°41′10.7″ N, 7°51′47.5″ E` with each number ±0.5
- AND no text on the screen is truncated or cut off

#### Scenario: In a 360 pt window the LV95 coordinates are whole
@android @web
- GIVEN the window is 360 × 800 pt
- AND the stored settings are:
  | setting     | value           |
  | Coordinates | Swiss grid LV95 |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#coordinates-text` shows `2'632'<e>, 1'170'<n>` where:
  | placeholder | value | tolerance |
  | e           | 479   | ±8        |
  | n           | 652   | ±11       |
- AND no text on the screen is truncated or cut off

#### Scenario: In the narrowest wide layout the toggle labels fit on one line
@android @web
- GIVEN the window is 600 × 960 pt
- AND the app is launched
- THEN the wide layout is shown
- AND `#overlay-option-off` wraps into the lines:
  | line |
  | Off  |
- AND `#overlay-option-sun-shade` wraps into the lines:
  | line        |
  | Sun & shade |

#### Scenario: Manual check: on the narrowest iPhone the coordinates and the toggle labels fit on one line
@ios
- GIVEN an iPhone simulator of 375 × 667 pt in portrait at the default text size, showing 46.6863° N, 7.8632° E
- WHEN the user chooses each of `Decimal`, `Degrees, minutes, seconds` and `Swiss grid LV95` for `Coordinates`, then rotates the device to landscape
- THEN in portrait the coordinates stand on one line in each format, and in both orientations `Off` and `Sun & shade` each stand on one line of the toggle

### Requirement: UI-25 Nothing else on the map
The map screen MUST NOT show zoom buttons, a compass, a scale bar or a map provider's logo. Its only attribution MUST be the attribution card and its button (UI-50), or the first-run hint holding the same lines (UI-20).

#### Scenario: The map screen shows only its own controls with the attribution card
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- THEN the screen holds no control other than `#map`, `#coordinates-label`, `#settings-button`, `#location-button`, `#overlay-toggle`, `#attribution` and `#sun-panel`
- AND `+` is not shown
- AND `-` is not shown

#### Scenario: Once the card collapses only the attribution button remains
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- WHEN 5 s pass
- THEN `#attribution` is not shown
- AND the screen holds no control other than `#map`, `#coordinates-label`, `#settings-button`, `#location-button`, `#overlay-toggle`, `#attribution-button` and `#sun-panel`

#### Scenario: Nothing else appears at the highest and the lowest map zoom
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 17
- WHEN 5 s pass
- THEN the screen holds no control other than `#map`, `#coordinates-label`, `#settings-button`, `#location-button`, `#overlay-toggle`, `#attribution-button` and `#sun-panel`
- WHEN the app is closed
- AND the app is launched showing Interlaken at map zoom 5
- AND 5 s pass
- THEN the map zoom is 5
- AND the screen holds no control other than `#map`, `#coordinates-label`, `#settings-button`, `#location-button`, `#overlay-toggle`, `#attribution-button` and `#sun-panel`

### Requirement: UI-50 Map attribution
The attribution card and the attribution button of ABOUT-1 MUST look as UI-12 specifies. The card MUST be the top card (UI-14, UI-17) and hold the two lines of ABOUT-1, its links underlined. A line that does not fit SHOULD break right after the `|` of its separator; a part that still does not fit MUST wrap between words.

#### Scenario: The attribution card holds the two lines as the top card
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN `#attribution` shows `Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap <licence> Elevation: © Mapterhorn and its sources` where:
  | placeholder | value    |
  | licence     | any text |
- AND `#attribution` lies below `#overlay-toggle`
- AND `#attribution` and `#coordinates-label` share their left edge

#### Scenario: The attribution card's lines wrap without being cut off
@android @web
- GIVEN the first-run hint has been dismissed
- AND the window is 360 × 800 pt
- AND the app is launched
- THEN `#attribution` is fully visible
- AND no text on the screen is truncated or cut off

#### Scenario: The attribution card's links are underlined
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN `#attribution` is shown
- AND `OpenStreetMap` is underlined
- AND `OpenTopoMap` is underlined
- AND `CC-BY-SA` is underlined
- AND `Mapterhorn` is underlined

### Requirement: UI-50 Map attribution – when the card is shown
The attribution card MUST be shown as ABOUT-1 specifies, unless the first-run hint is shown, which holds the same lines (UI-20, MAP-14). Taps on the card and its links MUST NOT collapse it. Time spent on pages MUST count towards the 5 s (UI-3). After `Got it` the attribution MUST be collapsed.

#### Scenario: Taps on the card and its links do not collapse it
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN the user taps `CC-BY-SA` in `#attribution`
- THEN the address `https://creativecommons.org/licenses/by-sa/3.0/` is opened outside the app
- AND `#attribution` is shown
- WHEN the user taps `#attribution`
- THEN `#attribution` is shown
- WHEN the clock reaches 5.5 s
- THEN `#attribution` is not shown

#### Scenario: After Got it the attribution is collapsed
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#first-run-hint-got-it`
- THEN `#first-run-hint` is not shown
- AND `#attribution` is not shown
- AND `#attribution-button` is shown

#### Scenario: Time spent on the Search page counts towards the card's 5 s
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN the user taps `#coordinates-label`
- AND the clock reaches 7 s
- AND the user goes back
- THEN `#attribution` is not shown
- AND `#attribution-button` is shown

#### Scenario: The first map gesture collapses the card
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user drags the map 100 pt left
- THEN `#attribution` is not shown
- AND `#attribution-button` is shown

### Requirement: UI-50 Map attribution – page loads of the website
Web: the attribution card MUST be shown expanded at every page load.

#### Scenario: On the website a reload shows the card expanded again
@web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN 5 s pass
- THEN `#attribution` is not shown
- WHEN the user reloads the page
- THEN `#attribution` is shown
- AND `#attribution-button` is not shown

### Requirement: UI-50 Map attribution – button
The attribution button MUST be shown while the card is collapsed and no first-run hint is shown, and at once while the card or the first-run hint is not shown for lack of room (UI-14, UI-17), so that ABOUT-1's example holds; its place is in UI-14 and UI-17. After a tap on it (ABOUT-1), the 5 s MUST count from the tap.

#### Scenario: The attribution button is not shown while the card is expanded
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN `#attribution` is shown
- AND `#attribution-button` is not shown

#### Scenario: The attribution button is not shown while the first-run hint is shown
@android @ios @web
- GIVEN the app is launched
- WHEN 6 s pass
- THEN `#first-run-hint` is shown
- AND `#attribution-button` is not shown
- WHEN the user taps `#first-run-hint-got-it`
- THEN `#attribution-button` is shown

#### Scenario: A tap on the attribution button shows the card for 5 s from the tap
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN the clock reaches 7 s
- AND the user taps `#attribution-button`
- THEN `#attribution` is shown
- AND `#attribution-button` is not shown
- WHEN the clock reaches 11.5 s
- THEN `#attribution` is shown
- WHEN the clock reaches 12.5 s
- THEN `#attribution` is not shown
- AND `#attribution-button` is shown

#### Scenario: In a window too low for the attribution card the button is shown at once
@web
- GIVEN the first-run hint has been dismissed
- AND the window is 640 × 300 pt with the insets L 48 pt
- AND the app is launched
- THEN `#attribution` is not shown
- AND `#attribution-button` is shown

### Requirement: UI-51 State badge
The state badge (SUN-6) MUST keep one width whatever its text, that of `Unknown` at the current text size, so that the headline does not move when the state changes; its text is centred.

#### Scenario: The headline stays beside the badge while the state changes from computing to sun
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `…`
- AND `#sun-state` lies left of `#sunshine-headline`
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#sun-state` shows `Sun`
- AND `#sun-state` lies left of `#sunshine-headline`

#### Scenario: The badge keeps its bounds while the state changes from computing to sun
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `…`
- WHEN the bounds of `#sun-state` are noted as `computing`
- AND every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#sun-state` shows `Sun`
- AND `#sun-state` has the bounds noted as `computing`
- AND `#sun-state` lies left of `#sunshine-headline`

#### Scenario: The badge of Unknown and the badge of Sun have the same bounds
@android @ios @web
- GIVEN the device is offline
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Unknown`
- WHEN the bounds of `#sun-state` are noted as `unknown`
- AND 2 s pass
- AND the device goes online
- AND 5 s pass
- THEN `#sun-state` shows `Sun`
- AND `#sun-state` has the bounds noted as `unknown`

### Requirement: UI-51 State badge – colours
The state badge MUST show `Sun` in Ink on Sun without an outline, `Shade` in Paper on Shade without an outline, `Night` in Paper on Night without an outline, `Unknown` in Ink on Fog with an Ink outline, and `…` in Ink on Fog without an outline.

#### Scenario: The Sun badge is Ink on Sun
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Sun`
- AND the background of `#sun-state` is #FFC400
- AND the foreground of `#sun-state` is #14202B

#### Scenario: The Shade badge is Paper on Shade
@android @ios @web
- GIVEN the terrain around Interlaken is:
  | part   | from | to   | azimuths  | height |
  | ground |      |      |           | 500 m  |
  | sector | 1 km | 2 km | 160°–190° | at 30° |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Shade`
- AND the background of `#sun-state` is #3A6496
- AND the foreground of `#sun-state` is #FFFFFF

#### Scenario: The Night badge is Paper on Night
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Night`
- AND the background of `#sun-state` is #0E1B2C
- AND the foreground of `#sun-state` is #FFFFFF

#### Scenario: The Unknown badge is Ink on Fog
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Unknown`
- AND the background of `#sun-state` is #E1E6EB
- AND the foreground of `#sun-state` is #14202B

#### Scenario: The computing badge is Ink on Fog
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `…`
- AND the background of `#sun-state` is #E1E6EB
- AND the foreground of `#sun-state` is #14202B
