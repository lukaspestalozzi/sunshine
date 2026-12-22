# The self-test of the map, strip and position checks (STEPS 6.12), of the debug box's tile counts and
# of the timing steps (6.16), by design D6.7: for each step at least one scenario that passes and one
# that must fail. The commands of the stub are in Sources/SunshineAgent/Stub/StubApp.swift and in
# Sources/SunshineAgent/Handlers/MapTiming.swift. Steps 146 and 235 read pixels: only the simulator runs
# them.
Feature: map, strip, position and timing

@ios
Scenario: Steps 141 to 143 and 247 read the camera
Given the app is launched
And the stub does `camera 46.6863 7.8632 12`
Then the map centre is Interlaken
And the map centre is 46.6868° N, 7.8632° E (±0.001°)
And the map zoom is 12
And the map zoom is 12.05 (±0.1)
And the map is north-up and flat
And the map centre's latitude is between 46° and 47°

@ios
@expect-fail: the map centre is 46.68660° N
Scenario: Step 141 fails for a centre beside the place
Given the app is launched
And the stub does `camera 46.6866 7.8632 12`
Then the map centre is Interlaken

@ios
@expect-fail: the map zoom is 12.020
Scenario: Step 142 fails for another zoom
Given the app is launched
And the stub does `camera 46.6863 7.8632 12.02`
Then the map zoom is 12

@ios
@expect-fail: the map is not north-up and flat: it is turned by 5°
Scenario: Step 143 fails for a map that is turned
Given the app is launched
And the stub does `turn 5 0`
Then the map is north-up and flat

@ios
@expect-fail: the map centre's latitude is 46.68630°
Scenario: Step 247 fails for a latitude outside the range
Given the app is launched
And the stub does `camera 46.6863 7.8632 12`
Then the map centre's latitude is between 47° and 48°

@ios
Scenario: Steps 144 and 145 see each class of the overlay
Given the app is launched
And the stub does `white`
Then the overlay shows sun in the whole visible area
When the stub does `cell 0 0 402 874 shade`
Then the overlay shows shade in the whole visible area
When the stub does `cell 280 400 60 60 unknown`
Then the overlay shows unknown around (110, 0) pt from the crosshair
And the overlay shows shade around the crosshair

@ios
@expect-fail: not shade
Scenario: Step 144 fails for one cell of another class
Given the app is launched
And the stub does `white`
And the stub does `cell 0 0 402 874 shade`
And the stub does `cell 300 430 4 4 sun`
Then the overlay shows shade around (100, 0) pt from the crosshair

@ios
@expect-fail: not sun
Scenario: Step 145 fails for one cell in a corner
Given the app is launched
And the stub does `white`
And the stub does `cell 390 840 4 4 shade`
Then the overlay shows sun in the whole visible area

@ios
Scenario: Step 146 finds no pixel of a colour that is not there
Given the app is launched
And the stub does `white`
Then the map shows no pixel of the colour #E1E6EB

@ios
@expect-fail: pt is #E1E6EB
Scenario: Step 146 fails for a blank tile
Given the app is launched
And the stub does `white`
And the stub does `fill 300 600 20 20 #E1E6EB`
Then the map shows no pixel of the colour #E1E6EB

@ios
Scenario: Steps 147 to 149, 237 and 261 read the sun line, its symbol and the badge
Given the app is launched
And the stub does `state sun-line style dashed`
And the stub does `state sun-line azimuth 359.5`
And the stub does `state sun-line length 120.4`
And the stub does `state sun-symbol fill empty`
And the stub does `state sun-state state not computed`
Then the sun line is dashed
And the sun line points to the azimuth 0°
And the sun line points to the azimuth 5° (±6°)
And the sun line is 120 pt long
And the sun line is 110 pt long (±10 %)
And the sun symbol's fill is empty
And the state badge is not computed

@ios
@expect-fail: the sun line is dashed
Scenario: Step 147 fails for another style
Given the app is launched
And the stub does `state sun-line style dashed`
Then the sun line is solid

