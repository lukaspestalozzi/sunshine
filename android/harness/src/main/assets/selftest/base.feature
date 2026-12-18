Feature: selftest-base

  # The base steps of package 02 against the stub (design D6.2, GEN-13): each step passing and
  # failing, and the proofs of the harness itself. The stages are in stages/<name>.json.

  @android @stage-base
  Scenario: Step 51 launches the stub and its launch's actions run once
    Given the app is launched
    Then `#sunshine-headline` shows `log launched`
    And `#now-button` is shown

  @android @stage-base
  Scenario: Step 51 on an app in front changes nothing
    Given the app is launched
    When the app is launched
    Then `#sunshine-headline` shows `log launched`

  # fails with: the app ended unexpectedly: an uncaught java.lang.IllegalStateException
  @android @stage-launch-crash @fails-at-1
  Scenario: Step 51 fails when the app ends during its launch
    Given the app is launched
    Then `#now-button` is shown

  @android @stage-base
  Scenario: Step 54 closes the app and the next start is a launch
    Given the app is launched
    When the app is closed
    And the app is launched
    Then `#sunshine-headline` shows `log launched launched`

  # fails with: the app is not running, so it cannot be closed
  @android @stage-base @fails-at-1
  Scenario: Step 54 fails on an app that is not running
    When the app is closed

  @android @stage-base
  Scenario: Step 100 finds shown, hidden and absent elements
    Given the app is launched
    Then `#now-button` is shown
    And `Now` is shown
    And `#about-version` is shown
    And `#offline-notice` is not shown
    And `#first-run-hint` is not shown
    And `Offline` is not shown

  # fails with: `#offline-notice` is hidden, expected it to be shown
  @android @stage-base @fails-at-2
  Scenario: Step 100 fails on a hidden element that is expected to be shown
    Given the app is launched
    Then `#offline-notice` is shown

  # fails with: `#first-run-hint` is not on the screen, expected it to be shown
  @android @stage-base @fails-at-2
  Scenario: Step 100 fails on an absent element that is expected to be shown
    Given the app is launched
    Then `#first-run-hint` is shown

  # fails with: `#now-button` is shown, expected it not to be
  @android @stage-base @fails-at-2
  Scenario: Step 100 fails on a shown element that is expected not to be shown
    Given the app is launched
    Then `#now-button` is not shown

  @android @stage-base
  Scenario: Step 102 reads the visible text, exactly or with a tolerance
    Given the app is launched
    Then `#selected-time` shows `12:00`
    And `#details-altitude` shows `Altitude 568 m`
    And `#details-altitude` shows `Altitude 570 m` with each number ±2
    And `#details-altitude` shows `Altitude 600 m` with each number ±10 % of its value
    And `#selected-time` shows `11:57` with each time ±5 min

  # fails with: `#selected-time` shows `12:00`, expected `12:01`
  @android @stage-base @fails-at-2
  Scenario: Step 102 fails on another text
    Given the app is launched
    Then `#selected-time` shows `12:01`

  # fails with: `#details-altitude` shows `Altitude 568 m`, expected `Altitude 571 m` with each number ±2
  @android @stage-base @fails-at-2
  Scenario: Step 102 fails beyond its tolerance
    Given the app is launched
    Then `#details-altitude` shows `Altitude 571 m` with each number ±2

  # fails with: no element `#first-run-hint` on the screen
  @android @stage-base @fails-at-2
  Scenario: Step 102 fails on an absent element
    Given the app is launched
    Then `#first-run-hint` shows `Got it`

  @android @stage-base
  Scenario: Step 79 taps an element by its id, by its text, and inside another
    Given the app is launched
    When the user taps `#now-button`
    Then `#selected-time` shows `12:05`
    When the user taps `Now`
    And the user taps `Now` in `#now-button`
    Then `#selected-time` shows `12:05`

  @android @stage-base
  Scenario: Step 79 scrolls an element into view only when no part of it can be tapped
    Given the app is launched
    When the user taps `#about-version`
    Then `#selected-time` shows `about`

  # fails with: no element `#first-run-hint` on the screen
  @android @stage-base @fails-at-2
  Scenario: Step 79 fails on an absent element
    Given the app is launched
    When the user taps `#first-run-hint`

  # fails with: `Same` names 2 elements
  @android @stage-base @fails-at-2
  Scenario: Step 79 fails on a text that two elements show
    Given the app is launched
    When the user taps `Same`

  @android @stage-base
  Scenario: Step 79 settles for 1 s on the location button and a search result, and not elsewhere
    Given the app is launched
    When the user taps `#date-button`
    Then `#sun-state` shows `Sun`
    When the user taps `#location-button`
    Then `#sun-state` shows `Shade`
    When the user taps `#search-result-1-title`
    Then `#sun-state` shows `Night`

  @android @stage-base
  Scenario: Step 51 settles for 1 s and a tap elsewhere takes no time
    Given the app is launched
    When the user taps `#settings-button`
    Then `#selected-time` shows `12:00:01`

  @android @stage-base
  Scenario: Step 1 sets the start before the first launch
    Given the current time is 2025-06-21 08:00
    And the app is launched
    When the user taps `#settings-button`
    Then `#selected-time` shows `08:00:01`

  # fails with: the current time can be set only before the first launch
  @android @stage-base @fails-at-2
  Scenario: Step 1 fails after the launch
    Given the app is launched
    And the current time is 2025-06-21 08:00

  # fails with: occurs never in Europe/Zurich
  @android @stage-base @fails-at-1
  Scenario: Step 1 fails on a time that the zone skips
    Given the current time is 2025-03-30 02:30

  @android @stage-base
  Scenario: Step 3 advances S and fires a timer when it is due
    Given the app is launched
    When the user taps `#details-toggle`
    And 2 s pass
    Then `#sunshine-headline` shows `log launched`
    When 1 s passes
    Then `#sunshine-headline` shows `log launched 3s`

  # fails with: `#sunshine-headline` shows `log launched`, expected `log launched 3s`
  @android @stage-base @fails-at-4
  Scenario: Step 3 does not fire a timer before it is due
    Given the app is launched
    When the user taps `#details-toggle`
    And 2 s pass
    Then `#sunshine-headline` shows `log launched 3s`

  @android @stage-base
  Scenario: Step 4 reaches an elapsed time and a date and time
    Given the app is launched
    When the clock reaches 5 s
    And the user taps `#settings-button`
    Then `#selected-time` shows `12:00:05`
    When the clock reaches 2025-12-21 12:00:10
    And the user taps `#settings-button`
    Then `#selected-time` shows `12:00:10`

  # fails with: S is already past 0.5 s
  @android @stage-base @fails-at-2
  Scenario: Step 4 fails on an instant that S has passed
    Given the app is launched
    When the clock reaches 0.5 s

  @android @stage-world
  Scenario: Step 4 waits for a request that is not sent yet
    Given the app is launched
    When the user taps `#location-button`
    And the clock reaches 1 s after the first request to `photon.komoot.io`
    And the user taps `#settings-back`
    Then `#selected-time` shows `12:00:05`
    And `#sunshine-headline` shows `log late:200`

  # fails with: was not sent within 1 h of S
  @android @stage-world @fails-at-2
  Scenario: Step 4 fails when the request is not sent within an hour
    Given the app is launched
    When the clock reaches 1 s after the first request to `photon.komoot.io`

  @android @stage-base
  Scenario: Step 52 stores the last view in the app's own format before the launch
    Given the app is launched showing Interlaken at map zoom 12
    When the user taps `#coordinates-text`
    Then `#coordinates-text` shows `46.6863,7.8632,12.0`

  # fails with: the last view can be stored only while the app is not running
  @android @stage-base @fails-at-2
  Scenario: Step 52 fails while the app runs
    Given the app is launched
    And the app is launched showing Interlaken at map zoom 12

  # --- The harness's own proofs (design D6.2) ---

  @android @stage-world
  Scenario: Harness proof: an answer that a server holds arrives when it is released
    Given the app is launched
    When the user taps `#now-button`
    And 30 s pass
    Then `#sunshine-headline` shows `log`
    When the user taps `#date-button`
    Then `#sunshine-headline` shows `log held:200`

  @android @stage-world
  Scenario: Harness proof: two answers due at one instant arrive in the order of sending, and the work they start ends within the step
    Given the app is launched
    When the user taps `#details-toggle`
    Then `#sunshine-headline` shows `log A:200 B:200`
    And `#details-altitude` shows `work A-work`

  @android @stage-world
  Scenario: Harness proof: a timer and an answer due at one instant happen in the order of scheduling
    Given the app is launched
    When the user taps `#settings-button`
    And 1 s passes
    Then `#sunshine-headline` shows `log timer answer:200`
    When the user taps `#attribution-button`
    And 1 s passes
    Then `#sunshine-headline` shows `log timer answer:200 answer:200 timer`

  # fails with: passed more than 100000 due instants
  @android @stage-world @fails-at-3
  Scenario: Harness proof: a runaway timer fails the advance
    Given the app is launched
    When the user taps `#sun-line`
    And 101 s pass

  # fails with: the app sent a request to another host than the three servers: GET https://example.org/tile.png
  @android @stage-world @fails-at-2
  Scenario: Harness proof: a request to another host fails the scenario
    Given the app is launched
    When the user taps `#overlay-toggle`

  # fails with: the app ended unexpectedly: an uncaught java.lang.IllegalStateException on the thread harness-work
  @android @stage-world @fails-at-2
  Scenario: Harness proof: an uncaught exception on a pool thread fails the scenario
    Given the app is launched
    When the user taps `#debug-box`

  # fails with: did not become idle within the step's limit of 10 s of real time (STEPS.md 5.5): the app's work in progress: stub: work that never ends
  @android @stage-world @fails-at-2 @limit-10s
  Scenario: Harness proof: idle not reached fails the step and names the work
    Given the app is launched
    When the user taps `#crosshair`

  # fails with: did not become idle within the step's limit of 10 s of real time (STEPS.md 5.5): a timer of S is due
  @android @stage-world @fails-at-2 @limit-10s
  Scenario: Harness proof: a timer that schedules itself again at the same instant fails the step at its limit
    Given the app is launched
    When the user taps `#sun-symbol`
