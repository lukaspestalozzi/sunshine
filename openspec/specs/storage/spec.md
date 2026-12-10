# storage Specification

## Purpose

What the apps keep on the device and for how long: persistent storage, the limits of browsed tiles
and their removal, the units in which sizes are shown, low and full device storage, intact tiles,
and the website, which leaves tiles to the browser's HTTP cache. Implements section 5.2 of
spec/SPEC.md (STORE-1 to STORE-7).

## Requirements

### Requirement: STORE-1 Persistent storage (apps only)
Kept tiles (OFF-1), regions, saved places, saved answers and the settings MUST be kept in the app's
persistent storage: across app restarts, app updates and device restarts, and not removed when the
operating system or the user clears the app's cache. They MUST be removed only by the app's own
rules (STORE-2, OFF-20, OFF-24, SRCH-29), or when the user deletes the app's data or uninstalls the
app.

#### Scenario: Tiles, saved places and settings survive a cleared cache and a device restart
@android @ios
- GIVEN every search is answered with these places:
  | osm       | lat        | lon       | key     | value | name  | city        | state      | countrycode |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger | Grindelwald | Bern/Berne | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- AND the user goes back
- AND the user taps `#settings-button`
- AND the user chooses `Swiss grid LV95` for `Coordinates`
- AND the app is closed
- AND the app's cache is cleared
- AND the device restarts
- AND the app is launched
- THEN the device has stored the elevation tile `12/2137/1445`
- AND the device has stored the map tile `13/4274/2891`
- AND exactly 1 request for the elevation tile `12/2137/1445` has been sent
- AND exactly 1 request for the map tile `13/4274/2891` has been sent
- AND the app has saved exactly 1 place titled `Eiger`
- AND the app has saved an answer to `eiger`
- AND `#coordinates-text` shows `2'632'<e>, 1'170'<n>` where:
  | placeholder | value            |
  | e           | any whole number |
  | n           | any whole number |

#### Scenario: A complete region survives a cleared cache and a device restart
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 15
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND 120 s pass
- AND the app is closed
- AND the app's cache is cleared
- AND the device restarts
- AND the app is launched
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |
- AND the device has stored the map tile `17/68398/46268`

#### Scenario: Deleting the app's data removes everything the app kept
@android @ios
- GIVEN every search is answered with these places:
  | osm       | lat        | lon       | key     | value | name  | city        | state      | countrycode |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger | Grindelwald | Bern/Berne | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- AND the app is closed
- AND the user clears the app's data
- THEN the app has saved no places
- AND the app has not saved an answer to `eiger`
- AND the device has not stored the elevation tile `12/2137/1445`
- AND the device has not stored the map tile `13/4274/2891`

#### Scenario: Tiles, saved places and settings survive an app update
@android @ios
- GIVEN every search is answered with these places:
  | osm       | lat        | lon       | key     | value | name  | city        | state      | countrycode |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger | Grindelwald | Bern/Berne | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- AND the user goes back
- AND the user taps `#settings-button`
- AND the user chooses `Swiss grid LV95` for `Coordinates`
- AND the app is closed
- AND the app is updated to a newer version
- AND the app is launched
- THEN the device has stored the elevation tile `12/2137/1445`
- AND the device has stored the map tile `13/4274/2891`
- AND the app has saved exactly 1 place titled `Eiger`
- AND the app has saved an answer to `eiger`
- AND `#coordinates-text` shows `2'632'479, 1'170'652`

### Requirement: STORE-2 Limits and defaults (apps only)
Stored data MUST follow these limits, with the settings' allowed values and defaults of SET-5:
browsed map tiles up to `Browsed tiles limit`; browsed elevation tiles up to the same
value, counted separately; region tiles, saved places and answers without a limit. When
a newly stored browsed tile takes a total over its limit, the least recently used browsed tiles of
that kind MUST be removed until the total is within the limit. A tile is used when the map shows it
or a computation reads it.

#### Scenario: Browsed map tiles over the limit lose the least recently used first
@android @ios
- GIVEN the stored settings are:
  | setting             | value   |
  | Browsed tiles limit | 128 MiB |
- AND every map tile is answered with files of 10240 KiB
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the app is closed
- AND the app is launched showing Grindelwald at map zoom 12
- AND the app is closed
- AND the app is launched showing Bern at map zoom 12
- THEN the stored map tiles take 120 MiB (±1 MiB)
- AND the device has not stored the map tile `13/4274/2891`
- WHEN the app is closed
- AND the app is launched showing Interlaken at map zoom 12
- THEN exactly 2 requests for the map tile `13/4274/2891` have been sent

#### Scenario: Map and elevation tiles each have their own limit
@android @ios
- GIVEN the stored settings are:
  | setting             | value   |
  | Browsed tiles limit | 128 MiB |
- AND every map tile is answered with files of 10240 KiB
- AND every elevation tile is answered with files of 10240 KiB
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the app is closed
- AND the app is launched showing Bern at map zoom 12
- THEN the stored map tiles take 120 MiB (±1 MiB)
- AND the stored elevation tiles take 120 MiB (±1 MiB)