@ios
@expect-fail: the sun line points to 182°
Scenario: Step 148 fails for another azimuth
Given the app is launched
And the stub does `state sun-line azimuth 182`
Then the sun line points to the azimuth 180°

@ios
@expect-fail: the sun line is 121 pt long
Scenario: Step 149 fails for another length
Given the app is launched
And the stub does `state sun-line length 121`
Then the sun line is 120 pt long

@ios
@expect-fail: the sun symbol's fill is fog
Scenario: Step 261 fails for another fill
Given the app is launched
And the stub does `state sun-symbol fill fog`
Then the sun symbol's fill is sun

@ios
@expect-fail: the state badge is shade
Scenario: Step 237 fails for another state
Given the app is launched
And the stub does `state sun-state state shade`
Then the state badge is night

# The strip of the self-test has five steps of 5 min, from 11:50 to 12:15 on 2025-12-21 in Zürich.
@ios
Scenario: Steps 150 to 156 and 236 read the strip and the tape
Given the app is launched
And the stub does `state time-tape-strip steps 1766314200000 shade,1766314500000 shade,1766314800000 sun,1766315100000 sun,1766315400000 not computed`
Then the strip step at 11:52 is shade
And the strip step at 12:00 is sun
And the strip step at 12:10 is not computed
And the strip steps from 12:00 to 12:09 are sun
And no strip step is night
And the first strip step that is not shade is between 12:00 and 12:05
And the last strip step that is not not computed is between 12:00 and 12:05
And the strip has 5 steps of 5 min
And the time under the needle is 12:00
And the needle is on a step
And the time tape's hour labels are `0 6 12 18`

@ios
@expect-fail: the strip step at 11:55 is shade
Scenario: Step 150 fails for a step that begins later
Given the app is launched
And the stub does `state time-tape-strip steps 1766314200000 shade,1766314500000 shade,1766314800000 sun`
Then the strip step at 11:59 is sun

@ios
@expect-fail: the strip step at 12:00 is sun
Scenario: Step 151 fails for one step of another state
Given the app is launched
And the stub does `state time-tape-strip steps 1766314200000 shade,1766314500000 shade,1766314800000 sun`
Then the strip steps from 11:50 to 12:00 are shade

@ios
@expect-fail: the strip step at 12:00 is sun
Scenario: Step 152 fails for one step of another state
Given the app is launched
And the stub does `state time-tape-strip steps 1766314500000 shade,1766314800000 sun`
Then every strip step is shade

@ios
@expect-fail: the strip step at 12:00 is sun
Scenario: Step 152 fails for one step of the state that none may have
Given the app is launched
And the stub does `state time-tape-strip steps 1766314500000 shade,1766314800000 sun`
Then no strip step is sun

@ios
@expect-fail: it starts at 12:00 and is sun
Scenario: Step 153 fails for a change at another time
Given the app is launched
And the stub does `state time-tape-strip steps 1766314500000 shade,1766314800000 sun`
Then the first strip step that is not shade is between 12:01 and 12:30

@ios
@expect-fail: the strip has 2 steps
Scenario: Step 154 fails for another number of steps
Given the app is launched
And the stub does `state time-tape-strip steps 1766314500000 shade,1766314800000 sun`
Then the strip has 288 steps of 5 min

@ios
@expect-fail: the strip step at 11:55 is 300 s long
Scenario: Step 154 fails for steps of another length
Given the app is launched
And the stub does `state time-tape-strip steps 1766314500000 shade,1766314800000 sun`
Then the strip has 2 steps of 10 min

@ios
@expect-fail: the time under the needle is 2025-12-21 12:00:01
Scenario: Step 155 fails for a second's difference
Given the app is launched
And the stub does `state time-tape needle-time 1766314801000`
Then the time under the needle is 12:00

@ios
@expect-fail: the hour labels are `0 6 12 18`
Scenario: Step 156 fails for other labels
Given the app is launched
Then the time tape's hour labels are `0 6 12`

