# sun-and-shade-overlay Specification

## Purpose

The `Sun & shade` overlay of the map: its cells and their sample points, the sun position and terrain horizon that decide a cell, night, agreement with the point's sunshine, coverage and zoom range, appearance, the overlay toggle and status card, updates, the `Sun & shade` day computed in the background, kept days, reuse after a camera move and the shade resolution. It implements section 3.7 of `spec/SPEC.md`, rules SHADE-1 to SHADE-15.

## Requirements

### Requirement: SHADE-1 Cells
While the overlay shows `Sun & shade` and the map zoom is 11 or more, the app MUST divide the visible map area (DOM-13) into cells and give every cell one state: sun, shade or unknown (SHADE-4). The cells MUST cover every point of the visible area; they MAY reach at most one cell beyond its edges.

#### Scenario: The cells cover the whole visible area at map zoom 11
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 11
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows shade in the whole visible area

### Requirement: SHADE-1 Cells – cell size and sample point
Each cell MUST be a square whose side is at most the `Sun & shade` cell size c of the shade resolution (SHADE-15), measured at the map scale (DOM-5; REF-57) of the area's centre. Cells MAY be rotated against north. Each cell MUST have one sample point inside it; the cell's state MUST be decided at that point (SHADE-2 to SHADE-5) and apply to the whole cell.

#### Scenario: A 400 × 850 pt map at zoom 12 at Lauterbrunnen is 5.25 km wide
@android @ios @web
- GIVEN the case `ref-57`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Cells change state within one cell of the border of a missing tile
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the terrain around 46.55886° N, 7.91016° E is:
  | part       | from | to    | azimuths  | height |
  | no heights | 20 m | 100 m | 100°–170° |        |
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing 46.55886° N, 7.91016° E at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows unknown around (16, 64) pt from the crosshair
- AND the overlay shows shade around (-16, 64) pt from the crosshair
- AND the overlay shows unknown around (64, 16) pt from the crosshair
- AND the overlay shows shade around (64, -16) pt from the crosshair

### Requirement: SHADE-2 Sun position used for a cell
A cell's state MUST be decided with the sun's azimuth and upper edge (DOM-21, DOM-22) at the selected instant at one reference point: the centre of the area the cell was computed for (DOM-13), normally the visible area whose overlay is shown, i.e. the map centre when its computation started. Where results of earlier areas are reused (SHADE-14), each cell MUST use the centre of the area it was computed for. All cells computed for one area MUST use the same reference point.

#### Scenario: The cell at the map centre of Interlaken is decided with the sun of 15:00
@android @ios @web
- GIVEN the case `ref-58-overlay`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The cell at the map centre of Interlaken is decided with the sun of 12:00
@android @ios @web
- GIVEN the case `ref-59-overlay`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: SHADE-2 Sun position used for a cell – the map centre within 2 min
At map zoom 11 or more, the sun position used for any cell MUST equal the sun position at the map centre at an instant at most 2 min away from the selected instant.

#### Scenario: The cells use the sun of the selected instant whatever the device's zone
@android @ios @web
- GIVEN the device's time zone is `America/New_York`
- AND the current time is 2025-12-21 06:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows sun in the whole visible area

### Requirement: SHADE-3 Terrain horizon of a sample point
The horizon that decides a cell MUST be the horizon angle (DOM-24) of its sample point in the one direction of the sun's azimuth used (SHADE-2), defined as for the selected location: the eye (HOR-2), the elevation angle with curvature and refraction (HOR-3), and the terrain up to 150 km away, sampled at most half a pixel of the elevation data used there apart (HOR-4); missing data as in SHADE-4. Only the data resolution differs.

#### Scenario: A cell with an incomplete horizon is sun when the upper edge is above its upper bound
@android @ios @web
- GIVEN the case `ref-50-cell-sun`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: A cell with an incomplete horizon is unknown when the upper edge lies between its bounds
@android @ios @web
- GIVEN the case `ref-50-cell-unknown`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: A ridge 1000 m high shades the plain up to 2741 m north of its crest
@android @ios @web
- GIVEN the case `ref-53`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: A peak 100 km towards the sun hides an upper edge at 1.80°
@android @ios @web
- GIVEN the case `ref-54-shade`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: A peak 100 km towards the sun leaves an upper edge at 2.00° in sight
@android @ios @web
- GIVEN the case `ref-54-sun`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: SHADE-3 Terrain horizon of a sample point – data zoom by distance
The Mapterhorn elevation tile zoom MUST depend on the distance from the computed area, measured towards the sun from where that direction leaves the area: inside the computed area and up to 1.5 km beyond its edge, z\_v = min(14, ⌊map zoom⌋ + 2), with the map zoom the area was computed for (DOM-9); 1.5 km to 6 km beyond the edge, zoom 12; 6 km to 25 km beyond the edge, zoom 11; 25 km to 150 km beyond the edge, zoom 10.

#### Scenario: At map zoom 12 the cells read zoom 14 near the area and no zoom 13
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN at least 20 different elevation tiles of zoom 14 have been sent
- AND no elevation tile requests of zoom 13 have been sent

#### Scenario: At map zoom 11.5 the cells read zoom 13 and only the crosshair reads zoom 14
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 11.5
- WHEN the user taps `#overlay-option-sun-shade`
- THEN at least 6 different elevation tiles of zoom 13 have been sent
- AND at most 9 different elevation tiles of zoom 14 have been sent

