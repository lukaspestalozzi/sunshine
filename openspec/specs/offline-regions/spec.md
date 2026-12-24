# offline-regions Specification

## Purpose

The offline regions of the apps: the tiles that the apps keep, the `Offline maps` page, adding, downloading and deleting a region, and the browsed tiles with their limit. It implements section 3.8 of `spec/SPEC.md` (REG-1 to REG-7).

## Requirements

### Requirement: REG-1 Kept tiles
The apps MUST keep every map and elevation tile they fetch, and a 404 as "not published".
A kept tile MUST be used without a request while it is fresh (NETW-5), and whatever its age while offline.
A tile that cannot be stored for lack of space MUST be used without being kept, and nothing fails.

#### Scenario: Fetched map and elevation tiles are kept
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN the device has stored the map tile `13/4274/2891`
- AND the device has stored the elevation tile `12/2137/1445`
- AND the device has stored the elevation tile `14/8549/5783`

#### Scenario: Kept tiles serve the same view offline after the app was closed
@android @ios
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the app is closed
- AND the device goes offline
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`
- AND the map shows no pixel of the colour #E1E6EB
- AND `#sunshine-headline` shows `Sunshine <from>–<to>` where:
  | placeholder | value    |
  | from        | any time |
  | to          | any time |

#### Scenario: A 404 is kept as not published and is not requested again
@android @ios
- GIVEN the elevation tile `14/8549/5783` is answered with HTTP 404
- AND the map tile `13/4274/2891` is answered with HTTP 404
- AND the app is launched showing Interlaken at map zoom 12
- THEN the device has stored the elevation tile `14/8549/5783` as not published
- AND the device has stored the map tile `13/4274/2891` as not published
- WHEN the app is closed
- AND the app is launched showing Interlaken at map zoom 12
- THEN exactly 1 request for the elevation tile `14/8549/5783` has been sent
- AND exactly 1 request for the map tile `13/4274/2891` has been sent

#### Scenario: A fresh kept tile is used without a request
@android @ios
- GIVEN the terrain is a plain at 1200 m
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the device has stored the elevation tile `12/2137/1445`, received 6 days ago
- AND the device has stored the map tile `13/4274/2891`, received 6 days ago
- WHEN the app is launched showing Interlaken at map zoom 12
- THEN no requests for the elevation tile `12/2137/1445` have been sent
- AND no requests for the map tile `13/4274/2891` have been sent
- AND `#details-altitude` shows `Altitude 1200 m`
- AND at least 1 stored map tile has been read

#### Scenario: Offline, a kept tile is used whatever its age
@android @ios
- GIVEN the terrain is a plain at 1200 m
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the device has stored the elevation tile `12/2137/1445`, received 30 days ago
- AND the device has stored the map tile `13/4274/2891`, received 30 days ago
- AND the device is offline
- WHEN the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 1200 m`
- AND the pixel at (-8, -8) pt from the crosshair is #FFFFFF

#### Scenario: Tiles that cannot be stored for lack of space are used without being kept
@android @ios
- GIVEN the device's storage is full
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- WHEN the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`
- AND the map shows no pixel of the colour #E1E6EB
- AND `#sunshine-headline` shows `Sunshine <from>–<to>` where:
  | placeholder | value    |
  | from        | any time |
  | to          | any time |
- AND the device has not stored the elevation tile `12/2137/1445`
- AND the device has not stored the map tile `13/4274/2891`

### Requirement: REG-2 Offline maps page
The first entry of `Settings` MUST be `Offline maps`, with the line `Download areas to use without a connection`.
The page MUST hold the button `Download visible area` with an information line, the list `Regions` (or `No offline regions yet`), and the storage used: `Map tiles: <n> MiB` and `Elevation tiles: <n> MiB`.
Leaving the page MUST never stop a download.

#### Scenario: Offline maps is the first entry of Settings
@android @ios
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-offline-maps` shows `Offline maps Download areas to use without a connection`
- AND `#settings-offline-maps` lies above `#settings-section-display`

#### Scenario: The page without a region holds the button, its line, the empty text and the storage used
@android @ios
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#offline-page` is shown
- AND `#download-button` shows `Download visible area`
- AND `#download-info` is shown
- AND `#no-regions` shows `No offline regions yet`
- AND `#region-1` is not shown
- AND `#storage-map` shows `Map tiles: <n> MiB` where:
  | placeholder | value            |
  | n           | any whole number |
- AND `#storage-elevation` shows `Elevation tiles: <n> MiB` where:
  | placeholder | value            |
  | n           | any whole number |

#### Scenario: The page with a region shows the list Regions
@android @ios
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#regions-heading` shows `Regions`
- AND `#region-1` is shown
- AND `#no-regions` is not shown

#### Scenario: Leaving the page does not stop a download
@android @ios
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, incomplete at 0 %
- AND the app is launched showing Rjukan at map zoom 10
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `Downloading <p> %` where:
  | placeholder | value            |
  | p           | any whole number |
- WHEN the user taps `#offline-back`
- AND the user taps `#settings-back`
- AND 5 min pass
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |

### Requirement: REG-3 Adding a region
The area to download MUST be the map view as it was when `Settings` opened.
A tap on the button MUST add the region at the top of the list and disable the button with `Added to the list below.` until the page is opened again.
There MUST be no size limit and no free-space check.

#### Scenario: A tap adds the region at the top of the list and disables the button
@android @ios
- GIVEN the device has stored the offline region of Lauterbrunnen at map zoom 17, complete, downloaded 1 day ago
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN `#region-1-name` shows `46.6863° N, 7.8632° E`
- AND `#region-2-name` shows `46.5935° N, 7.9091° E`
- AND `#download-button` is disabled
- AND `#download-info` shows `Added to the list below.`

