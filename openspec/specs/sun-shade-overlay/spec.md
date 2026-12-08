# sun-shade-overlay Specification

## Purpose

The Sun & shade overlay of the visible area: cells, their states, drawing, updates, the background day, kept days and the shade resolution (spec/SPEC.md 3.7).

## Requirements

### Requirement: SHADE-1 Cells
While the overlay shows `Sun & shade` at map zoom 11 or more, the app MUST divide the visible area (DOM-13) into cells and give every cell one state: sun, shade or unknown. Each cell SHALL be a square whose side is at most the `Sun & shade` cell size of the shade resolution, measured at the map scale of the area's centre; the cells cover every point of the visible area and reach at most one cell beyond it. Proven by the case ref-57.

#### Scenario: Case ref-57 proves SHADE-1
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-57`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: The cells cover the visible area up to its top corner and its side
- **PLATFORMS** @android @ios @web
- **GIVEN** the window is 400 × 850 pt
- **AND** the stored last view is 71.5, 25.0 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** the overlay is drawn "shade" at -196 pt right and -421 pt down from the crosshair
- **AND** the overlay is drawn "shade" at 196 pt right and -300 pt down from the crosshair
- **AND** the overlay is drawn "shade" at -150 pt right and -125 pt down from the crosshair
- **AND** the overlay is drawn "shade" at 150 pt right and -125 pt down from the crosshair

### Requirement: SHADE-2 Sun position used for a cell
A cell's state MUST be decided with the sun's azimuth and upper edge (DOM-21, DOM-22) at the selected instant at one reference point: the centre of the area the cell was computed for, normally the map centre when its computation started. All cells of one area SHALL use the same reference point; a reused cell (SHADE-14) uses its own area's. At map zoom 11 or more this sun position SHALL equal the map centre's at most 2 min away. Proven by the cases ref-58-overlay and ref-59-overlay.

#### Scenario: Case ref-58-overlay proves SHADE-2
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-58-overlay`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-59-overlay proves SHADE-2
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-59-overlay`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

### Requirement: SHADE-3 Terrain horizon of a sample point
A cell's horizon MUST be the horizon angle (DOM-24) of its sample point in the sun's direction, with the eye, curvature, refraction and sampling of HOR-2 to HOR-4. Its data SHALL be of zoom z_v = min(14, ⌊map zoom⌋ + 2) in the computed area and up to 1.5 km beyond, then 12 to 6 km, 11 to 25 km and 10 to 150 km beyond, or the next coarser published zoom. Proven by the cases ref-50-cell-sun, ref-50-cell-unknown, ref-53, ref-54-shade and ref-54-sun.

#### Scenario: Case ref-50-cell-sun proves SHADE-3
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-50-cell-sun`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-50-cell-unknown proves SHADE-3
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-50-cell-unknown`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-53 proves SHADE-3
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-53`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-54-shade proves SHADE-3
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-54-shade`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-54-sun proves SHADE-3
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-54-sun`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: At map zoom 12 the cells read their ground from DEM zoom 14
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **AND** the recorded requests are cleared
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** an elevation tile of zoom 14 was requested
- **AND** no elevation tile of zoom 13 was requested
- **AND** the overlay is drawn "sun" at -150 pt right and -125 pt down from the crosshair

#### Scenario: At map zoom 11.5 the cells read their ground from DEM zoom 13
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the stored last view is 46.6863, 7.8632 at zoom 11.5
- **AND** the app is launched
- **AND** the app settles
- **AND** the recorded requests are cleared
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** an elevation tile of zoom 13 was requested
- **AND** no elevation tile of zoom 14 was requested
- **AND** the overlay is drawn "sun" at -150 pt right and -125 pt down from the crosshair

#### Scenario: Where zoom 14 is not published the cells use zoom 13
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** every elevation tile of zoom 14 is answered with status 404
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** an elevation tile of zoom 13 was requested
- **AND** "overlay-layer" is shown
- **AND** the overlay is drawn "sun" at -150 pt right and -125 pt down from the crosshair
- **AND** the overlay is drawn "sun" at 150 pt right and -125 pt down from the crosshair

### Requirement: SHADE-4 State of a cell
A cell's state MUST be the sunshine state (DOM-26; PSUN-2, PSUN-3) at its sample point, with the sun of SHADE-2 and the horizon of SHADE-3; the horizon SHALL be incomplete where a tile it needs is unavailable, with the bounds of HOR-6 and HOR-7. A cell whose sample-point ground height cannot be obtained MUST be unknown. Proven by the cases ref-50-cell-sun, ref-50-cell-unknown, ref-53, ref-54-shade, ref-54-sun, ref-55-shade, ref-55-sun, ref-58-overlay and ref-59-overlay.

