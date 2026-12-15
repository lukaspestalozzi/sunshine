# The self-test of the steps of the device, the window and the lifecycle (2, 44 to 50, 55 to 57, 210, 216).
# Written by hand, in the generator's format; it runs against the stub page. The stage script device-show.js
# shows what the page sees of each setting (the zone of `Intl`, the window, `env(safe-area-inset-*)`, 1 rem,
# the media queries, the locale, `document.visibilityState`, `navigator.wakeLock`); device-wake.js holds a
# screen wake lock and shows what happens to it.
Feature: device

@web @stage-device-show
Scenario: The device has the defaults of 4.1
Given the app is launched
Then `#details-time-zone` shows `Europe/Zurich`
And `#coordinates-text` shows `400 × 850 px, 1 px per pt`
And `#details-altitude` shows `T 0px B 0px L 0px R 0px`
And `#details-sunrise` shows `1 rem is 16px`
And `#details-sunset` shows `motion, light`
And `#date-button` shows `en-US, h12, 3 PM`
And `#details-civil-dawn` shows `visible, hidden false`
And `#now-button` shows `wake lock offered`

@web @stage-device-show @stage-base-clock
Scenario: The zone set before the launch is the zone the app starts in and the zone of the scenario's start
Given the device's time zone is `America/New_York`
And the app is launched
Then `#details-time-zone` shows `America/New_York`
And `#selected-time` shows `2025-12-21T17:00:00.000Z`

@web @stage-device-show @stage-base-clock
Scenario: The zone and the current time are set in either order
Given the current time is 2025-06-21 08:30
And the device's time zone is `Asia/Tokyo`
And the app is launched
Then `#details-time-zone` shows `Asia/Tokyo`
And `#selected-time` shows `2025-06-20T23:30:00.000Z`

@web @stage-device-show
Scenario: The device's zone changes while the app runs
Given the app is launched
When the device's time zone is `Asia/Tokyo`
And 1 s passes
Then `#details-time-zone` shows `Asia/Tokyo`
When the user reloads the page
Then `#details-time-zone` shows `Asia/Tokyo`

@web @fails-at-1
Scenario: A zone that is none fails
Given the device's time zone is `Mars/Olympus`

@web @stage-device-show
Scenario: The window and its insets are set before the launch
Given the window is 375 × 667 pt with the insets T 47 pt and B 34 pt and L 1 pt and R 2 pt
And the app is launched
Then `#coordinates-text` shows `375 × 667 px, 1 px per pt`
And `#details-altitude` shows `T 47px B 34px L 1px R 2px`

@web @stage-device-show
Scenario: The window changes while the app runs
Given the window is 400 × 850 pt with the insets T 47 pt
And the app is launched
When the window is 720 × 450 pt
Then `#coordinates-text` shows `720 × 450 px, 1 px per pt`
And `#details-altitude` shows `T 0px B 0px L 0px R 0px`
When the window is 820 × 1180 pt with the insets T 24 pt and B 20 pt
Then `#coordinates-text` shows `820 × 1180 px, 1 px per pt`
And `#details-altitude` shows `T 24px B 20px L 0px R 0px`

@web @fails-at-1
Scenario: A window of a part of a pt fails
Given the window is 400.5 × 850 pt

@web @stage-device-show
Scenario: A rotation swaps width and height and turns the insets
Given the window is 400 × 850 pt with the insets T 47 pt and B 34 pt
And the app is launched
When the device is rotated to landscape
Then `#coordinates-text` shows `850 × 400 px, 1 px per pt`
And `#details-altitude` shows `T 0px B 0px L 47px R 34px`
When the device is rotated to landscape
Then `#coordinates-text` shows `850 × 400 px, 1 px per pt`
When the device is rotated to portrait
Then `#coordinates-text` shows `400 × 850 px, 1 px per pt`
And `#details-altitude` shows `T 47px B 34px L 0px R 0px`

@web @stage-device-show
Scenario: A rotation before the launch sets the window the app starts in
Given the device is rotated to landscape
And the app is launched
Then `#coordinates-text` shows `850 × 400 px, 1 px per pt`

@web @stage-device-show
Scenario: The text size is the browser's font size
Given the text size is 200 %
And the app is launched
Then `#details-sunrise` shows `1 rem is 32px`
When the text size is 150 %
And 1 s passes
Then `#details-sunrise` shows `1 rem is 24px`
When the user reloads the page
Then `#details-sunrise` shows `1 rem is 24px`

@web @stage-base-load
Scenario: A mouse and keyboard replace the touch screen
Given the user uses a mouse and keyboard
And the app is launched
Then `#debug-box` shows `400 × 850 pt, 1 px per pt, en-US, no touch, online`

@web @fails-at-2
Scenario: The mouse is chosen before the launch
Given the app is launched
And the user uses a mouse and keyboard