#### Scenario: The button is enabled again when the page is opened again on iOS
@ios
- GIVEN the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN `#download-info` shows `Added to the list below.`
- WHEN the user taps `#offline-back`
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` is enabled
- AND `#download-info` shows `<w> × <h> km, <m> map tiles and <d> elevation tiles, about <t> min` where:
  | placeholder | value            |
  | w           | any number       |
  | h           | any number       |
  | m           | any whole number |
  | d           | any whole number |
  | t           | any whole number |

#### Scenario: The area to download stays the map view that Settings opened on
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the device is rotated to landscape
- AND the user taps `#settings-offline-maps`
- THEN `#download-info` shows `<w> × <h> km, <m> map tiles and <d> elevation tiles, about <t> min` where:
  | placeholder | value            |
  | w           | at most 8        |
  | h           | at least 8       |
  | m           | any whole number |
  | d           | any whole number |
  | t           | any whole number |

#### Scenario: The largest area can be downloaded and full storage does not disable the button
@android @ios
- GIVEN the device's storage is full
- AND the app is launched showing Interlaken at map zoom 11
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` is enabled
- AND `#download-info` shows `<w> × <h> km, <m> map tiles and <d> elevation tiles, about <t> min` where:
  | placeholder | value            |
  | w           | any number       |
  | h           | any number       |
  | m           | any whole number |
  | d           | any whole number |
  | t           | any whole number |

### Requirement: REG-3 Adding a region – information line
The button MUST be disabled, with the reason on its line, below map zoom 11 (`Zoom in to map zoom 11 or more to download an area`) and when the area crosses the 180° meridian (`Areas across the 180° meridian cannot be downloaded`).
Otherwise the line MUST show `<w> × <h> km, <m> map tiles and <d> elevation tiles, about <t> min`, where t is the larger tile count divided by 5 requests per second, rounded up; the counts MUST be within ±2 %.

#### Scenario: Below map zoom 11 the button is disabled with its reason
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 10.9
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` is disabled
- AND `#download-info` shows `Zoom in to map zoom 11 or more to download an area`

#### Scenario: An area across the 180° meridian cannot be downloaded
@android @ios
- GIVEN the app is launched showing 46.0000° N, 179.9900° E at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` is disabled
- AND `#download-info` shows `Areas across the 180° meridian cannot be downloaded`

#### Scenario: The line gives the size, the tile counts and the minutes of a small area
@android @ios
- GIVEN every map tile is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` is enabled
- AND `#download-info` shows `<w> × <h> km, <m> map tiles and <d> elevation tiles, about <t> min` where:
  | placeholder | value            | tolerance |
  | w           | any number       |           |
  | h           | any number       |           |
  | m           | 19               | ±2 %      |
  | d           | any whole number |           |
  | t           | 1                |           |

#### Scenario: The line gives the ground size of a larger area and the minutes of its larger tile count
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` is enabled
- AND `#download-info` shows `<w> × <h> km, <m> map tiles and <d> elevation tiles, about <t> min` where:
  | placeholder | value            | tolerance |
  | w           | 5.25             | ±0.5      |
  | h           | 11.3             | ±0.5      |
  | m           | 1937             | ±2 %      |
  | d           | any whole number |           |
  | t           | 7                |           |

### Requirement: REG-4 What a region holds
A region MUST hold the map tiles of tile zooms 6 to 17 over its area, and the elevation tiles that the horizon (TERR-4) and the overlay need anywhere in it: its area plus a margin of the table's distance for each zoom.
Offline, inside a complete region, the app MUST work as it does online: no blank map tile at map zooms 5 to 17, and the same altitude, horizons and overlay.

#### Scenario: A downloaded region holds its map tiles and the elevation tiles with their margins
@android @ios
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, incomplete at 0 %
- AND the app is launched showing Rjukan at map zoom 10
- WHEN 5 min pass
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |
- AND the device has stored the map tile `17/68398/46268`
- AND the device has stored the map tile `6/33/22`
- AND the device has stored the elevation tile `14/8549/5783`
- AND the device has stored the elevation tile `11/1068/722`
- AND the device has stored the elevation tile `10/534/357`
- AND the device has not stored the elevation tile `14/8549/5771`
- AND the device has not stored the map tile `17/68398/46200`

#### Scenario: Offline inside a complete region no map tile is blank from map zoom 17 down to 5
@android @ios
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the device is offline
- AND the app is launched showing Interlaken at map zoom 17
- THEN the map shows no pixel of the colour #E1E6EB
- WHEN the user pinches the map to zoom out by 3 levels
- THEN the pixel at (-8, -8) pt from the crosshair is #FFFFFF
- WHEN the user pinches the map to zoom out by 3 levels
- THEN the pixel at (-8, -8) pt from the crosshair is #FFFFFF
- WHEN the user pinches the map to zoom out by 3 levels
- THEN the pixel at (-8, -8) pt from the crosshair is #FFFFFF
- WHEN the user pinches the map to zoom out by 3 levels
- THEN the map zoom is 5
- AND the pixel at (-8, -8) pt from the crosshair is #FFFFFF

#### Scenario: Offline inside a complete region the altitude and the sun periods are known up to its edge
@android @ios
- GIVEN the terrain is a plain at 1200 m
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the device is offline
- AND the app is launched showing Interlaken at map zoom 17
- THEN `#details-altitude` shows `Altitude 1200 m`
- AND the state badge is sun
- WHEN the user drags the map 150 pt right
- AND the user drags the map 200 pt down
- AND the user drags the map 200 pt down
- THEN `#details-altitude` shows `Altitude 1200 m`
- AND the state badge is sun
- AND `#sunshine-headline` shows `Sunshine <from>–<to>` where:
  | placeholder | value    |
  | from        | any time |
  | to          | any time |