#### Scenario: On real terrain the day of the reference view reads only the tiles of its overlay set
@android @web
- GIVEN the terrain is the pinned tile sets `T-INT` and `T-INT-O`
- AND the window is 400 × 850 pt
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#tape-progress` shows `100 %`
- AND no elevation tile requests of zoom 13 have been sent

### Requirement: SHADE-3 Terrain horizon of a sample point – sample-point ground and unpublished zooms
Where a zoom is not published for a place, the next coarser published zoom MUST be used there (ELEV-4). The ground height at the sample point MUST come from zoom z\_v. Terrain more than 6 km beyond the edge MAY be taken from a line offset sideways by at most d · tan(0.125°), where d is its distance from the sample point.

#### Scenario: At map zoom 12 the sample-point ground comes from zoom 14
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the terrain around 46.55886° N, 7.91016° E is:
  | part       | from | to    | azimuths  | height |
  | no heights | 20 m | 100 m | 100°–170° |        |
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing 46.55886° N, 7.91016° E at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows unknown around (100, 64) pt from the crosshair
- AND the overlay shows shade around (150, 40) pt from the crosshair
- AND the overlay shows shade around (-64, 64) pt from the crosshair

#### Scenario: At map zoom 11.5 the sample-point ground comes from zoom 13
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the terrain around 46.55886° N, 7.91016° E is:
  | part       | from | to    | azimuths  | height |
  | no heights | 20 m | 100 m | 100°–170° |        |
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing 46.55886° N, 7.91016° E at map zoom 11.5
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows unknown around (130, 64) pt from the crosshair
- AND the overlay shows shade around (-16, 64) pt from the crosshair
- AND the overlay shows shade around (64, -16) pt from the crosshair

#### Scenario: Where zoom 14 is not published the cells take their ground from zoom 13
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND every elevation tile of zoom 14 is answered with HTTP 404
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows shade in the whole visible area
- AND at least 1 elevation tile request of zoom 13 has been sent

### Requirement: SHADE-4 State of a cell
A cell's state MUST be the sunshine state (DOM-26; PSUN-2) at its sample point, with the sun of SHADE-2 and the horizon of SHADE-3. The horizon MUST be incomplete where a tile it needs is unavailable (DOM-10); its lower bound, upper bound and height bound are those of HOR-6 and HOR-7.

#### Scenario: A cell whose incomplete horizon stays below the upper edge is sun
@android @ios @web
- GIVEN the case `ref-50-cell-sun`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: A cell whose incomplete horizon may reach the upper edge is unknown
@android @ios @web
- GIVEN the case `ref-50-cell-unknown`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The shadow of an east–west ridge on a plain has the length of its horizon
@android @ios @web
- GIVEN the case `ref-53`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: A cell under a distant peak is shade with the upper edge at 1.80°
@android @ios @web
- GIVEN the case `ref-54-shade`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: A cell under a distant peak is sun with the upper edge at 2.00°
@android @ios @web
- GIVEN the case `ref-54-sun`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Every cell of a flat plain is shade with the upper edge at −10°
@android @ios @web
- GIVEN the case `ref-55-shade`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Every cell of a flat plain is sun with the upper edge at 30°
@android @ios @web
- GIVEN the case `ref-55-sun`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The cell at the map centre of Interlaken is shade behind a peak at 15:00
@android @ios @web
- GIVEN the case `ref-58-overlay`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The cell at the map centre of Interlaken is sun at 12:00
@android @ios @web
- GIVEN the case `ref-59-overlay`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: SHADE-4 State of a cell – unknown ground height
A cell whose sample-point ground height cannot be obtained MUST be unknown.

#### Scenario: Without elevation data every cell is unknown at noon, never sun
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows unknown in the whole visible area

### Requirement: SHADE-5 Night
When the sun's upper edge at the reference point is below −3.5°, every cell whose sample point lies where DOM-25's height bound H is 4810 m MUST be shade if its ground height is known, and unknown if it is not; this is exact, as no eye there is higher than 4812 m (REF-56). Every other cell MUST be decided as SHADE-4 says.

#### Scenario: The flat plain is shade in every cell with the upper edge at −10°
@android @ios @web
- GIVEN the case `ref-55-shade`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: No horizon of an eye at most 4812 m lies below −2.9°
@android @ios @web
- GIVEN the case `ref-56`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: At night every cell with a known ground height is shade
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows shade in the whole visible area

#### Scenario: At night a cell without a ground height is unknown, not shade
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the terrain around 46.55886° N, 7.91016° E is:
  | part       | from | to    | azimuths  | height |
  | no heights | 20 m | 100 m | 100°–170° |        |
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing 46.55886° N, 7.91016° E at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows unknown around (64, 64) pt from the crosshair
- AND the overlay shows shade around (-64, 64) pt from the crosshair
- AND the overlay shows shade around (64, -16) pt from the crosshair

### Requirement: SHADE-5 Night – elevation tiles requested
For the cells that this rule decides, the app MUST NOT request elevation tiles other than those of zoom z\_v (SHADE-3) that cover the computed area grown on every side by one cell side, as far as cells may reach (SHADE-1), and by one pixel of zoom z\_v, which bilinear interpolation needs (DOM-8), or the coarser tiles that ELEV-4 reads in its place.

