# The self-test of step 2 and of the steps 44 to 61, 209, 210, 219, 251 and 255 (STEPS 6.6, design
# D6.7); 51, 52 and 54 are in `base.feature`. The stub's `device <what>` shows what the app reads of
# the device (`SunshineAgent/Handlers/DeviceLifecycle.swift`). `UIKit gives the app …` reads the harness
# app itself: scenarios with it need the simulator, as those of 46, 49, 60, 209, 210 and 219 do.
# The default window is 400 x 850 pt on the model and 402 x 874 pt on the iPhone: hence the ±3 %.
Feature: device-lifecycle

@ios
Scenario: Step 2 gives the app its zone, and a later one at the return to the front
Given the device's time zone is `America/New_York`
And the app is launched
When the stub does `device zone`
Then `#stub-device` shows `America/New_York`
When the device's time zone is `Asia/Tokyo`
And the stub does `device zone`
Then `#stub-device` shows `America/New_York`
When the app goes to the background
And the app returns to the foreground
And the stub does `device zone`
Then `#stub-device` shows `Asia/Tokyo`

# 2026-06-01 09:00 in New York is 13:00 UTC; 2025-12-21 12:00 in Tokyo is 03:00 UTC.
@ios
Scenario: Steps 1 and 2 give the app S and the zone at its launch
Given the device's time zone is `America/New_York`
And the current time is 2026-06-01 09:00
And the app is launched
When the stub does `device started`
Then `#stub-device` shows `1780318800`

@ios
Scenario: Step 2 alone keeps the wall clock of the scenario's start
Given the device's time zone is `Asia/Tokyo`
And the app is launched
When the stub does `device started`
Then `#stub-device` shows `1766286000`

@ios
@expect-fail: found `Europe/Zurich`
Scenario: Step 2 is seen when the running app must have the new zone at once
Given the app is launched
When the device's time zone is `Asia/Tokyo`
And the stub does `device zone`
Then `#stub-device` shows `Asia/Tokyo`

@ios
Scenario: Step 44 states the window that the app has from its launch
Given the window is 400 × 850 pt
And the app is launched
When the stub does `device window`
Then `#stub-device` shows `400 × 850` with each number ±3 % of its value
And `#stub-log` is not shown

@ios @window-820x1180
Scenario: Step 44 changes the iPad's window to its screen in the other orientation
Given the window is 820 × 1180 pt
And the app is launched
When the window is 1180 × 820 pt
Then `#stub-log` shows `resized to 1180 × 820`

@ios
@expect-fail: found `40
Scenario: Step 44 is seen when the window of another device is expected
Given the window is 400 × 850 pt
And the app is launched
When the stub does `device window`
Then `#stub-device` shows `820 × 1180`

@ios
Scenario: Steps 44 and 45 take the settle second, and only while the app runs
Given the window is 400 × 850 pt
And the device is rotated to portrait
And the app is launched
Then `#stub-start` shows `launched`
When the clock reaches 1 s
And the stub does `timer 1000 one second later`
And the device is rotated to landscape
Then `#stub-log` shows `one second later`

@ios
Scenario: Step 45 turns the window there and back
Given the app is launched
When the device is rotated to landscape
Then `#stub-log` shows `resized to 850 × 400` with each number ±3 % of its value
When the device is rotated to portrait
Then `#stub-log` shows `resized to 400 × 850` with each number ±3 % of its value

@ios
Scenario: Step 45 before the launch gives the app a window in landscape
Given the device is rotated to landscape
And the app is launched
When the stub does `device window`
Then `#stub-device` shows `850 × 400` with each number ±3 % of its value

@ios
@expect-fail: found `resized to 8
Scenario: Step 45 is seen when the window must stay
Given the app is launched
When the device is rotated to landscape
Then `#stub-log` shows `resized to 400 × 850` with each number ±3 % of its value

@ios
Scenario: The next scenario has the window in portrait again
Given the app is launched
When the stub does `device window`
Then `#stub-device` shows `400 × 850` with each number ±3 % of its value

@ios
Scenario: Step 46 gives the size of Dynamic Type that is nearest to 200 %
Given the text size is 200 %
And the app is launched
Then UIKit gives the app `text size AccessibilityL`
When the text size is 85 %
Then UIKit gives the app `text size XS`

@ios
@expect-fail: it gives text size AccessibilityXXXL
Scenario: Step 46 is seen when the default size is expected
Given the text size is 310 %
And the app is launched
Then UIKit gives the app `text size L`