#### Scenario: Case ref-50-cell-sun proves SHADE-4
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-50-cell-sun`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-50-cell-unknown proves SHADE-4
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-50-cell-unknown`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-53 proves SHADE-4
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-53`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-54-shade proves SHADE-4
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-54-shade`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-54-sun proves SHADE-4
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-54-sun`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-55-shade proves SHADE-4
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-55-shade`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-55-sun proves SHADE-4
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-55-sun`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-58-overlay proves SHADE-4
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-58-overlay`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-59-overlay proves SHADE-4
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-59-overlay`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Flat ground at noon is sun in every cell
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at 500.0 m
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** "overlay-layer" is shown
- **AND** the overlay is drawn "sun" at -150 pt right and -125 pt down from the crosshair
- **AND** the overlay is drawn "sun" at 150 pt right and -125 pt down from the crosshair
- **AND** the overlay is drawn "sun" at -196 pt right and -421 pt down from the crosshair

#### Scenario: After sunset, before the night step, flat ground is terrain shade
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at 500.0 m
- **AND** the current time is "2025-12-21 16:55"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** the overlay is drawn "shade" at -150 pt right and -125 pt down from the crosshair
- **AND** the overlay is drawn "shade" at 150 pt right and -125 pt down from the crosshair

#### Scenario: A cell whose ground height cannot be obtained is unknown
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile of zoom 14 is answered with status 503
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** the overlay is drawn "unknown" at -150 pt right and -125 pt down from the crosshair
- **AND** the overlay is drawn "unknown" at 150 pt right and -125 pt down from the crosshair

### Requirement: SHADE-5 Night
When the sun's upper edge at the reference point is below −3.5°, every cell whose sample point lies where the height bound H (DOM-25) is 4810 m MUST be shade if its ground is known, else unknown; other cells follow SHADE-4. For them the app MUST NOT request elevation tiles other than those of zoom z_v covering the computed area grown by one cell side and one pixel of z_v, or their ELEV-4 fallbacks. Proven by the cases ref-55-shade, ref-56, ref-64-z12 and ref-64-z17.

#### Scenario: Case ref-55-shade proves SHADE-5
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-55-shade`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-56 proves SHADE-5
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-56`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-64-z12 proves SHADE-5
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-64-z12`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-64-z17 proves SHADE-5
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-64-z17`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: A day that is night at every step reads only the ground tiles of zoom z_v
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 71.5, 25.0 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the Sun & shade day is complete
- **THEN** the overlay is drawn "shade" at -150 pt right and -125 pt down from the crosshair
- **AND** the strip states from "00:00" to "23:55" are "night"
- **AND** an elevation tile of zoom 14 was requested
- **AND** no elevation tile of zoom 13 was requested
- **AND** no elevation tile of zoom 11 was requested
- **AND** no elevation tile of zoom 10 was requested

#### Scenario: At night a cell whose ground height is unknown is unknown
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile of zoom 14 is answered with status 503
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 71.5, 25.0 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** the overlay is drawn "unknown" at -150 pt right and -125 pt down from the crosshair
- **AND** the overlay is drawn "unknown" at 150 pt right and -125 pt down from the crosshair

### Requirement: SHADE-6 Agreement with the point's sunshine
For at least 99.5 % of the cells at map zoom 12 or more, and 99 % at map zoom 11 to 12, a cell's state MUST equal the point sunshine state (PSUN-2) at its sample point with the sun position of SHADE-2, also when elevation tiles are unavailable. At the crosshair the overlay and the panel SHALL be separate results that agree except within one cell of a shadow edge; the panel is authoritative. Proven by the cases ref-58-overlay, ref-59-overlay and ref-65.

#### Scenario: Case ref-58-overlay proves SHADE-6
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-58-overlay`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-59-overlay proves SHADE-6
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-59-overlay`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-65 proves SHADE-6
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-65`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: At Interlaken at 15:00 the panel and the cell under the crosshair are shade
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-INT" are served
- **AND** the elevation tiles of the set "T-INT-O" are served
- **AND** the current time is "2025-12-21 15:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** the state badge shows the state "shade"
- **AND** the strip state at "15:00" is "shade"