#### Scenario: At night at map zoom 12 only the tiles that SHADE-5 allows are read
@android @ios @web
- GIVEN the case `ref-64-z12`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: At night at map zoom 17 only the tiles that SHADE-5 allows are read
@android @ios @web
- GIVEN the case `ref-64-z17`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: SHADE-6 Agreement with the point's sunshine
For at least 99.5 % of the cells at map zoom 12 or more, and for at least 99 % of the cells at map zoom 11 to 12 (12 excluded), the state MUST equal the point sunshine state (PSUN-2) at the cell's sample point, evaluated with the sun position of SHADE-2, also when elevation tiles are unavailable; then only the cells whose state and point state read the same available elevation data count.

#### Scenario: The cell at the map centre of Interlaken agrees with the point's shade at 15:00
@android @ios @web
- GIVEN the case `ref-58-overlay`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The cell at the map centre of Interlaken agrees with the point's sun at 12:00
@android @ios @web
- GIVEN the case `ref-59-overlay`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: At least 99.5 % of the cells at Lauterbrunnen agree with point sunshine
@android @ios @web
- GIVEN the case `ref-65`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Without elevation data the cells and the point are both unknown
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows unknown around (-16, -16) pt from the crosshair
- AND `#sun-state` shows `Unknown`

### Requirement: SHADE-6 Agreement with the point's sunshine – the crosshair
At the crosshair, the overlay and the information panel MUST be separate results; they agree except within one cell of a shadow edge, and the panel MUST be authoritative for the crosshair point.

#### Scenario: The badge follows the point's horizon while the overlay follows the terrain
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 30° in every direction
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#sun-state` shows `Shade`
- AND the overlay shows sun around the crosshair

#### Scenario: On a plain at noon the cell and the badge at the crosshair agree
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows sun around the crosshair
- AND `#sun-state` shows `Sun`

### Requirement: SHADE-7 Coverage and zoom range
While `Sun & shade` is selected and the map zoom is 11 or more, the app MUST show every cell of the visible map area once it is computed. It MUST NOT limit the number of cells or leave any part of the visible area out because of the amount of work.

#### Scenario: A large window is covered by the overlay to its edges
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the window is 820 × 1180 pt
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows shade in the whole visible area

### Requirement: SHADE-7 Coverage and zoom range – below map zoom 11
Below map zoom 11, while `Sun & shade` is selected, the app MUST NOT draw an overlay, the status card MUST show the notice `Zoom in to see sun and shade`, and no overlay computation and no elevation tile request for one MUST take place.

#### Scenario: Below map zoom 11 no overlay is drawn and the card asks to zoom in
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 10.9
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#overlay-notice` shows `Zoom in to see sun and shade`
- AND the overlay shows sun in the whole visible area
- AND at most 9 different elevation tiles of zoom 12 have been sent

#### Scenario: Zooming out below 11 removes the overlay and zooming in brings it back
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user pinches the map to zoom out by 1.5 levels
- THEN the overlay shows sun in the whole visible area
- AND `#overlay-notice` shows `Zoom in to see sun and shade`
- WHEN the user pinches the map to zoom in by 1 level
- THEN the overlay shows shade in the whole visible area
- AND `#overlay-notice` is not shown

#### Scenario: Below map zoom 11 no overlay is computed
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 10.9
- WHEN the user taps `#overlay-option-sun-shade`
- AND 5 s pass
- THEN `#overlay-notice` shows `Zoom in to see sun and shade`
- AND no Sun & shade computations have started

### Requirement: SHADE-8 Appearance
The overlay MUST be drawn on the map at its place in the stacking order (UI-11), fixed to the terrain (it moves and scales with the map), at a resolution of at least one pixel per pt. In `Sun & shade`, shade cells MUST be tinted, sun cells MUST NOT be tinted, and unknown cells MUST carry the unknown hatching, in the colours of UI-34 and UI-35.

#### Scenario: Shade cells are tinted with Shade at the default opacity of 60 %
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows shade around the crosshair
- AND the pixel at (8, 8) pt from the crosshair is #89A2C0 (±2 per channel)

#### Scenario: Sun cells are not tinted
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows sun in the whole visible area

#### Scenario: Unknown cells carry the hatching at night too
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND every elevation tile is answered with HTTP 500
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows unknown in the whole visible area

#### Scenario: The overlay moves with the map while it is dragged
@android @web
- GIVEN the current time is 2025-12-21 02:00
- AND the terrain around 46.55886° N, 7.91016° E is:
  | part       | from | to    | azimuths  | height |
  | no heights | 20 m | 100 m | 100°–170° |        |
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing 46.55886° N, 7.91016° E at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user starts dragging the map at the crosshair
- AND the user moves the finger 74 pt left
- THEN the overlay shows unknown around (0, 64) pt from the crosshair
- AND the overlay shows shade around (80, 64) pt from the crosshair
- AND the overlay shows shade around (-80, 64) pt from the crosshair
- WHEN the user lifts the finger
- THEN the overlay shows unknown around (0, 64) pt from the crosshair
- AND the overlay shows shade around (80, 64) pt from the crosshair
- AND the overlay shows shade around (-80, 64) pt from the crosshair