### Requirement: STORE-2 Limits and defaults (apps only) – region tiles
Tiles of a region (OFF-9, OFF-10) MUST NOT count towards a limit and MUST NOT be removed while a
region uses them; when no region uses them any more, they become browsed tiles (OFF-20). A removed
tile is fetched again when it is needed and the network is available. Where regions overlap, the
browsed map tiles MAY exceed the limit by at most the size of the map tiles those regions share.

#### Scenario: Region tiles stay while the browsed tiles are trimmed
@android @ios
- GIVEN the stored settings are:
  | setting             | value   |
  | Browsed tiles limit | 128 MiB |
- AND the app is launched showing Interlaken at map zoom 15
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND 120 s pass
- AND the app is closed
- AND every map tile is answered with files of 10240 KiB
- AND the app is launched showing Bern at map zoom 12
- AND the app is closed
- AND the app is launched showing Grindelwald at map zoom 12
- THEN the device has stored the map tile `17/68398/46268`

### Requirement: STORE-2 Limits and defaults (apps only) – changing the limit
When the user lowers `Browsed tiles limit`, the least recently used browsed tiles of each kind MUST
be removed at once until each total is within the new limit (OFF-22); region tiles stay. Raising
the limit MUST NOT remove any tile.

#### Scenario: Lowering the limit trims the browsed tiles at once and raising it removes none
@android @ios
- GIVEN every map tile is answered with files of 10240 KiB
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the app is closed
- AND the app is launched showing Bern at map zoom 12
- AND the user taps `#settings-button`
- AND the user chooses `128 MiB` for `Browsed tiles limit`
- THEN the stored map tiles take 120 MiB (±1 MiB)
- WHEN the user chooses `1024 MiB` for `Browsed tiles limit`
- THEN the stored map tiles take 120 MiB (±1 MiB)

### Requirement: STORE-2 Limits and defaults (apps only) – removal
Browsed map and elevation tiles MUST be removed all by `Clear browsed tiles` (OFF-24), and saved
places and saved answers all by `Clear saved places` (SRCH-29); saved answers are reused for
`Reuse searches for` (NET-8).

#### Scenario: Clear browsed tiles removes every browsed tile
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#clear-browsed-button`
- THEN the device has not stored the map tile `13/4274/2891`
- AND the device has not stored the elevation tile `12/2137/1445`

#### Scenario: Clear saved places removes every saved place and answer
@android @ios
- GIVEN every search is answered with these places:
  | osm       | lat        | lon       | key     | value | name  | city        | state      | countrycode |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger | Grindelwald | Bern/Berne | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- AND the user goes back
- AND the user taps `#settings-button`
- AND the user taps `#clear-saved-button`
- THEN the app has saved no places
- AND the app has not saved an answer to `eiger`

### Requirement: STORE-3 Units
Sizes MUST be shown in whole MiB (DOM-31), rounded half up (DOM-33), formatted as DOM-32
specifies. A shown size of tiles MUST be the sum of their data, not the space they take on the
device.

#### Scenario: 183.4 MiB of map tiles are shown as 183 MiB
@android @ios
- GIVEN every map tile is answered with files of 2 KiB
- AND the map tile `13/4274/2890` is answered with files of 23475 KiB
- AND the map tile `13/4275/2890` is answered with files of 23475 KiB
- AND the map tile `13/4274/2891` is answered with files of 23475 KiB
- AND the map tile `13/4275/2891` is answered with files of 23475 KiB
- AND the map tile `13/4274/2892` is answered with files of 23475 KiB
- AND the map tile `13/4275/2892` is answered with files of 23475 KiB
- AND the map tile `13/4274/2893` is answered with files of 23475 KiB
- AND the map tile `13/4275/2893` is answered with files of 23475 KiB
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#storage-map` shows `Map tiles: 183 MiB`

#### Scenario: 183.5 MiB of map tiles are shown as 184 MiB
@android @ios
- GIVEN every map tile is answered with files of 2 KiB
- AND the map tile `13/4274/2890` is answered with files of 23488 KiB
- AND the map tile `13/4275/2890` is answered with files of 23488 KiB
- AND the map tile `13/4274/2891` is answered with files of 23488 KiB
- AND the map tile `13/4275/2891` is answered with files of 23488 KiB
- AND the map tile `13/4274/2892` is answered with files of 23488 KiB
- AND the map tile `13/4275/2892` is answered with files of 23488 KiB
- AND the map tile `13/4274/2893` is answered with files of 23488 KiB
- AND the map tile `13/4275/2893` is answered with files of 23488 KiB
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#storage-map` shows `Map tiles: 184 MiB`

#### Scenario: The website shows no size of stored tiles
@web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- THEN `#settings-offline-maps` is not shown
- AND `#setting-browsed-limit` is not shown
- AND `#setting-browsed-limit-note` is not shown
- AND `#clear-browsed-button` is not shown
- AND `#clear-browsed-message` is not shown
- AND `#settings-section-storage` lies above `#setting-reuse-searches`

#### Scenario: The website shows the memory of its elevation tiles in whole MiB
@web
- GIVEN the stored settings are:
  | setting | value |
  | Tiles   | on    |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN 5 s pass