#### Scenario: At Interlaken at 12:00 the panel and the cell under the crosshair are sun
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-INT" are served
- **AND** the elevation tiles of the set "T-INT-O" are served
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** the state badge shows the state "sun"
- **AND** the strip state at "12:00" is "sun"

#### Scenario: On flat ground the agreement check finds every checked cell in agreement
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at 500.0 m
- **AND** the stored setting "Agreement check" is "on"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** the text of "debug-box" becomes "Agreement 50 of 50 cells (100 %)" within 60.0 s

### Requirement: SHADE-7 Coverage and zoom range
While `Sun & shade` is selected at map zoom 11 or more, the app MUST show every cell of the visible area once computed and MUST NOT limit the number of cells or leave any part out because of the amount of work. Below map zoom 11 it MUST NOT draw an overlay, the status card MUST show `Zoom in to see sun and shade`, and no overlay computation and no elevation tile request for one SHALL take place.

#### Scenario: Below map zoom 11 the status card asks to zoom in and no overlay is drawn
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the stored last view is 71.5, 25.0 at zoom 10.9
- **AND** the app is launched
- **AND** the app settles
- **AND** the recorded requests are cleared
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** the text of "overlay-notice" is "Zoom in to see sun and shade"
- **AND** the text of "overlay-status-card" is "Zoom in to see sun and shade Shade Unknown"
- **AND** "overlay-layer" is not shown
- **AND** the pixel at 50, 300 pt has the colour "#FFFFFF" within 2 per channel
- **AND** no request was sent to "tiles.mapterhorn.com"

#### Scenario: Zooming out below 11 removes the overlay
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 71.5, 25.0 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **AND** the overlay is drawn "shade" at -150 pt right and -125 pt down from the crosshair
- **WHEN** the map is centred on 71.5, 25.0 at zoom 10.5
- **AND** the app settles
- **THEN** "overlay-layer" is not shown
- **AND** the text of "overlay-notice" is "Zoom in to see sun and shade"

#### Scenario: At map zoom 11 the whole visible area is drawn, also at the finest resolution
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Shade resolution" is "Detailed"
- **AND** the stored last view is 71.5, 25.0 at zoom 11
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** "overlay-notice" is not shown
- **AND** the overlay is drawn "shade" at -196 pt right and -421 pt down from the crosshair
- **AND** the overlay is drawn "shade" at 196 pt right and -300 pt down from the crosshair
- **AND** the overlay is drawn "shade" at -150 pt right and -125 pt down from the crosshair
- **AND** the overlay is drawn "shade" at 150 pt right and -125 pt down from the crosshair

### Requirement: SHADE-8 Appearance
The overlay MUST be drawn on the map at its place in the stacking order (UI-11), fixed to the terrain, at least one pixel per pt. Shade cells SHALL be tinted Shade, sun cells untinted and unknown cells hatched (UI-35), the tint and hatching at the chosen `Overlay opacity` (±1 %), the legend opaque (UI-34). Cell edges and stripes MUST stay crisp, with no smoothing between cells and no fade between overlays. A change of `Overlay opacity` MUST NOT start any computation.

#### Scenario: A shade cell over a white map pixel at 60 % opacity
- **PLATFORMS** @android @ios @web
- **GIVEN** every map tile is served as a plain white tile
- **AND** the stored last view is 71.5, 25.0 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** the pixel at 50, 300 pt has the colour "#89A2C0" within 2 per channel
- **AND** the pixel at 350, 300 pt has the colour "#89A2C0" within 2 per channel

#### Scenario: A shade cell over a white map pixel at 30 % opacity, the legend opaque
- **PLATFORMS** @android @ios @web
- **GIVEN** every map tile is served as a plain white tile
- **AND** the stored setting "Overlay opacity" is "30 %"
- **AND** the stored last view is 71.5, 25.0 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** the pixel at 50, 300 pt has the colour "#C4D1E0" within 2 per channel
- **AND** the pixel of "legend-shade" at 8, 8 pt has the colour "#3A6496" within 2 per channel

#### Scenario: Unknown cells carry the hatching at the chosen opacity
- **PLATFORMS** @android @ios @web
- **GIVEN** every map tile is served as a plain white tile
- **AND** every elevation tile of zoom 14 is answered with status 503
- **AND** the stored last view is 71.5, 25.0 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** the overlay is drawn "unknown" at -150 pt right and -125 pt down from the crosshair
- **AND** the overlay is drawn "unknown" at 150 pt right and -125 pt down from the crosshair