# The pair of D6.5 point 3 for the text size: the first scenario leaves it changed, the second fails
# when it sees it.
@ios
Scenario: Isolation: the text size is changed
Given the app is launched
When the text size is 310 %
Then UIKit gives the app `text size AccessibilityXXXL`

@ios
Scenario: Isolation: the next scenario has the text size 100 %
Given the app is launched
Then UIKit gives the app `text size L`

@ios
Scenario: Step 48 switches reduce motion and the screen reader for the app, also for its next process
Given the device's reduce-motion setting is on
And the app is launched
When the stub does `device reduce-motion`
Then `#stub-device` shows `on`
When the stub does `device screen-reader`
Then `#stub-device` shows `off`
When the device's screen reader is on
And the device's reduce-motion setting is off
And the stub does `device screen-reader`
Then `#stub-device` shows `on`
When the platform ends the app in the background
And the app returns to the foreground
And the stub does `device screen-reader`
Then `#stub-device` shows `on`
When the stub does `device reduce-motion`
Then `#stub-device` shows `off`

@ios
@expect-fail: found `on`
Scenario: Step 48 is seen when the setting must be off
Given the device's screen reader is on
And the app is launched
When the stub does `device screen-reader`
Then `#stub-device` shows `off`

@ios
Scenario: Step 48 switches the dark mode and reduce motion of the device itself
Given the device's dark mode is on
And the device's reduce-motion setting is on
And the app is launched
Then UIKit gives the app `dark mode`
And UIKit gives the app `reduced motion`
When the device's dark mode is off
Then UIKit gives the app `light mode`

@ios
Scenario: Step 48 switches the 12-hour clock
Given the device's 12-hour clock is on
And the app is launched
When the stub does `device clock`
Then `#stub-device` shows `12-hour`

@ios
Scenario: The clock has 24 hours where nothing is stated
Given the device's 12-hour clock is off
And the app is launched
When the stub does `device clock`
Then `#stub-device` shows `24-hour`

@ios
Scenario: Step 49 gives the app the language and the region
Given the device's language is `German (Switzerland)`
And the app is launched
When the stub does `device language`
Then `#stub-device` shows `de-CH in CH`

@ios
@expect-fail: found `fr-FR in FR`
Scenario: Step 49 is seen when another language is expected
Given the device's language is `French (France)`
And the app is launched
When the stub does `device language`
Then `#stub-device` shows `de-DE in DE`

@ios
Scenario: Steps 55 and 56 take the app from the front and back, without a new start
Given the app is launched
When the stub does `text stub-start still there`
And the app goes to the background
And the app returns to the foreground
Then `#stub-start` shows `still there`
And `#stub-log` shows `returned`

@ios
@expect-fail: #stub-log is shown
Scenario: Steps 55 and 56 are seen when the app must not hear of them
Given the app is launched
When the app goes to the background
And the app returns to the foreground
Then `#stub-log` is not shown

@ios
@expect-fail: the app is not in the foreground
Scenario: Step 55 fails for an app that does not run
Given the app goes to the background
And the app is launched
Then `#now-button` is shown

@ios
Scenario: Step 57 takes the app from the front and back with the screen, each time
Given the app is launched
When the screen turns off
And the screen turns on
Then `#stub-log` shows `returned`
When the stub does `text stub-log again`
And the screen turns off
And 5 min pass
And the screen turns on
Then `#stub-log` shows `returned`

@ios
@expect-fail: found `returned`
Scenario: Step 57 is seen when the app must not hear of it
Given the app is launched
When the stub does `text stub-log nothing`
And the screen turns off
And the screen turns on
Then `#stub-log` shows `nothing`

@ios
Scenario: Step 58 ends the process, and what is stored stays
Given the app is launched
When the stub does `setting shown kept`
And the stub does `timer 3000 from the ended process`
And the app's process ends
And 5 s pass
And the app is launched
Then `#stub-setting` shows `kept`
And `#stub-log` is not shown

@ios
Scenario: Step 58 after step 55 leaves the scene's state for the return
Given the app is launched
When the stub does `text stub-log noted`
And the app goes to the background
And the app's process ends
And the app returns to the foreground
Then `#stub-start` shows `restored noted`

@ios
@expect-fail: found `kept`
Scenario: Step 58 is seen when the data must be gone
Given the app is launched
When the stub does `setting shown kept`
And the app's process ends
And the app is launched
Then `#stub-setting` shows `no setting`

@ios
Scenario: Step 59 takes the app to the background, ends it there and keeps its state for the return
Given the app is launched
When the stub does `text stub-log noted`
And the platform ends the app in the background
And the app returns to the foreground
Then `#stub-start` shows `restored noted`
And `#stub-setting` shows `no setting`