### Requirement: SHADE-8 Appearance – opacity and crisp edges
The tint and the hatching MUST be drawn at the chosen `Overlay opacity` (SET-9; ±1 %), the legend opaque (UI-34). Cell edges and stripes MUST stay crisp: no smoothing between cells, no fade when one overlay replaces another. A change of `Overlay opacity` MUST NOT start any computation.

#### Scenario: The tint follows a stored opacity of 30 % while the legend stays opaque
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Overlay opacity  | 30 %      |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the pixel at (8, 8) pt from the crosshair is #C4D1E0 (±2 per channel)
- AND the background of `#legend-shade-swatch` is #3A6496
- AND the background of `#legend-unknown-swatch` is #E1E6EB
- AND the foreground of `#legend-unknown-swatch` is #66717D

#### Scenario: A new opacity chosen on the Settings page is drawn on the map
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user taps `#settings-button`
- AND the user moves the slider `#setting-overlay-opacity` to `30 %`
- AND the user goes back
- THEN the pixel at (8, 8) pt from the crosshair is #C4D1E0 (±2 per channel)
- AND the overlay shows shade in the whole visible area

#### Scenario: A change of the opacity starts no computation
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- AND 1 s passes
- WHEN the user taps `#settings-button`
- AND the user moves the slider `#setting-overlay-opacity` to `30 %`
- AND the user goes back
- THEN the pixel at (8, 8) pt from the crosshair is #C4D1E0 (±2 per channel)
- AND at least 1 Sun & shade computation has started between 1 s and 1 s
- AND no Sun & shade computations have started between 2 s and 2 s

#### Scenario: Cell edges stay crisp when one overlay replaces another
@android @ios @web
- GIVEN the current time is 2025-12-21 07:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- AND 1 s passes
- THEN the overlay shows shade around 100 pt left of the crosshair
- WHEN the user drags the time tape until the needle is at 09:00
- THEN the overlay shows sun around 100 pt left of the crosshair
- AND every map frame drawn since 2 s shows only sun, shade and unknown overlay pixels

### Requirement: SHADE-9 Overlay toggle
A two-way toggle MUST select what the overlay shows, from left to right: `Off`, then `Sun & shade` (the overlay of the selected time, 3.7). Its place, look, labels and accessibility MUST be those of UI-14, UI-17, UI-24, UI-38 and UI-46.

#### Scenario: The toggle offers Off and then Sun & shade as one group of single choices
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN `#overlay-option-off` shows `Off`
- AND `#overlay-option-sun-shade` shows `Sun & shade`
- AND `#overlay-option-off` lies left of `#overlay-option-sun-shade`
- AND `#overlay-toggle` is announced as a group of single choices
- AND `#overlay-option-off` is selected
- AND `#overlay-option-sun-shade` is not selected

#### Scenario: Choosing Sun & shade marks its segment as selected
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#overlay-option-sun-shade` is selected
- AND `#overlay-option-off` is not selected
- AND `#overlay-status-card` is shown

### Requirement: SHADE-9 Overlay toggle – selection at launch and while running
`Off` MUST be selected at every launch (UI-8). The selection MUST be kept while the app runs, as UI-3, UI-6 and UI-7 specify.

#### Scenario: Off is selected at the next launch after Sun & shade was chosen
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- AND the user taps `#overlay-option-sun-shade`
- WHEN the app is closed
- AND the app is launched
- THEN `#overlay-option-off` is selected
- AND `#overlay-status-card` is not shown

#### Scenario: A reload of the page selects Off
@web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user reloads the page
- THEN `#overlay-option-off` is selected
- AND `#overlay-status-card` is not shown

#### Scenario: The selection is kept across a visit to the Settings page
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user taps `#settings-button`
- AND the user goes back
- THEN `#overlay-option-sun-shade` is selected
- AND `#overlay-status-card` is shown

#### Scenario: The selection is kept across a rotation
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- AND the user taps `#overlay-option-sun-shade`
- WHEN the device is rotated to landscape
- THEN `#overlay-option-sun-shade` is selected
- AND `#overlay-status-card` is shown

#### Scenario: The selection is kept when the platform recreates the app
@android @ios
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- AND the user taps `#overlay-option-sun-shade`
- WHEN the app goes to the background
- AND the platform ends the app in the background
- AND the app returns to the foreground
- THEN `#overlay-option-sun-shade` is selected
- AND `#overlay-status-card` is shown

### Requirement: SHADE-9 Overlay toggle – Off
While `Off` is selected, the app MUST show no overlay and no status card, and MUST NOT compute any overlay or request elevation tiles for one.

#### Scenario: While Off is selected the night map is not tinted and no card is shown
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- THEN the overlay shows sun in the whole visible area
- AND `#overlay-status-card` is not shown

#### Scenario: Choosing Off removes the overlay and the status card
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user taps `#overlay-option-off`
- THEN the overlay shows sun in the whole visible area
- AND `#overlay-status-card` is not shown

#### Scenario: While Off is selected only the crosshair's horizon reads zoom 14
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- THEN at most 9 different elevation tiles of zoom 14 have been sent
- AND no elevation tile requests of zoom 13 have been sent

