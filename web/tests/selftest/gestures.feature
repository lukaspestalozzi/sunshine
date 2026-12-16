# The self-test of the map's gestures (openspec/STEPS.md 6.7: steps 62 to 73 and 220) and of the
# points of 3.5. Written by hand, in the generator's format; it runs against the stub page, staged
# by stage/gestures-*.js: `#debug-box` shows the pointer and wheel events that reached `#map`, one
# gesture each, `#details` those that reached `#time-tape`, and `#coordinates-label` the camera of
# a small map that follows them (latitude, longitude, zoom). The window is 400 × 850 pt, so the
# crosshair is at (200, 425); the camera starts at Interlaken at map zoom 12. The expected
# positions are the harness's own Web Mercator (tests/harness/geo.ts).
Feature: gestures

@web @stage-gestures-map @stage-gestures-pan @stage-gestures-record
Scenario: A drag goes from the crosshair in moves of at most 20 pt, at one instant of S
Given the app is launched
When the user drags the map 100 pt up
Then `#debug-box` shows `touch: down 200,425; 5 moves of at most 20 pt; up 200,325; S +0 ms`
And `#coordinates-label` shows `46.674523 7.863200 12.00` with each number ±0.000001

@web @stage-gestures-map @stage-gestures-pan @stage-gestures-record
Scenario: A drag goes from a point to a point
Given the app is launched
When the user drags the map from the crosshair to (30, 40) pt from the crosshair
Then `#debug-box` shows `touch: down 200,425; 3 moves of at most 16.67 pt; up 230,465; S +0 ms`
And `#coordinates-label` shows `46.691010 7.858050 12.00` with each number ±0.000001

@web @stage-gestures-map @stage-gestures-pan @stage-gestures-record
Scenario: A pan drags until the map centre is the position, the zoom kept
Given the app is launched
When the user pans the map to Grindelwald
Then `#coordinates-label` shows `46.624200 8.041400 12.00` with each number ±0.00001

@web @stage-gestures-map @stage-gestures-pan @stage-gestures-record
Scenario: A pan shorter than 20 pt goes 20 pt and comes back
Given the app is launched
When the user pans the map to 46.6863° N, 7.864058° E
Then `#debug-box` shows `touch: down 202.5,425; 2 moves of at most 20 pt; up 197.5,425; S +0 ms`
And `#coordinates-label` shows `46.686300 7.864058 12.00` with each number ±0.000001

@web @stage-gestures-map @stage-gestures-record @fails-at-2
Scenario: A pan fails when the map does not follow the drags
Given the app is launched
When the user pans the map to Grindelwald

@web @stage-gestures-map @stage-gestures-pan @stage-gestures-record
Scenario: A fling's last moves carry 4000 pt/s, and the map moves on
Given the app is launched
When the user flings the map right
Then `#debug-box` shows `touch: down 200,425; 5 moves of at most 20 pt; up 300,425; S +20 ms; 4000 pt/s at release`
And `#coordinates-label` shows `46.686300 7.777369 12.00` with each number ±0.000001

@web @stage-gestures-map @stage-gestures-pan @stage-gestures-record
Scenario: A pinch about the crosshair doubles the fingers' distance for one level
Given the app is launched
When the user pinches the map to zoom in by 1 level
Then `#debug-box` shows `touch: down 180,425; 1 moves of at most 20 pt; up 160,425 + down 220,425; 1 moves of at most 20 pt; up 240,425; S +0 ms`
And `#coordinates-label` shows `46.686300 7.863200 13.00` with each number ±0.000001

@web @stage-gestures-map @stage-gestures-pan @stage-gestures-record
Scenario: A pinch out about a point quarters the fingers' distance for two levels and keeps the point
Given the app is launched
When the user pinches the map to zoom out by 2 levels about 100 pt right of the crosshair
Then `#debug-box` shows `touch: down 220,425; 3 moves of at most 20 pt; up 280,425 + down 380,425; 3 moves of at most 20 pt; up 320,425; S +0 ms`
And `#coordinates-label` shows `46.686300 7.811702 10.00` with each number ±0.000001

@web @stage-gestures-map @stage-gestures-pan @stage-gestures-record @fails-at-2
Scenario: A pinch that does not fit into the window fails
Given the app is launched
When the user pinches the map to zoom in by 5 levels about (-195, -420) pt from the crosshair

@web @stage-gestures-map @stage-gestures-pan @stage-gestures-record
Scenario: A double tap is two taps at one instant and one point
Given the app is launched
When the user double-taps the map at 100 pt right of the crosshair
Then `#debug-box` shows `touch: down 300,425; 0 moves of at most 0 pt; up 300,425; S +0 ms | touch: down 300,425; 0 moves of at most 0 pt; up 300,425; S +0 ms`
And `#coordinates-label` shows `46.686300 7.871783 13.00` with each number ±0.000001

@web @stage-gestures-map @stage-gestures-pan @stage-gestures-record
Scenario: A tap at a map position acts where the map draws it, and the settle second lets the tap window pass
Given the app is launched
When the user taps the map at the map position 46.6863° N, 7.880366° E
Then `#debug-box` shows `touch: down 300,425; 0 moves of at most 0 pt; up 300,425; S +0 ms`
And `#coordinates-label` shows `46.686300 7.880366 12.00` with each number ±0.000001

@web @stage-gestures-map @stage-gestures-pan @stage-gestures-record
Scenario: A tap at the centre of an element acts there, whatever lies under it
Given the app is launched
When the user taps the map at the centre of `#crosshair`
Then `#debug-box` shows `touch: down 200,425; 0 moves of at most 0 pt; up 200,425; S +0 ms`