#### Scenario: Offline inside a complete region the overlay of the whole day is computed
@android @ios
- GIVEN the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the device is offline
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows sun in the whole visible area
- AND no strip step is unknown
- AND no strip step is not computed

#### Scenario: A complete region holds the coarser tiles that replace unpublished elevation tiles
@android @ios
- GIVEN every elevation tile of zoom 14 is answered with HTTP 404
- AND the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the device is offline
- WHEN the app is launched showing Interlaken at map zoom 17
- THEN the state badge is sun
- AND `#sunshine-headline` shows `Sunshine <from>–<to>` where:
  | placeholder | value    |
  | from        | any time |
  | to          | any time |

### Requirement: REG-5 Downloading
Regions MUST download one at a time, in the order added, in the background and with the screen off, over any network, mobile data included.

#### Scenario: The second region waits until the first is complete
@android @ios
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, incomplete at 0 %
- AND the device has stored the offline region of Lauterbrunnen at map zoom 17, incomplete at 0 %
- AND the app is launched showing Rjukan at map zoom 10
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `Waiting`
- AND `#region-2-status` shows `Downloading <p> %` where:
  | placeholder | value            |
  | p           | any whole number |
- WHEN 10 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |
- AND `#region-2-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |
- AND the first request for the map tile `17/68415/46317` was sent at least 0 s after the first request for the elevation tile `14/8549/5783`
- AND the first request for the elevation tile `14/8551/5789` was sent at least 0 s after the first request for the map tile `17/68398/46268`

#### Scenario: A region added with the button downloads until it is complete on iOS
@ios
- GIVEN the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND 5 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |
- AND the device has stored the map tile `6/33/22`
- AND the device has stored the elevation tile `10/534/357`

#### Scenario: A region downloads over mobile data
@android @ios
- GIVEN the device is online through mobile data
- AND the device has stored the offline region of Interlaken at map zoom 17, incomplete at 0 %
- AND the app is launched showing Rjukan at map zoom 10
- WHEN 5 min pass
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |

#### Scenario: A region downloads in the background and with the screen off
@android
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, incomplete at 0 %
- AND the app is launched showing Rjukan at map zoom 10
- WHEN the app goes to the background
- AND the screen turns off
- AND 5 min pass
- THEN the device has stored the map tile `17/68398/46268`
- AND the device has stored the elevation tile `14/8549/5783`
- AND the device has stored the elevation tile `10/534/357`
- WHEN the screen turns on
- AND the app returns to the foreground
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |

### Requirement: REG-5 Downloading – progress
Tiles already stored MUST count without a request.
The progress MUST be (tiles stored or known to be missing) ÷ (all tiles), rounded down, 100 % only when complete.

#### Scenario: A tile that is already stored counts without a request
@android @ios
- GIVEN the device has stored the map tile `17/68398/46268`, received 30 days ago
- AND the device has stored the offline region of Interlaken at map zoom 17, incomplete at 0 %
- AND the app is launched showing Rjukan at map zoom 10
- WHEN 5 min pass
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |
- AND no requests for the map tile `17/68398/46268` have been sent

#### Scenario: Tiles that are not published count towards a complete region
@android @ios
- GIVEN every elevation tile of zoom 14 is answered with HTTP 404
- AND the device has stored the offline region of Interlaken at map zoom 17, incomplete at 0 %
- AND the app is launched showing Rjukan at map zoom 10
- WHEN 5 min pass
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |
- AND the device has stored the elevation tile `14/8549/5783` as not published

#### Scenario: A region that lacks one tile reads 99 %, not 100 %
@android @ios
- GIVEN the map tile `17/68398/46268` is answered with HTTP 500
- AND the device has stored the offline region of Interlaken at map zoom 17, incomplete at 0 %
- AND the app is launched showing Rjukan at map zoom 10
- WHEN 3 min pass
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `Downloading 99 %`

### Requirement: REG-5 Downloading – interruptions
An interruption (offline, low storage, the app ended, a restart) MUST resume by itself once the device is online and storage is no longer low; stored tiles MUST NOT be fetched again.

#### Scenario: A download that waited for the network resumes by itself when the device goes online
@android @ios
- GIVEN the device is offline
- AND the device has stored the offline region of Interlaken at map zoom 17, incomplete at 40 %
- AND the app is launched showing Rjukan at map zoom 10
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `Incomplete (40 %) · waiting for network`
- WHEN the device goes online
- AND 5 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |

#### Scenario: Tiles stored before the device went offline are not fetched again
@android @ios
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, incomplete at 0 %
- AND the app is launched showing Rjukan at map zoom 10
- WHEN 15 s pass
- AND the device goes offline
- AND 5 s pass
- AND the device goes online
- AND 15 s pass
- AND the device goes offline
- AND 5 s pass
- AND the device goes online
- AND 5 min pass
- THEN exactly 1 request for the map tile `17/68398/46268` has been sent
- AND exactly 1 request for the elevation tile `14/8549/5783` has been sent
- AND exactly 1 request for the elevation tile `12/2137/1445` has been sent
- AND exactly 1 request for the elevation tile `10/534/357` has been sent

#### Scenario: A download goes on by itself after the app's process ended
@android
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, incomplete at 0 %
- AND the app is launched showing Rjukan at map zoom 10
- WHEN 15 s pass
- AND the app's process ends
- AND 5 min pass
- THEN the device has stored the map tile `17/68398/46268`
- AND the device has stored the elevation tile `10/534/357`
- AND exactly 1 request for the map tile `17/68398/46268` has been sent
- AND exactly 1 request for the elevation tile `14/8549/5783` has been sent
- WHEN the app is launched
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |

### Requirement: REG-5 Downloading – in the background on iOS
iOS: regions MUST download in the background and with the screen off for as long as the platform allows; a stopped download MUST resume when the app is next opened (APPLE-3).

#### Scenario: On iOS a region downloads in the background and with the screen off while the platform allows it
@ios
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, incomplete at 0 %
- AND the app is launched showing Rjukan at map zoom 10
- WHEN the app goes to the background
- AND the screen turns off
- AND 5 min pass
- THEN the device has stored the map tile `17/68398/46268`
- AND the device has stored the elevation tile `14/8549/5783`
- AND the device has stored the elevation tile `10/534/357`
- WHEN the screen turns on
- AND the app returns to the foreground
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |

#### Scenario: A download that iOS stopped goes on when the app is opened again
@ios
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, incomplete at 0 %
- AND the app is launched showing Rjukan at map zoom 10
- WHEN 15 s pass
- AND the app goes to the background
- AND the platform stops the app's region download in the background
- AND 1 min passes
- THEN no requests to `tile.opentopomap.org` have been sent between 17 s and 76 s
- AND no requests to `tiles.mapterhorn.com` have been sent between 17 s and 76 s
- WHEN the app returns to the foreground
- AND 5 min pass
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |
- AND exactly 1 request for the map tile `17/68398/46268` has been sent
- AND exactly 1 request for the elevation tile `14/8549/5783` has been sent

#### Scenario: On iOS a download whose process ended goes on when the app is opened again
@ios
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, incomplete at 0 %
- AND the app is launched showing Rjukan at map zoom 10
- WHEN 15 s pass
- AND the app's process ends
- AND 1 min passes
- THEN no requests to `tile.opentopomap.org` have been sent between 17 s and 76 s
- AND no requests to `tiles.mapterhorn.com` have been sent between 17 s and 76 s
- WHEN the app is launched
- AND 5 min pass
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |
- AND exactly 1 request for the map tile `17/68398/46268` has been sent
- AND exactly 1 request for the elevation tile `14/8549/5783` has been sent

#### Scenario: On iOS a download goes on after a device restart when the app is opened again
@ios
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, incomplete at 0 %
- AND the app is launched showing Rjukan at map zoom 10
- WHEN 15 s pass
- AND the device restarts
- AND 1 min passes
- THEN no requests to `tile.opentopomap.org` have been sent between 17 s and 76 s
- AND no requests to `tiles.mapterhorn.com` have been sent between 17 s and 76 s
- WHEN the app is launched
- AND 5 min pass
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |

### Requirement: REG-5 Downloading – notification on Android
Android: the app MUST show a silent, ongoing notification `Downloading offline map`, with the text `<p> %` and a progress bar, while a region downloads; it MUST ask for the permission to notify when a download starts, and without it MUST download anyway.

#### Scenario: Journey: A download that outlives a restart and a power loss
@android
- GIVEN the stored settings are:
  | setting          | value           |
  | Coordinates      | Swiss grid LV95 |
  | Shade resolution | Custom          |
  | Sun & shade cell | 8 pt            |
  | Sun & shade step | 30 min          |
  | Details          | expanded        |
  | First-run hint   | dismissed       |
- AND the app has saved the answer to `eiger` for the rounded crosshair 46.8, 8.2, received 1 day ago, with these places:
  | osm       | lat      | lon     | name  |
  | N31664302 | 46.57763 | 8.00547 | Eiger |
- AND the device has stored the map tile `13/4291/2384`, received 1 day ago
- AND the device has stored the offline region of Rjukan at map zoom 17, complete, downloaded 1 day ago
- AND every map tile is not answered
- AND every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 14
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN the notification permission dialog is shown
- WHEN the user allows notifications in the permission dialog
- THEN the app runs a foreground job of the data-sync kind
- AND a progress notification shows the title `Downloading offline map` and the progress `0 %` in the channel `Offline downloads`
- AND the progress notification is ongoing and silent
- AND `#download-info` shows `Added to the list below.`
- WHEN the user taps `#offline-back`
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` is enabled
- AND `#download-info` shows `<w> × <h> km, <m> map tiles and <d> elevation tiles, about <t> min` where:
  | placeholder | value            |
  | w           | any number       |
  | h           | any number       |
  | m           | any whole number |
  | d           | any whole number |
  | t           | any whole number |