#### Scenario: Off computes no overlay
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- WHEN 5 s pass
- AND the user selects the time 03:00
- AND the user drags the map 100 pt left
- THEN `#overlay-option-off` is selected
- AND no Sun & shade computations have started

### Requirement: SHADE-10 Status card
While `Sun & shade` is selected, a status card MUST be shown directly below the toggle, placed and sized as UI-12, UI-14, UI-17 and UI-23 specify. From top to bottom it MUST hold the notice, if any (SHADE-7, SHADE-11), then the legend: the swatch and label `Shade`, then the swatch and label `Unknown`.

#### Scenario: The status card shows the legend directly below the toggle
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#overlay-status-card` lies below `#overlay-toggle`
- AND `#overlay-status-card` and `#overlay-toggle` share their left edge
- AND `#overlay-notice` is not shown
- AND `#legend-shade` shows `Shade`
- AND `#legend-unknown` shows `Unknown`
- AND `#legend-shade` lies left of `#legend-unknown`

#### Scenario: The notice comes before the legend in the status card
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#overlay-notice` shows `Zoom in to see sun and shade`
- AND `#overlay-legend` lies below `#overlay-notice`
- AND `#overlay-status-card` shows `Zoom in to see sun and shade Shade Unknown`

### Requirement: SHADE-10 Status card – no name and no progress bar
The card does not name `Sun & shade` and MUST NOT show a progress bar; the progress of the `Sun & shade` day is shown in the panel's footer row (TIME-17). The notices MUST appear only in the status card.

#### Scenario: While computing, the card holds only the notice and the legend
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#overlay-status-card` shows `Computing sun and shade … Shade Unknown`
- AND `Computing sun and shade …` is shown
- AND `#tape-progress` is shown

### Requirement: SHADE-11 Updates
In `Sun & shade`, the overlay of the visible area at the selected time MUST be computed again: when the camera comes to rest after a move (DOM-12), including a new map size (UI-6); at once when the selected time or date changes, unless that time's overlay is already computed (SHADE-12); at once when the shade resolution changes (SHADE-15); without any user action when the network returns (DOM-29) while some cell of the shown overlay is unknown.

#### Scenario: After a pan the overlay covers the new visible area
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user drags the map 100 pt left
- THEN the overlay shows shade in the whole visible area
- AND `#overlay-notice` is not shown

#### Scenario: After a rotation the overlay covers the new map size
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- WHEN the device is rotated to landscape
- THEN the overlay shows shade in the whole visible area

#### Scenario: A new selected time shows the overlay of that time
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user selects the time 02:00
- THEN the overlay shows shade in the whole visible area
- WHEN the user selects the time 12:00
- THEN the overlay shows sun in the whole visible area

#### Scenario: A new selected date computes the day of that date
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the stored settings are:
  | setting          | value     |
  | Day state        | on        |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- AND 5 s pass
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user selects the date 2025-03-30
- THEN the strip has 276 steps of 5 min
- AND `#debug-box` shows the lines:
  | line                            |
  | Day 276/276 steps, 2 pt / 5 min |
  | Area <size>                     |
  | Reused <share>                  |
  | Cache <kept>                    |

#### Scenario: The overlay is computed again when the network returns
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 11
- WHEN the device goes offline
- AND the user taps `#overlay-option-sun-shade`
- THEN the overlay shows unknown in the whole visible area
- WHEN the device goes online
- AND 5 s pass
- THEN the overlay shows sun in the whole visible area

### Requirement: SHADE-11 Updates – newer triggers and tape drags
A newer trigger MUST replace a computation still running. While the time tape is dragged, intermediate positions MAY be skipped; the overlay drawn when the drag ends MUST be the one of the final position.

#### Scenario: A time chosen while the overlay is computed replaces that computation
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user selects the time 02:00
- AND every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN the overlay shows shade in the whole visible area
- AND `#overlay-notice` is not shown

#### Scenario: After a drag of the time tape the overlay is that of its final position
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user drags the time tape until the needle is at 02:00
- AND every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN the overlay shows shade in the whole visible area
- AND `#overlay-notice` is not shown

### Requirement: SHADE-11 Updates – overlays shown meanwhile
Until the visible area's own overlay of the selected time is shown, the map MAY show any computed overlay, preferably of the selected time, each on its own terrain, moved and scaled with the map; parts that no overlay covers stay untinted. A shown overlay MUST NOT be removed before its replacement is ready, except when `Off` is selected or the map zoom falls below 11 (SHADE-7).

#### Scenario: The overlay of another time stays until the selected time's overlay is ready
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the elevation tile `11/1069/724` is not answered
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing 46.55886° N, 7.91016° E at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user selects the time 08:20
- THEN the overlay shows shade in the whole visible area
- AND `#overlay-notice` shows `Computing sun and shade …`
- WHEN the elevation tile `11/1069/724` is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN the overlay shows sun in the whole visible area
- AND `#overlay-notice` is not shown

#### Scenario: While the map is dragged the shown overlay moves along and new parts stay untinted
@android @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user starts dragging the map at the crosshair
- AND the user moves the finger 100 pt left
- THEN the overlay shows shade around (-100, -40) pt from the crosshair
- AND the overlay shows sun around (160, -40) pt from the crosshair
- WHEN the user lifts the finger
- THEN the overlay shows shade in the whole visible area