@web @stage-device-show
Scenario: Reduced motion and dark mode reach the page before and after the launch
Given the device's reduce-motion setting is on
And the device's dark mode is on
And the app is launched
Then `#details-sunset` shows `reduced motion, dark`
When the device's dark mode is off
Then `#details-sunset` shows `reduced motion, light`
When the device's reduce-motion setting is off
Then `#details-sunset` shows `motion, light`
When the user reloads the page
Then `#details-sunset` shows `motion, light`

@web @fails-at-1
Scenario: A website cannot tell a screen reader
Given the device's screen reader is on

@web @stage-device-show
Scenario: The language and the 12-hour clock are the browser's locale
Given the device's language is `German (Germany)`
And the device's 12-hour clock is on
And the app is launched
Then `#date-button` shows `de-DE-u-hc-h12, h12, 3 PM`

@web @stage-device-show
Scenario: A 12-hour clock that is off gives 24 hours in a 12-hour language
Given the device's 12-hour clock is off
And the device's language is `English (United States)`
And the app is launched
Then `#date-button` shows `en-US-u-hc-h23, h23, 15`

@web @stage-device-show
Scenario: A language with its region keeps its own clock
Given the device's language is `German (Switzerland)`
And the app is launched
Then `#date-button` shows `de-CH, h23, 15 Uhr`

@web @fails-at-1
Scenario: A language that the definitions do not know fails
Given the device's language is `Klingon (Qo'noS)`

@web @fails-at-2
Scenario: The language is set before the launch
Given the app is launched
And the device's language is `French (France)`

@web @fails-at-2
Scenario: The clock is set before the launch
Given the app is launched
And the device's 12-hour clock is on

@web @stage-device-show @stage-device-wake
Scenario: The page is hidden in the background and a held wake lock is released
Given the app is launched
Then `#debug-box` shows `held`
And `#details-civil-dawn` shows `visible, hidden false`
When the app goes to the background
Then `#details-civil-dawn` shows `hidden, hidden true`
And `#debug-box` shows `held, released while hidden, refused: NotAllowedError`
When the app returns to the foreground
Then `#details-civil-dawn` shows `visible, hidden false`
And `#debug-box` shows `held, released while hidden, refused: NotAllowedError, held`

@web @stage-device-show @stage-device-wake
Scenario: The page is hidden while the screen is off
Given the app is launched
When the screen turns off
Then `#details-civil-dawn` shows `hidden, hidden true`
And `#debug-box` shows `held, released while hidden, refused: NotAllowedError`
When the screen turns on
Then `#details-civil-dawn` shows `visible, hidden false`
And `#debug-box` shows `held, released while hidden, refused: NotAllowedError, held`

@web @stage-device-show
Scenario: The screen turns on while the app is in the background and the page stays hidden
Given the app is launched
When the app goes to the background
And the screen turns off
And the screen turns on
Then `#details-civil-dawn` shows `hidden, hidden true`
When the app returns to the foreground
Then `#details-civil-dawn` shows `visible, hidden false`

@web @stage-device-show
Scenario: A reload shows the page in front
Given the app is launched
When the app goes to the background
And the user reloads the page
Then `#details-civil-dawn` shows `visible, hidden false`

@web @fails-at-1
Scenario: Going to the background needs the running app
Given the app goes to the background

@web @fails-at-2
Scenario: The app returns only from the background
Given the app is launched
When the app returns to the foreground

@web @fails-at-4
Scenario: The user turns the screen on before coming back
Given the app is launched
When the app goes to the background
And the screen turns off
And the app returns to the foreground

@web @fails-at-3
Scenario: A screen that is off does not turn off
Given the app is launched
When the screen turns off
And the screen turns off

@web @stage-device-show @stage-device-wake
Scenario: A browser without a screen wake lock
Given the browser offers no screen wake lock
And the app is launched
Then `#now-button` shows `no wake lock`
And `#debug-box` shows `not offered`

@web @fails-at-2
Scenario: The wake lock is taken away only while the app is not running
Given the app is launched
And the browser offers no screen wake lock

@web @stage-device-show
Scenario: The display's density keeps the window in pt
Given the window is 720 × 450 pt
And the display has 2 pixels per pt
And the app is launched
Then `#coordinates-text` shows `720 × 450 px, 2 px per pt`

@web @fails-at-2
Scenario: The display's density is set before the launch
Given the app is launched
And the display has 2 pixels per pt

@web @stage-device-show
Scenario: The browser is the engine of the scenario
Given the browser is `Chromium`
And the app is launched
Then `#map-screen` is shown

@web @fails-at-1
Scenario: Another engine than the scenario's fails
Given the browser is `Firefox`

@web @fails-at-1
Scenario: An engine that is none fails
Given the browser is `Netscape`

@web @fails-at-2
Scenario: The browser is named before the launch
Given the app is launched
And the browser is `Chromium`
