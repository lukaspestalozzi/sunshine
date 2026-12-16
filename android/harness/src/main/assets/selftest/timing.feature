Feature: selftest-timing

  # The timing steps of package 13 (194 to 198) against the stub's stand-in works
  # (`stub/StubWorks.kt`), which the stage `works` lends to the timing steps once the stub is
  # launched: `sun` spins 1 ms, `horizon` 12 ms, `altitude` 1 ms after its first run has requested
  # two elevation tiles of zoom 12 and read one from storage; the stub has no other work.

  @android @stage-works
  Scenario: Steps 194 to 198 measure the stand-in works and count the tiles of a cold run
    Given the app is launched
    And the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-12-21 12:00
    When the sun position, events and day length at the timed view's centre is measured as `sun`
    And the horizon at the timed view's centre is measured as `horizon`
    And the altitude at the timed view's centre is measured as `altitude`
    Then the measurement `sun` is at most 6 ms
    And the measurement `horizon` is less than 60 ms
    And the measurement `sun` is at most 0.5 times the measurement `horizon`
    And the work measured as `altitude` read exactly 3 different elevation tiles
    And the work measured as `altitude` read exactly 3 different elevation tiles of zoom 12
    And the work measured as `altitude` read no different elevation tiles of zoom 13
    And the work measured as `sun` read no different elevation tiles

  @android @stage-works
  Scenario: Step 194 takes a shade resolution
    Given the app is launched
    And the timed view is 402 × 874 pt at map zoom 11 centred on Lauterbrunnen, at 2025-06-21 02:00 with `Detailed`
    When the sun position, events and day length at the timed view's centre is measured as `sun`
    Then the measurement `sun` is at most 6 ms

  # fails with: `Slow` is not a shade resolution of a timed view
  @android @stage-works @fails-at-2
  Scenario: Step 194 fails on an unknown resolution
    Given the app is launched
    And the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-12-21 12:00 with `Slow`

  # fails with: the sun periods at the timed view's centre failed: the stub has no work periods
  @android @stage-works @fails-at-3
  Scenario: Step 195 fails on a work that fails
    Given the app is launched
    And the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-12-21 12:00
    When the sun periods at the timed view's centre is measured as `periods`

  # fails with: no timed view is set: step 194 comes before a measurement
  @android @stage-works @fails-at-2
  Scenario: Step 195 fails without a timed view
    Given the app is launched
    When the sun position, events and day length at the timed view's centre is measured as `sun`

  # fails with: expected less than 5 ms
  @android @stage-works @fails-at-4
  Scenario: Step 196 fails over its bound
    Given the app is launched
    And the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-12-21 12:00
    When the horizon at the timed view's centre is measured as `horizon`
    Then the measurement `horizon` is less than 5 ms

  # fails with: no measurement `other` in this scenario (there are `sun`)
  @android @stage-works @fails-at-4
  Scenario: Step 196 fails on a label never measured
    Given the app is launched
    And the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-12-21 12:00
    When the sun position, events and day length at the timed view's centre is measured as `sun`
    Then the measurement `other` is at most 5 ms

  # fails with: expected at most 1.1 times
  @android @stage-works @fails-at-5
  Scenario: Step 197 fails on a ratio over its bound
    Given the app is launched
    And the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-12-21 12:00
    When the sun position, events and day length at the timed view's centre is measured as `sun`
    And the horizon at the timed view's centre is measured as `horizon`
    Then the measurement `horizon` is at most 1.1 times the measurement `sun`

  # fails with: the work measured as `altitude` read 3 different elevation tiles in its cold run, expected at most 2: 12/2137/1447, 12/2137/1448, 12/2138/1447
  @android @stage-works @fails-at-4
  Scenario: Step 198 fails on more tiles than the bound
    Given the app is launched
    And the timed view is 400 × 850 pt at map zoom 12 centred on Interlaken, at 2025-12-21 12:00
    When the altitude at the timed view's centre is measured as `altitude`
    Then the work measured as `altitude` read at most 2 different elevation tiles