#### Scenario: A change of the opacity shows at once without any computation
- **PLATFORMS** @android @ios @web
- **GIVEN** every map tile is served as a plain white tile
- **AND** the stored last view is 71.5, 25.0 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the Sun & shade day is complete
- **AND** the recorded requests are cleared
- **WHEN** the user taps "settings-button"
- **AND** the user moves the slider "setting-overlay-opacity" to "30 %"
- **AND** the user goes back
- **THEN** the pixel at 50, 300 pt has the colour "#C4D1E0" within 2 per channel
- **AND** "overlay-notice" is not shown
- **AND** the text of "tape-progress" is "100 %"
- **AND** no request was sent to "tiles.mapterhorn.com"

#### Scenario: The overlay moves with the map during a drag
- **PLATFORMS** @android @ios @web
- **GIVEN** every map tile is served as a plain white tile
- **AND** the stored last view is 71.5, 25.0 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **WHEN** the user drags the map by 100 pt right and 0 pt down and keeps the finger down
- **THEN** the pixel at 50, 300 pt has the colour "#FFFFFF" within 2 per channel
- **AND** the pixel at 350, 300 pt has the colour "#89A2C0" within 2 per channel

#### Scenario: Manual check: cell edges stay crisp and overlays replace each other without a fade
- **PLATFORMS** @android @ios @web
- **GIVEN** on the platform's reference device (PERF-1), online, the map centred on Lauterbrunnen, 46.5935° N, 7.9091° E, at map zoom 12, the date 2025-12-21 and the time 13:00, with `Shade resolution` `Normal`
- **WHEN** the person selects `Sun & shade`, waits until the progress reads `100 %`, takes a screenshot, and then drags the time tape slowly from 13:00 to 14:00 while recording the screen
- **THEN** zoomed in on the screenshot, every pixel of the overlay over a white map area is either untinted or the Shade tint, with no intermediate colours along the edges between shade and sun cells, each 2 pt cell spans at least 2 × 2 device pixels; and in the recording each step's overlay replaces the previous one in a single frame, with no frame that blends two overlays

### Requirement: SHADE-9 Overlay toggle
A two-way toggle MUST select what the overlay shows: `Off`, then `Sun & shade`. `Off` MUST be selected at every launch (UI-8), and the selection MUST be kept while the app runs (UI-3, UI-6, UI-7). While `Off` is selected no overlay and no status card SHALL be shown, and the app MUST NOT compute any overlay or request elevation tiles for one.

#### Scenario: Off is selected at launch
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 71.5, 25.0 at zoom 12
- **WHEN** the app is launched
- **THEN** "overlay-option-off" is selected
- **AND** "overlay-option-sun-shade" is not selected
- **AND** "overlay-status-card" is not shown
- **AND** "overlay-layer" is not shown

#### Scenario: Off is selected again at the next launch
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 71.5, 25.0 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **WHEN** the user closes the app
- **AND** the app is launched
- **THEN** "overlay-option-off" is selected
- **AND** "overlay-layer" is not shown

#### Scenario: While Off is selected no overlay tile is requested
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** "overlay-layer" is not shown
- **AND** "overlay-status-card" is not shown
- **AND** no elevation tile of zoom 14 was requested
- **AND** no elevation tile of zoom 13 was requested

#### Scenario: Selecting Off removes the overlay and the status card
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 71.5, 25.0 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **WHEN** the user taps "overlay-option-off"
- **THEN** "overlay-layer" is not shown
- **AND** "overlay-status-card" is not shown
- **AND** the pixel at 50, 500 pt has the colour "#FFFFFF" within 2 per channel

#### Scenario: The selection is kept across a page visit and a rotation
- **PLATFORMS** @android @ios
- **GIVEN** the stored last view is 71.5, 25.0 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **WHEN** the user taps "settings-button"
- **AND** the user goes back
- **AND** the device is rotated to 850 × 400 pt with the insets top 0, bottom 0, left 0 and right 0
- **AND** the app settles
- **THEN** "overlay-option-sun-shade" is selected
- **AND** "overlay-status-card" is shown

#### Scenario: On the web the selection is kept across a page visit and a window resize
- **PLATFORMS** @web
- **GIVEN** the stored last view is 71.5, 25.0 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **WHEN** the user taps "settings-button"
- **AND** the user goes back
- **AND** the window is resized to 850 × 400 pt
- **AND** the app settles
- **THEN** "overlay-option-sun-shade" is selected
- **AND** "overlay-status-card" is shown