### Requirement: SHADE-11 Updates – computing notice
At map zoom 11 or more, the notice `Computing sun and shade …` MUST be shown exactly while some part of the visible area is not covered by a shown overlay of the selected time and the current shade resolution, the visible area's own or a kept day's (SHADE-13), on its own terrain.

#### Scenario: The computing notice is shown until the overlay of the selected time is ready
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND every elevation tile is not answered
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#overlay-notice` shows `Computing sun and shade …`
- AND the overlay shows sun in the whole visible area
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#overlay-notice` is not shown
- AND the overlay shows shade in the whole visible area

#### Scenario: No computing notice while only other steps of the day are missing
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the elevation tile `11/1069/724` is not answered
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing 46.55886° N, 7.91016° E at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#overlay-notice` is not shown
- AND `#overlay-status-card` shows `Shade Unknown`
- AND the strip step at 12:00 is not computed

### Requirement: SHADE-12 The whole day in the background
The overlay MUST have a day, the `Sun & shade` day: its cells of the visible area at every step of the selected day (DOM-19), with the `Sun & shade` cell size and step of the shade resolution (SHADE-15); its steps are the time tape's steps (TIME-8, TIME-13). Once the overlay of the selected time is shown, the app MUST compute the rest of the `Sun & shade` day in the background, without blocking the user interface (UI-39).

#### Scenario: The rest of the day is computed after the selected time
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the strip has 144 steps of 10 min
- AND no strip step is not computed
- AND `#tape-progress` shows `100 %`

#### Scenario: The day of a 25-hour date has the tape's 150 steps of 10 min
@android @ios @web
- GIVEN the current time is 2025-10-26 12:00
- AND every elevation tile is answered with HTTP 500
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | Day state        | on        |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- AND 5 s pass
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the strip has 150 steps of 10 min
- AND `#debug-box` shows the lines:
  | line                             |
  | Day 150/150 steps, 4 pt / 10 min |
  | Area <size>                      |
  | Reused <share>                   |
  | Cache <kept>                     |

#### Scenario: The overlay can be switched off while its day is computed
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the elevation tile `11/1069/724` is not answered
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing 46.55886° N, 7.91016° E at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user taps `#overlay-option-off`
- THEN `#overlay-option-off` is selected
- AND the overlay shows sun in the whole visible area
- AND `#overlay-status-card` is not shown

### Requirement: SHADE-12 The whole day in the background – order and scrubbing
Steps nearer the selected time SHOULD be ready first, also after the selected time changes within the day; such a change MUST NOT restart the day. Moving the time tape to a computed step MUST show its overlay without `Computing sun and shade …` (PERF-8).

#### Scenario: Moving the tape to a computed step shows it without the computing notice
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the elevation tile `11/1069/724` is not answered
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing 46.55886° N, 7.91016° E at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user drags the time tape until the needle is at 03:00
- THEN the overlay shows shade in the whole visible area
- AND `#overlay-notice` is not shown
- WHEN the elevation tile `11/1069/724` is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#tape-progress` shows `100 %`

#### Scenario: A time change within the day does not restart it
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the elevation tile `11/1069/724` is not answered
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing 46.55886° N, 7.91016° E at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user drags the time tape until the needle is at 03:00
- AND the elevation tile `11/1069/724` is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#tape-progress` shows `100 %`
- AND no Sun & shade step has been computed twice

### Requirement: SHADE-12 The whole day in the background – priority and night steps
The background computation MUST NOT make the map, the time tape or the overlay of the selected time miss PERF-2, PERF-7 or PERF-8, and SHOULD run at the platform's background priority. Night steps (SHADE-5) need no terrain computation where SHADE-5 decides every cell, and MUST then be ready at once.

#### Scenario: A night step is ready while daytime steps wait for terrain
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the elevation tile `11/1069/724` is not answered
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing 46.55886° N, 7.91016° E at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user drags the time tape until the needle is at 22:00
- THEN the overlay shows shade in the whole visible area
- AND `#overlay-notice` is not shown
- AND the strip step at 12:00 is not computed

#### Scenario: Manual check: the map and the tape stay fluid while the day is computed
@android @ios @web
- GIVEN the reference device of PERF-1 with the reference screen, `Shade resolution` `Normal`, the elevation tiles of Lauterbrunnen held
- WHEN the user selects `Sun & shade` at map zoom 12 over Lauterbrunnen and, while the tape's progress is below `100 %`, pans the map and drags the time tape over computed steps for 10 s
- THEN no interval between two successive frames exceeds 100 ms, and each computed step that the needle reaches is drawn on the map within 100 ms

### Requirement: SHADE-12 The whole day in the background – stop
Only the day of the selected date and the visible area MUST be computed. A day's computation MUST stop when the overlay is switched off, another date or shade resolution is selected, or the camera rests on another area. Stopped days MUST keep their computed steps (SHADE-13).

#### Scenario: Only the visible area's day reads elevation tiles of zoom 14
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#tape-progress` shows `100 %`
- AND at most 60 different elevation tiles of zoom 14 have been sent

#### Scenario: Switching the overlay off stops its day
@android @ios @web
- GIVEN every elevation tile is answered after 2 s
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- AND 60 s pass
- WHEN the user taps `#overlay-option-sun-shade`
- AND the user taps `#overlay-option-off`
- AND 60 s pass
- THEN no elevation tile requests have been sent between 62 s and 121 s

