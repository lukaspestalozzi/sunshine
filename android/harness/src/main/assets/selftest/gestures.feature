Feature: selftest-gestures

  # The steps of the map's gestures and the time tape of package 09 (62 to 72, 74 to 78) against
  # the stub's stand-in for the map and the tape (`stub/StubGestures.kt`, design D6.2): each step
  # passing and failing. The stand-in records what reached its root, gesture by gesture, in
  # `#sunshine-headline`: where the first finger came down (`map`, `tape`), the fingers, the path
  # in pt from the crosshair or the needle, the time on T from the first finger down to the last
  # finger up, and the speed at the release as Compose's velocity tracker measures it. On the
  # map the camera follows one finger (`#coordinates-text`); on the tape the needle's time
  # (`#selected-time`) follows it, 1 pt a minute, and snaps to a 5-min step at the release. The
  # stage `gestures-still` follows nothing. The screen is 400 × 850 pt, the crosshair at
  # (200, 425) pt, the tape across the screen with its strip's middle at 728 pt.

  @android @stage-gestures
  Scenario: Step 62 drags the map from the crosshair, without a fling, while S stands still
    Given the app is launched showing Interlaken at map zoom 12
    When the user drags the map 100 pt left
    Then `#sunshine-headline` shows `map 1 finger (0,0) (-100,0) 208 ms 0 pt/s`
    And `#coordinates-text` shows `46.686300, 7.880366 z12`
    And the clock reaches 2 s

  @android @stage-gestures
  Scenario: Step 62 takes a short drag beyond its end and back, out of any touch slop
    Given the app is launched showing Interlaken at map zoom 12
    When the user drags the map 10 pt down
    Then `#sunshine-headline` shows `map 1 finger (0,0) (0,34) (0,10) 208 ms 0 pt/s`

  # fails with: the finger would leave the screen at (-300, 425) pt: the screen is 400 × 850 pt
  @android @stage-gestures @fails-at-2
  Scenario: Step 62 fails on a drag that leaves the screen
    Given the app is launched showing Interlaken at map zoom 12
    When the user drags the map 500 pt left

  @android @stage-gestures
  Scenario: Step 63 drags between points given by offsets and by an element
    Given the app is launched showing Interlaken at map zoom 12
    When the user drags the map from (-30, 40) pt from the crosshair to 50 pt right of the crosshair
    Then `#sunshine-headline` shows `map 1 finger (-30,40) (50,0) 208 ms 0 pt/s`

  @android @stage-gestures
  Scenario: Step 63 drags from a map position, which comes to the crosshair
    Given the app is launched showing Interlaken at map zoom 10
    When the user drags the map from the map position Lauterbrunnen to the centre of `#crosshair`
    Then `#coordinates-text` shows `46.593500, 7.909100 z10` with each number ±0.0001

  @android @stage-gestures
  Scenario: Step 63 drags the tape from points beside the needle
    Given the app is launched showing Interlaken at map zoom 12
    When the user drags the map from 20 pt left of the time tape's needle to 60 pt right of the time tape's needle
    Then `#sunshine-headline` shows `tape 1 finger (-20,0) (60,0) 192 ms 0 pt/s`
    And `#selected-time` shows `10:40:00`

  # fails with: the finger would leave the screen at (200, 925) pt
  @android @stage-gestures @fails-at-2
  Scenario: Step 63 fails on a point off the screen
    Given the app is launched showing Interlaken at map zoom 12
    When the user drags the map from the crosshair to (0, 500) pt from the crosshair

  @android @stage-gestures
  Scenario: Step 64 pans the map in several drags, without moving S
    Given the app is launched showing Interlaken at map zoom 12
    When the user pans the map to Lauterbrunnen
    Then `#coordinates-text` shows `46.593500, 7.909100 z12` with each number ±0.0001
    And the clock reaches 2 s

  # fails with: the map does not follow the drags towards Lauterbrunnen: after 1 drag its centre is 46.6863° N, 7.8632° E
  @android @stage-gestures-still @fails-at-2
  Scenario: Step 64 fails when the map does not follow the drags
    Given the app is launched showing Interlaken at map zoom 12
    When the user pans the map to Lauterbrunnen

  @android @stage-gestures
  Scenario: Step 65 flings the map through the crosshair, fast at the release
    Given the app is launched showing Interlaken at map zoom 12
    When the user flings the map down
    Then `#sunshine-headline` shows `map 1 finger (0,-120) (0,120) 96 ms 2500 pt/s`

  # fails with: a fling of 240 pt through the crosshair does not fit on the map
  @android @stage-base @fails-at-2
  Scenario: Step 65 fails on a map too small for the swipe
    Given the app is launched
    When the user flings the map down

  @android @stage-gestures
  Scenario: Step 66 pinches about the crosshair to zoom in
    Given the app is launched showing Interlaken at map zoom 12
    When the user pinches the map to zoom in by 1 level
    Then `#sunshine-headline` shows `map 2 fingers centre (0,0) span 160 to 320 turn 0° 288 ms 0 pt/s`

  @android @stage-gestures
  Scenario: Step 66 pinches about a point to zoom out
    Given the app is launched showing Interlaken at map zoom 12
    When the user pinches the map to zoom out by 2 levels about 100 pt below the crosshair
    Then `#sunshine-headline` shows `map 2 fingers centre (0,100) span 320 to 80 turn 0° 288 ms 0 pt/s`

  # fails with: a pinch to zoom out by 5 levels about (200, 425) pt needs its fingers 16 pt apart at the least and 512 pt at the most, and the map has room for 384 pt
  @android @stage-gestures @fails-at-2
  Scenario: Step 66 fails on a pinch that the map has no room for
    Given the app is launched showing Interlaken at map zoom 12
    When the user pinches the map to zoom out by 5 levels

  @android @stage-gestures
  Scenario: Step 67 taps twice at one point, quickly
    Given the app is launched showing Interlaken at map zoom 12
    When the user double-taps the map at 30 pt above the crosshair
    Then `#sunshine-headline` shows `map 1 finger (0,-30) 48 ms 0 pt/s | after 64 ms map 1 finger (0,-30) 48 ms 0 pt/s`

  # fails with: the finger would leave the screen at (200, 875) pt
  @android @stage-gestures @fails-at-2
  Scenario: Step 67 fails on a point off the screen
    Given the app is launched showing Interlaken at map zoom 12
    When the user double-taps the map at 450 pt below the crosshair

  @android @stage-gestures
  Scenario: Step 68 taps at a point, whatever lies under it
    Given the app is launched showing Interlaken at map zoom 12
    When the user taps the map at the time tape at 12:14
    Then `#sunshine-headline` shows `tape 1 finger (12.5,0) 48 ms 0 pt/s`
    And `#selected-time` shows `12:15:00`

  # fails with: no element `#first-run-hint` on the screen
  @android @stage-gestures @fails-at-2
  Scenario: Step 68 fails on the centre of an element that is not there
    Given the app is launched showing Interlaken at map zoom 12
    When the user taps the map at the centre of `#first-run-hint`

  @android @stage-gestures
  Scenario: Step 69 rotates the map with two fingers
    Given the app is launched showing Interlaken at map zoom 12
    When the user tries to rotate the map with two fingers
    Then `#sunshine-headline` shows `map 2 fingers centre (0,0) span 160 to 160 turn 45° 272 ms 0 pt/s`

  @android @stage-gestures
  Scenario: Step 69 tilts the map with two fingers
    Given the app is launched showing Interlaken at map zoom 12
    When the user tries to tilt the map with two fingers
    Then `#sunshine-headline` shows `map 2 fingers centre (0,0) (0,-100) span 120 to 120 turn 0° 208 ms 0 pt/s`

  # fails with: a finger is still down from step 70 or 76, and a new gesture needs it lifted first (step 72)
  @android @stage-gestures @fails-at-3
  Scenario: Step 69 fails while a finger is held down
    Given the app is launched showing Interlaken at map zoom 12
    When the user starts dragging the map at the crosshair
    And the user tries to tilt the map with two fingers

  @android @stage-gestures
  Scenario: Steps 70, 71 and 72 hold a drag on the map across steps, S standing still until the lift
    Given the app is launched showing Interlaken at map zoom 12
    When the user starts dragging the map at the crosshair
    Then `#details-altitude` shows `held map 1 finger at (10,0)`
    And the clock reaches 1 s
    When the user moves the finger 100 pt down
    Then `#details-altitude` shows `held map 1 finger at (10,100)`
    And `#sunshine-headline` shows `no gesture`
    And the clock reaches 1 s
    When the user lifts the finger
    Then `#details-altitude` shows `no finger`
    And `#sunshine-headline` shows `map 1 finger (0,0) (10,0) (10,100) 288 ms 0 pt/s`
    And the clock reaches 2 s

  # fails with: the finger would leave the screen at (405, 425) pt
  @android @stage-gestures @fails-at-2
  Scenario: Step 70 fails when the first move leaves the screen
    Given the app is launched showing Interlaken at map zoom 12
    When the user starts dragging the map at 195 pt right of the crosshair

  # fails with: no finger is down: a finger moves only while a drag of step 70 or 76 is held
  @android @stage-gestures @fails-at-2
  Scenario: Step 71 fails without a held finger
    Given the app is launched showing Interlaken at map zoom 12
    When the user moves the finger 100 pt down

  # fails with: no finger is down: step 72 lifts the finger of a drag that step 70 or 76 started
  @android @stage-gestures @fails-at-4
  Scenario: Step 72 fails once the finger is lifted
    Given the app is launched showing Interlaken at map zoom 12
    When the user starts dragging the map at the crosshair
    And the user lifts the finger
    And the user lifts the finger

  @android @stage-gestures
  Scenario: Step 74 drags the tape, centred on the needle, without a fling
    Given the app is launched showing Interlaken at map zoom 12
    When the user drags the time tape 300 pt left
    Then `#sunshine-headline` shows `tape 1 finger (150,0) (-150,0) 368 ms 0 pt/s`
    And `#selected-time` shows `17:00:00`
    When the user drags the time tape 60 pt right
    Then `#selected-time` shows `16:00:00`

  # fails with: a drag of 400 pt does not fit in the time tape's visible strip: 384 pt fit
  @android @stage-gestures @fails-at-2
  Scenario: Step 74 fails on a drag longer than the visible strip
    Given the app is launched showing Interlaken at map zoom 12
    When the user drags the time tape 400 pt right

  @android @stage-gestures
  Scenario: Step 75 drags the tape until a time is under the needle, in one drag
    Given the app is launched showing Interlaken at map zoom 12
    When the user drags the time tape until the needle is at 15:22
    Then `#sunshine-headline` shows `tape 1 finger (101,0) (-101,0) 304 ms 0 pt/s`
    And `#selected-time` shows `15:20:00`

  @android @stage-gestures
  Scenario: Step 75 drags the tape until a time is under the needle, in several drags
    Given the app is launched showing Interlaken at map zoom 12
    When the user drags the time tape until the needle is at 02:00
    Then `#selected-time` shows `02:00:00`

  # fails with: a drag of 384 pt on the time tape moved the needle by 0 min, and the strip's box gives -384 min
  @android @stage-gestures-still @fails-at-2
  Scenario: Step 75 fails when the needle does not follow the strip
    Given the app is launched showing Interlaken at map zoom 12
    When the user drags the time tape until the needle is at 02:00

  @android @stage-gestures
  Scenario: Steps 76, 71 and 72 hold a drag on the tape across steps
    Given the app is launched showing Interlaken at map zoom 12
    When the user starts dragging the time tape
    Then `#details-altitude` shows `held tape 1 finger at (-10,0)`
    And the clock reaches 1 s
    When the user moves the finger 100 pt left
    And the user lifts the finger
    Then `#sunshine-headline` shows `tape 1 finger (0,0) (-110,0) 288 ms 0 pt/s`
    And `#selected-time` shows `13:50:00`

  # fails with: `#time-tape` has no readable state `needle-time`
  @android @stage-base @fails-at-2
  Scenario: Step 76 fails on a time tape without its needle's time
    Given the app is launched
    When the user starts dragging the time tape

  @android @stage-gestures
  Scenario: Step 77 flings the tape, fast at the release
    Given the app is launched showing Interlaken at map zoom 12
    When the user flings the time tape left
    Then `#sunshine-headline` shows `tape 1 finger (90,0) (-90,0) 96 ms 1875 pt/s`
    And `#selected-time` shows `15:00:00`

  # fails with: `#time-tape` has no readable state `needle-time`
  @android @stage-base @fails-at-2
  Scenario: Step 77 fails on a time tape without its needle's time
    Given the app is launched
    When the user flings the time tape right

  @android @stage-gestures
  Scenario: Step 78 taps the tape where a time is drawn
    Given the app is launched showing Interlaken at map zoom 12
    When the user taps the time tape at 12:14
    Then `#sunshine-headline` shows `tape 1 finger (14,0) 48 ms 0 pt/s`
    And `#selected-time` shows `12:15:00`
    When the user taps the time tape at 11:41
    Then `#selected-time` shows `11:40:00`

  # fails with: 18:00 is drawn at 560 pt, outside the time tape's visible span
  @android @stage-gestures @fails-at-2
  Scenario: Step 78 fails on a time outside the visible span
    Given the app is launched showing Interlaken at map zoom 12
    When the user taps the time tape at 18:00