- WHEN every map tile is answered normally again
- AND every elevation tile is answered normally again
- AND the map tile `17/68398/46268` is answered with HTTP 500
- AND the held requests to `tile.opentopomap.org` are answered
- AND the held requests to `tiles.mapterhorn.com` are answered
- AND the user taps `#offline-back`
- AND the user taps `#settings-back`
- AND the user searches for `46.5935, 7.9091`
- AND the user taps `#search-result-1`
- AND the user taps `#overlay-option-sun-shade`
- AND the app goes to the background
- AND 10 s pass
- AND the device restarts
- AND 3 min pass
- THEN at least 20 map tile requests have been sent between 14 s and 193 s
- AND the device has stored the map tile `13/4274/2891`
- AND the device has stored the elevation tile `10/534/357`
- AND exactly 1 request for the map tile `13/4274/2891` has been sent
- AND exactly 1 request for the elevation tile `14/8549/5785` has been sent
- WHEN the app is launched
- THEN the offline region 1 has the status `Downloading 99 %`
- AND `#overlay-option-off` is selected
- AND `#selected-time` shows `12:03`
- AND the map centre is Lauterbrunnen
- AND the map zoom is 14
- AND the device has stored the map tile `13/4291/2384`
- AND the app has saved exactly 1 place titled `Eiger`
- AND the app has saved an answer to `eiger`
- WHEN 3 min pass
- THEN a progress notification shows the title `Downloading offline map` and the progress `99 %` in the channel `Offline downloads`
- WHEN the map tile `17/68398/46268` is answered normally again
- AND 6 min pass
- THEN no progress notification is shown
- AND exactly 1 request for the map tile `13/4274/2891` has been sent
- WHEN the device loses power while the app stores the elevation tile `12/2146/1444`
- AND the user searches for `46.7694, 8.6918`
- AND the user taps `#search-result-1`
- THEN the device has not stored the elevation tile `12/2146/1444`
- WHEN the app is launched showing Bristen at map zoom 14
- THEN exactly 2 requests for the elevation tile `12/2146/1444` have been sent
- AND `#details-altitude` shows `Altitude 500 m`
- AND the device has stored the elevation tile `12/2146/1444`
- WHEN the user taps `#settings-button`
- THEN `#setting-coordinates` shows `Coordinates Swiss grid LV95`
- WHEN the user taps `#settings-offline-maps`
- THEN `#region-1-name` shows `2'632'479, 1'170'652`
- AND `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |
- AND `#region-2-status` shows `2025-12-20 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |

