# sun-and-shade-overlay Specification

## Purpose

The `Sun & shade` overlay of the map screen: its toggle, the map zoom from which it is drawn, its cells and their accuracy, its appearance and status card, when it is computed, the whole day in the background, the kept days and the shade resolutions. It implements the rules OVL-1 to OVL-9 of section 3.5 of `spec/SPEC.md`.

## Requirements

### Requirement: OVL-1 Toggle
The overlay toggle MUST offer `Off` and `Sun & shade`. Every launch MUST start with `Off`.
With `Off` there MUST be no overlay, no status card and no work or tile request for it.

#### Scenario: The toggle offers Off and Sun & shade and a launch starts with Off
@android @ios @web
- WHEN the app is launched
- THEN `#overlay-toggle` shows `Off Sun & shade`
- AND `#overlay-option-off` shows `Off`
- AND `#overlay-option-sun-shade` shows `Sun & shade`
- AND `#overlay-option-off` is selected
- AND `#overlay-option-sun-shade` is not selected
- AND `#overlay-status-card` is not shown

#### Scenario: A new launch starts with Off after Sun & shade was selected
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#overlay-option-sun-shade` is selected
- WHEN the app is closed
- AND the app is launched
- THEN `#overlay-option-off` is selected
- AND `#overlay-option-sun-shade` is not selected
- AND `#overlay-status-card` is not shown

#### Scenario: Switching to Off removes the overlay
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 14
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows shade around 40 pt left of the crosshair
- WHEN the user taps `#overlay-option-off`
- THEN `#overlay-option-off` is selected
- AND the map shows no pixel of the colour #89A2C0
- AND `#overlay-status-card` is not shown

#### Scenario: With Off no overlay is computed and no elevation tile is requested for it
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- WHEN the app is launched showing Interlaken at map zoom 12
- THEN no Sun & shade computations have started
- AND no requests for the elevation tile `14/8549/5781` have been sent
- WHEN the user taps `#overlay-option-sun-shade`
- THEN at least 1 Sun & shade computation has started
- AND at least 1 request for the elevation tile `14/8549/5781` has been sent

### Requirement: OVL-2 Zoom
Below map zoom 11, `Sun & shade` MUST draw and compute nothing, and the status card MUST say `Zoom in to see sun and shade`.

#### Scenario: Just below map zoom 11 nothing is drawn or computed and the status card asks to zoom in
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the app is launched showing Interlaken at map zoom 10.9
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#overlay-notice` shows `Zoom in to see sun and shade`
- AND the map shows no pixel of the colour #89A2C0
- AND no Sun & shade computations have started

#### Scenario: Below map zoom 11 no elevation tile is requested for the overlay by day
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 10.9
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#overlay-notice` shows `Zoom in to see sun and shade`
- AND no Sun & shade computations have started
- AND no requests for the elevation tile `14/8549/5781` have been sent

#### Scenario: Zooming out below map zoom 11 removes the overlay and zooming in brings it back
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 11.5
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user pinches the map to zoom out by 1 level
- THEN `#overlay-notice` shows `Zoom in to see sun and shade`
- AND the map shows no pixel of the colour #89A2C0
- WHEN the user pinches the map to zoom in by 1 level
- THEN the overlay shows shade in the whole visible area
- AND `#overlay-notice` is not shown

### Requirement: OVL-3 Cells
At zoom 11 or more, the overlay MUST cover the whole map view, the parts behind controls included, with square cells no larger than the resolution's cell size (OVL-9).

#### Scenario: At map zoom 11 the overlay covers the whole map view
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 11
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows shade in the whole visible area
- AND `#overlay-notice` is not shown
- AND `#overlay-layer` and `#map` are equally wide
- AND `#overlay-layer` and `#map` are equally tall

#### Scenario: The overlay also covers the map behind the information panel
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 14
- AND the user taps `#overlay-option-sun-shade`
- AND the user selects the time 12:00
- WHEN the user drags the map 300 pt up
- THEN `#overlay-notice` shows `Computing sun and shade …`
- AND the overlay shows shade around (40, 100) pt from the crosshair

#### Scenario: Every cell of a flat plain is sun with the upper edge at 30.0°
@android @ios @web
- GIVEN the case `ref-55-sun`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Every cell of a flat plain is shade with the upper edge at -10.0°
@android @ios @web
- GIVEN the case `ref-55-shade`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: OVL-3 Cells – state of a cell
Each cell MUST be in sun, in shade or unknown, decided at one point in it by LIGHT-1.
All cells of an overlay MUST use the sun's position at the centre of the map view at one instant, at most 2 min from the selected time.

#### Scenario: Cells north of a ridge are in shade and cells south of it in sun at noon on 21 December
@android @ios @web
- GIVEN the terrain around Interlaken is:
  | part   | from   | to  | azimuths | height |
  | ground |        |     |          | 500 m  |
  | band   | -100 m | 0 m |          | 1500 m |
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 14
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows shade around (-40, -60) pt from the crosshair
- AND the overlay shows sun around (-40, 100) pt from the crosshair
- AND `#overlay-notice` is not shown