### Requirement: SHADE-10 Status card
While `Sun & shade` is selected, a status card MUST be shown directly below the toggle, holding from top to bottom the notice, if any (SHADE-7, SHADE-11), and the legend: the swatch and label `Shade`, then the swatch and label `Unknown`. The card SHALL NOT name `Sun & shade` and MUST NOT show a progress bar; the progress is shown in the panel (TIME-17). The notices MUST appear only in the status card.

#### Scenario: Once the overlay is shown the card holds only the legend
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 71.5, 25.0 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** "overlay-status-card" is shown
- **AND** the text of "overlay-status-card" is "Shade Unknown"
- **AND** the text of "legend-shade" is "Shade"
- **AND** the text of "legend-unknown" is "Unknown"
- **AND** "overlay-notice" is not shown

#### Scenario: The computing notice stands above the legend
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "tiles.mapterhorn.com" answers every request after 30.0 s
- **AND** the stored last view is 71.5, 25.0 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** the text of "overlay-status-card" is "Computing sun and shade … Shade Unknown"
- **AND** the text of "overlay-notice" is "Computing sun and shade …"

### Requirement: SHADE-11 Updates
In `Sun & shade` the overlay of the visible area at the selected time MUST be computed again when the camera comes to rest after a move (a new map size included), at once when the selected time or date changes unless that time is already computed, at once when the shade resolution changes, and without user action when the network returns while some shown cell is unknown. A newer trigger MUST replace a running computation; after a tape drag the overlay SHALL be that of the final position.

#### Scenario: A new overlay is computed when the camera rests after a pan
- **PLATFORMS** @android @ios @web
- **GIVEN** every map tile is served as a plain white tile
- **AND** the stored last view is 71.5, 25.0 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **WHEN** the user drags the map by 100 pt right and 0 pt down
- **AND** the app settles
- **THEN** the pixel at 50, 300 pt has the colour "#89A2C0" within 2 per channel
- **AND** "overlay-notice" is not shown

#### Scenario: A new overlay is computed at once when the time changes
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at 500.0 m
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **AND** the overlay is drawn "sun" at -150 pt right and -125 pt down from the crosshair
- **WHEN** the user taps "selected-time"
- **AND** the user sets the clock dialog to "16:55"
- **AND** the user taps "time-dialog-ok"
- **AND** the app settles
- **THEN** the overlay is drawn "shade" at -150 pt right and -125 pt down from the crosshair

#### Scenario: The overlay is computed again when the network returns while cells are unknown
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at 500.0 m
- **AND** the device is offline
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **WHEN** the device is online
- **AND** the app settles
- **THEN** the overlay is drawn "sun" at -150 pt right and -125 pt down from the crosshair
- **AND** the overlay is drawn "sun" at 150 pt right and -125 pt down from the crosshair

#### Scenario: After a drag of the time tape the overlay is that of the final position
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at 500.0 m
- **AND** the current time is "2025-12-21 16:30"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **AND** the overlay is drawn "sun" at -150 pt right and -125 pt down from the crosshair
- **WHEN** the user drags "time-tape" by -70 pt right
- **AND** the app settles
- **THEN** the text of "selected-time" is "17:30"
- **AND** the overlay is drawn "shade" at -150 pt right and -125 pt down from the crosshair

### Requirement: SHADE-11 Updates: computing notice and what is shown meanwhile
At map zoom 11 or more the notice `Computing sun and shade …` MUST be shown exactly while part of the visible area lacks an overlay of the selected time and resolution. Until the area's own overlay is shown, the map MUST show: after a camera move, the previous overlay on its own terrain, new parts untinted; after a time or date change, a kept overlapping day's overlay of that time, else the previous one; after a resolution change or reconnect, the previous one; else none.

#### Scenario: At the first switch-on no overlay is shown while it is computed
- **PLATFORMS** @android @ios @web
- **GIVEN** every map tile is served as a plain white tile
- **AND** the server "tiles.mapterhorn.com" answers every request after 30.0 s
- **AND** the stored last view is 71.5, 25.0 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** the text of "overlay-notice" is "Computing sun and shade …"
- **AND** the pixel at 50, 300 pt has the colour "#FFFFFF" within 2 per channel
- **WHEN** the server "tiles.mapterhorn.com" answers normally again
- **AND** the clock advances by 30.0 s
- **AND** the app settles
- **THEN** "overlay-notice" is not shown
- **AND** the pixel at 50, 300 pt has the colour "#89A2C0" within 2 per channel