### Requirement: REG-5 Downloading – no notification on iOS
iOS: the app MUST show no notification of its own.

#### Scenario: iOS shows no notification of the app while a region downloads
@ios
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, incomplete at 40 %
- AND the app is launched showing Rjukan at map zoom 10
- THEN no progress notification is shown
- WHEN the app goes to the background
- AND 10 s pass
- THEN no progress notification is shown

### Requirement: REG-5 Downloading – journey
Apps: on a device regions MUST download one at a time, in the order added, in the background and with the screen off, on iOS for as long as the platform allows, and leaving the page MUST NOT stop a download.
Offline, inside a complete region, the app MUST work as it does online (REG-4).

#### Scenario: Journey: Packing a region for a day without a connection on Android
@android
- GIVEN the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | Details          | expanded  |
  | First-run hint   | dismissed |
- AND every map tile is answered with files of 10 KiB
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`
- AND the text of `#sunshine-headline` is noted as `online`
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#download-info` shows `<w> × <h> km, <m> map tiles and <d> elevation tiles, about <t> min` where:
  | placeholder | value            | tolerance |
  | w           | 5.25             | ±0.5      |
  | h           | 11.3             | ±0.5      |
  | m           | 1937             | ±2 %      |
  | d           | any whole number |           |
  | t           | 7                |           |
- AND `#storage-map` shows `Map tiles: <n> MiB` where:
  | placeholder | value     |
  | n           | at most 2 |
- WHEN the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND the user taps `#offline-back`
- AND the user taps `#settings-back`
- AND the app goes to the background
- AND the screen turns off
- AND 1 min passes
- AND 1 min passes
- THEN at least 1 map tile request has been sent between 60 s and 121 s
- WHEN the screen turns on
- AND the app returns to the foreground
- AND the user pinches the map to zoom in by 3 levels
- AND the user pinches the map to zoom in by 3 levels
- AND the user searches for `46.5935, 7.9091`
- AND the user taps `#search-result-1`
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN `#region-1-name` shows `46.5935° N, 7.9091° E`
- AND `#region-1-status` shows `Waiting`
- AND `#region-2-status` shows `Downloading <p> %` where:
  | placeholder | value            |
  | p           | any whole number |
- WHEN 1 min passes
- AND 1 min passes
- AND 1 min passes
- AND 1 min passes
- AND 1 min passes
- AND 1 min passes
- AND 1 min passes
- AND 1 min passes
- AND 1 min passes
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |
- AND `#region-2-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value       |
  | size        | at least 18 |
- AND `#storage-map` shows `Map tiles: <n> MiB` where:
  | placeholder | value       |
  | n           | at least 18 |
- WHEN the device goes offline
- AND the user taps `#offline-back`
- AND the user taps `#settings-back`
- AND the user searches for `46.7000, 7.8750`
- AND the user taps `#search-result-1`
- THEN the map shows no pixel of the colour #E1E6EB
- AND `#details-altitude` shows `Altitude 500 m`
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows sun in the whole visible area
- WHEN the user taps `#overlay-option-off`
- AND the user pinches the map to zoom out by 3 levels
- THEN the map shows no pixel of the colour #E1E6EB
- WHEN the user searches for `46.6863, 7.8632`
- AND the user taps `#search-result-1`
- THEN `#sunshine-headline` shows the text noted as `online`
- WHEN the user searches for `47.4399, 11.8941`
- AND the user taps `#search-result-1`
- THEN the pixel at 100 pt left of the crosshair is #E1E6EB
- AND `#details-altitude` shows `Altitude unknown`
- AND the strip step at 12:00 is unknown
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#region-2-delete`
- THEN `#delete-dialog-text` shows `Delete the offline region 46.6863° N, 7.8632° E?`
- WHEN the user taps `Delete` in `#delete-dialog`
- AND the user taps `#offline-back`
- AND the user taps `#clear-browsed-button`
- THEN `#clear-browsed-message` shows `Browsed tiles cleared`
- WHEN the user taps `#settings-offline-maps`
- THEN `#storage-map` shows `Map tiles: 0 MiB`
- AND the device has stored the map tile `17/68415/46317`