#### Scenario: Switching the overlay off starts no further step of its day
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the elevation tile `11/1069/724` is not answered
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing 46.55886° N, 7.91016° E at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- AND 1 s passes
- WHEN the user taps `#overlay-option-off`
- AND 1 s passes
- AND the elevation tile `11/1069/724` is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- AND 1 min passes
- THEN `#overlay-option-off` is selected
- AND no Sun & shade computations have started between 3 s and 63 s

### Requirement: SHADE-12 The whole day in the background – leaving the app
Leaving the app MUST NOT discard computed steps. The computation continues in the background as far as the platform allows, and on return it MUST resume with the steps not computed yet (AND-8, IOS-7, WEB-8).

#### Scenario: The day goes on to its end after the app returns from the background
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the elevation tile `11/1069/724` is not answered
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing 46.55886° N, 7.91016° E at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- WHEN the app goes to the background
- AND the elevation tile `11/1069/724` is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- AND the app returns to the foreground
- THEN the overlay shows shade in the whole visible area
- AND `#overlay-notice` is not shown
- AND `#tape-progress` shows `100 %`

#### Scenario: Leaving the app discards no computed step
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the elevation tile `11/1069/724` is not answered
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing 46.55886° N, 7.91016° E at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- WHEN the app goes to the background
- AND the elevation tile `11/1069/724` is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- AND the app returns to the foreground
- THEN `#tape-progress` shows `100 %`
- AND no Sun & shade step has been computed twice

### Requirement: SHADE-12 The whole day in the background – progress
The time tape's strip and its percentage MUST show which steps are ready (TIME-14, TIME-17).

#### Scenario: The strip shows a step as not computed until the day has computed it
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the elevation tile `11/1069/724` is not answered
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing 46.55886° N, 7.91016° E at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the strip step at 12:00 is not computed
- AND the strip step at 02:00 is night
- WHEN the elevation tile `11/1069/724` is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN the strip step at 12:00 is sun
- AND no strip step is not computed
- AND `#tape-progress` shows `100 %`

### Requirement: SHADE-13 Computed days kept
The app MUST keep computed days, also partly computed ones, while it runs, each for its visible area, date and resolution (cell size and step). A visible area is the same only as DOM-13 defines; after a camera move SHADE-14 applies. When a kept day is selected again, its computed steps MUST be shown without being computed again (PERF-11), and only its missing steps are computed, the selected time first.

#### Scenario: A computed day is shown again when its date is selected again
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- WHEN every elevation tile is not answered
- AND the user selects the date 2025-12-22
- AND the user selects the date 2025-12-21
- THEN the overlay shows shade in the whole visible area
- AND `#overlay-notice` is not shown
- AND `#tape-progress` shows `100 %`

#### Scenario: A partly computed day is kept and completed when selected again
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the elevation tile `11/1069/724` is not answered
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing 46.55886° N, 7.91016° E at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user selects the date 2025-12-22
- AND the user selects the date 2025-12-21
- THEN the overlay shows shade in the whole visible area
- AND `#overlay-notice` is not shown
- WHEN the elevation tile `11/1069/724` is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#tape-progress` shows `100 %`

#### Scenario: A kept day is shown without being computed again
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- AND the user selects the date 2025-12-22
- AND 1 s passes
- WHEN the user selects the date 2025-12-21
- THEN `#tape-progress` shows `100 %`
- AND `#overlay-notice` is not shown
- AND no Sun & shade computations have started between 2 s and 2 s
- AND no Sun & shade step has been computed twice

### Requirement: SHADE-13 Computed days kept – which days are kept
Beyond PERF-11's minimum, which days are kept is the agent's, but the day being shown MUST NOT be dropped.

#### Scenario: The day being shown is kept while the Settings page is open
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- WHEN every elevation tile is not answered
- AND the user taps `#settings-button`
- AND the user goes back
- THEN the overlay shows shade in the whole visible area
- AND `#overlay-notice` is not shown
- AND `#tape-progress` shows `100 %`

### Requirement: SHADE-13 Computed days kept – days with unknown cells
A kept day with unknown cells MUST be computed anew when it is selected while the network is available, and after a reconnect while it is shown; a tile that failed for it MUST be requested again only as NET-10 allows. Kept days need not survive an app restart.

#### Scenario: A kept day with unknown cells is computed anew when selected while online
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 11
- WHEN the device goes offline
- AND the user taps `#overlay-option-sun-shade`
- THEN the overlay shows unknown in the whole visible area
- WHEN the user selects the date 2025-12-22
- AND the device goes online
- AND 5 s pass
- AND the user selects the date 2025-12-21
- THEN the overlay shows sun in the whole visible area

#### Scenario: A tile that failed for a kept day is not requested again for the same area
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the elevation tile `14/8552/5792` is answered with HTTP 500
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing 46.55886° N, 7.91016° E at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user selects the date 2025-12-22
- AND the user selects the date 2025-12-21
- THEN the overlay shows unknown around (64, 64) pt from the crosshair
- AND at most 2 requests for the elevation tile `14/8552/5792` have been sent