@ios
@expect-fail: found `restored noted`
Scenario: Step 59 is seen when the return must be a launch
Given the app is launched
When the stub does `text stub-log noted`
And the platform ends the app in the background
And the app returns to the foreground
Then `#stub-start` shows `launched`

@ios
Scenario: Step 60 restarts the device, and what is stored stays
Given the app is launched
When the stub does `setting shown kept`
And the device restarts
And the app is launched
Then `#stub-setting` shows `kept`

@ios
@expect-fail: found `kept`
Scenario: Step 60 is seen when the data must be gone
Given the app is launched
When the stub does `setting shown kept`
And the device restarts
And the app is launched
Then `#stub-setting` shows `no setting`

@ios
Scenario: Step 61 ends the process in the write of the tile, which is then not stored
Given the app is launched
And the app's process ends while it stores the map tile `12/2137/1445`
When the stub does `tile elevation 12/2137/1445`
Then `#stub-log` shows `stored 1`
When the stub does `tile map 12/2137/1445`
And the app is launched
And the stub does `tile map 12/2137/1446`
Then `#stub-log` shows `stored 2`
When the stub does `tile map 12/2137/1445`
Then `#stub-log` shows `stored 3`

@ios
@expect-fail: found `stored 1`
Scenario: Step 61 is seen when the tile must be stored
Given the app's process ends while it stores the elevation tile `12/2137/1445`
And the app is launched
When the stub does `tile elevation 12/2137/1445`
And the app is launched
And the stub does `tile elevation 12/2137/1446`
Then `#stub-log` shows `stored 2`

@ios
Scenario: Step 209 installs a newer build over the closed app, whose data stay
Given the app is launched
When the stub does `setting shown kept`
And the app is closed
And the app is updated to a newer version
And the app is launched
Then `#stub-setting` shows `kept`
And `#stub-start` shows `launched`

@ios
@expect-fail: the app is updated while it is closed, and it runs
Scenario: Step 209 fails while the app runs
Given the app is launched
When the app is updated to a newer version
Then `#stub-start` shows `launched`

@ios
Scenario: Step 210 takes the density of the simulator
Given the display has 3 pixels per pt
And the app is launched
Then `#now-button` is shown

@ios
@expect-fail: the display has 3.0 pixels per pt
Scenario: Step 210 fails for another density than the simulator's
Given the display has 2.625 pixels per pt
And the app is launched
Then `#now-button` is shown

@ios
Scenario: Step 219 ends the process in the write of the tile and restarts the device
Given the app is launched
And the device loses power while the app stores the map tile `12/2137/1445`
When the stub does `tile map 12/2137/1445`
And the app is launched
And the stub does `tile map 12/2137/1446`
Then `#stub-log` shows `stored 1`

@ios
@expect-fail: found `stored 1`
Scenario: Step 219 is seen when the tile must be stored
Given the device loses power while the app stores the elevation tile `12/2137/1445`
And the app is launched
When the stub does `tile elevation 12/2137/1445`
And the app is launched
And the stub does `tile elevation 12/2137/1446`
Then `#stub-log` shows `stored 2`

@ios @window-820x1180
Scenario: Step 251 makes the iPad's window smaller and full again
Given the window is 820 × 1180 pt
And the app is launched
When the app's iPad window is about 410 × 1180 pt
Then `#stub-log` shows `resized to 410 × 1180` with each number ±10 % of its value
When the app's iPad window is about 820 × 1180 pt
Then `#stub-log` shows `resized to 820 × 1180` with each number ±10 % of its value

@ios @window-820x1180
Scenario: Step 251 takes the window as the iPad is turned
Given the window is 820 × 1180 pt
And the app is launched
And the device is rotated to landscape
When the app's iPad window is about 590 × 820 pt
Then `#stub-log` shows `resized to 590 × 820` with each number ±10 % of its value

@ios
@expect-fail: only the iPad resizes a window
Scenario: Step 251 fails on an iPhone
Given the app is launched
When the app's iPad window is about 410 × 1180 pt
Then `#now-button` is shown

@ios
Scenario: Step 255 ends the background task that runs, and the app hears of it
Given the app is launched
When the stub does `task Interlaken`
And the stub does `device task`
Then `#stub-device` shows `running Interlaken`
When the app goes to the background
And the platform stops the app's region download in the background
And the app returns to the foreground
And the stub does `device task`
Then `#stub-device` shows `none`

@ios
@expect-fail: no continued-processing task runs
Scenario: Step 255 fails where no download runs in the background
Given the app is launched
When the app goes to the background
And the platform stops the app's region download in the background
Then `#now-button` is shown
