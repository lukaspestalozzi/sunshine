Feature: selftest-storage

  # The stored-data steps of package 07 against the stub (design D6.2, GEN-13): each step passing
  # and failing. The data are written in the app's formats before the launch (STEPS.md 4.5); the
  # stub reads and removes them through the app's storage (stages/storage.json,
  # harness/stub/StubDevice.kt), and the checks read the device's files and databases.

  @android @stage-storage
  Scenario: Step 33 stores the settings through the app's format
    Given the stored settings are:
      | setting        | value           |
      | First-run hint | dismissed       |
      | Coordinates    | Swiss grid LV95 |
    And the app is launched
    When the user taps `#settings-button`
    Then `#sunshine-headline` shows `true`

  # fails with: the settings can be stored only while the app is not running (STEPS.md 4.5)
  @android @stage-storage @fails-at-2
  Scenario: Step 33 fails while the app runs
    Given the app is launched
    And the stored settings are:
      | setting        | value     |
      | First-run hint | dismissed |

  @android @stage-storage
  Scenario: Step 34 leaves settings that the platform cannot read
    Given the first-run hint has been dismissed
    And the stored settings cannot be read as a whole
    And the app is launched
    When the user taps `#settings-button`
    Then `#sunshine-headline` shows `none`

  # fails with: the stored settings can be stored only while the app is not running (STEPS.md 4.5)
  @android @stage-storage @fails-at-2
  Scenario: Step 34 fails while the app runs
    Given the app is launched
    And the stored settings cannot be read as a whole

  @android @stage-storage
  Scenario: Step 35 stores the dismissed hint
    Given the first-run hint has been dismissed
    And the app is launched
    When the user taps `#settings-button`
    Then `#sunshine-headline` shows `true`

  # fails with: the settings can be stored only while the app is not running (STEPS.md 4.5)
  @android @stage-storage @fails-at-2
  Scenario: Step 35 fails while the app runs
    Given the app is launched
    And the first-run hint has been dismissed

  @android @stage-storage
  Scenario: Step 36 saves the answer and its places that are not dropped
    Given the app has saved the answer to `  Eiger   North ` for the rounded crosshair 46.6, 8.0, received 1 day ago, with these places:
      | osm       | lat      | lon     | name  | street       | housenumber |
      | N31664302 | 46.57763 | 8.00547 | Eiger |              |             |
      | N2        | 46.5     | 8.0     |       |              |             |
      | W3        | 46.6     | 8.1     |       | Hauptstrasse | 12          |
    And the app is launched
    Then the app has saved exactly 2 places
    And the app has saved exactly 1 place titled `Hauptstrasse 12`
    And the app has saved an answer to `EIGER north`
    And the app has not saved an answer to `eiger`

  # fails with: a saved answer can be stored only while the app is not running (STEPS.md 4.5)
  @android @stage-storage @fails-at-2
  Scenario: Step 36 fails while the app runs
    Given the app is launched
    And the app has saved the answer to `eiger` for the rounded crosshair 46.6, 8.0, received 1 day ago, with these places:
      | osm       | lat      | lon     | name  |
      | N31664302 | 46.57763 | 8.00547 | Eiger |

  @android @stage-storage
  Scenario: Step 37 stores tiles that the app reads from the device's storage
    Given the device has stored the map tile `13/4274/2891`, received 1 day ago with the header `Cache-Control: max-age=60`
    And the device has stored the elevation tile `12/2137/1445` as not published, received 6 days ago
    And the app is launched
    When the user taps `#details-toggle`
    And the user taps `#now-button`
    Then the device has stored the map tile `13/4274/2891`
    And the device has stored the elevation tile `12/2137/1445` as not published
    And the device has not stored the elevation tile `12/2137/1445`
    And the device has not stored the map tile `13/4274/2891` as not published
    And exactly 1 stored map tile has been read
    And exactly 1 stored map tile has been read between 1 s and 1 s
    And no stored elevation tiles have been read

  # fails with: a kept tile can be stored only while the app is not running (STEPS.md 4.5)
  @android @stage-storage @fails-at-2
  Scenario: Step 37 fails while the app runs
    Given the app is launched
    And the device has stored the map tile `13/4274/2891`, received 1 day ago

  @android @stage-storage
  Scenario: Step 38 full storage writes no tile until it is sufficient again
    Given the device's storage is full
    And the app is launched
    When the user taps `#date-button`
    And the device's storage is low
    And the user taps `#date-button`
    And the device's storage is sufficient
    And the user taps `#date-button`
    Then `#sunshine-headline` shows `log failed wrote wrote`
    And the stored map tiles take 0.0001 MiB (±5 %)

  # fails with: `#sunshine-headline` shows `log failed`, expected `log wrote`
  @android @stage-storage @fails-at-4
  Scenario: Step 38 full storage fails the write
    Given the device's storage is full
    And the app is launched
    When the user taps `#date-button`
    Then `#sunshine-headline` shows `log wrote`

  @android @stage-storage
  Scenario: Step 41 fails the next removal of the saved places once
    Given the app has saved the answer to `eiger` for the rounded crosshair 46.6, 8.0, received 1 day ago, with these places:
      | osm       | lat      | lon     | name  |
      | N31664302 | 46.57763 | 8.00547 | Eiger |
    And the app is launched
    When removing the saved places fails
    And the user taps `#crosshair`
    Then the app has saved exactly 1 place
    When the user taps `#crosshair`
    Then `#sunshine-headline` shows `log failed cleared`
    And the app has saved no places
    And the app has not saved an answer to `eiger`

  @android @stage-storage
  Scenario: Step 41 leaves some browsed tiles at the next removal
    Given the device has stored the map tile `13/4274/2891`, received 1 day ago
    And the device has stored the map tile `13/4274/2892`, received 1 day ago
    And removing some browsed tiles fails
    And the app is launched
    When the user taps `#sun-line`
    And the user taps `#sun-line`
    Then `#sunshine-headline` shows `log failed cleared`
    And the device has not stored the map tile `13/4274/2891`
    And the device has not stored the map tile `13/4274/2892`

  # fails with: `#sunshine-headline` shows `log failed`, expected `log cleared`
  @android @stage-storage @fails-at-5
  Scenario: Step 41 makes the removal fail
    Given the app has saved 1 generated places and 1 generated answers, the newest received 1 h ago
    And removing the saved places fails
    And the app is launched
    When the user taps `#crosshair`
    Then `#sunshine-headline` shows `log cleared`

  @android @stage-storage
  Scenario: Step 42 clears every stored datum, a fresh install
    Given the app has saved 2 generated places and 2 generated answers, the newest received 1 h ago
    And the first-run hint has been dismissed
    And the device has stored the map tile `13/4274/2891`, received 1 day ago
    And the app is launched
    When the app is closed
    And the user clears the app's data
    Then the app has saved no places
    And the app has not saved an answer to `generated 1`
    And the device has not stored the map tile `13/4274/2891`
    When the app is launched
    And the user taps `#settings-button`
    Then `#sunshine-headline` shows `none`

  # fails with: the app's data are cleared while the app is closed (STEPS.md 6.5), and the app is running
  @android @stage-storage @fails-at-2
  Scenario: Step 42 fails while the app runs
    Given the app is launched
    When the user clears the app's data

  @android @stage-storage
  Scenario: Step 43 clears the cache and keeps the tiles and places
    Given the device has stored the map tile `13/4274/2891`, received 1 day ago
    And the app has saved 3 generated places and 3 generated answers, the newest received 1 h ago
    When the app's cache is cleared
    And the app is launched
    Then the device has stored the map tile `13/4274/2891`
    And the app has saved exactly 3 places

  # fails with: the device has stored the map tile `13/4274/2891` (
  @android @stage-storage @fails-at-3
  Scenario: Step 43 keeps the kept tiles
    Given the device has stored the map tile `13/4274/2891`, received 1 day ago
    When the app's cache is cleared
    Then the device has not stored the map tile `13/4274/2891`

  # fails with: the map tile `13/4274/2891` is not stored on the device, expected it stored
  @android @stage-storage @fails-at-2
  Scenario: Step 177 fails on a tile that is not stored
    Given the app is launched
    Then the device has stored the map tile `13/4274/2891`

  # fails with: the elevation tile `12/2137/1445` is stored (
  @android @stage-storage @fails-at-2
  Scenario: Step 177 tells a stored tile from one not published
    Given the device has stored the elevation tile `12/2137/1445`, received 1 h ago
    Then the device has stored the elevation tile `12/2137/1445` as not published

  @android @stage-storage
  Scenario: Step 178 sums the stored tiles of a kind
    Given the app is launched
    Then the stored map tiles take 0 MiB
    And the stored elevation tiles take 0 MiB

  # fails with: the stored map tiles take 0.0001 MiB (100 bytes), expected 1 MiB (±10 %)
  @android @stage-storage @fails-at-3
  Scenario: Step 178 fails on another size
    Given the app is launched
    When the user taps `#date-button`
    Then the stored map tiles take 1 MiB (±10 %)

  # fails with: the app has saved 2 place(s), expected exactly 3
  @android @stage-storage @fails-at-2
  Scenario: Step 179 fails on another count
    Given the app has saved 2 generated places and 1 generated answers, the newest received 1 h ago
    Then the app has saved exactly 3 places

  # fails with: the app has saved an answer to `generated 1`, expected it not to
  @android @stage-storage @fails-at-2
  Scenario: Step 180 fails on a saved answer that is expected not to be
    Given the app has saved 1 generated places and 1 generated answers, the newest received 1 h ago
    Then the app has not saved an answer to `Generated  1`

  # fails with: the app has not saved an answer to `generated 2`, expected it to
  @android @stage-storage @fails-at-2
  Scenario: Step 180 fails on an answer that is not saved
    Given the app has saved 1 generated places and 1 generated answers, the newest received 1 h ago
    Then the app has saved an answer to `generated 2`

  # fails with: 1 stored map tile(s) have been read (13/4274/2891 at 1000 ms), expected no
  @android @stage-storage @fails-at-4
  Scenario: Step 248 counts each read of a kept tile
    Given the device has stored the map tile `13/4274/2891`, received 1 day ago
    And the app is launched
    When the user taps `#details-toggle`
    Then no stored map tiles have been read

  @android @stage-storage
  Scenario: Step 257 stores a complete region with its tiles
    Given the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
    And the app is launched
    Then the device has stored the elevation tile `12/2137/1445`
    And the device has stored the map tile `6/33/22`
    And the offline region 1 has the status `2025-12-20 · 12 MiB`

  @android @stage-storage
  Scenario: Step 257 stores the first tiles of an incomplete region
    Given the device has stored the offline region of Interlaken at map zoom 17, incomplete at 40 %
    And the device has stored the offline region of Grindelwald at map zoom 17, incomplete at 0 %
    Then the device has stored the map tile `6/33/22`

  # fails with: an offline region can be stored only while the app is not running (STEPS.md 4.5)
  @android @stage-storage @fails-at-2
  Scenario: Step 257 fails while the app runs
    Given the app is launched
    And the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago

  @android @stage-storage
  Scenario: Step 258 saves generated places and answers
    Given the app has saved 3 generated places and 2 generated answers, the newest received 1 h ago
    Then the app has saved exactly 3 places
    And the app has saved exactly 1 place titled `Generated place 2`
    And the app has saved an answer to `generated 2`
    And the app has not saved an answer to `generated 3`

  # fails with: generated places and answers can be stored only while the app is not running (STEPS.md 4.5)
  @android @stage-storage @fails-at-2
  Scenario: Step 258 fails while the app runs
    Given the app is launched
    And the app has saved 3 generated places and 2 generated answers, the newest received 1 h ago

  # fails with: the offline region 1 has the status `2025-12-20 · 12 MiB`, expected `Waiting`
  @android @stage-storage @fails-at-2
  Scenario: Step 260 fails on another status
    Given the app is launched
    Then the offline region 1 has the status `Waiting`
