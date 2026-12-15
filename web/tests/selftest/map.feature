# The self-test of the checks of the map, the overlay, the sun line, the strip and the position
# (openspec/STEPS.md 6.12: steps 141 to 162, 235 to 242, 247 and 261). Written by hand, in the
# generator's format; it runs against the stub page, staged by the scripts stage/map-*.js.
Feature: map

@web @stage-map-camera
Scenario: The camera's centre, zoom and latitude are read from the hook
Given the app is launched
Then the map centre is Interlaken
And the map centre is 46.6864° N, 7.8633° E
And the map centre is 46.69° N, 7.86° E (±0.01°)
And the map centre is 46.6864° N, 7.8632° E (±12 m)
And the map zoom is 12
And the map zoom is 12.1 (±0.1)
And the map centre's latitude is between 46° and 47°
And the map centre's latitude is between 47° and 46°
And the map is north-up and flat

@web @stage-map-camera @fails-at-2
Scenario: A map centre 0.0002° away fails
Given the app is launched
Then the map centre is 46.6863° N, 7.8634° E

@web @stage-map-camera @fails-at-2
Scenario: A map centre 13 m away fails a tolerance of 12 m
Given the app is launched
Then the map centre is 46.6864° N, 7.8633° E (±12 m)

@web @stage-map-camera @fails-at-2
Scenario: Another map zoom fails
Given the app is launched
Then the map zoom is 12.02

@web @stage-map-camera @fails-at-2
Scenario: A latitude outside the range fails
Given the app is launched
Then the map centre's latitude is between 46.69° and 47°

@web @stage-map-camera @stage-map-turned @fails-at-2
Scenario: A map turned inside its element is not north-up
Given the app is launched
Then the map is north-up and flat

@web @stage-map-camera
Scenario: The map draws tiles of zoom 12, 512 pt wide
Given the app is launched
Then the map shows only map tiles of zoom 12, each drawn 512 pt wide
And the map shows only map tiles of zoom 11 to 13, each drawn 510 pt wide (±3 pt)

@web @stage-map-camera @fails-at-2
Scenario: Tiles of another zoom fail
Given the app is launched
Then the map shows only map tiles of zoom 13, each drawn 512 pt wide

@web @stage-map-camera @fails-at-2
Scenario: Tiles of another width fail
Given the app is launched
Then the map shows only map tiles of zoom 12, each drawn 511 pt wide

@web @stage-map-camera
Scenario: No frame since the launch shows another camera
Given the app is launched
Then the map has drawn no frame with another camera since the launch

@web @stage-map-camera @stage-map-moved @fails-at-2
Scenario: A frame of another camera since the launch fails
Given the app is launched
Then the map has drawn no frame with another camera since the launch

@web @stage-map-camera @fails-at-2
Scenario: Without a return from a page there are no frames since the return
Given the app is launched
Then the map has drawn no frame with another camera since the return

@web @stage-map-camera @stage-map-return
Scenario: The frames since the return start with the step that left the page
Given the app is launched
When 5 s pass
Then `#settings-page` is not shown
And the map has drawn no frame with another camera since the return

@web @stage-map-camera @stage-map-return @fails-at-3
Scenario: The frames behind the page count since the launch
Given the app is launched
When 5 s pass
Then the map has drawn no frame with another camera since the launch

@web @stage-map-camera @stage-map-return @fails-at-4
Scenario: While a page is shown the map has not returned
Given the app is launched
When 5 s pass
And 5 s pass
Then the map has drawn no frame with another camera since the return

@web @stage-map-colours
Scenario: Frames since 5 s show only sun, shade and the hatching, and the seed records their colours
Given the app is launched
When 5 s pass
Then `#debug-box` shows `record true`
And every map frame drawn since 5 s shows only sun, shade and unknown overlay pixels
And every map frame drawn since 2025-12-21 12:00:05 shows only sun, shade and unknown overlay pixels

@web @stage-map-colours @fails-at-3
Scenario: A frame that blends Shade and Fog fails
Given the app is launched
When 5 s pass
Then every map frame drawn since 0 s shows only sun, shade and unknown overlay pixels

@web @stage-map-overlay
Scenario: The overlay shows its classes around points, without the pixels that 6.12 leaves out
Given the app is launched
Then the overlay shows shade around 100 pt left of the crosshair
And the overlay shows shade around (-150, -380) pt from the crosshair
And the overlay shows sun around (100, -200) pt from the crosshair
And the overlay shows sun around (50, -50) pt from the crosshair
And the overlay shows sun around (140, -385) pt from the crosshair
And the overlay shows unknown around (100, 200) pt from the crosshair
And the overlay shows shade around the map position 46.6863° N, 7.8532° E

@web @stage-map-overlay @fails-at-2
Scenario: Shade is not sun
Given the app is launched
Then the overlay shows sun around 100 pt left of the crosshair