#### Scenario: Cells are unknown by day where their ground height is unavailable
@android @ios @web
- GIVEN every elevation tile of zoom 14 is answered with HTTP 500
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 14
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows unknown in the whole visible area

#### Scenario: At night every cell is in shade also where its ground height is unavailable
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND every elevation tile of zoom 14 is answered with HTTP 500
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 14
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows shade in the whole visible area

#### Scenario: Overlay cell with an incomplete horizon and the upper edge at 20.0° is sun
@android @ios @web
- GIVEN the case `ref-50-cell-sun`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Overlay cell with an incomplete horizon and the upper edge at 5.0° is unknown
@android @ios @web
- GIVEN the case `ref-50-cell-unknown`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Shadow of an east-west ridge 1000 m high on a plain with the upper edge at 20°
@android @ios @web
- GIVEN the case `ref-53`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Overlay cell under a peak 100 km towards the sun with the upper edge at 1.80° is shade
@android @ios @web
- GIVEN the case `ref-54-shade`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Overlay cell under a peak 100 km towards the sun with the upper edge at 2.00° is sun
@android @ios @web
- GIVEN the case `ref-54-sun`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Overlay cell at the map centre at Interlaken on 21 December at 15:00 is shade behind a peak
@android @ios @web
- GIVEN the case `ref-58-overlay`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Overlay cell at the map centre at Interlaken on 21 December at 12:00 is sun
@android @ios @web
- GIVEN the case `ref-59-overlay`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: OVL-4 Accuracy
At zoom 12 and more, at least 99.5 % of the cells MUST agree with the sunshine state at their point (LIGHT-1, with the overlay's sun); from zoom 11 up to 12, at least 99 %.

#### Scenario: Overlay cells agree with point sunshine at their sample points at Lauterbrunnen
@android @ios @web
- GIVEN the case `ref-65`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: OVL-4 Accuracy – at the crosshair
At the crosshair, the information panel MUST be authoritative; the overlay may differ from it within one cell of a shadow edge.

#### Scenario: The panel shows sun from the crosshair's own horizon where the overlay cells are in shade
@android @ios @web
- GIVEN the terrain around Interlaken is:
  | part   | from   | to     | azimuths | height |
  | ground |        |        |          | 500 m  |
  | band   | -400 m | -300 m |          | 1500 m |
- AND the horizon at Interlaken is complete at 0° in every direction
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 14
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows shade around 40 pt left of the crosshair
- AND `#sun-state` shows `Sun`
- AND the state badge is sun
- AND the sun line is solid
- AND the sun symbol's fill is sun
- AND `#sunshine-headline` shows `Sunshine <from>–<to>` where:
  | placeholder | value    |
  | from        | any time |
  | to          | any time |

#### Scenario: The panel shows shade from the crosshair's own horizon where the overlay cells are in sun
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 80° in every direction
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 14
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows sun around 40 pt left of the crosshair
- AND `#sun-state` shows `Shade`
- AND the state badge is shade
- AND the sun line is dashed
- AND the sun symbol's fill is empty

#### Scenario: The centre cell agrees with the panel at Interlaken at 15:00, far from a shadow edge
@android @ios @web
- GIVEN the case `ref-58-overlay`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The centre cell agrees with the panel at Interlaken at 12:00, far from a shadow edge
@android @ios @web
- GIVEN the case `ref-59-overlay`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: OVL-5 Appearance
The overlay MUST be fixed to the terrain and drawn between the map tiles and the position dot.
Shade MUST be tinted Shade, sun MUST be left clear, and unknown MUST be hatched (LOOK-3), at the `Overlay opacity` (default 60 %).
Cell edges MUST be crisp.

#### Scenario: Sun is left clear and shade is tinted Shade at the default opacity of 60 %
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 14
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the pixel at 40 pt left of the crosshair is #FFFFFF
- WHEN the user selects the time 02:00
- THEN the overlay shows shade around 40 pt left of the crosshair
- AND the pixel at 40 pt left of the crosshair is #89A2C0 (±2 per channel)

#### Scenario: Shade is tinted at an overlay opacity of 20 %
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
  | Overlay opacity  | 20 %  |
- AND the app is launched showing Interlaken at map zoom 14
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows shade around 40 pt left of the crosshair
- AND the pixel at 40 pt left of the crosshair is #D8E0EA (±2 per channel)

#### Scenario: Shade is tinted at an overlay opacity of 90 %
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
  | Overlay opacity  | 90 %  |
- AND the app is launched showing Interlaken at map zoom 14
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows shade around 40 pt left of the crosshair
- AND the pixel at 40 pt left of the crosshair is #4E74A1 (±2 per channel)

#### Scenario: Unknown is hatched at the overlay opacity
@android @ios @web
- GIVEN every elevation tile of zoom 14 is answered with HTTP 500
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 14
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows unknown around 40 pt left of the crosshair
- AND the hatching around 40 pt left of the crosshair is #A3AAB1 on #EDF0F3

#### Scenario: The position dot is drawn above the overlay
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the app's location access is precise
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 14
- AND the user taps `#overlay-option-sun-shade`
- WHEN the device reports the position 46.6863° N, 7.8612° E
- THEN the position dot is fresh at 46.6863° N, 7.8612° E
- AND the pixel at the map position 46.6863° N, 7.8612° E is #D42A20
- AND the overlay shows shade around 40 pt right of the crosshair

#### Scenario: Cell edges stay crisp at a shadow edge and no frame blends two overlays
@android @ios @web
- GIVEN the terrain around Interlaken is:
  | part   | from   | to  | azimuths | height |
  | ground |        |     |          | 500 m  |
  | band   | -100 m | 0 m |          | 1500 m |
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 14
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows shade around (-40, -60) pt from the crosshair
- AND the overlay shows sun around (-40, 100) pt from the crosshair
- WHEN the user drags the time tape until the needle is at 02:00
- THEN the overlay shows shade in the whole visible area
- AND every map frame drawn since 1 s shows only sun, shade and unknown overlay pixels

#### Scenario: The overlay moves with the map while the map is dragged
@android @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 14
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user starts dragging the map at the crosshair
- AND the user moves the finger 100 pt right
- THEN the overlay shows shade around 40 pt left of the crosshair
- AND the pixel at 130 pt left of the crosshair is #FFFFFF
- WHEN the user lifts the finger
- THEN the overlay shows shade in the whole visible area

### Requirement: OVL-5 Appearance – changing the opacity
Changing the opacity MUST compute nothing again.

#### Scenario: A new overlay opacity tints the shown overlay without a new computation
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 14
- AND the user taps `#overlay-option-sun-shade`
- AND 1 s passes
- WHEN the user taps `#settings-button`
- AND the user moves the slider `#setting-overlay-opacity` to `80 %`
- AND the user taps `#settings-back`
- AND 1 s passes
- THEN the pixel at 40 pt left of the crosshair is #6183AB (±2 per channel)
- AND no Sun & shade computations have started between 2 s and 3 s

### Requirement: OVL-5 Appearance – status card
The status card MUST show the overlay's notice; without a notice there MUST be no status card. The legend of `Shade` and `Unknown` MUST be in the attribution card (VIEW-13).

#### Scenario: Without a notice there is no status card
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 14
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#overlay-notice` is not shown
- AND `#overlay-status-card` is not shown

#### Scenario: The status card shows the overlay's notice and no legend
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 10
- AND 6 s pass
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#overlay-status-card` is shown
- AND `#overlay-notice` shows `Zoom in to see sun and shade`
- AND `#attribution` is not shown
- AND `#overlay-legend` is not shown
- WHEN the user taps `#attribution-button`
- THEN `#overlay-legend` is shown

### Requirement: OVL-6 When it is computed
The overlay of the selected time MUST be computed when the camera comes to rest (a window resize included), when the time, date or resolution changes, and when the network returns while a shown cell is unknown.

#### Scenario: The overlay is computed for the new view when the camera comes to rest after a pan
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 14
- AND the user taps `#overlay-option-sun-shade`
- AND 1 s passes
- WHEN the user drags the map 100 pt right
- THEN the overlay shows shade in the whole visible area
- AND `#overlay-notice` is not shown
- AND at least 1 Sun & shade computation has started between 2 s and 3 s

#### Scenario: The overlay is computed for the new view after the device is rotated
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 14
- AND the user taps `#overlay-option-sun-shade`
- AND 1 s passes
- WHEN the device is rotated to landscape
- THEN the overlay shows shade in the whole visible area
- AND `#overlay-notice` is not shown
- AND at least 1 Sun & shade computation has started between 2 s and 3 s

#### Scenario: The overlay is computed again when the time changes
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 14
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows shade in the whole visible area
- WHEN the user selects the time 12:00
- THEN the overlay shows sun in the whole visible area
- AND `#overlay-notice` is not shown

#### Scenario: The overlay is computed again when the date changes
@android @ios @web
- GIVEN the current time is 2025-06-21 07:00
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 14
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows sun in the whole visible area
- WHEN the user selects the date 2025-12-21
- THEN `#selected-time` shows `07:00`
- AND the overlay shows shade in the whole visible area
- AND `#overlay-notice` is not shown

#### Scenario: The overlay is computed again when the resolution changes
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value  |
  | Shade resolution | Fast   |
  | Sun & shade cell | 8 pt   |
  | Sun & shade step | 30 min |
- AND the app is launched showing Interlaken at map zoom 14
- AND the user taps `#overlay-option-sun-shade`
- AND 1 s passes
- WHEN the user taps `#settings-button`
- AND the user chooses `Custom` for `Shade resolution`
- AND the user taps `#settings-back`
- THEN exactly 48 Sun & shade computations have started between 2 s and 2 s
- AND the strip has 48 steps of 30 min
- AND the overlay shows shade in the whole visible area

#### Scenario: The overlay is computed again when the network returns while its cells are unknown
@android @ios @web
- GIVEN every elevation tile of zoom 14 is answered with HTTP 500
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 14
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows unknown in the whole visible area
- WHEN every elevation tile of zoom 14 is answered normally again
- AND the device goes offline
- AND the device goes online
- AND 5 s pass
- THEN the overlay shows sun in the whole visible area
- AND `#overlay-notice` is not shown

### Requirement: OVL-6 When it is computed – previous overlay and notice
Until its replacement is ready, the previous overlay MUST stay, moving and scaling with the map; parts that no overlay covers MUST stay clear.
`Computing sun and shade …` MUST show while part of the view lacks the overlay of the selected time at the current resolution.

#### Scenario: Computing sun and shade … shows and the map stays clear until the first overlay is ready
@android @ios @web
- GIVEN the terrain around Interlaken is:
  | part   | from   | to  | azimuths | height |
  | ground |        |     |          | 500 m  |
  | band   | -100 m | 0 m |          | 1500 m |
- AND every elevation tile is not answered
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 14
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#overlay-notice` shows `Computing sun and shade …`
- AND the map shows no pixel of the colour #89A2C0
- AND the map shows no pixel of the colour #A3AAB1
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#overlay-notice` is not shown
- AND the overlay shows shade around (-40, -60) pt from the crosshair

#### Scenario: The previous overlay stays until the overlay of a new time is ready
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 14
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows shade in the whole visible area
- AND `#overlay-notice` is not shown
- WHEN the user selects the time 12:00
- THEN `#overlay-notice` shows `Computing sun and shade …`
- AND the overlay shows shade in the whole visible area
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#overlay-notice` is not shown
- AND the overlay shows sun in the whole visible area

#### Scenario: The previous overlay moves with the map and the newly shown part stays clear
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 14
- AND the user taps `#overlay-option-sun-shade`
- AND the user selects the time 12:00
- WHEN the user drags the map 100 pt right
- THEN `#overlay-notice` shows `Computing sun and shade …`
- AND the overlay shows shade around 60 pt left of the crosshair
- AND the pixel at 130 pt left of the crosshair is #FFFFFF

#### Scenario: The previous overlay scales with the map and the part around it stays clear
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 14
- AND the user taps `#overlay-option-sun-shade`
- AND the user selects the time 12:00
- WHEN the user pinches the map to zoom out by 1 level
- THEN `#overlay-notice` shows `Computing sun and shade …`
- AND the overlay shows shade around 60 pt left of the crosshair
- AND the pixel at 130 pt left of the crosshair is #FFFFFF

### Requirement: OVL-6 When it is computed – newer causes and tape drags
A newer cause MUST cancel the running computation.
While the tape is dragged, intermediate steps may be skipped, but the final one MUST always be shown.

#### Scenario: The result of a cancelled computation never replaces the overlay of the selected time
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 14
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user selects the time 12:00
- AND the user selects the time 02:00
- AND every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#selected-time` shows `02:00`
- AND the overlay shows shade in the whole visible area
- AND `#overlay-notice` is not shown

#### Scenario: The overlay of the final step is shown after a drag of the time tape
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 14
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user drags the time tape until the needle is at 12:00
- THEN the time under the needle is 12:00
- AND the overlay shows sun in the whole visible area
- AND `#overlay-notice` is not shown

#### Scenario: The final step of a tape drag is shown while the steps passed on the way are not ready
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 14
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#overlay-notice` shows `Computing sun and shade …`
- WHEN the user drags the time tape until the needle is at 02:00
- THEN the time under the needle is 02:00
- AND the overlay shows shade in the whole visible area
- AND `#overlay-notice` is not shown

### Requirement: OVL-7 The whole day
Once the selected time is shown, the app MUST compute the other steps of the selected day in the background, nearer steps first, without slowing the map or the selected time.
Scrubbing to a ready step MUST show it at once, without a notice.
A change of time within the day MUST NOT restart this work.

#### Scenario: Every step of the selected day is computed once the selected time is shown
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 14
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the strip has 144 steps of 10 min
- AND no strip step is not computed
- AND `#tape-progress` shows `100 %`
- AND exactly 144 Sun & shade computations have started
- AND no Sun & shade step has been computed twice

#### Scenario: The other steps of the day wait until the selected time is shown
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 14
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#overlay-notice` shows `Computing sun and shade …`
- AND at most 1 Sun & shade computation has started
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#overlay-notice` is not shown
- AND no strip step is not computed
- AND no Sun & shade step has been computed twice

#### Scenario: Scrubbing to a ready step shows it at once without a notice or a new computation
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 14
- AND the user taps `#overlay-option-sun-shade`
- AND 1 s passes
- WHEN the user drags the time tape until the needle is at 02:00
- THEN the overlay shows shade in the whole visible area
- AND `#overlay-notice` is not shown
- AND no Sun & shade computations have started between 2 s and 3 s

#### Scenario: A change of time within the day does not restart the day's work
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 14
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user selects the time 03:00
- THEN the overlay shows shade in the whole visible area
- AND `#overlay-notice` is not shown
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN no strip step is not computed
- AND `#tape-progress` shows `100 %`
- AND no Sun & shade step has been computed twice

#### Scenario: Manual check: the map and the selected time stay fast while the day is computed
@android @ios @web
- GIVEN the reference device of BUDGET-1, the `Timings` debug switch on, `Shade resolution` `Normal`, and the map over Lauterbrunnen at map zoom 12 on 2025-12-21
- WHEN the user selects `Sun & shade` and, while the progress in the panel's footer is below 100 %, pans the map by half a screen and then changes the time three times
- THEN the map follows the finger with no two frames more than 100 ms apart (BUDGET-3), and the median of the three overlay durations in the debug box is within the budget of BUDGET-4 for one time at `Normal`, 500 ms (web, in the reference phone's browser: 1 s, BUDGET-7)

### Requirement: OVL-7 The whole day – stopping
The work MUST stop when the overlay is switched off or the date, the resolution or the resting area changes; computed steps MUST be kept.

#### Scenario: The day's work stops when the overlay is switched off
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- AND 1 s passes
- WHEN the user taps `#overlay-option-off`
- AND 1 s passes
- AND every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN no Sun & shade computations have started between 2 s and 3 s
- AND no requests for the elevation tile `14/8549/5781` have been sent between 2 s and 3 s

#### Scenario: The work on the old day stops when the date changes
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 14
- AND the user taps `#overlay-option-sun-shade`
- AND 1 s passes
- WHEN the user selects the date 2025-12-22
- AND every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN no strip step is not computed
- AND at most 144 Sun & shade computations have started between 2 s and 2 s

#### Scenario: The work on the old day stops when the resolution changes
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the stored settings are:
  | setting          | value  |
  | Shade resolution | Fast   |
  | Sun & shade cell | 8 pt   |
  | Sun & shade step | 30 min |
- AND the app is launched showing Interlaken at map zoom 14
- AND the user taps `#overlay-option-sun-shade`
- AND 1 s passes
- WHEN the user taps `#settings-button`
- AND the user chooses `Custom` for `Shade resolution`
- AND the user taps `#settings-back`
- AND every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN the strip has 48 steps of 30 min
- AND no strip step is not computed
- AND at most 48 Sun & shade computations have started between 2 s and 2 s

#### Scenario: The work on the old day stops when the resting area changes
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 14
- AND the user taps `#overlay-option-sun-shade`
- AND 1 s passes
- WHEN the user drags the map 100 pt right
- AND every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN no strip step is not computed
- AND at most 144 Sun & shade computations have started between 2 s and 3 s

#### Scenario: Steps computed before the overlay was switched off are kept
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 14
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user taps `#overlay-option-off`
- AND the user taps `#overlay-option-sun-shade`
- THEN the overlay shows shade in the whole visible area
- AND `#overlay-notice` is not shown
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN no strip step is not computed
- AND no Sun & shade step has been computed twice

### Requirement: OVL-7 The whole day – leaving the app
Leaving the app MUST keep the computed steps, and the work MUST go on as far as the platform allows.

#### Scenario: A computed day is shown again without new work after the app was left
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 14
- AND the user taps `#overlay-option-sun-shade`
- AND 1 s passes
- WHEN the app goes to the background
- AND the app returns to the foreground
- THEN the overlay shows shade in the whole visible area
- AND no strip step is not computed
- AND no Sun & shade computations have started between 2 s and 2 s

#### Scenario: The day is finished after the app was left and no step is computed twice
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 14
- AND the user taps `#overlay-option-sun-shade`
- WHEN the app goes to the background
- AND every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- AND the app returns to the foreground
- THEN no strip step is not computed
- AND `#tape-progress` shows `100 %`
- AND no Sun & shade step has been computed twice

### Requirement: OVL-7 The whole day – journey
Apps: once the selected time is shown, the app MUST compute the other steps of the selected day in the background, and scrubbing to a ready step MUST show it at once, without a notice.
The work MUST stop when the overlay is switched off or the date, the resolution or the resting area changes; computed steps MUST be kept.

#### Scenario: Journey: A day of sun and shade
@android @ios
- GIVEN the terrain around Interlaken is:
  | part   | from   | to     | azimuths | height |
  | ground |        |        |          | 500 m  |
  | band   | -400 m | -300 m |          | 1500 m |
- AND the horizon at Interlaken is complete at 0° in every direction
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- THEN the strip step at 12:00 is sun
- WHEN every elevation tile is not answered
- AND the user taps `#overlay-option-sun-shade`
- THEN `#overlay-notice` shows `Computing sun and shade …`
- WHEN every elevation tile is answered normally again
- AND every elevation tile of zoom 14 is answered with HTTP 500
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN the overlay shows unknown in the whole visible area
- AND the hatching around 40 pt left of the crosshair is #A3AAB1 on #EDF0F3
- WHEN every elevation tile of zoom 14 is answered normally again
- AND the device goes offline
- AND the device goes online
- AND 5 s pass
- THEN the overlay shows shade around (-40, -60) pt from the crosshair
- AND the pixel at (-40, -60) pt from the crosshair is #89A2C0 (±2 per channel)
- AND the overlay shows sun around (-40, 100) pt from the crosshair
- AND the strip step at 12:00 is shade
- AND no strip step is not computed
- WHEN 1 s passes
- AND the user drags the time tape until the needle is at 02:00
- THEN the overlay shows shade in the whole visible area
- AND `#overlay-notice` is not shown
- WHEN the user drags the time tape until the needle is at 12:00
- THEN the overlay shows sun around (-40, 100) pt from the crosshair
- AND no Sun & shade computations have started between 7 s and 9 s
- WHEN the user drags the map 100 pt right
- THEN the overlay shows shade around (-100, -60) pt from the crosshair
- WHEN the user drags the map 100 pt up
- THEN the strip step at 12:00 is sun
- WHEN every elevation tile is not answered
- AND the user drags the map from (-100, -50) pt from the crosshair to (100, 50) pt from the crosshair
- THEN `#overlay-notice` shows `Computing sun and shade …`
- AND the overlay shows shade around (60, -60) pt from the crosshair
- AND the pixel at (-60, -60) pt from the crosshair is #FFFFFF
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#overlay-notice` is not shown
- AND the overlay shows shade around (0, -60) pt from the crosshair
- WHEN the user pinches the map to zoom in by 1 level
- THEN the overlay shows shade around (-40, -60) pt from the crosshair
- AND the overlay shows sun around (-40, 100) pt from the crosshair
- WHEN the user pinches the map to zoom out by 3 levels
- THEN `#overlay-notice` shows `Zoom in to see sun and shade`
- AND the map shows no pixel of the colour #89A2C0
- WHEN the user taps `#settings-button`
- AND the user chooses `Detailed` for `Shade resolution`
- AND the user taps `#settings-back`
- THEN the strip has 288 steps of 5 min
- WHEN the user taps `#settings-button`
- AND the user chooses `Custom` for `Shade resolution`
- AND the user taps `#setting-custom-resolution`
- AND the user moves the slider `#custom-sun-shade-cell` to `8 pt`
- AND the user moves the slider `#custom-sun-shade-step` to `30 min`
- AND the user taps `#custom-resolution-back`
- AND the user taps `#settings-back`
- AND the user pinches the map to zoom in by 2 levels
- THEN the strip has 48 steps of 30 min
- AND the overlay shows shade around (-40, -60) pt from the crosshair
- WHEN 1 s passes
- AND the user taps `#settings-button`
- AND the user moves the slider `#setting-overlay-opacity` to `30 %`
- AND the user taps `#settings-back`
- THEN the pixel at (-40, -60) pt from the crosshair is #C4D1E0 (±2 per channel)
- AND no Sun & shade computations have started between 16 s and 16 s
- WHEN the user taps `#settings-button`
- AND the user chooses `Fast` for `Shade resolution`
- AND the user taps `#settings-back`
- THEN the strip has 144 steps of 10 min
- AND the overlay shows shade around (-40, -60) pt from the crosshair
- WHEN the user selects the date 2025-12-22
- AND the user selects the date 2025-12-23
- AND 1 s passes
- AND the user selects the date 2025-12-21
- THEN the overlay shows shade around (-40, -60) pt from the crosshair
- AND no strip step is not computed
- AND no Sun & shade computations have started between 17 s and 17 s
- WHEN the user taps `#settings-button`
- AND the user turns `#debug-switch-timings` on
- AND the user turns `#debug-switch-tiles` on
- AND the user turns `#debug-switch-day-state` on
- AND the user turns `#debug-switch-agreement` on
- AND the user taps `#settings-back`
- THEN `#debug-box` is shown
- AND the debug box counts no unavailable tiles for the overlay
- AND `#debug-box` cannot be scrolled
- AND no floating element lies within 0 pt of the crosshair's box
- WHEN the user taps `#overlay-option-off`
- AND 1 s passes
- AND the user drags the map 100 pt right
- THEN the map shows no pixel of the colour #C4D1E0
- AND `#overlay-status-card` is not shown
- AND no Sun & shade computations have started between 18 s and 19 s

### Requirement: OVL-8 Kept days
While the app runs, it MUST keep computed days, partial ones included, by area, date and resolution.
Selecting one again MUST show its steps at once and compute only what is missing.
The day being shown MUST never be dropped. Kept days need not survive a restart.

#### Scenario: A kept day of another date is shown again without a new computation
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 14
- AND the user taps `#overlay-option-sun-shade`
- AND the user selects the date 2025-12-22
- AND 1 s passes
- WHEN the user selects the date 2025-12-21
- THEN the overlay shows shade in the whole visible area
- AND `#overlay-notice` is not shown
- AND no strip step is not computed
- AND no Sun & shade computations have started between 2 s and 2 s

#### Scenario: A kept day of another resolution is shown again without a new computation
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value  |
  | Shade resolution | Fast   |
  | Sun & shade cell | 8 pt   |
  | Sun & shade step | 30 min |
- AND the app is launched showing Interlaken at map zoom 14
- AND the user taps `#overlay-option-sun-shade`
- AND the user taps `#settings-button`
- AND the user chooses `Custom` for `Shade resolution`
- AND the user taps `#settings-back`
- AND 1 s passes
- WHEN the user taps `#settings-button`
- AND the user chooses `Fast` for `Shade resolution`
- AND the user taps `#settings-back`
- THEN the strip has 144 steps of 10 min
- AND no strip step is not computed
- AND the overlay shows shade in the whole visible area
- AND no Sun & shade computations have started between 2 s and 2 s

#### Scenario: The kept day of the same area is shown again after Off without a new computation
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 14
- AND the user taps `#overlay-option-sun-shade`
- AND 1 s passes
- WHEN the user taps `#overlay-option-off`
- AND the user taps `#overlay-option-sun-shade`
- THEN the overlay shows shade in the whole visible area
- AND `#overlay-notice` is not shown
- AND no Sun & shade computations have started between 2 s and 2 s

#### Scenario: A kept day of another area is shown again without a new computation
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 14
- AND the user taps `#overlay-option-sun-shade`
- AND the device is rotated to landscape
- AND 1 s passes
- WHEN the device is rotated to portrait
- THEN the overlay shows shade in the whole visible area
- AND `#overlay-notice` is not shown
- AND no strip step is not computed
- AND no Sun & shade computations have started between 3 s and 4 s

#### Scenario: A partial day is kept and only its missing steps are computed when it is selected again
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 14
- AND the user taps `#overlay-option-sun-shade`
- AND the user selects the date 2025-12-22
- WHEN the user selects the date 2025-12-21
- THEN the overlay shows shade in the whole visible area
- AND `#overlay-notice` is not shown
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN no strip step is not computed
- AND no Sun & shade step has been computed twice

### Requirement: OVL-8 Kept days – unknown cells
A day with unknown cells MUST be computed again when it is shown while online.

#### Scenario: A kept day with unknown cells is computed again when it is shown after the network returned
@android @ios @web
- GIVEN every elevation tile of zoom 14 is answered with HTTP 500
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 14
- AND the user taps `#overlay-option-sun-shade`
- AND the user selects the date 2025-12-22
- AND every elevation tile of zoom 14 is answered normally again
- AND the device goes offline
- AND the device goes online
- AND 5 s pass
- WHEN the user selects the date 2025-12-21
- THEN the overlay shows sun in the whole visible area
- AND `#overlay-notice` is not shown
- AND no strip step is unknown

### Requirement: OVL-8 Kept days – reuse after a pan
After a pan, cells of a kept day of the same date and resolution may be reused, but MUST never be reused from a lower zoom; seams MUST show neither gaps nor double tint.

#### Scenario: After pans the overlay shows neither gaps nor double tint
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 14
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user drags the map 100 pt right
- AND the user drags the map 60 pt up
- THEN the overlay shows shade in the whole visible area
- AND `#overlay-notice` is not shown

### Requirement: OVL-9 Resolutions
The setting `Shade resolution` MUST set the cell size and the time step: `Fast` 4 pt and 10 min; `Normal` (default) 2 pt and 5 min; `Detailed` 1 pt and 5 min; `Custom` 1 to 8 pt and 5, 10, 15, 20 or 30 min.

#### Scenario: Shade resolution offers four resolutions and Normal is the default
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#setting-shade-resolution` shows `Shade resolution Normal`
- WHEN the user taps `#setting-shade-resolution`
- THEN the choice dialog `Shade resolution` lists the options `Fast`, `Normal`, `Detailed` and `Custom`, with `Normal` marked

#### Scenario: Normal, the default, has a time step of 5 min
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the strip has 288 steps of 5 min

#### Scenario: Fast has a time step of 10 min
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 10
- THEN the strip has 288 steps of 5 min
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the strip has 144 steps of 10 min

#### Scenario: Detailed has a time step of 5 min
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value    |
  | Shade resolution | Detailed |
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the strip has 288 steps of 5 min

#### Scenario: Custom has the time step of its custom resolution
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
  | Sun & shade cell | 6 pt   |
  | Sun & shade step | 15 min |
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the strip has 96 steps of 15 min

### Requirement: OVL-9 Resolutions – custom resolution
`Custom` MUST start at the values of `Normal`, which its page, `Custom resolution`, changes with two sliders.

#### Scenario: Custom starts at the values of Normal
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 10
- AND the user taps `#overlay-option-sun-shade`
- AND the user taps `#settings-button`
- WHEN the user chooses `Custom` for `Shade resolution`
- AND the user taps `#setting-custom-resolution`
- THEN `#custom-resolution-page` is shown
- AND `#custom-sun-shade-cell` is announced as a slider
- AND `#custom-sun-shade-cell-value` shows `2 pt`
- AND `#custom-sun-shade-step` is announced as a slider
- AND `#custom-sun-shade-step-value` shows `5 min`
- WHEN the user taps `#custom-resolution-back`
- AND the user taps `#settings-back`
- THEN the strip has 288 steps of 5 min

#### Scenario: The two sliders of the Custom resolution page change the cell size and the time step
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
- AND the app is launched showing Interlaken at map zoom 10
- AND the user taps `#overlay-option-sun-shade`
- AND the user taps `#settings-button`
- AND the user taps `#setting-custom-resolution`
- WHEN the user moves the slider `#custom-sun-shade-cell` to `8 pt`
- AND the user moves the slider `#custom-sun-shade-step` to `30 min`
- THEN `#custom-sun-shade-cell-value` shows `8 pt`
- AND `#custom-sun-shade-step-value` shows `30 min`
- WHEN the user taps `#custom-resolution-back`
- AND the user taps `#settings-back`
- THEN the strip has 48 steps of 30 min

#### Scenario: The sliders reach 1 pt and each of the time steps
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
- AND the app is launched showing Interlaken at map zoom 10
- AND the user taps `#settings-button`
- AND the user taps `#setting-custom-resolution`
- WHEN the user moves the slider `#custom-sun-shade-cell` to `1 pt`
- THEN `#custom-sun-shade-cell-value` shows `1 pt`
- WHEN the user moves the slider `#custom-sun-shade-step` to `10 min`
- THEN `#custom-sun-shade-step-value` shows `10 min`
- WHEN the user moves the slider `#custom-sun-shade-step` to `15 min`
- THEN `#custom-sun-shade-step-value` shows `15 min`
- WHEN the user moves the slider `#custom-sun-shade-step` to `20 min`
- THEN `#custom-sun-shade-step-value` shows `20 min`

### Requirement: OVL-9 Resolutions – a change
A change MUST compute the day again, the selected time first; the old overlay MUST stay until then.

#### Scenario: The old overlay stays until the overlay of the new resolution is ready
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value  |
  | Shade resolution | Fast   |
  | Sun & shade cell | 8 pt   |
  | Sun & shade step | 30 min |
- AND every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 14
- AND the user taps `#overlay-option-sun-shade`
- AND the user selects the time 12:00
- WHEN the user taps `#settings-button`
- AND the user chooses `Custom` for `Shade resolution`
- AND the user taps `#settings-back`
- THEN `#overlay-notice` shows `Computing sun and shade …`
- AND the overlay shows shade in the whole visible area
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#overlay-notice` is not shown
- AND the overlay shows sun in the whole visible area
- AND the strip has 48 steps of 30 min

#### Scenario: After a change of resolution the selected time is computed before the other steps
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the stored settings are:
  | setting          | value  |
  | Shade resolution | Fast   |
  | Sun & shade cell | 8 pt   |
  | Sun & shade step | 30 min |
- AND the app is launched showing Interlaken at map zoom 14
- AND the user taps `#overlay-option-sun-shade`
- AND 1 s passes
- WHEN the user taps `#settings-button`
- AND the user chooses `Custom` for `Shade resolution`
- AND the user taps `#settings-back`
- THEN `#overlay-notice` shows `Computing sun and shade …`
- AND at most 1 Sun & shade computation has started between 2 s and 2 s
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#overlay-notice` is not shown
- AND exactly 48 Sun & shade computations have started between 2 s and 2 s

#### Scenario: A change on the Custom resolution page computes the day again
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
  | Sun & shade cell | 8 pt   |
  | Sun & shade step | 30 min |
- AND the app is launched showing Interlaken at map zoom 14
- AND the user taps `#overlay-option-sun-shade`
- AND 1 s passes
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-custom-resolution`
- AND the user moves the slider `#custom-sun-shade-cell` to `4 pt`
- AND the user moves the slider `#custom-sun-shade-step` to `20 min`
- AND the user taps `#custom-resolution-back`
- AND the user taps `#settings-back`
- THEN the strip has 72 steps of 20 min
- AND exactly 72 Sun & shade computations have started between 2 s and 2 s
- AND the overlay shows shade in the whole visible area