- THEN `#debug-box` shows `Grid tiles – Horizon tiles <h> Memory <m> MiB` where:
  | placeholder | value            |
  | m           | any whole number |

### Requirement: STORE-4 Low device storage (apps only)
The device's storage MUST count as low by the platform's own low-storage condition (iOS: IOS-6).
While it is low, region downloads MUST pause, and resume as OFF-16 specifies.

#### Scenario: Low storage pauses a region download until the storage is sufficient again
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN 5 s pass
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND 2 s pass
- AND the device's storage is low
- AND the app is closed
- AND the app is launched
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `Incomplete (<p> %) · waiting for storage` where:
  | placeholder | value            |
  | p           | any whole number |
- WHEN 10 s pass
- THEN no requests to `tile.opentopomap.org` have been sent between 10 s and 19 s
- AND no requests to `tiles.mapterhorn.com` have been sent between 10 s and 19 s
- WHEN the device's storage is sufficient
- AND the app goes to the background
- AND the app returns to the foreground
- AND 10 min pass
- THEN at least 1 map tile request has been sent between 19 s and 619 s

### Requirement: STORE-5 Intact tiles (apps only)
A tile MUST be stored completely or not at all. When the app is ended or the device loses power
while a tile is being written, the app MUST NOT use a partial tile afterwards; a tile whose data is
gone counts as not stored and is fetched again when needed.

#### Scenario: An elevation tile cut off while being written is fetched again
@android @ios
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app's process ends while it stores the elevation tile `12/2137/1445`
- WHEN the app is launched showing Interlaken at map zoom 12
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`
- AND exactly 2 requests for the elevation tile `12/2137/1445` have been sent
- AND the device has stored the elevation tile `12/2137/1445`

#### Scenario: A map tile cut off while being written is fetched again
@android @ios
- GIVEN the app's process ends while it stores the map tile `13/4274/2891`
- WHEN the app is launched showing Interlaken at map zoom 12
- AND the app is launched showing Interlaken at map zoom 12
- THEN exactly 2 requests for the map tile `13/4274/2891` have been sent
- AND the device has stored the map tile `13/4274/2891`

#### Scenario: An elevation tile cut off by a power loss is fetched again
@android @ios
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the device loses power while the app stores the elevation tile `12/2137/1445`
- WHEN the app is launched showing Interlaken at map zoom 12
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`
- AND exactly 2 requests for the elevation tile `12/2137/1445` have been sent
- AND the device has stored the elevation tile `12/2137/1445`

### Requirement: STORE-6 Website storage
Web: the website keeps no tiles, regions or tile limits of its own and gives no offline guarantee.
Tiles live only in the browser's HTTP cache, which honours the servers' caching headers, MAY serve
tiles within their freshness, and may be cleared by the browser at any time. The website MUST leave
tile caching to that cache and MUST NOT bypass or defeat it (no cache-busting query parameters, no
requests that skip the cache).

#### Scenario: Tile requests carry no cache-busting parameter and do not skip the cache
@web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user drags the map 300 pt left
- THEN every request to `tile.opentopomap.org` has an address of the form `https://tile.opentopomap.org/<z>/<x>/<y>.png`
- AND every request to `tiles.mapterhorn.com` has an address of the form `https://tiles.mapterhorn.com/<z>/<x>/<y>.webp`
- AND no request to `tile.opentopomap.org` carried the header `Cache-Control`
- AND no request to `tiles.mapterhorn.com` carried the header `Cache-Control`
- AND no request to `tile.opentopomap.org` carried the header `Pragma`
- AND no request to `tiles.mapterhorn.com` carried the header `Pragma`

#### Scenario: The website keeps no tile of its own across a reload
@web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user reloads the page
- THEN at least 2 requests for the elevation tile `12/2137/1445` have been sent
- AND at least 2 requests for the map tile `13/4274/2891` have been sent

#### Scenario: The website offers no tile limit and no offline maps
@web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-page` is shown
- AND `#setting-browsed-limit` is not shown
- AND `#clear-browsed-button` is not shown
- AND `#settings-offline-maps` is not shown

### Requirement: STORE-7 Storage full while browsing (apps only)
When a tile fetched while browsing cannot be stored for lack of space, the app MUST use it for the
map and the computations that need it, without keeping it. Nothing fails because of it, and no
notice is shown. The tile counts as not stored: it is fetched again when it is needed again. Region
downloads follow STORE-4 instead.

#### Scenario: With full storage the tiles are used without being kept
@android @ios
- GIVEN the device's storage is full
- AND the stored settings are:
  | setting        | value     |
  | Details        | expanded  |
  | First-run hint | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN 5 s pass
- THEN `#details-altitude` shows `Altitude 500 m`
- AND the map shows no pixel of the colour #E1E6EB
- AND no dialog is shown
- AND the device has not stored the elevation tile `12/2137/1445`
- AND the device has not stored the map tile `13/4274/2891`
- WHEN the app is closed
- AND the app is launched
- THEN at least 2 requests for the elevation tile `12/2137/1445` have been sent
- AND at least 2 requests for the map tile `13/4274/2891` have been sent