@ios
@expect-fail: on no step
Scenario: Step 236 fails between two steps
Given the app is launched
And the stub does `state time-tape needle-time 1766314801000`
And the stub does `state time-tape-strip steps 1766314500000 shade,1766314800000 sun`
Then the needle is on a step

@ios
Scenario: Steps 157 to 160 read the position and the location button
Given the app is launched
And the stub does `dot 46.6242 8.0414 fresh 104`
Then the position dot is fresh at Grindelwald
And the position dot is fresh at 46.6250° N, 8.0414° E (±0.001°)
And the accuracy circle has a radius of 100 m
And the accuracy circle has a radius of 100 m (±5 m)
And the location button is idle
And the location button's icon is steady
When the stub does `state location-button icon pulsing`
Then the location button is waiting
And the location button's icon is pulsing
When the stub does `state location-button symbol my_location`
And the stub does `state location-button icon steady`
Then the location button is ready

@ios
@expect-fail: the position dot is old
Scenario: Step 157 fails for another age
Given the app is launched
And the stub does `dot 46.6242 8.0414 old 100`
Then the position dot is fresh at Grindelwald

@ios
@expect-fail: no position dot is shown
Scenario: Step 157 fails without a dot
Given the app is launched
Then the position dot is fresh at Grindelwald

@ios
@expect-fail: the accuracy circle has a radius of 115 m
Scenario: Step 158 fails for another radius
Given the app is launched
And the stub does `dot 46.6242 8.0414 fresh 115`
Then the accuracy circle has a radius of 100 m

@ios
@expect-fail: the location button shows `location_searching`, pulsing
Scenario: Step 159 fails for a button that waits
Given the app is launched
And the stub does `state location-button icon pulsing`
Then the location button is idle

@ios
@expect-fail: the location button's icon is steady
Scenario: Step 160 fails for an icon that stands still
Given the app is launched
Then the location button's icon is pulsing

@ios
Scenario: Steps 161 and 162 see the screen and the app's place
Given the app is launched
Then the app does not keep the screen on
And the app is in the foreground
When the stub does `awake on`
Then the app does keep the screen on
When the app goes to the background
Then the app is not in the foreground

@ios
@expect-fail: the app does not keep the screen on
Scenario: Step 161 fails for a screen that may go off
Given the app is launched
Then the app does keep the screen on

@ios
@expect-fail: the app is in the foreground
Scenario: Step 162 fails for an app that is in front
Given the app is launched
Then the app is not in the foreground

@ios
Scenario: Step 225 reads the tile counts of the debug box
Given the app is launched
And the stub does `text debug-box Whole day: 812 ms Overlay tiles: network 1, storage 69, memory 0, unavailable 2 Horizon tiles: network 53, storage 0, memory 4, unavailable 0 Memory: 57.0 MiB in 57 elevation tiles`
Then the debug box counts exactly 69 storage tiles for the overlay
And the debug box counts exactly 1 network tile for the overlay
And the debug box counts at least 53 network tiles for the horizon
And the debug box counts exactly 4 memory tiles for the horizon
And the debug box counts at most 2 unavailable tiles for the overlay

@ios
@expect-fail: the debug box counts 53 network tiles for the horizon
Scenario: Step 225 fails for another count
Given the app is launched
And the stub does `text debug-box Overlay tiles: network 0, storage 0, memory 0, unavailable 0 Horizon tiles: network 53, storage 0, memory 0, unavailable 0`
Then the debug box counts exactly 0 network tiles for the horizon

@ios
Scenario: Step 235 sees a dot that no heading changes
Given the app is launched
And the stub does `dot 46.6242 8.0414 fresh 100`
And the stub does `frame position-dot 300 500 20 20`
And the stub does `fill 300 500 20 20 #1F6FEB`
When the device reports the position Grindelwald
And the device reports the heading 90°
Then the position dot shows no direction

@ios
@expect-fail: beside the position dot
Scenario: Step 235 fails for an arrow beside the dot
Given the app is launched
And the stub does `dot 46.6242 8.0414 fresh 100`
And the stub does `frame position-dot 300 500 20 20`
And the stub does `fill 300 500 20 20 #1F6FEB`
When the device reports the position Grindelwald
And the stub does `fill 322 505 10 10 #1F6FEB`
Then the position dot shows no direction

