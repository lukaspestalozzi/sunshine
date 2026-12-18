Feature: selftest-terrain

  # The steps of terrain, horizon and sun (STEPS.md 6.3) and of cases (6.17) of package 06 against
  # the stub (design D6.2, GEN-13): each step passing and failing. The stage `terrain` asks the
  # elevation server for tiles around Interlaken on a tap and writes each answer's status into
  # `#sunshine-headline`: `#now-button` the zoom-14 tile of Interlaken, `#date-button` a zoom-12
  # tile 17 to 24 km east of it, `#settings-button` a zoom-12 tile 84 km east, `#details-toggle`
  # the zoom-10 tile that holds Interlaken. What the tiles hold, pixel by pixel, is shown by the
  # unit tests of `world/` with the app's decoder.

  @android @stage-terrain
  Scenario: Step 20 serves a plain at the stated height in every tile
    Given the terrain is a plain at 1200 m
    And the app is launched
    When the user taps `#now-button`
    And the user taps `#date-button`
    And the user taps `#details-toggle`
    Then `#sunshine-headline` shows `log z14:200 ring:200 z10:200`

  # fails with: a plain at 40000.0 m cannot be encoded: Terrarium holds
  @android @stage-terrain @fails-at-1
  Scenario: Step 20 fails on a height that Terrarium cannot hold
    Given the terrain is a plain at 40000 m

  @android @stage-terrain
  Scenario: Step 21 makes every tile that touches a part without heights unavailable, at every zoom
    Given the terrain around Interlaken is:
      | part       | from  | to    | azimuths   | height               |
      | ground     |       |       |            | 600 m                |
      | sector     | 1 km  | 2 km  | 80°–100°   | 1000 m above the ground |
      | band       | -2 km | -1 km |            | 900 m                |
      | no heights | 20 km | 25 km | 0°–359.75° |                      |
    And the app is launched
    When the user taps `#now-button`
    And the user taps `#date-button`
    And the user taps `#settings-button`
    And the user taps `#details-toggle`
    Then `#sunshine-headline` shows `log z14:200 ring:500 far:200 z10:500`

  @android @stage-terrain
  Scenario: Step 21 replaces the terrain given before, and step 20 replaces step 21's
    Given the terrain is a plain at 800 m
    And the terrain around Interlaken is:
      | part       | from  | to    | azimuths | height |
      | no heights | 20 km | 25 km | 45°–135° |        |
    And the app is launched
    When the user taps `#date-button`
    And the terrain is a plain at 800 m
    And the user taps `#date-button`
    Then `#sunshine-headline` shows `log ring:500 ring:200`

  # fails with: row 2 (`hill`): no part `hill`; the parts are ground, plain, sector, band and no heights
  @android @stage-terrain @fails-at-1
  Scenario: Step 21 fails on a part that it does not know
    Given the terrain around Interlaken is:
      | part   | from | to   | azimuths | height |
      | ground |      |      |          | 600 m  |
      | hill   | 1 km | 2 km | 0°–90°   | 900 m  |

  # fails with: row 1 (`sector`): `from` 2 km is not less than `to` 1 km
  @android @stage-terrain @fails-at-1
  Scenario: Step 21 fails on a sector that ends before it starts
    Given the terrain around Interlaken is:
      | part   | from | to   | azimuths | height |
      | sector | 2 km | 1 km | 0°–90°   | at 30° |

  @android @stage-terrain
  Scenario: Step 22 serves the pinned tiles of its sets
    Given the terrain is the pinned tile sets `T-INT` and `T-LAU`
    And the app is launched
    When the user taps `#now-button`
    And the user taps `#details-toggle`
    Then `#sunshine-headline` shows `log z14:200 z10:200`

  # fails with: the app requested the elevation tile 12/2140/1445, outside the scenario's tile sets `T-INT` (it is in `T-ELE`; STEPS.md 4.3)
  @android @stage-terrain @fails-at-3
  Scenario: Step 22 fails the scenario when the app asks for a tile outside its sets
    Given the terrain is the pinned tile set `T-INT`
    And the app is launched
    When the user taps `#date-button`

  @android @stage-terrain
  Scenario: Step 23 states a complete horizon before the launch and while the app runs
    Given the horizon at Interlaken is complete at 80° in every direction
    And the app is launched
    When the horizon at 46.6866° N, 7.8632° E is complete at -1° in every direction
    And the user taps `#now-button`
    Then `#sunshine-headline` shows `log z14:200`

  # fails with: a horizon angle lies between −90° and 90°, found 95.0°
  @android @stage-terrain @fails-at-1
  Scenario: Step 23 fails on an angle that no horizon has
    Given the horizon at Interlaken is complete at 95° in every direction

  @android @stage-terrain
  Scenario: Step 24 states a horizon by rows, later rows over earlier ones
    Given the horizon at Interlaken is:
      | azimuths   | angle | upper |
      | 0°–359.75° | -1°   | 80°   |
      | 170°–190°  | 10°   |       |
      | 350°–10°   | 5°    | 15°   |
      | 90.25°     | 40°   |       |
    And the app is launched
    Then `#sunshine-headline` shows `log`

  # fails with: the rows leave 1122 grid azimuth(s) without an angle, the first 40.25°
  @android @stage-terrain @fails-at-1
  Scenario: Step 24 fails when its rows leave grid azimuths without an angle
    Given the horizon at Interlaken is:
      | azimuths  | angle | upper |
      | 0°–40°    | 10°   |       |
      | 200°–239° | 5°    | 20°   |

  # fails with: row 2: `10.1°`: 10.1° is no grid azimuth (every 0.25°, TERR-4)
  @android @stage-terrain @fails-at-1
  Scenario: Step 24 fails on an azimuth between the grid's
    Given the horizon at Interlaken is:
      | azimuths   | angle | upper |
      | 0°–359.75° | 10°   |       |
      | 10.1°      | 20°   |       |

  @android @stage-terrain
  Scenario: Step 202 states the sun before the launch and while the app runs
    Given the sun at the crosshair is at the azimuth 180° and the geometric elevation 20°
    And the app is launched
    When the sun at the crosshair is at the azimuth 359.6° and the geometric elevation -12.34°
    Then `#sunshine-headline` shows `log`

  # fails with: a geometric elevation lies between −90° and 90°, found 95.0°
  @android @stage-terrain @fails-at-1
  Scenario: Step 202 fails on an elevation that the sun cannot have
    Given the sun at the crosshair is at the azimuth 180° and the geometric elevation 95°

  @android @calc-harness-terrarium
  Scenario: Steps 199 to 201 run a case through the case runner and pass with it
    Given the case `ref-25`
    When the case runs
    Then the result of the case is as expected

  # fails with: heights_m[0]: expected 0, actual 0.5, tolerance "exact"
  @android @calc-harness-terrarium-off @fails-at-3
  Scenario: Step 201 fails with the case runner's sentence, naming each value
    Given the case `ref-25`
    When the case runs
    Then the result of the case is as expected

  # fails with: there is no case `ref-0` in spec/cases/ or spec/extra-cases/
  @android @fails-at-1
  Scenario: Step 199 fails on a case that does not exist
    Given the case `ref-0`

  # fails with: no case is named: step 199 names it before it runs
  @android @fails-at-1
  Scenario: Step 200 fails when no case is named
    When the case runs