#### Scenario: During a pan the previous overlay moves with the map and new parts stay untinted
- **PLATFORMS** @android @ios @web
- **GIVEN** every map tile is served as a plain white tile
- **AND** the stored last view is 71.5, 25.0 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **WHEN** the user drags the map by 100 pt right and 0 pt down and keeps the finger down
- **THEN** the text of "overlay-notice" is "Computing sun and shade …"
- **AND** the pixel at 50, 300 pt has the colour "#FFFFFF" within 2 per channel
- **AND** the pixel at 350, 300 pt has the colour "#89A2C0" within 2 per channel
- **WHEN** the user lifts the finger
- **AND** the app settles
- **THEN** "overlay-notice" is not shown

#### Scenario: After a time change the kept day of the earlier area is shown on its own terrain
- **PLATFORMS** @android @ios @web
- **GIVEN** every map tile is served as a plain white tile
- **AND** the stored setting "Day state" is "on"
- **AND** the stored last view is 71.5, 25.0 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the Sun & shade day is complete
- **AND** the server "tiles.mapterhorn.com" answers every request after 60.0 s
- **AND** the user drags the map by 200 pt right and 0 pt down
- **AND** the app settles
- **WHEN** the user taps "selected-time"
- **AND** the user sets the clock dialog to "03:00"
- **AND** the user taps "time-dialog-ok"
- **AND** the app settles
- **THEN** line 4 of "debug-box" is "Shown earlier day"
- **AND** the text of "overlay-notice" is "Computing sun and shade …"
- **AND** the pixel at 350, 500 pt has the colour "#89A2C0" within 2 per channel
- **AND** the pixel at 50, 500 pt has the colour "#FFFFFF" within 2 per channel
- **WHEN** the server "tiles.mapterhorn.com" answers normally again
- **AND** the clock advances by 60.0 s
- **AND** the app settles
- **THEN** line 4 of "debug-box" is "Shown own day"
- **AND** the pixel at 50, 500 pt has the colour "#89A2C0" within 2 per channel

#### Scenario: After a change of the shade resolution the previous overlay stays until the new one is shown
- **PLATFORMS** @android @ios @web
- **GIVEN** every map tile is served as a plain white tile
- **AND** the stored last view is 71.5, 25.0 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **WHEN** the user taps "settings-button"
- **AND** the user taps "setting-shade-resolution"
- **AND** the user taps "choice-option-fast"
- **AND** the user goes back
- **THEN** the pixel at 50, 300 pt has the colour "#89A2C0" within 2 per channel

### Requirement: SHADE-12 The whole day in the background
Once the overlay of the selected time is shown, the app MUST compute the rest of the `Sun & shade` day (every step of the selected day, with the cell size and step of the shade resolution) in the background without blocking the interface: nearest to the selected time first, the later of two equally near first, following a changed selected time without restarting the day. Moving the tape to a computed step MUST show its overlay without `Computing sun and shade …`.

#### Scenario: The background day completes and the progress reads 100 %
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 71.5, 25.0 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the Sun & shade day is complete
- **THEN** the text of "tape-progress" is "100 %"
- **AND** the time tape strip has 288 steps

#### Scenario: Moving the tape to a computed step shows its overlay without the computing notice
- **PLATFORMS** @android @ios @web
- **GIVEN** every map tile is served as a plain white tile
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 71.5, 25.0 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the Sun & shade day is complete
- **WHEN** the user drags "time-tape" by -70 pt right
- **THEN** the text of "selected-time" is "13:00"
- **AND** "overlay-notice" is not shown
- **AND** the pixel at 50, 300 pt has the colour "#89A2C0" within 2 per channel