@web @stage-map-overlay @fails-at-2
Scenario: The hatching is not shade
Given the app is launched
Then the overlay shows shade around (100, 200) pt from the crosshair

@web @stage-map-overlay @fails-at-2
Scenario: A square of sun and shade is neither
Given the app is launched
Then the overlay shows shade around 104 pt above the crosshair

@web @stage-map-overlay @fails-at-2
Scenario: A plain Fog area is not the hatching
Given the app is launched
Then the overlay shows unknown around 100 pt left of the crosshair

@web @stage-map-overlay @fails-at-2
Scenario: A square of which no pixel counts fails
Given the app is launched
Then the overlay shows shade around the crosshair

@web @stage-map-overlay @stage-map-overlay-covered @fails-at-2
Scenario: An overlay that the map covers is not shade
Given the app is launched
Then the overlay shows shade around 100 pt left of the crosshair

@web @stage-map-overlay @stage-map-overlay-covered @fails-at-2
Scenario: An overlay that the map covers is not unknown
Given the app is launched
Then the overlay shows unknown around (100, 200) pt from the crosshair

@web @stage-map-overlay @stage-map-overlay-covered
Scenario: An overlay that the map covers leaves the map clear, as sun is
Given the app is launched
Then the overlay shows sun around 100 pt left of the crosshair
And the overlay shows sun around (100, 200) pt from the crosshair
And the overlay shows sun in the whole visible area

@web @stage-map-overlay @stage-map-overlay-transparent @fails-at-2
Scenario: An overlay layer at an opacity that CFG-1 does not offer fails
Given the app is launched
Then the overlay shows sun around (100, -200) pt from the crosshair

@web @stage-map-overlay-shade @stage-map-overlay
Scenario: The overlay shows shade in the whole visible area, and the screen has no Fog
Given the app is launched
Then the overlay shows shade in the whole visible area
And the map shows no pixel of the colour #E1E6EB
And the map shows no pixel of the colour #FF0000

@web @stage-map-overlay @fails-at-2
Scenario: A mixed overlay is not shade in the whole visible area
Given the app is launched
Then the overlay shows shade in the whole visible area

@web @stage-map-overlay-shade @stage-map-overlay @fails-at-2
Scenario: The screen shows the shade over white at 60 %
Given the app is launched
Then the map shows no pixel of the colour #89A2C0

@web @stage-map-states
Scenario: The sun line, its symbol and the badge expose their states
Given the app is launched
Then the sun line is dashed
And the sun line points to the azimuth 0°
And the sun line points to the azimuth 1.5° (±2°)
And the sun line is 120 pt long
And the sun line is 130 pt long (±10 %)
And the sun symbol's fill is hatched
And the state badge is not computed

@web @stage-map-states @fails-at-2
Scenario: Another style of the sun line fails
Given the app is launched
Then the sun line is solid

@web @stage-map-states @fails-at-2
Scenario: An azimuth 1.5° away fails the default of ±1°
Given the app is launched
Then the sun line points to the azimuth 1°

@web @stage-map-states @fails-at-2
Scenario: A length 0.7 pt away fails
Given the app is launched
Then the sun line is 121 pt long

@web @stage-map-states @fails-at-2
Scenario: Another fill of the sun symbol fails
Given the app is launched
Then the sun symbol's fill is fog

@web @stage-map-states @fails-at-2
Scenario: Another state of the badge fails
Given the app is launched
Then the state badge is unknown

@web @stage-map-states
Scenario: The strip, the needle and the hour labels expose their states
Given the app is launched
Then the strip has 96 steps of 15 min
And the strip step at 07:59 is night
And the strip step at 08:00 is sun
And the strip step at 12:05 is shade
And the strip step at 13:00 UTC+1 is unknown
And the strip steps from 08:00 to 11:59 are sun
And the strip steps from 13:00 to 16:59 are unknown
And no strip step is not computed
And the first strip step that is not night is between 07:55 and 08:00
And the last strip step that is not night is between 16:45 and 17:00
And the last strip step that is not unknown is between 23:45 and 23:45
And the time under the needle is 12:07:30
And the time under the needle is 11:07:30 UTC
And the time tape's hour labels are `0 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23`

@web @stage-map-states @fails-at-2
Scenario: Another step size fails
Given the app is launched
Then the strip has 96 steps of 10 min

@web @stage-map-states @fails-at-2
Scenario: Another state of a step fails
Given the app is launched
Then the strip step at 12:05 is sun

@web @stage-map-states @fails-at-2
Scenario: A range of steps with one of another state fails
Given the app is launched
Then the strip steps from 08:00 to 12:00 are sun

@web @stage-map-states @fails-at-2
Scenario: Not every step is night
Given the app is launched
Then every strip step is night

