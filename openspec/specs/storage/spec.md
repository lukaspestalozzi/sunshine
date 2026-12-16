# storage Specification

## Purpose

What the app keeps on the device and how: the persistent storage of tiles, regions, saved places and settings, intact tiles, low storage and the sizes shown. It implements section 5.3 of `spec/SPEC.md` (KEEP-1 to KEEP-4).

## Requirements

### Requirement: KEEP-1 Persistent data
Apps: kept tiles, regions, saved places and answers, and the settings MUST be kept in the app's own persistent storage: across restarts, updates and device restarts, and not where the system or the user clears caches.
They MUST be removed only by the app's own rules or when the user deletes the app's data or the app.

#### Scenario: Kept tiles and regions are still there after the app was closed and started again
@android @ios
- GIVEN the device has stored the map tile `13/4291/2384`, received 1 day ago
- AND the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the app is launched
- WHEN the app is closed
- AND the app is launched
- THEN the device has stored the map tile `13/4291/2384`
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-name` shows `46.6863° N, 7.8632° E`
- AND `#region-1-status` shows `2025-12-20 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |

#### Scenario: Saved places, answers and settings are still there after the app was closed and started again
@android @ios
- GIVEN the stored settings are:
  | setting     | value                     |
  | Coordinates | Degrees, minutes, seconds |
- AND the app has saved the answer to `eiger` for the rounded crosshair 46.8, 8.2, received 1 day ago, with these places:
  | osm       | lat      | lon     | name  |
  | N31664302 | 46.57763 | 8.00547 | Eiger |
- AND the app is launched
- WHEN the app is closed
- AND the app is launched
- THEN the app has saved exactly 1 place titled `Eiger`
- AND the app has saved an answer to `eiger`
- AND `#coordinates-text` shows `46°49′05.5″ N, 8°13′39.0″ E`

#### Scenario: Kept tiles and regions are still there after an update
@android @ios
- GIVEN the device has stored the map tile `13/4291/2384`, received 1 day ago
- AND the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the app is launched
- WHEN the app is closed
- AND the app is updated to a newer version
- AND the app is launched
- THEN the device has stored the map tile `13/4291/2384`
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-name` shows `46.6863° N, 7.8632° E`
- AND `#region-1-status` shows `2025-12-20 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |

#### Scenario: Saved places, answers and settings are still there after an update
@android @ios
- GIVEN the stored settings are:
  | setting     | value                     |
  | Coordinates | Degrees, minutes, seconds |
- AND the app has saved the answer to `eiger` for the rounded crosshair 46.8, 8.2, received 1 day ago, with these places:
  | osm       | lat      | lon     | name  |
  | N31664302 | 46.57763 | 8.00547 | Eiger |
- AND the app is launched
- WHEN the app is closed
- AND the app is updated to a newer version
- AND the app is launched
- THEN the app has saved exactly 1 place titled `Eiger`
- AND the app has saved an answer to `eiger`
- AND `#coordinates-text` shows `46°49′05.5″ N, 8°13′39.0″ E`

#### Scenario: Kept tiles and regions are still there after a device restart
@android @ios
- GIVEN the device has stored the map tile `13/4291/2384`, received 1 day ago
- AND the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the app is launched
- WHEN the device restarts
- AND the app is launched
- THEN the device has stored the map tile `13/4291/2384`
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-name` shows `46.6863° N, 7.8632° E`
- AND `#region-1-status` shows `2025-12-20 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |

#### Scenario: Saved places, answers and settings are still there after a device restart
@android @ios
- GIVEN the stored settings are:
  | setting     | value                     |
  | Coordinates | Degrees, minutes, seconds |
- AND the app has saved the answer to `eiger` for the rounded crosshair 46.8, 8.2, received 1 day ago, with these places:
  | osm       | lat      | lon     | name  |
  | N31664302 | 46.57763 | 8.00547 | Eiger |
- AND the app is launched
- WHEN the device restarts
- AND the app is launched
- THEN the app has saved exactly 1 place titled `Eiger`
- AND the app has saved an answer to `eiger`
- AND `#coordinates-text` shows `46°49′05.5″ N, 8°13′39.0″ E`

#### Scenario: Kept tiles and regions are still there after the app's cache was cleared
@android @ios
- GIVEN the device has stored the map tile `13/4291/2384`, received 1 day ago
- AND the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the app is launched
- WHEN the app is closed
- AND the app's cache is cleared
- AND the app is launched
- THEN the device has stored the map tile `13/4291/2384`
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-name` shows `46.6863° N, 7.8632° E`
- AND `#region-1-status` shows `2025-12-20 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |

#### Scenario: Saved places, answers and settings are still there after the app's cache was cleared
@android @ios
- GIVEN the stored settings are:
  | setting     | value                     |
  | Coordinates | Degrees, minutes, seconds |
