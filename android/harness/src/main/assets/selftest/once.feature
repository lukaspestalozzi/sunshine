Feature: selftest-once

  # Spike only (change emulator-driver L7): step 29's access once ends in the background.

  @android @stage-location @limit-100s
  Scenario: Step 29's access once ends a minute after the app left the front, and its process with it
    Given the app is launched
    When the user taps `#location-button`
    And the user allows access once in the location permission dialog
    Then `#sunshine-headline` shows `log granted:coarse,fine`
    When the app goes to the background
    And 2 min pass
    And the app returns to the foreground
    And the user taps `#location-button`
    Then the location permission dialog is shown