@web @stage-map-states @fails-at-2
Scenario: The first step that is not night outside the range fails
Given the app is launched
Then the first strip step that is not night is between 08:15 and 09:00

@web @stage-map-states @fails-at-2
Scenario: A time on another day is not on the strip
Given the app is launched
Then the strip step at 23:30 UTC-5 is night

@web @stage-map-states @fails-at-2
Scenario: The time under the needle is compared with its seconds
Given the app is launched
Then the time under the needle is 12:07

@web @stage-map-states @fails-at-2
Scenario: Other hour labels fail
Given the app is launched
Then the time tape's hour labels are `0 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22`

@web @stage-map-states
Scenario: The needle moves onto a step
Given the app is launched
When 5 s pass
Then the needle is on a step
And the time under the needle is 12:15

@web @stage-map-states @fails-at-2
Scenario: A needle between two steps is on none
Given the app is launched
Then the needle is on a step

@web @stage-map-states
Scenario: The position dot, its circle and the location button
Given the app is launched
Then the position dot is fresh at 46.6913° N, 7.8732° E
And the position dot is fresh at 46.6913° N, 7.8732° E (±5 m)
And the accuracy circle has a radius of 300 m
And the accuracy circle has a radius of 290 m (±5 %)
And the accuracy circle has a radius of 310 m (±11 m)
And the location button is waiting
And the location button's icon is pulsing

@web @stage-map-states @fails-at-2
Scenario: A dot 0.0002° away fails
Given the app is launched
Then the position dot is fresh at 46.6915° N, 7.8732° E

@web @stage-map-states @fails-at-2
Scenario: A fresh dot is not old
Given the app is launched
Then the position dot is old at 46.6913° N, 7.8732° E

@web @stage-map-states @fails-at-2
Scenario: A circle 20 % too large fails
Given the app is launched
Then the accuracy circle has a radius of 250 m

@web @stage-map-states @fails-at-2
Scenario: A waiting button is not ready
Given the app is launched
Then the location button is ready

@web @stage-map-states @fails-at-2
Scenario: A pulsing icon is not dimmed
Given the app is launched
Then the location button's icon is dimmed

@web @fails-at-2
Scenario: Without the states of 10.3 the location button is no state of step 159
Given the app is launched
Then the location button is idle

@web @stage-map-dot
Scenario: A heading changes nothing around the dot
Given the app is launched
When 5 s pass
Then the position dot shows no direction

@web @stage-map-dot @fails-at-4
Scenario: A mark beside the dot after the position shows a direction
Given the app is launched
When 5 s pass
And 5 s pass
Then the position dot shows no direction

@web @stage-map-dot
Scenario: A mark farther than 48 pt from the dot is no direction
Given the app is launched
When 5 s pass
And the clock reaches 15 s
Then `#position-dot` is shown

@web @stage-map-dot @fails-at-2
Scenario: Without a reported position there is nothing to compare
Given the app is launched
Then the position dot shows no direction

@web @stage-map-wake
Scenario: The app keeps the screen on while it holds a wake lock
Given the app is launched
Then the app does keep the screen on
When 5 s pass
Then the app does not keep the screen on

@web @stage-map-wake @fails-at-2
Scenario: A held wake lock keeps the screen on
Given the app is launched
Then the app does not keep the screen on

@web @stage-map-wake @fails-at-3
Scenario: A closed app keeps nothing on
Given the app is launched
When the app is closed
Then the app does keep the screen on

@web
Scenario: The app is in the foreground until it is closed
Given the app is launched
Then the app is in the foreground
When the app is closed
Then the app is not in the foreground

@web @stage-map-hidden
Scenario: A hidden page is not in the foreground
Given the app is launched
Then the app is not in the foreground

@web @stage-map-hidden @fails-at-2
Scenario: A hidden page fails the foreground
Given the app is launched
Then the app is in the foreground

@web @fails-at-2
Scenario: A shown page fails the background
Given the app is launched
Then the app is not in the foreground

@web @stage-map-computations
Scenario: Computations are counted across page loads and by their start
Given the app is launched
Then exactly 1 horizon computation has started
And exactly 3 Sun & shade computations have started
And no Sun & shade step has been computed twice
When 5 s pass
And the user reloads the page
And 5 s pass
Then exactly 3 horizon computations have started
And exactly 6 Sun & shade computations have started
And exactly 1 horizon computation has started between 6 s and 10 s
And at least 2 horizon computations have started between 0 s and 6 s
And no horizon computation has started between 11.001 s and 20 s
And no Sun & shade step has been computed twice

@web @stage-map-computations @fails-at-2
Scenario: A wrong count of computations fails
Given the app is launched
Then at most 2 Sun & shade computations have started

@web @stage-map-twice @stage-map-computations @fails-at-2
Scenario: A step computed again after its end fails
Given the app is launched
Then no Sun & shade step has been computed twice
