Feature: selftest-location

  # The location steps of package 07 against the stub (design D6.2, GEN-13): each step passing and
  # failing, on the JVM's model of location and its permission dialogs (STEPS.md 4.4, 4.8). The
  # stub asks and listens through Android's own APIs (stages/location.json, harness/stub/StubDevice.kt).

  @android @stage-location
  Scenario: Step 25 switches location off and on as the platform reports it
    Given location is switched off on the device
    And the app is launched
    When the user taps `#overlay-toggle`
    And location is switched on on the device
    And the user taps `#overlay-toggle`
    Then `#sunshine-headline` shows `log off on`

  # fails with: `#sunshine-headline` shows `log off`, expected `log on`
  @android @stage-location @fails-at-4
  Scenario: Step 25 switches location off for the app
    Given location is switched off on the device
    And the app is launched
    When the user taps `#overlay-toggle`
    Then `#sunshine-headline` shows `log on`

  @android @stage-location
  Scenario: Step 26 grants precise access before the launch without a dialog
    Given the app's location access is precise
    And the app is launched
    When the user taps `#location-button`
    Then the location permission dialog is not shown
    And `#sunshine-headline` shows `log granted:coarse,fine`

  @android @stage-location
  Scenario: Step 26 after the launch is a change in the system settings
    Given the app is launched
    When the app's location access is approximate
    And the user taps `#location-button`
    Then the location permission dialog is shown with the text `Change Sunshine’s location access from approximate to precise?`
    When the user allows precise access in the location permission dialog
    Then `#sunshine-headline` shows `log granted:coarse,fine`

  @android @stage-location
  Scenario: Step 26 refused asks again, refused for good is remembered
    Given the app's location access is refused
    And the app is launched
    When the user taps `#location-button`
    Then the location permission dialog is shown
    When the user refuses in the location permission dialog
    And the user taps `#location-button`
    Then the location permission dialog is not shown
    And `#sunshine-headline` shows `log denied denied`

  # fails with: the location permission dialog is not shown, expected it to be
  @android @stage-location @fails-at-4
  Scenario: Step 26 refused for good shows no dialog
    Given the app's location access is refused for good
    And the app is launched
    When the user taps `#location-button`
    Then the location permission dialog is shown

  # fails with: the access `precise for this session only` is one of iOS (STEPS.md 3.3): on Android it is given only in the location permission dialog (step 29), never in the settings
  @android @stage-location @fails-at-1
  Scenario: Step 26 fails on the access that only iOS sets
    Given the app's location access is precise for this session only
    And the app is launched

  @android @stage-location
  Scenario: Step 27 reaches a request for positions with its accuracy
    Given the app's location access is precise
    And the app is launched
    When the user taps `#details-toggle`
    And the device reports the position Interlaken
    And 1 s passes
    And the device reports the position 46.5° N, 8.1° E with an accuracy of 25 m
    And 1 s passes
    And the device reports the position Grindelwald without an accuracy
    Then `#sunshine-headline` shows `log pos:46.6863,7.8632±10 pos:46.5000,8.1000±25 pos:46.6242,8.0414`

  @android @stage-location
  Scenario: Step 27 without a request only becomes the last known position
    Given the app's location access is precise
    And the app is launched
    When the device reports the position Interlaken
    And the user taps `#coordinates-label`
    Then `#sunshine-headline` shows `log last:46.6863,7.8632,0s`
    And the app has taken no positions

  # fails with: an accuracy of 0.0 m is not one that a device reports
  @android @stage-location @fails-at-3
  Scenario: Step 27 fails on an accuracy that no device reports
    Given the app's location access is precise
    And the app is launched
    When the device reports the position Interlaken with an accuracy of 0 m

  @android @stage-location
  Scenario: Step 28 sets the last known position with its age
    Given the app's location access is precise
    And the device's last known position is Interlaken, received 1 h ago
    And the app is launched
    When the user taps `#coordinates-label`
    Then `#sunshine-headline` shows `log last:46.6863,7.8632,3601s`

  # fails with: the device's last known position is set before the launch (STEPS.md 6.4), and the app is running
  @android @stage-location @fails-at-2
  Scenario: Step 28 fails after the launch
    Given the app is launched
    When the device's last known position is Interlaken, received 5 s ago

  @android @stage-location
  Scenario: Step 29 allows precise access in the dialog
    Given the app is launched
    When the user taps `#location-button`
    Then the location permission dialog is shown
    When the user allows precise access in the location permission dialog
    Then the location permission dialog is not shown
    And `#sunshine-headline` shows `log granted:coarse,fine`

  @android @stage-location
  Scenario: Step 29 allows approximate access in the dialog
    Given the app is launched
    When the user taps `#location-button`
    And the user allows approximate access in the location permission dialog
    Then `#sunshine-headline` shows `log granted:coarse`

  @android @stage-location
  Scenario: Step 29 refuses twice, and the refusal is remembered
    Given the app is launched
    When the user taps `#location-button`
    And the user refuses in the location permission dialog
    And the user taps `#location-button`
    And the user refuses in the location permission dialog
    And the user taps `#location-button`
    Then the location permission dialog is not shown
    And `#sunshine-headline` shows `log denied denied denied`

  @android @stage-location
  Scenario: Step 29 allows access once, until the app is closed
    Given the app is launched
    When the user taps `#location-button`
    And the user allows access once in the location permission dialog
    Then `#sunshine-headline` shows `log granted:coarse,fine`
    When the app is closed
    And the app is launched
    And the user taps `#location-button`
    Then the location permission dialog is shown

  # fails with: the location permission dialog is not shown, so the user cannot answer it (`allows precise access`)
  @android @stage-location @fails-at-2
  Scenario: Step 29 fails without an open dialog
    Given the app is launched
    When the user allows precise access in the location permission dialog

  # fails with: the location permission dialog offers no precise access: the app asked only for approximate access
  @android @stage-location @fails-at-3
  Scenario: Step 29 fails on a choice that the dialog does not offer
    Given the app is launched
    When the user taps `#now-button`
    And the user allows precise access in the location permission dialog

  @android @stage-location
  Scenario: Step 31 tells the notification dialog from the location dialog
    Given the app is launched
    Then the notification permission dialog is not shown
    When the user taps `#date-button`
    Then the notification permission dialog is shown with the text `Allow Sunshine to send you notifications?`
    And the location permission dialog is not shown

  # fails with: the location permission dialog is not shown, expected it to be
  @android @stage-location @fails-at-2
  Scenario: Step 31 fails when no dialog is open
    Given the app is launched
    Then the location permission dialog is shown

  # fails with: the location permission dialog shows the text `Allow Sunshine to access this device’s location?`, expected `Allow Sunshine to use your location?`
  @android @stage-location @fails-at-3
  Scenario: Step 31 fails on another text
    Given the app is launched
    When the user taps `#location-button`
    Then the location permission dialog is shown with the text `Allow Sunshine to use your location?`

  # fails with: the notification permission dialog is shown (`Allow Sunshine to send you notifications?`), expected it not to be
  @android @stage-location @fails-at-3
  Scenario: Step 31 fails on an open dialog that is expected not to be shown
    Given the app is launched
    When the user taps `#date-button`
    Then the notification permission dialog is not shown

  @android @stage-location
  Scenario: Step 32 reads the requests that the platform holds
    Given the app's location access is precise
    And the app is launched
    Then the app is not receiving position updates
    When the user taps `#details-toggle`
    Then the app is receiving position updates
    When the user taps `#settings-button`
    Then the app is not receiving position updates

  # fails with: the app is not receiving position updates, expected it to be: the platform holds no request for positions
  @android @stage-location @fails-at-3
  Scenario: Step 32 fails without a request
    Given the app's location access is precise
    And the app is launched
    Then the app is receiving position updates

  # fails with: the app is not receiving position updates, expected it to be: its location access is refused
  @android @stage-location @fails-at-4
  Scenario: Step 32 fails without location access
    Given the app's location access is refused
    And the app is launched
    When the user taps `#details-toggle`
    Then the app is receiving position updates

  @android @stage-location
  Scenario: Step 203 reports the heading to the sensors' listeners
    Given the app is launched
    When the user taps `#sun-line`
    And the device reports the heading 90°
    Then `#sunshine-headline` shows `log heading:90`

  @android @stage-location
  Scenario: Step 203 reports the heading also to a listener that comes later
    Given the app is launched
    When the device reports the heading 45°
    And the user taps `#sun-line`
    And 1 s passes
    Then `#sunshine-headline` shows `log heading:45`

  # fails with: `#sunshine-headline` shows `log`, expected `log heading:90`
  @android @stage-location @fails-at-3
  Scenario: Step 203 reports no heading before the step
    Given the app is launched
    When the user taps `#sun-line`
    Then `#sunshine-headline` shows `log heading:90`

  # fails with: a heading of 360.0° is not one that a device reports (0° up to 360°, 0° = north, clockwise)
  @android @stage-location @fails-at-2
  Scenario: Step 203 fails on a heading that no compass reports
    Given the app is launched
    When the device reports the heading 360°

  @android @stage-location
  Scenario: Step 204 holds when the app asks only while in use
    Given the app is launched
    When the user taps `#location-button`
    Then the app has not asked for location access in the background

  # fails with: the app has asked for location access in the background (android.permission.ACCESS_BACKGROUND_LOCATION: it asked for it), expected it not to
  @android @stage-location @fails-at-3
  Scenario: Step 204 fails when the app asks for location in the background
    Given the app is launched
    When the user taps `#attribution-button`
    Then the app has not asked for location access in the background

  # fails with: the app has not asked for location access in the background (android.permission.ACCESS_BACKGROUND_LOCATION), expected it to
  @android @stage-location @fails-at-2
  Scenario: Step 204 fails when the app has not asked
    Given the app is launched
    Then the app has asked for location access in the background

  @android @stage-location
  Scenario: Step 205 holds for a request of the GPS provider
    Given the app's location access is precise
    And the app is launched
    When the user taps `#details-toggle`
    Then the app's request for positions asks for the platform's highest accuracy

  # fails with: the app's request for positions asks for fused (balanced power, every 1000 ms, at most one per 1000 ms), expected the platform's highest accuracy
  @android @stage-location @fails-at-4
  Scenario: Step 205 fails on a request of balanced accuracy
    Given the app's location access is precise
    And the app is launched
    When the user taps `#crosshair`
    Then the app's request for positions asks for the platform's highest accuracy

  # fails with: the app has no running request for positions, expected one at the platform's highest accuracy
  @android @stage-location @fails-at-2
  Scenario: Step 205 fails without a request
    Given the app is launched
    Then the app's request for positions asks for the platform's highest accuracy

  @android @stage-location
  Scenario: Step 206 counts the positions taken, at most one a second
    Given the app's location access is precise
    And the app is launched
    When the user taps `#details-toggle`
    And the device reports the position Interlaken
    And the device reports the position Grindelwald
    Then the app has taken exactly 1 position
    When 1 s passes
    And the device reports the position Grindelwald
    Then the app has taken exactly 2 positions
    And the app has taken exactly 1 position between 0.5 s and 1 s
    And the app has taken no positions between 1.1 s and 1.9 s

  # fails with: the app has taken 1 position(s) (at 1000 ms after the start), expected exactly 2
  @android @stage-location @fails-at-5
  Scenario: Step 206 fails on another count
    Given the app's location access is precise
    And the app is launched
    When the user taps `#details-toggle`
    And the device reports the position Interlaken
    Then the app has taken exactly 2 positions

  @android @stage-location
  Scenario: Step 256 holds when the app asks for both precisions
    Given the app is launched
    When the user taps `#location-button`
    Then the location permission dialog offers precise and approximate access

  # fails with: the location permission dialog offers only one precision (`Allow Sunshine to access this device’s approximate location?`), expected precise and approximate access
  @android @stage-location @fails-at-3
  Scenario: Step 256 fails when the app asks only for approximate access
    Given the app is launched
    When the user taps `#now-button`
    Then the location permission dialog offers precise and approximate access