@ios
Scenario: Step 238 sees a camera that never moved
Given the app is launched
And the stub does `frame-drawn`
Then the map has drawn no frame with another camera since the launch

@ios
@expect-fail: since the launch has another camera
Scenario: Step 238 fails for a map that has moved there
Given the app is launched
And the stub does `camera 46.6863 7.8632 12`
Then the map has drawn no frame with another camera since the launch

@ios
Scenario: Step 238 counts from the return from a page
Given the app is launched
And the stub does `camera 46.6863 7.8632 12`
And the stub does `page settings-page`
When the user goes back
And the stub does `frame-drawn`
Then the map has drawn no frame with another camera since the return

@ios
@expect-fail: since the return has another camera
Scenario: Step 238 fails for a map that moves after the return
Given the app is launched
And the stub does `page settings-page`
When the user goes back
And the stub does `frame-drawn`
And the stub does `camera 46.6863 7.8632 12`
Then the map has drawn no frame with another camera since the return

@ios
@expect-fail: since the launch has another camera: the map glides (position)
Scenario: Step 238 fails for a map whose layers glide to their places
Given the app is launched
And the stub does `map-glides`
Then the map has drawn no frame with another camera since the launch

@ios
Scenario: Step 238 sees a tile where the camera puts it
Given the app is launched
And the stub does `map-beside 0.4`
Then the map has drawn no frame with another camera since the launch

@ios
@expect-fail: lies 2 pt beside its place
Scenario: Step 238 fails for a tile that is not where the camera puts it
Given the app is launched
And the stub does `map-beside 2`
Then the map has drawn no frame with another camera since the launch

@ios
Scenario: Step 239 sees one overlay with hard edges
Given the app is launched
And the stub does `white`
And the stub does `map-overlays soft 2`
When 1 s passes
And the stub does `map-overlays hard 1`
Then every map frame drawn since 2 s shows only sun, shade and unknown overlay pixels

@ios
@expect-fail: draws 2 overlays
Scenario: Step 239 fails for two overlays in one frame
Given the app is launched
And the stub does `white`
And the stub does `map-overlays hard 2`
And the stub does `map-overlays hard 1`
Then every map frame drawn since 0 s shows only sun, shade and unknown overlay pixels

@ios
@expect-fail: smooths the overlay's cells
Scenario: Step 239 fails for smoothed cells
Given the app is launched
And the stub does `white`
And the stub does `map-overlays soft 1`
Then every map frame drawn since 0 s shows only sun, shade and unknown overlay pixels

@ios
@expect-fail: blends or moves what it draws: the map glides (position)
Scenario: Step 239 fails for a frame in which something is still on its way
Given the app is launched
And the stub does `map-glides`
Then every map frame drawn since 0 s shows only sun, shade and unknown overlay pixels

@ios
@expect-fail: draws the overlay at the opacity 0.3
Scenario: Step 239 fails for an overlay that fades in
Given the app is launched
And the stub does `map-faint 0.3`
Then every map frame drawn since 0 s shows only sun, shade and unknown overlay pixels

@ios
Scenario: Step 240 sees the tiles in the window
Given the app is launched
And the stub does `map-tile 13/4274/2891 0 0 256 256`
And the stub does `map-tile 13/4275/2891 256 0 256 256`
And the stub does `map-tile 10/500/300 0 2000 512 512`
Then the map shows only map tiles of zoom 13, each drawn 256 pt wide
And the map shows only map tiles of zoom 13 to 14, each drawn 260 pt wide (±5 pt)

@ios
@expect-fail: the map draws the tile 12/2137/1445 512 pt wide
Scenario: Step 240 fails for a tile of another zoom
Given the app is launched
And the stub does `map-tile 13/4274/2891 0 0 256 256`
And the stub does `map-tile 12/2137/1445 256 0 512 512`
Then the map shows only map tiles of zoom 13, each drawn 256 pt wide

