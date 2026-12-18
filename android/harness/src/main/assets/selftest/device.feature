Feature: selftest-device

  # The device's steps of package 08 against the stub (design D6.2, GEN-13): the time zone (2), the
  # window, rotation, text size, settings, language and density (44 to 46, 48, 49, 210), the
  # background and the foreground (55, 56), the screen (57), the ends of the process (58, 59, 61,
  # 254) and the update (209), each passing and failing. The stub (stages/device.json,
  # harness/stub/StubLifecycle.kt) shows what the platform gives an app: its configuration, the
  # system bars' insets in px, the settings, the zones, the version, and the activity's lifecycle
  # callbacks in `#details-altitude` (from the first onStart on: the stub starts recording in its
  # first onCreate). Its elements belong to the self-test and outlive the app's process.

  # --- 2: the time zone ---

  @android @stage-device
  Scenario: Step 2 before the launch sets the zone that the app starts in
    Given the device's time zone is `Asia/Tokyo`
    And the app is launched
    When the user taps `#settings-button`
    Then `#search-notice` shows `zone zone=Asia/Tokyo/Asia/Tokyo`

  @android @stage-device
  Scenario: Step 2 later changes the device's zone now, with the platform's broadcast; the running app keeps its own
    Given the app is launched
    When the device's time zone is `Asia/Tokyo`
    And the user taps `#settings-button`
    Then `#search-notice` shows `zone changed:Asia/Tokyo zone=Europe/Zurich/Asia/Tokyo`
    When the user taps `#details-toggle`
    Then `#search-notice` shows `zone changed:Asia/Tokyo zone=Europe/Zurich/Asia/Tokyo zone=Asia/Tokyo/Asia/Tokyo`

  @android @stage-device
  Scenario: Step 2 takes effect in a new process at the return after the platform ended the app
    Given the app is launched
    When the device's time zone is `America/New_York`
    And the platform ends the app in the background
    And the app returns to the foreground
    And the user taps `#settings-button`
    Then `#search-notice` shows `zone changed:America/New_York zone=America/New_York/America/New_York`

  # fails with: the scenario's start cannot be read in America/New_York: 2025-03-09 02:30 occurs never in America/New_York
  @android @stage-device @fails-at-2
  Scenario: Step 2 fails when the scenario's start does not occur in the new zone
    Given the current time is 2025-03-09 02:30
    And the device's time zone is `America/New_York`

  # --- 44, 45, 210: the window, the rotation, the density ---

  @android @stage-device
  Scenario: Step 44 sets the window before the launch and changes it later, with the system bars' insets
    Given the window is 820 × 1180 pt
    And the app is launched
    When the user taps `#now-button`
    And the user taps `#date-button`
    Then `#sunshine-headline` shows `log config=820x1180dp,320dpi,font=1.0,day,en-US,port insets=T48,B64,L0,R0`
    When the window is 700 × 500 pt
    And the user taps `#now-button`
    And the user taps `#date-button`
    Then `#sunshine-headline` shows `log config=820x1180dp,320dpi,font=1.0,day,en-US,port insets=T48,B64,L0,R0 config=700x500dp,320dpi,font=1.0,day,en-US,land insets=T48,B48,L0,R0`

  # fails with: a window's size on Android is a whole number of dp above 0, not 400.5 pt
  @android @stage-device @fails-at-1
  Scenario: Step 44 fails for a size that is no whole number of dp
    Given the window is 400.5 × 850 pt

  # fails with: insets are written only on the web: the apps have their system bars' insets
  @android @stage-device @fails-at-1
  Scenario: Step 44 fails with insets of its own
    Given the window is 400 × 850 pt with the insets T 47 pt and B 34 pt

  @android @stage-device
  Scenario: Step 45 rotates the device: width and height swap, the gesture bar stays at the bottom
    Given the app is launched
    When the user taps `#now-button`
    And the user taps `#date-button`
    And the device is rotated to landscape
    And the user taps `#now-button`
    And the user taps `#date-button`
    And the device is rotated to portrait
    And the user taps `#date-button`
    Then `#sunshine-headline` shows `log config=400x850dp,320dpi,font=1.0,day,en-US,port insets=T48,B48,L0,R0 config=850x400dp,320dpi,font=1.0,day,en-US,land insets=T48,B48,L0,R0 insets=T48,B48,L0,R0`

  @android @stage-device
  Scenario: Step 45 in the background reaches the app when it returns
    Given the app is launched
    When the app goes to the background
    And the device is rotated to landscape
    And the app returns to the foreground
    And the user taps `#now-button`
    Then `#sunshine-headline` shows `log config=850x400dp,320dpi,font=1.0,day,en-US,land`

  # fails with: the device is already in portrait, so it cannot be rotated to it
  @android @stage-device @fails-at-2
  Scenario: Step 45 fails when the device is already in that orientation
    Given the app is launched
    When the device is rotated to portrait

  @android @stage-device
  Scenario: Step 210 sets the display's density before the launch; the size in pt stays and the bars scale
    Given the display has 2.625 pixels per pt
    And the app is launched
    When the user taps `#now-button`
    And the user taps `#date-button`
    Then `#sunshine-headline` shows `log config=400x850dp,420dpi,font=1.0,day,en-US,port insets=T63,B63,L0,R0`

  # fails with: the display's density is set before the launch
  @android @stage-device @fails-at-2
  Scenario: Step 210 fails after the launch
    Given the app is launched
    And the display has 2 pixels per pt

  # fails with: 2.001 pixels per pt is 320.16 dpi
  @android @stage-device @fails-at-1
  Scenario: Step 210 fails for a density that is no whole number of dpi
    Given the display has 2.001 pixels per pt

  # --- 46, 48, 49: the text size, the settings, the language ---

  @android @stage-device
  Scenario: Step 46 sets the platform's font scale, before the launch and later
    Given the text size is 200 %
    And the app is launched
    When the user taps `#now-button`
    And the text size is 85 %
    And the user taps `#now-button`
    Then `#sunshine-headline` shows `log config=400x850dp,320dpi,font=2.0,day,en-US,port config=400x850dp,320dpi,font=0.85,day,en-US,port`

  # fails with: Android's font scale runs from 85 % to 200 % (ANDROID-3: every font scale that the system offers), so it cannot be 80 %
  @android @stage-device @fails-at-1
  Scenario: Step 46 fails below the platform's smallest font scale
    Given the text size is 80 %

  @android @stage-device
  Scenario: Step 48 has the settings of STEPS.md 4.1 by default
    Given the app is launched
    When the user taps `#overlay-toggle`
    And the user taps `#now-button`
    Then `#sunshine-headline` shows `log motion=1.0 reader=off clock=24 config=400x850dp,320dpi,font=1.0,day,en-US,port`

  @android @stage-device
  Scenario: Step 48 switches the device's settings on and off, as the platform reports them
    Given the device's reduce-motion setting is on
    And the device's screen reader is on
    And the device's 12-hour clock is on
    And the app is launched
    When the user taps `#overlay-toggle`
    And the device's dark mode is on
    And the user taps `#now-button`
    And the device's reduce-motion setting is off
    And the device's screen reader is off
    And the device's 12-hour clock is off
    And the device's dark mode is off
    And the user taps `#overlay-toggle`
    And the user taps `#now-button`
    Then `#sunshine-headline` shows `log motion=0.0 reader=on clock=12 config=400x850dp,320dpi,font=1.0,night,en-US,port motion=1.0 reader=off clock=24 config=400x850dp,320dpi,font=1.0,day,en-US,port`

  # fails with: `#sunshine-headline` shows `log motion=0.0 reader=off clock=24`, expected `log motion=1.0 reader=off clock=24`
  @android @stage-device @fails-at-4
  Scenario: Step 48 changes what the platform reports
    Given the device's reduce-motion setting is on
    And the app is launched
    When the user taps `#overlay-toggle`
    Then `#sunshine-headline` shows `log motion=1.0 reader=off clock=24`

  @android @stage-device
  Scenario: Step 49 sets the device's language with its region's formats
    Given the device's language is `German (Switzerland)`
    And the app is launched
    When the user taps `#now-button`
    And the device's language is `French (France)`
    And the user taps `#now-button`
    Then `#sunshine-headline` shows `log config=400x850dp,320dpi,font=1.0,day,de-CH,port config=400x850dp,320dpi,font=1.0,day,fr-FR,port`

  # fails with: the device offers no language named `Elvish (Rivendell)`
  @android @stage-device @fails-at-1
  Scenario: Step 49 fails for a language that the device does not offer
    Given the device's language is `Elvish (Rivendell)`

  # --- 55 to 57: the background, the foreground, the screen ---

  @android @stage-device
  Scenario: Step 55 and step 56 leave the app and come back to it, with the platform's callbacks
    Given the app is launched
    When the app goes to the background
    And the app returns to the foreground
    Then `#details-altitude` shows `life started resumed paused stopped saved started resumed`

  # fails with: the app is not running, so it cannot go to the background
  @android @stage-device @fails-at-1
  Scenario: Step 55 fails before the launch
    Given the app goes to the background

  # fails with: the app is not in front, so it cannot go to the background
  @android @stage-device @fails-at-3
  Scenario: Step 55 fails when the app is in the background
    Given the app is launched
    When the app goes to the background
    And the app goes to the background

  # fails with: the app is already in front, so it cannot return to the foreground
  @android @stage-device @fails-at-2
  Scenario: Step 56 fails when the app is in front
    Given the app is launched
    When the app returns to the foreground

  # fails with: the app has not been started in this scenario, so it cannot return to the foreground
  @android @stage-device @fails-at-1
  Scenario: Step 56 fails before the app was started
    Given the app returns to the foreground

  @android @stage-device
  Scenario: Step 57 stops the app in front while the screen is off, and resumes it when it turns on
    Given the app is launched
    When the screen turns off
    And the screen turns on
    Then `#details-altitude` shows `life started resumed paused stopped saved started resumed`

  @android @stage-device
  Scenario: Step 57 leaves an app in the background there when the screen turns on
    Given the app is launched
    When the app goes to the background
    And the screen turns off
    And the screen turns on
    And the app returns to the foreground
    Then `#details-altitude` shows `life started resumed paused stopped saved started resumed`

  # fails with: the screen is already on
  @android @stage-device @fails-at-2
  Scenario: Step 57 fails when the screen is already on
    Given the app is launched
    When the screen turns on

  # --- 58, 59, 61, 254: the ends of the process; 209: the update ---

  @android @stage-device
  Scenario: Step 58 ends the process in front without telling the app; the next start is a launch without state
    Given the app is launched
    When the app's process ends
    And the app is launched
    Then `#details-altitude` shows `life started resumed created started resumed`

  @android @stage-device
  Scenario: Step 58 lets the platform go on with the app's background work
    Given the device is offline
    And the app is launched
    When the user taps `#location-button`
    And the app's process ends
    And the device goes online
    And the app is launched
    Then `#details-altitude` shows `life started resumed ran:net created started resumed`

  # fails with: the app is not running, so its process cannot end
  @android @stage-device @fails-at-1
  Scenario: Step 58 fails when the app is not running
    Given the app's process ends

  @android @stage-device
  Scenario: Step 59 ends the app in the background; the return restores its saved state and is no launch
    Given the app is launched
    When the platform ends the app in the background
    And the app returns to the foreground
    Then `#details-altitude` shows `life started resumed paused stopped saved created+state started resumed`

  # fails with: the app is not running, so the platform cannot end it
  @android @stage-device @fails-at-1
  Scenario: Step 59 fails when the app is not running
    Given the platform ends the app in the background

  @android @stage-device
  Scenario: Step 61 ends the process during the app's write of the tile, after part of it
    Given the app's process ends while it stores the map tile `13/4274/2891`
    And the app is launched
    When the user taps `#crosshair`
    And the app is launched
    Then `#details-altitude` shows `life started resumed created started resumed`
    And `#sunshine-headline` shows `log failed`
    And the device has not stored the map tile `13/4274/2891`

  # fails with: the app is not running, so it cannot go to the background
  @android @stage-device @fails-at-4
  Scenario: Step 61 leaves the app not running after the step that writes the tile
    Given the app's process ends while it stores the map tile `13/4274/2891`
    And the app is launched
    When the user taps `#crosshair`
    And the app goes to the background

  # fails with: an end is already armed for the map tile 13/4274/2891
  @android @stage-device @fails-at-2
  Scenario: Step 61 fails when the end is armed twice
    Given the app's process ends while it stores the map tile `13/4274/2891`
    And the app's process ends while it stores the map tile `13/4274/2891`

  @android @stage-device
  Scenario: Step 254 stops the app from the settings: no saved state, and its work waits for the next launch
    Given the device is offline
    And the app is launched
    When the user taps `#location-button`
    And the user force-stops the app
    And the device goes online
    And the app is launched
    Then `#details-altitude` shows `life started resumed paused stopped saved created started resumed ran:net`

  # fails with: the app has not been started in this scenario, so it cannot be force-stopped
  @android @stage-device @fails-at-1
  Scenario: Step 254 fails before the app was started
    Given the user force-stops the app

  @android @stage-device
  Scenario: Step 209 installs a newer version over the closed app; the next start is a launch
    Given the app is launched
    When the user taps `#about-version`
    And the app is closed
    And the app is updated to a newer version
    And the app is launched
    And the user taps `#about-version`
    Then `#sunshine-headline` shows `log version=100 version=101`

  # fails with: the app is running; an update is installed while it is closed
  @android @stage-device @fails-at-2
  Scenario: Step 209 fails while the app runs
    Given the app is launched
    When the app is updated to a newer version