#### Scenario: Journey: Packing a region for a day without a connection on iOS
@ios
- GIVEN the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | Details          | expanded  |
  | First-run hint   | dismissed |
- AND every map tile is answered with files of 10 KiB
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`
- AND the text of `#sunshine-headline` is noted as `online`
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#download-info` shows `<w> × <h> km, <m> map tiles and <d> elevation tiles, about <t> min` where:
  | placeholder | value            | tolerance |
  | w           | 5.25             | ±0.5      |
  | h           | 11.3             | ±0.5      |
  | m           | 1937             | ±2 %      |
  | d           | any whole number |           |
  | t           | 7                |           |
- AND `#storage-map` shows `Map tiles: <n> MiB` where:
  | placeholder | value     |
  | n           | at most 2 |
- WHEN the user taps `#download-button`
- AND the user taps `#offline-back`
- AND the user taps `#settings-back`
- AND the app goes to the background
- AND the screen turns off
- AND 1 min passes
- AND 1 min passes
- THEN at least 1 map tile request has been sent between 60 s and 121 s
- WHEN the screen turns on
- AND the app returns to the foreground
- AND the user pinches the map to zoom in by 3 levels
- AND the user pinches the map to zoom in by 3 levels
- AND the user searches for `46.5935, 7.9091`
- AND the user taps `#search-result-1`
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN `#region-1-name` shows `46.5935° N, 7.9091° E`
- AND `#region-1-status` shows `Waiting`
- AND `#region-2-status` shows `Downloading <p> %` where:
  | placeholder | value            |
  | p           | any whole number |
- WHEN 1 min passes
- AND 1 min passes
- AND 1 min passes
- AND 1 min passes
- AND 1 min passes
- AND 1 min passes
- AND 1 min passes
- AND 1 min passes
- AND 1 min passes
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |
- AND `#region-2-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value       |
  | size        | at least 18 |
- AND `#storage-map` shows `Map tiles: <n> MiB` where:
  | placeholder | value       |
  | n           | at least 18 |
- WHEN the device goes offline
- AND the user taps `#offline-back`
- AND the user taps `#settings-back`
- AND the user searches for `46.7000, 7.8750`
- AND the user taps `#search-result-1`
- THEN the map shows no pixel of the colour #E1E6EB
- AND `#details-altitude` shows `Altitude 500 m`
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows sun in the whole visible area
- WHEN the user taps `#overlay-option-off`
- AND the user pinches the map to zoom out by 3 levels
- THEN the map shows no pixel of the colour #E1E6EB
- WHEN the user searches for `46.6863, 7.8632`
- AND the user taps `#search-result-1`
- THEN `#sunshine-headline` shows the text noted as `online`
- WHEN the user searches for `47.4399, 11.8941`
- AND the user taps `#search-result-1`
- THEN the pixel at 100 pt left of the crosshair is #E1E6EB
- AND `#details-altitude` shows `Altitude unknown`
- AND the strip step at 12:00 is unknown
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#region-2-delete`
- THEN `#delete-dialog-text` shows `Delete the offline region 46.6863° N, 7.8632° E?`
- WHEN the user taps `Delete` in `#delete-dialog`
- AND the user taps `#offline-back`
- AND the user taps `#clear-browsed-button`
- THEN `#clear-browsed-message` shows `Browsed tiles cleared`
- WHEN the user taps `#settings-offline-maps`
- THEN `#storage-map` shows `Map tiles: 0 MiB`
- AND the device has stored the map tile `17/68415/46317`

### Requirement: REG-6 Region list
Each region MUST show its name, which is the map centre when `Settings` was opened, in the current `Coordinates` format, a status line, and a delete button.
The status MUST read `yyyy-MM-dd · <size> MiB` when complete, `Downloading <p> %`, `Waiting`, or `Incomplete (<p> %) · waiting for network` or `· waiting for storage`.
Regions cannot be renamed and MUST NOT be drawn on the map.

#### Scenario: A complete region shows its name in the current format, its date and size, and a delete button
@android @ios
- GIVEN the stored settings are:
  | setting     | value           |
  | Coordinates | Swiss grid LV95 |
- AND the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 3 days ago
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-name` shows `2'632'479, 1'170'652`
- AND `#region-1-status` shows `2025-12-18 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |
- AND `#region-1-delete` is shown
- WHEN the user taps `#offline-back`
- AND the user chooses `Decimal` for `Coordinates`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-name` shows `46.6863° N, 7.8632° E`

#### Scenario: A region that downloads reads Downloading with its progress
@android @ios
- GIVEN every map tile is not answered
- AND every elevation tile is not answered
- AND the device has stored the offline region of Interlaken at map zoom 17, incomplete at 40 %
- AND the app is launched showing Rjukan at map zoom 10
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `Downloading 40 %`

#### Scenario: A region behind another one reads Waiting
@android @ios
- GIVEN every map tile is not answered
- AND every elevation tile is not answered
- AND the device has stored the offline region of Interlaken at map zoom 17, incomplete at 0 %
- AND the device has stored the offline region of Lauterbrunnen at map zoom 17, incomplete at 0 %
- AND the app is launched showing Rjukan at map zoom 10
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-name` shows `46.5935° N, 7.9091° E`
- AND `#region-1-status` shows `Waiting`
- AND `#region-2-name` shows `46.6863° N, 7.8632° E`
- AND `#region-2-status` shows `Downloading 0 %`

