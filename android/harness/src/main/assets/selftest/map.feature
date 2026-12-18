Feature: selftest-map

  # The steps of the map, the overlay, the sun line, the strip and the position of package 13
  # (141 to 162, 235 to 242, 247, 261) against the stub's stand-in for the map screen
  # (`stub/StubMap.kt`, design D6.2): each step passing and failing. The screen is 400 × 850 pt,
  # the crosshair at (200, 425) pt, `#sun-panel` the bottom 160 pt, `#settings-button` 48 pt at the
  # top right. The stage `map` shows Interlaken at map zoom 12: shade in the top left quarter, the
  # unknown hatching in the top right one, sun below; the sun line at 135°, 120 pt; the dot at
  # 46.6745° N, 7.8529° E with 500 m of accuracy; a strip of 10-min steps, night until 08:10,
  # shade until 09:00, sun until 15:30, shade until 16:40, night after, the needle at 12:00.

  # --- 141 to 143, 247: the camera ---------------------------------------------------------------

  @android @stage-map
  Scenario: Steps 141, 142, 143 and 247 read the camera from the app's graph
    Given the app is launched
    Then the map centre is Interlaken
    And the map centre is 46.6864° N, 7.8633° E (±0.0002°)
    And the map zoom is 12
    And the map zoom is 12.005 (±0.01)
    And the map is north-up and flat
    And the map centre's latitude is between 46.68° and 46.69°
    And the map centre's latitude is between 46.6863° and 46.6863°

  # fails with: the map centre is 46.6863° N, 7.8632° E at map zoom 12, expected Lauterbrunnen (±0.0001°
  @android @stage-map @fails-at-2
  Scenario: Step 141 fails on another centre
    Given the app is launched
    Then the map centre is Lauterbrunnen

  # fails with: the map zoom is 12, expected 13 (±0.01)
  @android @stage-map @fails-at-2
  Scenario: Step 142 fails on another zoom
    Given the app is launched
    Then the map zoom is 13

  # fails with: is not north-up and flat: the tile 14/
  @android @stage-map-tiles @fails-at-2
  Scenario: Step 143 fails when the frame's tiles lie off the grid of a north-up, flat map
    Given the app is launched
    Then the map is north-up and flat

  # fails with: the map centre's latitude is 46.6863°, expected between 46.7° and 46.8°
  @android @stage-map @fails-at-2
  Scenario: Step 247 fails on a latitude outside the range
    Given the app is launched
    Then the map centre's latitude is between 46.7° and 46.8°

  # --- 144 to 146: the overlay's pixels --------------------------------------------------------------

  @android @stage-map
  Scenario: Step 144 classes the pixels around a point, the crosshair, the sun line and the dot left out
    Given the app is launched
    Then the overlay shows shade around (-40, -60) pt from the crosshair
    And the overlay shows unknown around (40, -100) pt from the crosshair
    And the overlay shows sun around (40, 100) pt from the crosshair
    And the overlay shows sun around the map position 46.68° N, 7.88° E

  # fails with: the overlay around (-40, -60) pt from the crosshair is not sun: 1024 of 1024 counted pixels
  @android @stage-map @fails-at-2
  Scenario: Step 144 fails on another class
    Given the app is launched
    Then the overlay shows sun around (-40, -60) pt from the crosshair

  # fails with: the overlay around (40, -100) pt from the crosshair is not the unknown hatching: none of its 1024 counted pixels is within ±8 of Hatch over white (#A3AAB1)
  @android @stage-map-fog @fails-at-2
  Scenario: Step 144 fails on unknown where Fog has no stripe of Hatch
    Given the app is launched
    Then the overlay shows unknown around (40, -100) pt from the crosshair

  # fails with: the overlay around (-40, -60) pt from the crosshair is not unknown: 1024 of 1024 counted pixels are not within ±8 per channel of the unknown hatching
  @android @stage-map-sun @fails-at-2
  Scenario: Step 144 fails on unknown over sun
    Given the app is launched
    Then the overlay shows unknown around (-40, -60) pt from the crosshair

  # fails with: the overlay around the centre of `#settings-button` has no counted pixel
  @android @stage-map @fails-at-2
  Scenario: Step 144 fails where a floating element covers the whole square
    Given the app is launched
    Then the overlay shows unknown around the centre of `#settings-button`

  # fails with: the overlay around the map position 46.6745° N, 7.8529° E has no counted pixel
  @android @stage-map @fails-at-2
  Scenario: Step 144 fails where the position dot and its circle cover the whole square
    Given the app is launched
    Then the overlay shows sun around the map position 46.6745° N, 7.8529° E

  @android @stage-map-sun
  Scenario: Step 145 passes on sun at 40 % with the sun line, its symbol, the dot and the floating elements left out
    Given the app is launched
    Then the overlay shows sun in the whole visible area

  @android @stage-map-shade
  Scenario: Step 145 passes on shade at 80 %
    Given the app is launched
    Then the overlay shows shade in the whole visible area

  @android @stage-map-unknown
  Scenario: Step 145 passes on the unknown hatching at 60 %
    Given the app is launched
    Then the overlay shows unknown in the whole visible area

  # fails with: the overlay in the whole visible area is not shade:
  @android @stage-map @fails-at-2
  Scenario: Step 145 fails where the map shows several classes
    Given the app is launched
    Then the overlay shows shade in the whole visible area

  @android @stage-map-sun
  Scenario: Step 146 passes on a map without the colour
    Given the app is launched
    Then the map shows no pixel of the colour #E1E6EB
    And the map shows no pixel of the colour #D42A20

  # fails with: counted pixels of the map are within ±8 per channel of #E1E6EB, e.g. the pixel at
  @android @stage-map-fog @fails-at-2
  Scenario: Step 146 fails on a blank tile of Fog
    Given the app is launched
    Then the map shows no pixel of the colour #E1E6EB

  # --- 147 to 149, 261: the sun line and its symbol -------------------------------------------------

  @android @stage-map
  Scenario: Steps 147, 148, 149 and 261 read the sun line's and the symbol's states
    Given the app is launched
    Then the sun line is solid
    And the sun line points to the azimuth 135°
    And the sun line points to the azimuth 135.5° (±0.5°)
    And the sun line is 120 pt long
    And the sun line is 130 pt long (±10 %)
    And the sun symbol's fill is sun

  # fails with: the sun line is solid, expected dashed
  @android @stage-map @fails-at-2
  Scenario: Step 147 fails on another style
    Given the app is launched
    Then the sun line is dashed

  # fails with: the sun line points to the azimuth 135°, expected 137° (±1°)
  @android @stage-map @fails-at-2
  Scenario: Step 148 fails on another azimuth
    Given the app is launched
    Then the sun line points to the azimuth 137°

  # fails with: the sun line is 120 pt long, expected 133 pt (±6.65 pt)
  @android @stage-map @fails-at-2
  Scenario: Step 149 fails on another length
    Given the app is launched
    Then the sun line is 133 pt long (±5 %)

  # fails with: the sun symbol's fill is sun, expected hatched
  @android @stage-map @fails-at-2
  Scenario: Step 261 fails on another fill
    Given the app is launched
    Then the sun symbol's fill is hatched

  # fails with: no element `#sun-line` on the screen
  @android @stage-map-unknown @fails-at-2
  Scenario: Step 147 fails without a sun line
    Given the app is launched
    Then the sun line is dotted

  # --- 150 to 156, 236, 237: the strip, the needle, the badge ------------------------------------------

  @android @stage-map
  Scenario: Steps 150 to 156, 236 and 237 read the strip, the needle and the badge
    Given the app is launched
    Then the strip step at 10:05 is sun
    And the strip step at 08:15 is shade
    And the strip steps from 09:00 to 15:29 are sun
    And no strip step is not computed
    And the first strip step that is not night is between 08:00 and 08:10
    And the last strip step that is not night is between 16:30 and 16:30
    And the first strip step that is not sun is between 00:00 and 00:00
    And the strip has 144 steps of 10 min
    And the time under the needle is 12:00
    And the time under the needle is 12:00:00
    And the time tape's hour labels are `0 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23`
    And the needle is on a step
    And the state badge is sun

  # fails with: the strip step at 08:15 (08:10) is shade, expected sun
  @android @stage-map @fails-at-2
  Scenario: Step 150 fails on another state
    Given the app is launched
    Then the strip step at 08:15 is sun

  # fails with: 6 of the 13 strip steps from 08:00 to 10:00 are not sun: 08:00 is night, 08:10 is shade
  @android @stage-map @fails-at-2
  Scenario: Step 151 fails where a step in the range has another state
    Given the app is launched
    Then the strip steps from 08:00 to 10:00 are sun

  # fails with: of the 144 strip steps are not sun
  @android @stage-map @fails-at-2
  Scenario: Step 152 fails when not every step has the state
    Given the app is launched
    Then every strip step is sun

  # fails with: the last strip step that is not night starts at 16:30 (shade), expected between 16:00 and 16:20
  @android @stage-map @fails-at-2
  Scenario: Step 153 fails when the step lies outside the range
    Given the app is launched
    Then the last strip step that is not night is between 16:00 and 16:20

  # fails with: the strip has 144 steps, expected 288 (of 5 min
  @android @stage-map @fails-at-2
  Scenario: Step 154 fails on another number of steps
    Given the app is launched
    Then the strip has 288 steps of 5 min

  # fails with: the time under the needle is 12:00:00 +01:00, expected 12:05 on 2025-12-21
  @android @stage-map @fails-at-2
  Scenario: Step 155 fails on another time
    Given the app is launched
    Then the time under the needle is 12:05

  # fails with: the time tape's hour labels are `0 1 2
  @android @stage-map @fails-at-2
  Scenario: Step 156 fails on other labels
    Given the app is launched
    Then the time tape's hour labels are `0 1 2 3`

  # fails with: the state badge is sun, expected night
  @android @stage-map @fails-at-2
  Scenario: Step 237 fails on another state
    Given the app is launched
    Then the state badge is night

  # fails with: the time under the needle is 12:03:00 +01:00, which is no step's time (it lies in the step of 12:00)
  @android @stage-map-needle @fails-at-2
  Scenario: Step 236 fails when the needle is between steps
    Given the app is launched
    Then the needle is on a step

  # --- 157 to 160, 235: the position --------------------------------------------------------------------

  @android @stage-map
  Scenario: Steps 157 to 160 read the dot, the circle and the location button
    Given the app is launched
    Then the position dot is fresh at 46.6745° N, 7.8529° E
    And the accuracy circle has a radius of 500 m
    And the accuracy circle has a radius of 520 m (±25 m)
    And the location button is waiting
    And the location button's icon is pulsing

  # fails with: `#position-dot` is fresh, expected old
  @android @stage-map @fails-at-2
  Scenario: Step 157 fails on another age
    Given the app is launched
    Then the position dot is old at 46.6745° N, 7.8529° E

  # fails with: expected 46.6755° N, 7.8529° E (±0.0001°)
  @android @stage-map @fails-at-2
  Scenario: Step 157 fails on another position
    Given the app is launched
    Then the position dot is fresh at 46.6755° N, 7.8529° E

  # fails with: expected 46.6748° N, 7.8529° E (±0.0001°)
  @android @stage-map-zoom-9 @fails-at-2
  Scenario: Step 157 keeps its default of 0.0001 degrees at map zoom 9, where half a pixel covers more
    Given the app is launched
    Then the position dot is fresh at 46.6748° N, 7.8529° E

  # fails with: `#position-dot` is not shown
  @android @stage-map-unknown @fails-at-2
  Scenario: Step 157 fails without a dot
    Given the app is launched
    Then the position dot is fresh at 46.6745° N, 7.8529° E

  # fails with: expected 300 m (±30 m)
  @android @stage-map @fails-at-2
  Scenario: Step 158 fails on another radius
    Given the app is launched
    Then the accuracy circle has a radius of 300 m

  # fails with: the location button shows `location_searching`, pulsing; ready is `my_location`, steady
  @android @stage-map @fails-at-2
  Scenario: Step 159 fails on another state
    Given the app is launched
    Then the location button is ready

  # fails with: the location button's icon is pulsing, expected steady
  @android @stage-map @fails-at-2
  Scenario: Step 160 fails on another icon
    Given the app is launched
    Then the location button's icon is steady

  @android @stage-map-arrow
  Scenario: Step 235 passes while nothing near the dot has changed since the position
    Given the app is launched
    When the device reports the position 46.6863° N, 7.8732° E
    And the device reports the heading 90°
    Then the position dot shows no direction

  # fails with: what is drawn within 48 pt of the position dot has changed since the end of step 2
  @android @stage-map-arrow @fails-at-4
  Scenario: Step 235 fails when an arrow appears beside the dot
    Given the app is launched
    When the device reports the position 46.6863° N, 7.8732° E
    And 1 s passes
    Then the position dot shows no direction

  # fails with: no step 27 has reported a position in this scenario
  @android @stage-map-arrow @fails-at-2
  Scenario: Step 235 fails without a position reported before
    Given the app is launched
    Then the position dot shows no direction

  # --- 161, 162: the app ------------------------------------------------------------------------------------

  @android @stage-map-awake
  Scenario: Steps 161 and 162 read the window's flag and the activity's state
    Given the app is launched
    Then the app does keep the screen on
    And the app is in the foreground
    When the app goes to the background
    Then the app does not keep the screen on
    And the app is not in the foreground

  @android @stage-map
  Scenario: Step 161 passes on a map that does not keep the screen on
    Given the app is launched
    Then the app does not keep the screen on

  # fails with: the app keeps the screen on
  @android @stage-map-awake @fails-at-2
  Scenario: Step 161 fails when the screen is kept on
    Given the app is launched
    Then the app does not keep the screen on

  # fails with: the app is in the foreground: its activity is in front
  @android @stage-map @fails-at-2
  Scenario: Step 162 fails on an app in front
    Given the app is launched
    Then the app is not in the foreground

  # --- 238 to 240: the frames -------------------------------------------------------------------------------

  @android @stage-map
  Scenario: Step 238 passes on a launch and a return without a move
    Given the app is launched
    Then the map has drawn no frame with another camera since the launch
    When the user taps `#settings-button`
    And the user taps `#settings-back`
    And 1 s passes
    Then the map has drawn no frame with another camera since the return
    And the map has drawn no frame with another camera since the launch

  # fails with: shows the camera 46.6863° N, 7.8632° E at map zoom 12; the map shows 46.5933° N, 7.9077° E at map zoom 12 now
  @android @stage-map-moves @fails-at-2
  Scenario: Step 238 fails when the map moved after the launch
    Given the app is launched
    Then the map has drawn no frame with another camera since the launch

  # fails with: since the return (at S + 1 s) shows the camera 46.5933° N, 7.9077° E at map zoom 12; the map shows 46.6863° N, 7.8632° E at map zoom 13 now
  @android @stage-map-moves @fails-at-5
  Scenario: Step 238 fails when the map moved after a return
    Given the app is launched
    When the user taps `#settings-button`
    And the user taps `#settings-back`
    And 1 s passes
    Then the map has drawn no frame with another camera since the return

  # fails with: the map screen has not returned from a page in this scenario
  @android @stage-map @fails-at-2
  Scenario: Step 238 fails without a return
    Given the app is launched
    Then the map has drawn no frame with another camera since the return

  @android @stage-map-frames
  Scenario: Step 239 passes on the frames after a blended one
    Given the app is launched
    When 1 s passes
    Then every map frame drawn since 1.6 s shows only sun, shade and unknown overlay pixels

  # fails with: in the frame drawn at S + 1.5 s, the pixel at
  @android @stage-map-frames @fails-at-3
  Scenario: Step 239 fails on a frame that blends two overlays
    Given the app is launched
    When 1 s passes
    Then every map frame drawn since 1 s shows only sun, shade and unknown overlay pixels

  # fails with: the map has drawn no frame since S + 5 s
  @android @stage-map-frames @fails-at-2
  Scenario: Step 239 fails when no frame was drawn since the instant
    Given the app is launched
    Then every map frame drawn since 5 s shows only sun, shade and unknown overlay pixels

  @android @stage-map
  Scenario: Step 240 reads the last frame's tiles
    Given the app is launched
    Then the map shows only map tiles of zoom 13, each drawn 256 pt wide
    And the map shows only map tiles of zoom 12 to 14, each drawn 256.4 pt wide (±0.5 pt)

  # fails with: the map draws 10 of its 10 map tiles another width than 181.02 pt (±0.5 pt): 14/
  @android @stage-map-tiles @fails-at-2
  Scenario: Step 240 fails on tiles drawn at another width
    Given the app is launched
    Then the map shows only map tiles of zoom 14, each drawn 181.02 pt wide

  # fails with: with another tile zoom than 13
  @android @stage-map-tiles @fails-at-2
  Scenario: Step 240 fails on tiles of another zoom
    Given the app is launched
    Then the map shows only map tiles of zoom 13, each drawn 90.51 pt wide

  # --- 241, 242: computations -------------------------------------------------------------------------------

  @android @stage-map-computations
  Scenario: Steps 241 and 242 count the computations, an abandoned one and a day with unknown cells
    Given the app is launched
    When 1 s passes
    Then exactly 5 Sun & shade computations have started
    And exactly 1 horizon computation has started
    And at least 2 Sun & shade computations have started between 1.5 s and 2 s
    And no Sun & shade computation has started between 1 s and 1.4 s
    And no Sun & shade step has been computed twice

  # fails with: 5 Sun & shade computations have started, expected at most 4
  @android @stage-map-computations @fails-at-3
  Scenario: Step 241 fails on another count
    Given the app is launched
    When 1 s passes
    Then at most 4 Sun & shade computations have started

  @android @stage-map-twice
  Scenario: Step 242 counts within each launch
    Given the app is launched
    When the app is closed
    And the app is launched
    Then no Sun & shade step has been computed twice

  # fails with: the step 00:00 of the day `d1` started again at S + 2.5 s, after a computation of it had ended at S + 0 s
  @android @stage-map-twice @fails-at-3
  Scenario: Step 242 fails on a step computed again in one launch
    Given the app is launched
    When 2 s pass
    Then no Sun & shade step has been computed twice