#### Scenario: Manual check: the day is computed outward from the selected time on at most half the cores
- **PLATFORMS** @android @ios @web
- **GIVEN** the platform's reference device (PERF-1), online, `Shade resolution` `Normal`, the map centred on Lauterbrunnen, 46.5935° N, 7.9091° E, at map zoom 12, the date 2025-12-21 and the time 12:00, with the platform's CPU profiler attached (Android Studio Profiler, Xcode Instruments, the browser's performance panel)
- **WHEN** the person selects `Sun & shade`, watches the time tape's strip until the progress reads `100 %`, and then repeats the switch-on after moving the map by half a screen and selecting `Off` as soon as the progress passes `30 %`
- **THEN** the strip fills outward from 12:00, alternating 12:05, 11:55, 12:10, 11:50 and so on, the later step of each pair first; after the selected time's overlay is shown, the computing threads together use at most half the processor cores the platform reports (at least one); and once `Off` is selected the profiler shows the day's computation stop within 1 s

### Requirement: SHADE-12 The whole day in the background: night steps, stops and leaving the app
Night steps that SHADE-5 decides entirely MUST need no terrain computation. A day's computation MUST stop when the overlay is switched off, another date or shade resolution is selected, or the camera rests on another area; stopped days SHALL keep their computed steps. Leaving the app MUST NOT discard computed steps: the computation continues as far as the platform allows and resumes with the missing steps on return (AND-8, IOS-7, WEB-8). The strip and its percentage show the computed steps.

#### Scenario: A day of night steps only is reported as such
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Timings" is "on"
- **AND** the stored last view is 71.5, 25.0 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the Sun & shade day is complete
- **THEN** the text of "debug-box" contains "Day 288 steps (288 night)"

#### Scenario: Leaving the app keeps the computed day
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 71.5, 25.0 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the Sun & shade day is complete
- **WHEN** the app goes to the background
- **AND** the app returns to the foreground
- **THEN** the text of "tape-progress" is "100 %"
- **AND** "overlay-notice" is not shown
- **AND** the overlay is drawn "shade" at -150 pt right and -125 pt down from the crosshair

#### Scenario: A day stopped by a date change keeps its computed steps
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Day state" is "on"
- **AND** the stored last view is 71.5, 25.0 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the Sun & shade day is complete
- **WHEN** the user taps "date-button"
- **AND** the user picks the date "2025-12-22" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **AND** the app settles
- **AND** the user taps "date-button"
- **AND** the user picks the date "2025-12-21" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **THEN** line 1 of "debug-box" is "Day 288/288 steps, 2 pt / 5 min"
- **AND** the text of "tape-progress" is "100 %"

### Requirement: SHADE-12 The whole day in the background: processor cores
The background computation of the `Sun & shade` day MUST use at most half of the device's processor cores, and at least one; the overlay of the selected time itself MAY use all of them.

#### Scenario: Manual check: the background day uses at most half of the processor cores
- **PLATFORMS** @android @ios @web
- **GIVEN** the platform's reference device (PERF-1) with the platform's CPU profiler attached, online, the map centred on Interlaken, 46.6863° N, 7.8632° E, at map zoom 12, the date 2025-06-21 and the time 12:00, `Shade resolution` `Detailed`
- **WHEN** the person selects `Sun & shade` and records the CPU use from the moment the overlay of 12:00 is drawn until the progress reads `100 %`
- **THEN** throughout the recording the app's computing threads keep at most half of the processor cores busy (4 of 8 on the Android reference phone, half of the cores the iPhone reports, 2 of 4 logical processors on the web reference laptop), and never less than one

### Requirement: SHADE-13 Computed days kept
The app MUST keep computed days, also partly computed ones, while it runs, each for its visible area, date and resolution. A kept day selected again MUST show its computed steps without computing them again, and only its missing steps SHALL be computed. When days are dropped for memory, the least recently used SHALL go first, never the day shown. A kept day with unknown cells MUST be computed anew when selected while the network is available, and after a reconnect while shown.

#### Scenario: A kept day is shown again without being computed again
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Day state" is "on"
- **AND** the stored last view is 71.5, 25.0 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the Sun & shade day is complete
- **AND** the user taps "overlay-option-off"
- **WHEN** the user taps "overlay-option-sun-shade"
- **THEN** line 1 of "debug-box" is "Day 288/288 steps, 2 pt / 5 min"
- **AND** "overlay-notice" is not shown
- **AND** the text of "tape-progress" is "100 %"

#### Scenario: A kept day with unknown cells is computed anew when selected online
- **PLATFORMS** @android @ios @web
- **GIVEN** the device is offline
- **AND** the stored last view is 71.5, 25.0 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **AND** the user taps "date-button"
- **AND** the user picks the date "2025-12-22" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **AND** the app settles
- **WHEN** the device is online
- **AND** the app settles
- **AND** the user taps "date-button"
- **AND** the user picks the date "2025-12-21" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **AND** the app settles
- **THEN** the overlay is drawn "shade" at -150 pt right and -125 pt down from the crosshair
- **AND** the overlay is drawn "shade" at 150 pt right and -125 pt down from the crosshair

### Requirement: SHADE-14 Reusing results after a camera move
When the camera rests on a new visible area overlapping a kept day of the same date and resolution, the app SHOULD compute only the parts it does not cover. Reused cells MUST meet every requirement of 3.7 for the new area, except their own reference point and data resolution. Results of a lower map zoom MUST NOT be reused, nor, while the network is available, results with unknown cells. Every step MUST cover the whole new area without gaps or doubled tint at the seam.

#### Scenario: After a half-screen pan the whole new area is covered without a gap or doubled tint
- **PLATFORMS** @android @ios @web
- **GIVEN** every map tile is served as a plain white tile
- **AND** the stored last view is 71.5, 25.0 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the Sun & shade day is complete
- **WHEN** the user drags the map by 200 pt right and 0 pt down
- **AND** the app settles
- **THEN** the pixel at 199, 380 pt has the colour "#89A2C0" within 2 per channel
- **AND** the pixel at 201, 380 pt has the colour "#89A2C0" within 2 per channel
- **AND** the pixel at 50, 300 pt has the colour "#89A2C0" within 2 per channel
- **AND** the pixel at 350, 300 pt has the colour "#89A2C0" within 2 per channel

#### Scenario: Results of a lower map zoom are not reused
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Day state" is "on"
- **AND** the stored last view is 71.5, 25.0 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the Sun & shade day is complete
- **WHEN** the map is centred on 71.5, 25.0 at zoom 13
- **AND** the app settles
- **THEN** line 3 of "debug-box" is "Reused 0 %"

#### Scenario: Online, results with unknown cells are not reused
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile of zoom 14 is answered with status 503
- **AND** the stored setting "Day state" is "on"
- **AND** the stored last view is 71.5, 25.0 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **AND** the overlay is drawn "unknown" at 150 pt right and 75 pt down from the crosshair
- **AND** every elevation tile of zoom 14 is served as a flat tile at 500.0 m
- **WHEN** the user drags the map by 200 pt right and 0 pt down
- **AND** the app settles
- **THEN** line 3 of "debug-box" is "Reused 0 %"
- **AND** the overlay is drawn "shade" at 150 pt right and 75 pt down from the crosshair
- **AND** the overlay is drawn "shade" at -150 pt right and 75 pt down from the crosshair

### Requirement: SHADE-15 Shade resolution
The overlay MUST use the cell size and step of the `Shade resolution` selected at the time: `Fast` 4 pt and 10 min, `Normal` (default) 2 pt and 5 min, `Detailed` 1 pt and 5 min, `Custom` the values of `Custom resolution` (SET-11). When it changes while the overlay is on, the `Sun & shade` day MUST be computed anew with the new values, the selected time first; the previous overlay SHALL stay until the new one is ready (SHADE-11).

#### Scenario: Normal is the default with 2 pt cells and 5 min steps
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Day state" is "on"
- **AND** the stored last view is 71.5, 25.0 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** the text of "debug-box" contains "2 pt / 5 min"
- **AND** the time tape strip has 288 steps

#### Scenario: Fast uses 4 pt cells and 10 min steps
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Shade resolution" is "Fast"
- **AND** the stored setting "Day state" is "on"
- **AND** the stored last view is 71.5, 25.0 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** the text of "debug-box" contains "4 pt / 10 min"
- **AND** the time tape strip has 144 steps

#### Scenario: Detailed uses 1 pt cells and 5 min steps
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Shade resolution" is "Detailed"
- **AND** the stored setting "Day state" is "on"
- **AND** the stored last view is 71.5, 25.0 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** the text of "debug-box" contains "1 pt / 5 min"
- **AND** the time tape strip has 288 steps

#### Scenario: Custom uses the values of Custom resolution
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Shade resolution" is "Custom"
- **AND** the stored setting "Sun & shade cell" is "3 pt"
- **AND** the stored setting "Sun & shade step" is "15 min"
- **AND** the stored setting "Day state" is "on"
- **AND** the stored last view is 71.5, 25.0 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **THEN** the text of "debug-box" contains "3 pt / 15 min"
- **AND** the time tape strip has 96 steps

#### Scenario: A change while the overlay is on computes the day anew with the new values
- **PLATFORMS** @android @ios @web
- **GIVEN** every map tile is served as a plain white tile
- **AND** the stored setting "Day state" is "on"
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 71.5, 25.0 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the Sun & shade day is complete
- **WHEN** the user taps "settings-button"
- **AND** the user taps "setting-shade-resolution"
- **AND** the user taps "choice-option-fast"
- **AND** the user goes back
- **AND** the Sun & shade day is complete
- **THEN** line 1 of "debug-box" is "Day 144/144 steps, 4 pt / 10 min"
- **AND** the time tape strip has 144 steps
- **AND** the text of "selected-time" is "12:00"
- **AND** the pixel at 50, 500 pt has the colour "#89A2C0" within 2 per channel