@ios
@expect-fail: does not draw what its camera shows: the map glides (position)
Scenario: Step 240 fails while the tiles are still on their way
Given the app is launched
And the stub does `map-tile 13/4274/2891 0 0 256 256`
And the stub does `map-glides`
Then the map shows only map tiles of zoom 13, each drawn 256 pt wide

@ios
@expect-fail: the map draws no map tile
Scenario: Step 240 fails for an empty map
Given the app is launched
Then the map shows only map tiles of zoom 13, each drawn 256 pt wide

@ios
Scenario: Step 241 counts the computations by kind and time
Given the app is launched
And the stub does `compute started`
And the stub does `overlay-step started 1`
When 2 s pass
And the stub does `overlay-step started 2`
Then exactly 1 horizon computation has started
And exactly 2 Sun & shade computations have started
And exactly 1 Sun & shade computation has started between 2 s and 3 s
And exactly 0 horizon computations have started between 2 s and 3 s

@ios
@expect-fail: 1 have started
Scenario: Step 241 fails for another number
Given the app is launched
And the stub does `compute started`
Then exactly 0 horizon computations have started

@ios
Scenario: Step 242 allows a step that was abandoned and one of another launch
Given the app is launched
And the stub does `overlay-step started 1`
And the stub does `overlay-step abandoned 1`
And the stub does `overlay-step started 1`
And the stub does `overlay-step ended 1`
When the app is closed
And the app is launched
And the stub does `overlay-step started 1`
Then no Sun & shade step has been computed twice

@ios
@expect-fail: has been computed twice
Scenario: Step 242 fails for a step that is computed again
Given the app is launched
And the stub does `overlay-step started 1`
And the stub does `overlay-step ended 1`
And the stub does `overlay-step started 2`
And the stub does `overlay-step started 1`
Then no Sun & shade step has been computed twice

@ios
Scenario: Steps 194 to 198 measure the works
Given the stub does `work horizon 90,90,90,10,30,20,50,40 12/2137/1445 12/2138/1445 14/8549/5783`
And the stub does `work altitude 4 12/2137/1445`
And the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-12-21 12:00
And the horizon at the timed view's centre is measured as `horizon`
And the altitude at the timed view's centre is measured as `altitude`
Then the measurement `horizon` is at most 30 ms
And the measurement `horizon` is less than 30.1 ms
And the measurement `altitude` is at most 0.2 times the measurement `horizon`
And the work measured as `horizon` read exactly 3 different elevation tiles
And the work measured as `horizon` read at most 2 different elevation tiles of zoom 12

@ios
@expect-fail: no shade resolution
Scenario: Step 194 fails for a resolution that does not exist
Given the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-12-21 12:00 with `Finest`
And the altitude at the timed view's centre is measured as `altitude`

@ios
@expect-fail: the stub has no work altitude
Scenario: Step 195 fails for a work that fails
Given the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-12-21 12:00
And the altitude at the timed view's centre is measured as `altitude`

@ios
@expect-fail: the measurement is 30 ms
Scenario: Step 196 fails for a longer time
Given the stub does `work horizon 90,90,90,10,30,20,50,40`
And the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-12-21 12:00
And the horizon at the timed view's centre is measured as `horizon`
Then the measurement `horizon` is less than 30 ms

@ios
@expect-fail: the measurements are 30 and 4 ms
Scenario: Step 197 fails for a larger ratio
Given the stub does `work horizon 30`
And the stub does `work altitude 4`
And the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-12-21 12:00
And the horizon at the timed view's centre is measured as `horizon`
And the altitude at the timed view's centre is measured as `altitude`
Then the measurement `horizon` is at most 2 times the measurement `altitude`

@ios
@expect-fail: it read 2 elevation tiles
Scenario: Step 198 fails for another number of tiles
Given the stub does `work altitude 4 12/2137/1445 12/2138/1445`
And the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-12-21 12:00
And the altitude at the timed view's centre is measured as `altitude`
Then the work measured as `altitude` read at most 1 different elevation tiles