#### Scenario: An incomplete region reads that it waits for the network while offline
@android @ios
- GIVEN the device is offline
- AND the device has stored the offline region of Interlaken at map zoom 17, incomplete at 40 %
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `Incomplete (40 %) · waiting for network`

#### Scenario: An incomplete region reads that it waits for storage while storage is low
@android @ios
- GIVEN the device's storage is low
- AND the device has stored the offline region of Interlaken at map zoom 17, incomplete at 40 %
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `Incomplete (40 %) · waiting for storage`

#### Scenario: The page offers no control to rename a region
@android @ios
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN the screen holds no control other than `#offline-back`, `#download-button` and `#region-1-delete`

#### Scenario: A region is not drawn on the map
@android @ios
- GIVEN the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the app is launched showing Interlaken at map zoom 15
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows sun in the whole visible area

### Requirement: REG-6 Region list – deleting
Deleting MUST ask `Delete the offline region <name>?` with `Cancel` and `Delete`.
A deleted region MUST disappear at once and its download MUST stop; tiles that another region uses MUST stay with it, and the rest become browsed tiles.

#### Scenario: Deleting asks first, Cancel keeps the region and Delete removes it
@android @ios
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#region-1-delete`
- THEN `#delete-dialog-text` shows `Delete the offline region 46.6863° N, 7.8632° E?`
- AND `#delete-dialog-cancel` is shown
- AND `#delete-dialog-confirm` is shown
- WHEN the user taps `Cancel` in `#delete-dialog`
- THEN no dialog is shown
- AND `#region-1-name` shows `46.6863° N, 7.8632° E`
- WHEN the user taps `#region-1-delete`
- AND the user taps `Delete` in `#delete-dialog`
- THEN `#region-1` is not shown
- AND `#no-regions` shows `No offline regions yet`

#### Scenario: A deleted region disappears at once and its download stops
@android @ios
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, incomplete at 0 %
- AND the app is launched showing Rjukan at map zoom 10
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `Downloading <p> %` where:
  | placeholder | value            |
  | p           | any whole number |
- WHEN the user taps `#region-1-delete`
- AND the user taps `Delete` in `#delete-dialog`
- THEN `#region-1` is not shown
- WHEN 1 min passes
- THEN no requests to `tile.opentopomap.org` have been sent between 2 s and 61 s
- AND no requests to `tiles.mapterhorn.com` have been sent between 2 s and 61 s

#### Scenario: Tiles of a deleted region that another region uses stay, and the rest become browsed tiles
@android @ios
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 2 days ago
- AND the device has stored the offline region of Lauterbrunnen at map zoom 17, complete, downloaded 1 day ago
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#region-2-delete`
- AND the user taps `Delete` in `#delete-dialog`
- THEN `#region-1-name` shows `46.5935° N, 7.9091° E`
- AND `#region-2` is not shown
- AND the device has stored the map tile `17/68398/46268`
- WHEN the user taps `#offline-back`
- AND the user taps `#clear-browsed-button`
- THEN the device has not stored the map tile `17/68398/46268`
- AND the device has stored the map tile `17/68415/46317`
- AND the device has stored the map tile `6/33/22`
- AND the device has stored the elevation tile `10/534/357`

#### Scenario: The other region still works offline after a region was deleted
@android @ios
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 2 days ago
- AND the device has stored the offline region of Lauterbrunnen at map zoom 17, complete, downloaded 1 day ago
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#region-2-delete`
- AND the user taps `Delete` in `#delete-dialog`
- AND the app is closed
- AND the device goes offline
- AND the app is launched showing Lauterbrunnen at map zoom 17
- THEN the map shows no pixel of the colour #E1E6EB
- AND the state badge is sun
- AND `#sunshine-headline` shows `Sunshine <from>–<to>` where:
  | placeholder | value    |
  | from        | any time |
  | to          | any time |

### Requirement: REG-6 Region list – paused on iOS
iOS: a region whose download the platform stopped MUST read `Paused · open Sunshine to continue` until the app is opened again.

#### Scenario: A region that iOS stopped reads Paused until the app is opened again
@ios
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, incomplete at 40 %
- AND the app is launched showing Rjukan at map zoom 10
- WHEN the app goes to the background
- AND the platform stops the app's region download in the background
- THEN the offline region 1 has the status `Paused · open Sunshine to continue`
- WHEN 30 s pass
- THEN the offline region 1 has the status `Paused · open Sunshine to continue`
- WHEN the app returns to the foreground
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `Downloading <p> %` where:
  | placeholder | value            |
  | p           | any whole number |

### Requirement: REG-7 Browsed tiles
Tiles that belong to no region MUST be browsed tiles.
Each kind, map and elevation, MUST be kept within `Browsed tiles limit` (CFG-1), removing the least recently used first; lowering the limit MUST remove them at once.

#### Scenario: Over the limit the least recently used browsed map tile is removed, and no tile of a region
@android @ios
- GIVEN the stored settings are:
  | setting             | value   |
  | Browsed tiles limit | 128 MiB |
- AND the map tile `13/4274/2891` is answered with files of 40960 KiB
- AND the map tile `13/4282/2912` is answered with files of 61440 KiB
- AND the map tile `13/4275/2894` is answered with files of 40960 KiB
- AND the device has stored the map tile `13/4274/2891`, received 3 days ago
- AND the device has stored the map tile `13/4282/2912`, received 2 days ago
- AND the device has stored the offline region of Rjukan at map zoom 17, complete, downloaded 30 days ago
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the app is closed
- AND the app is launched showing Lauterbrunnen at map zoom 12
- THEN the device has not stored the map tile `13/4282/2912`
- AND the device has stored the map tile `13/4274/2891`
- AND the device has stored the map tile `13/4275/2894`
- AND the device has stored the map tile `17/68665/38151`