- AND the app has saved the answer to `eiger` for the rounded crosshair 46.8, 8.2, received 1 day ago, with these places:
  | osm       | lat      | lon     | name  |
  | N31664302 | 46.57763 | 8.00547 | Eiger |
- AND the app is launched
- WHEN the app is closed
- AND the app's cache is cleared
- AND the app is launched
- THEN the app has saved exactly 1 place titled `Eiger`
- AND the app has saved an answer to `eiger`
- AND `#coordinates-text` shows `46°49′05.5″ N, 8°13′39.0″ E`

#### Scenario: Clearing the app's data removes tiles, regions, saved places and settings
@android @ios
- GIVEN the stored settings are:
  | setting     | value                     |
  | Coordinates | Degrees, minutes, seconds |
- AND the app has saved the answer to `eiger` for the rounded crosshair 46.8, 8.2, received 1 day ago, with these places:
  | osm       | lat      | lon     | name  |
  | N31664302 | 46.57763 | 8.00547 | Eiger |
- AND the device has stored the map tile `13/4291/2384`, received 1 day ago
- AND the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the app is launched
- WHEN the app is closed
- AND the user clears the app's data
- AND the app is launched
- THEN the device has not stored the map tile `13/4291/2384`
- AND the app has saved no places
- AND the app has not saved an answer to `eiger`
- AND `#coordinates-text` shows `46.8182° N, 8.2275° E`
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#no-regions` shows `No offline regions yet`

### Requirement: KEEP-1 Persistent data – website
Web: settings and saved places MUST live in the site's persistent storage; clearing the site's data MUST be a fresh install.

#### Scenario: On the website settings and saved places are still there after the tab was closed
@web
- GIVEN the stored settings are:
  | setting     | value                     |
  | Coordinates | Degrees, minutes, seconds |
- AND the app has saved the answer to `eiger` for the rounded crosshair 46.8, 8.2, received 1 day ago, with these places:
  | osm       | lat      | lon     | name  |
  | N31664302 | 46.57763 | 8.00547 | Eiger |
- AND the app is launched
- WHEN the app is closed
- AND the app is launched
- THEN the app has saved exactly 1 place titled `Eiger`
- AND `#coordinates-text` shows `46°49′05.5″ N, 8°13′39.0″ E`

#### Scenario: Clearing the site's data is a fresh install
@web
- GIVEN the stored settings are:
  | setting        | value                     |
  | Coordinates    | Degrees, minutes, seconds |
  | First-run hint | dismissed                 |
- AND the app has saved the answer to `eiger` for the rounded crosshair 46.8, 8.2, received 1 day ago, with these places:
  | osm       | lat      | lon     | name  |
  | N31664302 | 46.57763 | 8.00547 | Eiger |
- AND the app is launched
- WHEN the app is closed
- AND the user clears the app's data
- AND the app is launched
- THEN `#first-run-hint` is shown
- AND `#coordinates-text` shows `46.8182° N, 8.2275° E`
- AND the app has saved no places
- AND the app has not saved an answer to `eiger`

### Requirement: KEEP-2 Intact tiles
Apps: a tile MUST be stored completely or not at all; after an interruption, a partial tile MUST never be used.

#### Scenario: An elevation tile whose writing the end of the process interrupted is not stored and is fetched again
@android @ios
- GIVEN the terrain is a plain at 1200 m
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app's process ends while it stores the elevation tile `12/2137/1445`
- AND the app is launched showing Interlaken at map zoom 12
- THEN the device has not stored the elevation tile `12/2137/1445`
- WHEN the app is launched showing Interlaken at map zoom 12
- THEN exactly 2 requests for the elevation tile `12/2137/1445` have been sent
- AND `#details-altitude` shows `Altitude 1200 m`
- AND the device has stored the elevation tile `12/2137/1445`

#### Scenario: A map tile whose writing the end of the process interrupted is not stored and is fetched again
@android @ios
- GIVEN the app's process ends while it stores the map tile `13/4274/2891`
- AND the app is launched showing Interlaken at map zoom 12
- THEN the device has not stored the map tile `13/4274/2891`
- WHEN the app is launched showing Interlaken at map zoom 12
- THEN exactly 2 requests for the map tile `13/4274/2891` have been sent
- AND the pixel at (-8, -8) pt from the crosshair is #FFFFFF
- AND the device has stored the map tile `13/4274/2891`