### Requirement: SHADE-14 Reusing results after a camera move
To meet PERF-10, when the camera rests on a new visible area, the app MAY show cells of kept days (SHADE-13) of the same date and resolution in the new area instead of computing them again. Reused cells MUST meet every requirement of 3.7 for the new area, with two allowances: their sun position is that of their own computed area (SHADE-2), and their data resolution is that of the map zoom they were computed for.

#### Scenario: After a pan every cell shows the state of the terrain under it
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the terrain around 46.55886° N, 7.91016° E is:
  | part       | from | to    | azimuths  | height |
  | no heights | 20 m | 100 m | 100°–170° |        |
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing 46.55886° N, 7.91016° E at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user drags the map 160 pt left
- THEN the overlay shows unknown around (-96, 64) pt from the crosshair
- AND the overlay shows shade around (-16, 64) pt from the crosshair
- AND the overlay shows shade around (100, 64) pt from the crosshair

### Requirement: SHADE-14 Reusing results after a camera move – results not reused
Results computed at a lower map zoom (before the user zoomed in) MUST NOT be reused, nor, while the network is available, results with unknown cells.

#### Scenario: Cells left unknown by a failed tile are not reused after a pan while online
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the elevation tile `14/8552/5792` is answered with HTTP 500
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing 46.55886° N, 7.91016° E at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows unknown around (64, 64) pt from the crosshair
- WHEN the elevation tile `14/8552/5792` is answered normally again
- AND the user drags the map 32 pt left
- THEN the overlay shows shade around (32, 64) pt from the crosshair

#### Scenario: Cells computed before zooming in are not reused
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing 46.55886° N, 7.91016° E at map zoom 11.2
- AND the user taps `#overlay-option-sun-shade`
- WHEN the terrain around 46.55886° N, 7.91016° E is:
  | part       | from   | to     | azimuths | height |
  | no heights | 2.0 km | 2.2 km | 60°–80°  |        |
- AND the user double-taps the map at the crosshair
- THEN the overlay shows unknown around (178, -60) pt from the crosshair
- AND the overlay shows shade around (100, -60) pt from the crosshair

### Requirement: SHADE-14 Reusing results after a camera move – seams
Every step of the new day MUST cover the whole new visible area, without gaps or doubled tint where reused and new parts meet; a shadow edge crossing that seam MUST stay continuous to within one cell. The debug box shows the share of the area taken from an earlier day (DEBUG-6, `Reused`).

#### Scenario: After a pan by part of a screen the tint has no gap and no doubled tint
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user drags the map 160 pt left
- THEN the overlay shows shade in the whole visible area
- AND `#overlay-notice` is not shown

### Requirement: SHADE-15 Shade resolution
The overlay MUST use the cell size and step of the `Shade resolution` selected at the time (SET-5): `Fast` 4 pt and 10 min; `Normal` (default) 2 pt and 5 min; `Detailed` 1 pt and 5 min; `Custom` the values of `Custom resolution` (SET-11).

#### Scenario: Normal is the default with 2 pt cells and 5 min steps
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the stored settings are:
  | setting        | value     |
  | Day state      | on        |
  | First-run hint | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- AND 5 s pass
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the strip has 288 steps of 5 min
- AND `#debug-box` shows the lines:
  | line                            |
  | Day 288/288 steps, 2 pt / 5 min |
  | Area <size>                     |
  | Reused <share>                  |
  | Cache <kept>                    |

#### Scenario: Fast uses 4 pt cells and 10 min steps
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | Day state        | on        |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- AND 5 s pass
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the strip has 144 steps of 10 min
- AND `#debug-box` shows the lines:
  | line                             |
  | Day 144/144 steps, 4 pt / 10 min |
  | Area <size>                      |
  | Reused <share>                   |
  | Cache <kept>                     |

#### Scenario: Detailed uses 1 pt cells and 5 min steps
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Detailed  |
  | Day state        | on        |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- AND 5 s pass
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the strip has 288 steps of 5 min
- AND `#debug-box` shows the lines:
  | line                            |
  | Day 288/288 steps, 1 pt / 5 min |
  | Area <size>                     |
  | Reused <share>                  |
  | Cache <kept>                    |

#### Scenario: Custom uses the values of Custom resolution
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Custom    |
  | Sun & shade cell | 3 pt      |
  | Sun & shade step | 15 min    |
  | Day state        | on        |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- AND 5 s pass
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the strip has 96 steps of 15 min
- AND `#debug-box` shows the lines:
  | line                           |
  | Day 96/96 steps, 3 pt / 15 min |
  | Area <size>                    |
  | Reused <share>                 |
  | Cache <kept>                   |

### Requirement: SHADE-15 Shade resolution – change while the overlay is on
When the shade resolution changes while the overlay is on, the `Sun & shade` day MUST be computed anew with the new values, the selected time first, as after a date change; the previous overlay MUST stay until the new one is ready (SHADE-11).

#### Scenario: A new shade resolution computes the day anew with its cell and step
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | Day state        | on        |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- AND 5 s pass
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user taps `#settings-button`
- AND the user chooses `Normal` for `Shade resolution`
- AND the user goes back
- THEN the strip has 288 steps of 5 min
- AND `#debug-box` shows the lines:
  | line                            |
  | Day 288/288 steps, 2 pt / 5 min |
  | Area <size>                     |
  | Reused <share>                  |
  | Cache <kept>                    |