#### Scenario: Map tiles and elevation tiles each have the limit for themselves
@android @ios
- GIVEN the stored settings are:
  | setting             | value   |
  | Browsed tiles limit | 128 MiB |
- AND the map tile `13/4282/2912` is answered with files of 20480 KiB
- AND the elevation tile `12/2145/1192` is answered with files of 122880 KiB
- AND the elevation tile `12/2137/1445` is answered with files of 10240 KiB
- AND the device has stored the map tile `13/4282/2912`, received 3 days ago
- AND the device has stored the elevation tile `12/2145/1192`, received 2 days ago
- WHEN the app is launched showing Interlaken at map zoom 12
- THEN the device has not stored the elevation tile `12/2145/1192`
- AND the device has stored the elevation tile `12/2137/1445`
- AND the device has stored the map tile `13/4282/2912`

#### Scenario: Lowering the limit removes the least recently used browsed tiles at once
@android @ios
- GIVEN the map tile `13/4282/2912` is answered with files of 92160 KiB
- AND the map tile `13/4366/2866` is answered with files of 61440 KiB
- AND the device has stored the map tile `13/4282/2912`, received 3 days ago
- AND the device has stored the map tile `13/4366/2866`, received 2 days ago
- AND the app is launched showing Interlaken at map zoom 12
- THEN the device has stored the map tile `13/4282/2912`
- WHEN the user taps `#settings-button`
- AND the user chooses `128 MiB` for `Browsed tiles limit`
- THEN the device has not stored the map tile `13/4282/2912`
- AND the device has stored the map tile `13/4366/2866`

### Requirement: REG-7 Browsed tiles – clearing
`Clear browsed tiles` in `Settings` MUST remove all browsed tiles without asking, then read `Browsed tiles cleared` (or `Browsed tiles could not be cleared`); it MUST be disabled with `Not available while a region is downloading` while a region downloads.
While a download only waits for the network or for storage, it MUST stay available, so that the user can free space.

#### Scenario: Clear browsed tiles removes the browsed tiles without asking
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN the device has stored the elevation tile `12/2137/1445`
- WHEN the user taps `#settings-button`
- THEN `#clear-browsed-button` shows `Clear browsed tiles`
- WHEN the user taps `#clear-browsed-button`
- THEN no dialog is shown
- AND `#clear-browsed-message` shows `Browsed tiles cleared`
- AND the device has not stored the elevation tile `12/2137/1445`
- AND the device has not stored the map tile `13/4274/2891`

#### Scenario: Clear browsed tiles leaves the tiles of a region
@android @ios
- GIVEN the device has stored the offline region of Lauterbrunnen at map zoom 17, complete, downloaded 1 day ago
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#clear-browsed-button`
- THEN `#clear-browsed-message` shows `Browsed tiles cleared`
- AND the device has not stored the elevation tile `12/2137/1445`
- AND the device has stored the map tile `17/68415/46317`
- AND the device has stored the elevation tile `14/8551/5789`

#### Scenario: A browsed tile that a region takes over is no longer a browsed tile
@android @ios
- GIVEN the device has stored the map tile `17/68398/46268`, received 30 days ago
- AND the device has stored the offline region of Interlaken at map zoom 17, incomplete at 0 %
- AND the app is launched showing Rjukan at map zoom 10
- WHEN 5 min pass
- AND the user taps `#settings-button`
- AND the user taps `#clear-browsed-button`
- THEN `#clear-browsed-message` shows `Browsed tiles cleared`
- AND the device has stored the map tile `17/68398/46268`
- AND no requests for the map tile `17/68398/46268` have been sent

#### Scenario: A failed clearing says that the browsed tiles could not be cleared
@android @ios
- GIVEN removing some browsed tiles fails
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#clear-browsed-button`
- THEN `#clear-browsed-message` shows `Browsed tiles could not be cleared`

#### Scenario: Clear browsed tiles is disabled while a region downloads
@android @ios
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, incomplete at 40 %
- AND the app is launched showing Rjukan at map zoom 10
- WHEN the user taps `#settings-button`
- THEN `#clear-browsed-button` is disabled
- AND `#clear-browsed-message` shows `Not available while a region is downloading`
- WHEN 5 min pass
- THEN `#clear-browsed-button` is enabled

#### Scenario: Clear browsed tiles stays available while a download waits for the network
@android @ios
- GIVEN the device is offline
- AND the device has stored the map tile `13/4282/2912`, received 1 day ago
- AND the device has stored the offline region of Interlaken at map zoom 17, incomplete at 40 %
- AND the app is launched showing Rjukan at map zoom 10
- WHEN the user taps `#settings-button`
- THEN `#clear-browsed-button` is enabled
- WHEN the user taps `#clear-browsed-button`
- THEN `#clear-browsed-message` shows `Browsed tiles cleared`
- AND the device has not stored the map tile `13/4282/2912`

#### Scenario: Clear browsed tiles stays available while a download waits for storage
@android @ios
- GIVEN the device's storage is low
- AND the device has stored the map tile `13/4282/2912`, received 1 day ago
- AND the device has stored the offline region of Interlaken at map zoom 17, incomplete at 40 %
- AND the app is launched showing Rjukan at map zoom 10
- WHEN the user taps `#settings-button`
- THEN `#clear-browsed-button` is enabled
- WHEN the user taps `#clear-browsed-button`
- THEN `#clear-browsed-message` shows `Browsed tiles cleared`
- AND the device has not stored the map tile `13/4282/2912`