@web @stage-gestures-map @stage-gestures-tape @stage-gestures-record
Scenario: A tap at the time tape lands in the middle of the step that holds the time
Given the app is launched
When the user taps the map at the time tape at 12:20
Then `#details` shows `touch: down 236,624; 0 moves of at most 0 pt; up 236,624; S +0 ms`
And `#debug-box` shows `nothing`

@web @stage-gestures-map @stage-gestures-tape @stage-gestures-record
Scenario: A tap beside the needle lands at the height of the strip's middle
Given the app is launched
When the user taps the map at 2 pt left of the time tape's needle
Then `#details` shows `touch: down 198,624; 0 moves of at most 0 pt; up 198,624; S +0 ms`

@web @stage-gestures-map @stage-gestures-pan @stage-gestures-record @fails-at-2
Scenario: A gesture outside the window fails
Given the app is launched
When the user taps the map at 300 pt right of the crosshair

@web @stage-gestures-map @stage-gestures-pan @stage-gestures-record
Scenario: A held drag stays down, moves, and lifts without a fling after time has passed
Given the app is launched
When the user starts dragging the map at the crosshair
Then `#debug-box` shows `touch: down 200,425; 1 moves of at most 10 pt; held at 210,425; S +0 ms`
When the user moves the finger 100 pt down
Then `#debug-box` shows `touch: down 200,425; 6 moves of at most 20 pt; held at 210,525; S +0 ms`
And `#coordinates-label` shows `46.698075 7.861483 12.00` with each number ±0.000001
When 2 s pass
And the user lifts the finger
Then `#debug-box` shows `touch: down 200,425; 6 moves of at most 20 pt; up 210,525; S +2000 ms`
And `#coordinates-label` shows `46.698075 7.861483 12.00` with each number ±0.000001

@web @stage-gestures-map @stage-gestures-pan @stage-gestures-record @fails-at-2
Scenario: The finger cannot move without a held drag
Given the app is launched
When the user moves the finger 100 pt down

@web @stage-gestures-map @stage-gestures-pan @stage-gestures-record @fails-at-2
Scenario: The finger cannot be lifted without a held drag
Given the app is launched
When the user lifts the finger

@web @stage-gestures-map @stage-gestures-pan @stage-gestures-record @fails-at-4
Scenario: A reload ends the held drag
Given the app is launched
When the user starts dragging the map at the crosshair
And the user reloads the page
And the user lifts the finger

@web @stage-gestures-map @stage-gestures-pan @stage-gestures-record
Scenario: After a reload that ended a held drag the next drag works
Given the app is launched
When the user starts dragging the map at the crosshair
And the user reloads the page
And the user drags the map 40 pt left
Then `#debug-box` shows `touch: down 200,425; 2 moves of at most 20 pt; up 160,425; S +0 ms`

@web @stage-gestures-map @stage-gestures-pan @stage-gestures-record @fails-at-3
Scenario: No other gesture starts while a drag is held
Given the app is launched
When the user starts dragging the map at the crosshair
And the user taps the map at the crosshair

@web @stage-gestures-map @stage-gestures-pan @stage-gestures-record
Scenario: A notch of the wheel is one event of deltaY 100 at the pointer
Given the app is launched
When the user scrolls the mouse wheel 1 notch forward over 100 pt right of the crosshair
Then `#debug-box` shows `wheel at 300,425: 1 events, deltaY -100`
And `#coordinates-label` shows `46.686300 7.868228 12.50` with each number ±0.000001
When the user scrolls the mouse wheel 2 notches backward over 100 pt right of the crosshair
Then `#debug-box` shows `wheel at 300,425: 1 events, deltaY -100 | wheel at 300,425: 2 events, deltaY 200`

@web @stage-gestures-map @stage-gestures-pan @stage-gestures-record
Scenario: Two fingers turn by 45° about the crosshair
Given the app is launched
When the user tries to rotate the map with two fingers
Then `#debug-box` shows `touch: down 150,425; 9 moves of at most 4.36 pt; up 164.64,389.64 + down 250,425; 9 moves of at most 4.36 pt; up 235.36,460.36; S +0 ms`

@web @stage-gestures-map @stage-gestures-record
Scenario: Two fingers move 100 pt up together
Given the app is launched
When the user tries to tilt the map with two fingers
Then `#debug-box` shows `touch: down 160,425; 5 moves of at most 20 pt; up 160,325 + down 240,425; 5 moves of at most 20 pt; up 240,325; S +0 ms`

@web @stage-gestures-map @stage-gestures-pan @stage-gestures-record
Scenario: The mouse tries to rotate with the right button and with Ctrl, and the map stays
Given the app is launched
When the user tries to rotate the map with the mouse
Then `#debug-box` shows `mouse right: down 200,425; 5 moves of at most 20 pt; up 300,425; S +0 ms | mouse left with ctrl: down 200,425; 5 moves of at most 20 pt; up 300,425; S +0 ms`
And `#coordinates-label` shows `46.686300 7.863200 12.00` with each number ±0.000001

@web @stage-gestures-map @stage-gestures-pan @stage-gestures-record
Scenario: The mouse tries to tilt with the right button and with Ctrl
Given the app is launched
When the user tries to tilt the map with the mouse
Then `#debug-box` shows `mouse right: down 200,425; 5 moves of at most 20 pt; up 200,325; S +0 ms | mouse left with ctrl: down 200,425; 5 moves of at most 20 pt; up 200,325; S +0 ms`