#### Scenario: An elevation tile whose writing a power loss interrupted is not stored and is fetched again
@android @ios
- GIVEN the terrain is a plain at 1200 m
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the device loses power while the app stores the elevation tile `12/2137/1445`
- AND the app is launched showing Interlaken at map zoom 12
- THEN the device has not stored the elevation tile `12/2137/1445`
- WHEN the app is launched showing Interlaken at map zoom 12
- THEN exactly 2 requests for the elevation tile `12/2137/1445` have been sent
- AND `#details-altitude` shows `Altitude 1200 m`
- AND the device has stored the elevation tile `12/2137/1445`

### Requirement: KEEP-3 Low storage
Apps: while the device's storage is low, region downloads MUST pause, and MUST resume by themselves when it is no longer low (REG-5).

#### Scenario: A download pauses while storage is low and resumes by itself when it is no longer low
@android @ios
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, incomplete at 40 %
- AND the app is launched showing Rjukan at map zoom 10
- WHEN the device's storage is low
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `Incomplete (<p> %) · waiting for storage` where:
  | placeholder | value            |
  | p           | any whole number |
- WHEN 1 min passes
- THEN no requests to `tile.opentopomap.org` have been sent between 2 s and 61 s
- AND no requests to `tiles.mapterhorn.com` have been sent between 2 s and 61 s
- WHEN the device's storage is sufficient
- AND 5 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |

### Requirement: KEEP-3 Low storage – Android
Android: the device's storage MUST count as low while the platform's job scheduler counts storage as low.

#### Scenario: On Android a download does not start while the job scheduler counts storage as low
@android
- GIVEN the device's storage is low
- AND the device has stored the offline region of Interlaken at map zoom 17, incomplete at 40 %
- AND the app is launched showing Rjukan at map zoom 10
- WHEN 1 min passes
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `Incomplete (40 %) · waiting for storage`
- AND no requests to `tile.opentopomap.org` have been sent between 2 s and 61 s
- AND no requests to `tiles.mapterhorn.com` have been sent between 2 s and 61 s
- WHEN the device's storage is sufficient
- AND 5 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |

### Requirement: KEEP-3 Low storage – iOS
iOS: the device's storage MUST count as low as APPLE-3 says.

#### Scenario: On iOS a download waits below 500 MiB of free storage and resumes above it
@ios
- GIVEN the device has 499 MiB of free storage
- AND the device has stored the offline region of Interlaken at map zoom 17, incomplete at 40 %
- AND the app is launched showing Rjukan at map zoom 10
- WHEN 1 min passes
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `Incomplete (40 %) · waiting for storage`
- AND no requests to `tile.opentopomap.org` have been sent between 2 s and 61 s
- AND no requests to `tiles.mapterhorn.com` have been sent between 2 s and 61 s
- WHEN the device has 600 MiB of free storage
- AND 5 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |

### Requirement: KEEP-4 Sizes
Apps: sizes MUST be shown in whole MiB, rounded half up, and MUST count the tiles' data, not the space they take on the device.

#### Scenario: A size is rounded half up to whole MiB and counts the data of the tile
@android @ios
- GIVEN the device is offline
- AND the map tile `13/4291/2384` is answered with files of 2560 KiB
- AND the elevation tile `12/2145/1192` is answered with files of 1535 KiB
- AND the device has stored the map tile `13/4291/2384`, received 1 day ago
- AND the device has stored the elevation tile `12/2145/1192`, received 1 day ago
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#storage-map` shows `Map tiles: 3 MiB`
- AND `#storage-elevation` shows `Elevation tiles: 1 MiB`

#### Scenario: The storage used is the sum of the tiles' data, rounded once
@android @ios
- GIVEN the device is offline
- AND the map tile `13/4291/2384` is answered with files of 716 KiB
- AND the map tile `13/4291/2385` is answered with files of 716 KiB
- AND the elevation tile `12/2145/1192` is answered with files of 400 KiB
- AND the elevation tile `12/2145/1193` is answered with files of 400 KiB
- AND the device has stored the map tile `13/4291/2384`, received 1 day ago
- AND the device has stored the map tile `13/4291/2385`, received 1 day ago
- AND the device has stored the elevation tile `12/2145/1192`, received 1 day ago
- AND the device has stored the elevation tile `12/2145/1193`, received 1 day ago
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#storage-map` shows `Map tiles: 1 MiB`
- AND `#storage-elevation` shows `Elevation tiles: 1 MiB`

#### Scenario: A complete region's size counts the data of its tiles, rounded half up
@android @ios
- GIVEN the device is offline
- AND every map tile is answered with files of 1051 KiB
- AND the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#storage-map` shows `Map tiles: 20 MiB`
- AND `#region-1-status` shows `2025-12-20 · 20 MiB`

#### Scenario: Without a stored tile the storage used reads 0 MiB
@android @ios
- GIVEN the device is offline
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#storage-map` shows `Map tiles: 0 MiB`
- AND `#storage-elevation` shows `Elevation tiles: 0 MiB`
