# offline-regions Specification

## Purpose

Offline regions of the Android and iOS apps, spec section 3.8 (OFF-1 to OFF-25): kept tiles, the `Offline maps` entry and the Offline page, downloading the visible area, the contents, progress and status of regions, their deletion, the freshness and storage of stored tiles, offline use and clearing browsed tiles. The website has none of this (WEB-3, STORE-6).

## Requirements

### Requirement: OFF-1 Kept tiles (apps only)
Every map and elevation tile the app fetches for the map, the altitude, the horizon or the overlay MUST be kept in persistent storage (STORE-1), used without a request while fresh (NET-7), and used without network. Kept tiles that no region uses are browsed tiles.

#### Scenario: Tiles fetched for the map, the altitude and the horizon are kept
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN the device has stored the map tile `13/4274/2891`
- AND the device has stored the elevation tile `12/2137/1445`
- AND the device has stored the elevation tile `14/8549/5783`

#### Scenario: Elevation tiles fetched for the overlay are kept
@android @ios
- GIVEN the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the device has stored the elevation tile `14/8551/5783`

#### Scenario: Kept tiles are used without a request after a new launch
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the app is closed
- AND the app is launched showing Interlaken at map zoom 12
- THEN exactly 1 request for the map tile `13/4274/2891` has been sent
- AND exactly 1 request for the elevation tile `12/2137/1445` has been sent

#### Scenario: Kept tiles are used without network
@android @ios
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the app is closed
- AND the device goes offline
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`
- AND no strip step is unknown
- AND the map shows no pixel of the colour #E1E6EB

### Requirement: OFF-1 Kept tiles (apps only) – records of unpublished elevation tiles
An elevation tile answered with HTTP 404 MUST be kept as a record that it is not published; offline, the next coarser published zoom MUST then be used there, as online (ELEV-4).

#### Scenario: A 404 record lets the horizon use the coarser zoom offline
@android @ios
- GIVEN every elevation tile of zoom 14 is answered with HTTP 404
- AND the app is launched showing Interlaken at map zoom 12
- THEN the device has stored the elevation tile `14/8549/5783` as not published
- AND no strip step is unknown
- WHEN the app is closed
- AND the device goes offline
- AND the app is launched showing Interlaken at map zoom 12
- THEN no strip step is unknown

### Requirement: OFF-1 Kept tiles (apps only) – no space to keep a tile
A tile that cannot be written for lack of space MUST be used without being kept (STORE-7).

#### Scenario: With full storage tiles are used but not kept
@android @ios
- GIVEN the device's storage is full
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`
- AND the map shows no pixel of the colour #E1E6EB
- AND the device has not stored the elevation tile `12/2137/1445`
- AND the device has not stored the map tile `13/4274/2891`

### Requirement: OFF-4 Offline maps entry (apps only)
The Settings page's first entry, above the `Display` section and without a section heading, MUST be the link entry `Offline maps` with the line `Download areas to use without a connection` (UI-27). Tapping it MUST open the Offline page. The map screen MUST have no Offline button.

#### Scenario: The Offline maps entry comes first on the Settings page
@android @ios
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-offline-maps` shows `Offline maps Download areas to use without a connection`
- AND `#settings-offline-maps` lies above `#settings-section-display`

#### Scenario: Tapping the Offline maps entry opens the Offline page
@android @ios
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#offline-page` is shown
- AND `#offline-title` shows `Offline maps`

#### Scenario: The map screen offers no way to the Offline page
@android @ios
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN `Offline maps` is not shown
- AND `Offline` is not shown

### Requirement: OFF-5 Offline page (apps only)
The Offline page (UI-26, UI-30) MUST show, in this order: the button `Download visible area`; below it one line, which holds the estimate (OFF-8), the reason the area cannot be downloaded (OFF-7) or `Added to the list below.` (OFF-12); the heading `Regions`; the region entries (OFF-17), or `No offline regions yet` when there is no region; the storage lines and the limit sentence (OFF-22).

#### Scenario: The Offline page without regions shows its items in order
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` shows `Download visible area`
- AND `#download-info` lies below `#download-button`
- AND `#regions-heading` shows `Regions`
- AND `#regions-heading` lies below `#download-info`
- AND `#no-regions` shows `No offline regions yet`
- AND `#no-regions` lies below `#regions-heading`
- AND `#storage-map` lies below `#no-regions`
- AND `#storage-elevation` lies below `#no-regions`
- AND `#storage-limit-note` lies below `#storage-map`
- AND `#storage-limit-note` lies below `#storage-elevation`

### Requirement: OFF-5 Offline page (apps only) – leaving the page
Leaving the Offline page (UI-2) MUST NOT stop or pause a download.

#### Scenario: A download goes on while the map screen is shown on Android
@android
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND the user goes back
- AND the user goes back
- AND 10 min pass
- THEN at least 100 elevation tile requests have been sent between 2 s and 601 s
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |
- AND `#no-regions` is not shown
- AND `#region-1` lies below `#regions-heading`
- AND `#storage-map` lies below `#region-1`

#### Scenario: A download goes on while the map screen is shown on iOS
@ios
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user goes back
- AND the user goes back
- AND 10 min pass
- THEN at least 100 elevation tile requests have been sent between 2 s and 601 s
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |
- AND `#no-regions` is not shown
- AND `#region-1` lies below `#regions-heading`
- AND `#storage-map` lies below `#region-1`

### Requirement: OFF-6 The area to download (apps only)
The area of a download MUST be the page's area (UI-4) as the latitude/longitude rectangle of DOM-13. It MUST be taken again each time the Offline page is opened and MUST NOT change while the page is shown.

#### Scenario: The area is taken again when the Offline page is opened again
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 10.9
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#download-info` shows `Zoom in to map zoom 11 or more to download an area`
- WHEN the user goes back
- AND the user goes back
- AND the user double-taps the map at the crosshair
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` is enabled
- AND `#download-info` shows `<w> × <h> km, <m> map tiles and <d> elevation tiles, about <t> min` where:
  | placeholder | value            | tolerance |
  | w           | any number       |           |
  | h           | any number       |           |
  | m           | any whole number |           |
  | d           | any whole number |           |
  | t           | any whole number |           |

#### Scenario: A rotation does not change the area of the open Offline page
@android @ios
- GIVEN the window is 402 × 874 pt
- AND the app is launched showing Lauterbrunnen at map zoom 11
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the device is rotated to landscape
- THEN `#download-info` shows `<w> × <h> km, <m> map tiles and <d> elevation tiles, about <t> min` where:
  | placeholder | value | tolerance |
  | w           | 10.5  | ±1 %      |
  | h           | 22.9  | ±1 %      |
  | m           | 7647  | ±2 %      |
  | d           | 437   | ±2 %      |
  | t           | 25.5  | ±2 %      |

### Requirement: OFF-7 Areas that cannot be downloaded (apps only)
With z the map zoom of the page's area (UI-4), the page MUST decide, in this order: z below 11: `Download visible area` MUST be disabled and the line below it MUST read `Zoom in to map zoom 11 or more to download an area`. Else, when the area crosses the 180° meridian: the button MUST be disabled and the line MUST read `Areas across the 180° meridian cannot be downloaded`. Otherwise the button MUST be enabled and the line MUST show the estimate (OFF-8).

#### Scenario: Below map zoom 11 the area cannot be downloaded
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 10.9
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` is disabled
- AND `#download-info` shows `Zoom in to map zoom 11 or more to download an area`

#### Scenario: At map zoom 11 the area can be downloaded
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 11
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` is enabled
- AND `#download-info` shows `<w> × <h> km, <m> map tiles and <d> elevation tiles, about <t> min` where:
  | placeholder | value            | tolerance |
  | w           | any number       |           |
  | h           | any number       |           |
  | m           | any whole number |           |
  | d           | any whole number |           |
  | t           | any whole number |           |

#### Scenario: An area across the 180° meridian cannot be downloaded
@android @ios
- GIVEN the app is launched showing 46.6863° N, 179.99° E at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` is disabled
- AND `#download-info` shows `Areas across the 180° meridian cannot be downloaded`

#### Scenario: The zoom is decided before the 180° meridian
@android @ios
- GIVEN the app is launched showing 46.6863° N, 179.99° E at map zoom 10
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` is disabled
- AND `#download-info` shows `Zoom in to map zoom 11 or more to download an area`

#### Scenario: An area that ends west of the 180° meridian can be downloaded
@android @ios
- GIVEN the app is launched showing 46.6863° N, 179.9° E at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` is enabled
- AND `#download-info` shows `<w> × <h> km, <m> map tiles and <d> elevation tiles, about <t> min` where:
  | placeholder | value            | tolerance |
  | w           | any number       |           |
  | h           | any number       |           |
  | m           | any whole number |           |
  | d           | any whole number |           |
  | t           | any whole number |           |

### Requirement: OFF-8 Download estimate (apps only)
For an area that can be downloaded, the line below the button MUST read `<w> × <h> km, <m> map tiles and <d> elevation tiles, about <t> min`, where `<w>` is the area's width at its middle latitude and `<h>` its height, on the sphere of DOM-3, each in km with one decimal, within ±1 %.

#### Scenario: The estimate of a 400 × 850 pt view at map zoom 11 over Lauterbrunnen
@android
- GIVEN the window is 400 × 850 pt
- AND the app is launched showing Lauterbrunnen at map zoom 11
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` is enabled
- AND `#download-info` shows `<w> × <h> km, <m> map tiles and <d> elevation tiles, about <t> min` where:
  | placeholder | value | tolerance |
  | w           | 10.5  | ±1 %      |
  | h           | 22.3  | ±1 %      |
  | m           | 7406  | ±2 %      |
  | d           | 413   | ±2 %      |
  | t           | 25.5  | ±2 %      |

#### Scenario: The estimate of a 402 × 874 pt view at map zoom 11 over Lauterbrunnen
@android @ios
- GIVEN the window is 402 × 874 pt
- AND the app is launched showing Lauterbrunnen at map zoom 11
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` is enabled
- AND `#download-info` shows `<w> × <h> km, <m> map tiles and <d> elevation tiles, about <t> min` where:
  | placeholder | value | tolerance |
  | w           | 10.5  | ±1 %      |
  | h           | 22.9  | ±1 %      |
  | m           | 7647  | ±2 %      |
  | d           | 437   | ±2 %      |
  | t           | 25.5  | ±2 %      |

### Requirement: OFF-8 Download estimate (apps only) – numbers of tiles and time
In the estimate, `<m>` and `<d>` MUST be the numbers of map tiles (OFF-9) and elevation tiles (OFF-10) of the region, stored or not, each within the ±2 % of OFF-9, and `<t>` MUST be the larger of the shown `<m>` and `<d>` divided by 5 requests per second (NET-5), in minutes, rounded up.

#### Scenario: The estimate counts the tiles of the region that are already stored
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#download-info` shows `<w> × <h> km, <m> map tiles and <d> elevation tiles, about <t> min` where:
  | placeholder | value      | tolerance |
  | w           | any number |           |
  | h           | any number |           |
  | m           | 19         | ±2 %      |
  | d           | 211        | ±2 %      |
  | t           | 1          |           |

### Requirement: OFF-9 Region contents: map tiles (apps only)
A region MUST contain every OpenTopoMap tile at tile zooms 6 to 17 that intersects the area's rectangle: at tile zoom n, the columns and rows (DOM-6) from the tile of the north-west corner to the tile of the south-east corner, inclusive, with latitudes clamped to the limit of DOM-2 and columns and rows to 0 … 2^n − 1. The tiles actually downloaded MAY differ in number from this set by ±2 %, for tiles touching the area's edges.

#### Scenario: A region holds the map tiles of tile zooms 6 to 17 over its area and no others on Android
@android
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND 10 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |
- AND the device has stored the map tile `6/33/22`
- AND the device has stored the map tile `11/1068/722`
- AND the device has stored the map tile `16/34199/23133`
- AND the device has stored the map tile `16/34199/23134`
- AND no map tile requests of zoom 0 to 5 have been sent
- AND no map tile requests of zoom 18 have been sent
- AND no requests for the map tile `14/8550/5783` have been sent
- AND no requests for the map tile `12/2138/1445` have been sent

#### Scenario: A region holds the map tiles of tile zooms 6 to 17 over its area and no others on iOS
@ios
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND 10 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |
- AND the device has stored the map tile `6/33/22`
- AND the device has stored the map tile `11/1068/722`
- AND the device has stored the map tile `16/34199/23133`
- AND the device has stored the map tile `16/34199/23134`
- AND no map tile requests of zoom 0 to 5 have been sent
- AND no map tile requests of zoom 18 have been sent
- AND no requests for the map tile `14/8550/5783` have been sent
- AND no requests for the map tile `12/2138/1445` have been sent

### Requirement: OFF-10 Region contents: elevation tiles (apps only)
A region MUST contain every Mapterhorn tile that intersects the area's rectangle extended north and south by the margin of its zoom, and east and west by the smallest extension that keeps at least that margin, measured along the parallel, at every latitude of the extended rectangle (on the sphere of DOM-3; clamped to the limit of DOM-2 and to ±180°). The margin is 1.5 km at zooms 14 and 13, 6 km at 12, 25 km at 11 and 150 km at 10. Tiles are counted as in OFF-9, with the same ±2 % allowance.

#### Scenario: A region holds the elevation tiles within the margin of each zoom on Android
@android
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND 10 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |
- AND the device has stored the elevation tile `14/8550/5783`
- AND the device has stored the elevation tile `13/4275/2891`
- AND the device has stored the elevation tile `12/2136/1445`
- AND the device has stored the elevation tile `11/1070/722`
- AND the device has stored the elevation tile `10/540/361`

#### Scenario: A region holds the elevation tiles within the margin of each zoom on iOS
@ios
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND 10 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |
- AND the device has stored the elevation tile `14/8550/5783`
- AND the device has stored the elevation tile `13/4275/2891`
- AND the device has stored the elevation tile `12/2136/1445`
- AND the device has stored the elevation tile `11/1070/722`
- AND the device has stored the elevation tile `10/540/361`

#### Scenario: A region holds no elevation tiles beyond the margins and zooms on Android
@android
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND 10 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |
- AND no requests for the elevation tile `14/8552/5783` have been sent
- AND no requests for the elevation tile `13/4276/2891` have been sent
- AND no requests for the elevation tile `12/2139/1445` have been sent
- AND no requests for the elevation tile `11/1072/722` have been sent
- AND no requests for the elevation tile `10/542/361` have been sent
- AND no elevation tile requests of zoom 0 to 9 have been sent
- AND no elevation tile requests of zoom 15 to 17 have been sent

#### Scenario: A region holds no elevation tiles beyond the margins and zooms on iOS
@ios
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND 10 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |
- AND no requests for the elevation tile `14/8552/5783` have been sent
- AND no requests for the elevation tile `13/4276/2891` have been sent
- AND no requests for the elevation tile `12/2139/1445` have been sent
- AND no requests for the elevation tile `11/1072/722` have been sent
- AND no requests for the elevation tile `10/542/361` have been sent
- AND no elevation tile requests of zoom 0 to 9 have been sent
- AND no elevation tile requests of zoom 15 to 17 have been sent

### Requirement: OFF-11 Complete region (apps only)
A region is complete when every one of its tiles, map and elevation, is stored or known not to be published (HTTP 404, NET-9). A region MUST NOT be shown or used as complete while any of its tiles could not be obtained for another reason.

#### Scenario: Tiles that are not published count as obtained on Android
@android
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND every elevation tile of zoom 14 is answered with HTTP 404
- AND the map tile `6/33/22` is answered with HTTP 404
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND 10 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |
- AND the device has stored the elevation tile `14/8549/5783` as not published
- AND exactly 1 request for the map tile `6/33/22` has been sent

#### Scenario: Tiles that are not published count as obtained on iOS
@ios
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND every elevation tile of zoom 14 is answered with HTTP 404
- AND the map tile `6/33/22` is answered with HTTP 404
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND 10 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |
- AND the device has stored the elevation tile `14/8549/5783` as not published
- AND exactly 1 request for the map tile `6/33/22` has been sent

#### Scenario: A tile that keeps failing keeps the region incomplete on Android
@android
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the elevation tile `10/539/361` is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND 10 min pass
- THEN `#region-1-status` shows `Downloading <p> %` where:
  | placeholder | value            | tolerance |
  | p           | any whole number |           |
- WHEN the user goes back
- THEN `#clear-browsed-button` is disabled
- AND `#clear-browsed-message` shows `Not available while a region is downloading`

#### Scenario: A tile that keeps failing keeps the region incomplete on iOS
@ios
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the elevation tile `10/539/361` is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND 10 min pass
- THEN `#region-1-status` shows `Downloading <p> %` where:
  | placeholder | value            | tolerance |
  | p           | any whole number |           |
- WHEN the user goes back
- THEN `#clear-browsed-button` is disabled
- AND `#clear-browsed-message` shows `Not available while a region is downloading`

### Requirement: OFF-12 Starting a download (apps only)
Tapping the enabled `Download visible area` MUST add a region for the area to the top of the region list and start its download. The button MUST then be disabled, with the line `Added to the list below.`, until the Offline page is opened again; after that the same area can be added again as a new region.

#### Scenario: Download visible area adds a region and is disabled until the page is opened again on Android
@android
- GIVEN the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#no-regions` shows `No offline regions yet`
- WHEN the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- THEN `#region-1-name` shows `46.6863° N, 7.8632° E` with each number ±0.0001
- AND `#region-1-status` shows `Downloading <p> %` where:
  | placeholder | value            | tolerance |
  | p           | any whole number |           |
- AND `#no-regions` is not shown
- AND `#download-button` is disabled
- AND `#download-info` shows `Added to the list below.`
- WHEN the user goes back
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` is enabled
- WHEN the user taps `#download-button`
- THEN `#region-1-name` shows `46.6863° N, 7.8632° E` with each number ±0.0001
- AND `#region-2-name` shows `46.6863° N, 7.8632° E` with each number ±0.0001

#### Scenario: Download visible area adds a region and is disabled until the page is opened again on iOS
@ios
- GIVEN the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#no-regions` shows `No offline regions yet`
- WHEN the user taps `#download-button`
- THEN `#region-1-name` shows `46.6863° N, 7.8632° E` with each number ±0.0001
- AND `#region-1-status` shows `Downloading <p> %` where:
  | placeholder | value            | tolerance |
  | p           | any whole number |           |
- AND `#no-regions` is not shown
- AND `#download-button` is disabled
- AND `#download-info` shows `Added to the list below.`
- WHEN the user goes back
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` is enabled
- WHEN the user taps `#download-button`
- THEN `#region-1-name` shows `46.6863° N, 7.8632° E` with each number ±0.0001
- AND `#region-2-name` shows `46.6863° N, 7.8632° E` with each number ±0.0001

### Requirement: OFF-12 Starting a download (apps only) – one region at a time
Only one region MUST download at a time; a region added while another one downloads MUST wait, and regions download in the order they were added.

#### Scenario: A region added during a download waits for the older one on Android
@android
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the horizon at 46.6863° N, 7.8635° E is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND the user goes back
- AND the user goes back
- AND the user taps the map at the map position 46.6863° N, 7.8635° E
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN `#region-1-name` shows `46.6863° N, 7.8635° E`
- AND `#region-1-status` shows `Waiting`
- AND `#region-2-status` shows `Downloading <p> %` where:
  | placeholder | value            | tolerance |
  | p           | any whole number |           |
- WHEN 10 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |
- AND `#region-2-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |

#### Scenario: A region added during a download waits for the older one on iOS
@ios
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the horizon at 46.6863° N, 7.8635° E is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user goes back
- AND the user goes back
- AND the user taps the map at the map position 46.6863° N, 7.8635° E
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN `#region-1-name` shows `46.6863° N, 7.8635° E`
- AND `#region-1-status` shows `Waiting`
- AND `#region-2-status` shows `Downloading <p> %` where:
  | placeholder | value            | tolerance |
  | p           | any whole number |           |
- WHEN 10 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |
- AND `#region-2-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |

### Requirement: OFF-12 Starting a download (apps only) – stored tiles
A tile already stored MUST become part of the region without a request, whatever its age; it is revalidated when it is used online (OFF-21).

#### Scenario: Stored tiles join the region without a request, whatever their age on Android
@android
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the device has stored the map tile `6/33/22`, received 30 days ago
- AND the device has stored the elevation tile `10/539/361`, received 30 days ago
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND 10 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |
- AND no requests for the map tile `6/33/22` have been sent
- AND no requests for the elevation tile `10/539/361` have been sent
- AND exactly 1 request for the map tile `17/68398/46268` has been sent
- AND exactly 1 request for the elevation tile `12/2137/1445` has been sent

#### Scenario: Stored tiles join the region without a request, whatever their age on iOS
@ios
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the device has stored the map tile `6/33/22`, received 30 days ago
- AND the device has stored the elevation tile `10/539/361`, received 30 days ago
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND 10 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |
- AND no requests for the map tile `6/33/22` have been sent
- AND no requests for the elevation tile `10/539/361` have been sent
- AND exactly 1 request for the map tile `17/68398/46268` has been sent
- AND exactly 1 request for the elevation tile `12/2137/1445` has been sent

### Requirement: OFF-12 Starting a download (apps only) – no limits
Apart from OFF-7, the size of an area MUST NOT be limited, and a download MUST start without checking the free storage; low storage pauses it (OFF-16).

#### Scenario: A large area is added on low storage and downloads once storage is sufficient on Android
@android
- GIVEN the horizon at Lauterbrunnen is complete at 0° in every direction
- AND the device's storage is low
- AND the app is launched showing Lauterbrunnen at map zoom 11
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- THEN `#region-1-name` shows `46.5935° N, 7.9091° E` with each number ±0.0001
- AND `#region-1-status` shows `Incomplete (<p> %) · waiting for storage` where:
  | placeholder | value            | tolerance |
  | p           | any whole number |           |
- WHEN the device's storage is sufficient
- AND the app goes to the background
- AND the app returns to the foreground
- AND 1 min passes
- THEN `#region-1-status` shows `Downloading <p> %` where:
  | placeholder | value            | tolerance |
  | p           | any whole number |           |

#### Scenario: A large area is added on low storage and downloads once storage is sufficient on iOS
@ios
- GIVEN the horizon at Lauterbrunnen is complete at 0° in every direction
- AND the device's storage is low
- AND the app is launched showing Lauterbrunnen at map zoom 11
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN `#region-1-name` shows `46.5935° N, 7.9091° E` with each number ±0.0001
- AND `#region-1-status` shows `Incomplete (<p> %) · waiting for storage` where:
  | placeholder | value            | tolerance |
  | p           | any whole number |           |
- WHEN the device's storage is sufficient
- AND the app goes to the background
- AND the app returns to the foreground
- AND 1 min passes
- THEN `#region-1-status` shows `Downloading <p> %` where:
  | placeholder | value            | tolerance |
  | p           | any whole number |           |

### Requirement: OFF-14 Background download (apps only)
A region download MUST use any network connection, mobile data included, without asking.

#### Scenario: A region downloads over mobile data without asking on Android
@android
- GIVEN the device is online through mobile data
- AND the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- THEN no dialog is shown
- WHEN 10 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |

#### Scenario: A region downloads over mobile data without asking on iOS
@ios
- GIVEN the device is online through mobile data
- AND the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN no dialog is shown
- WHEN 10 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |

### Requirement: OFF-14 Background download (apps only) – background and screen off on Android
Android: A region download MUST continue while the app is in the background or the screen is off.

#### Scenario: A region download continues in the background on Android
@android
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND the app goes to the background
- AND 10 min pass
- THEN at least 100 elevation tile requests have been sent between 2 s and 601 s
- WHEN the app returns to the foreground
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |

#### Scenario: A region download continues with the screen off on Android
@android
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND the screen turns off
- AND 10 min pass
- THEN at least 100 elevation tile requests have been sent between 2 s and 601 s
- WHEN the screen turns on
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |

### Requirement: OFF-14 Background download (apps only) – background and screen off on iOS
iOS: A region download MUST continue while the app is in the background or the screen is off, as far as the platform allows (IOS-5).

#### Scenario: A region download goes on after a time in the background on iOS
@ios
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the app goes to the background
- AND 10 min pass
- AND the app returns to the foreground
- AND 10 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |

#### Scenario: A region download goes on after a time with the screen off on iOS
@ios
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the screen turns off
- AND 10 min pass
- AND the screen turns on
- AND 10 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |

### Requirement: OFF-14 Background download (apps only) – progress notification on Android
Android: While any region downloads, and only then, an ongoing, silent progress notification of the platform MUST show the title `Downloading offline map` and the progress `<p> %` of the region being downloaded (OFF-15). Where the platform requires a permission for this notification, the app MUST ask for it when the user starts a download while it is not granted; after a refusal the download MUST still run, without a notification.

#### Scenario: The progress notification is shown while a region downloads and only then
@android
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND every map tile is not answered
- AND the device has stored the elevation tile `10/529/361`, received 1 day ago
- AND the device has stored the elevation tile `10/534/361`, received 1 day ago
- AND the device has stored the elevation tile `10/539/361`, received 1 day ago
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN no progress notification is shown
- WHEN every elevation tile is not answered
- AND the user taps `#download-button`
- THEN the notification permission dialog is shown
- WHEN the user allows notifications in the permission dialog
- AND 5 s pass
- THEN a progress notification shows the title `Downloading offline map` and the progress `1 %`
- WHEN every map tile is answered normally again
- AND every elevation tile is answered normally again
- AND 10 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |
- AND no progress notification is shown

#### Scenario: After a refusal of notifications the download runs without a notification
@android
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN the notification permission dialog is shown
- WHEN the user refuses notifications in the permission dialog
- THEN no progress notification is shown
- AND `#region-1-status` shows `Downloading <p> %` where:
  | placeholder | value            | tolerance |
  | p           | any whole number |           |
- WHEN 10 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |
- WHEN the user goes back
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN the notification permission dialog is shown

#### Scenario: No progress notification while the only region waits for the network
@android
- GIVEN the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the device goes offline
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- THEN `#region-1-status` shows `Incomplete (<p> %) · waiting for network` where:
  | placeholder | value            | tolerance |
  | p           | any whole number |           |
- AND no progress notification is shown

#### Scenario: The progress notification is ongoing and silent
@android
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the device has stored the elevation tile `10/529/361`, received 1 day ago
- AND the device has stored the elevation tile `10/539/361`, received 1 day ago
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND every map tile is not answered
- AND every elevation tile is not answered
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND 5 s pass
- THEN a progress notification shows the title `Downloading offline map` and the progress `3 %`
- AND the progress notification is ongoing and silent

### Requirement: OFF-14 Background download (apps only) – no notification on iOS
iOS: The app MUST show no notification during a download and MUST ask for no permission for it (IOS-5).

#### Scenario: No notification permission is asked for a download on iOS
@ios
- GIVEN the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN the notification permission dialog is not shown
- AND `#region-1-status` shows `Downloading <p> %` where:
  | placeholder | value            | tolerance |
  | p           | any whole number |           |

#### Scenario: The iOS app shows no notification while a region downloads
@ios
- GIVEN the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND every map tile is not answered
- AND the user taps `#download-button`
- AND 5 s pass
- THEN the notification permission dialog is not shown
- AND no progress notification is shown
- AND `#region-1-status` shows `Downloading <p> %` where:
  | placeholder | value            |
  | p           | any whole number |

### Requirement: OFF-15 Progress (apps only)
A region's progress MUST be the number of its tiles that are stored or known missing, divided by the number of its tiles, map and elevation together, in percent, rounded down; 0 % before the number of tiles is known. It MUST show 100 % only when the region is complete. The region list and the notification MUST show the same progress.

#### Scenario: Stored tiles count towards the progress, rounded down on Android
@android
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND every map tile is not answered
- AND the device has stored the elevation tile `10/529/361`, received 1 day ago
- AND the device has stored the elevation tile `10/534/361`, received 1 day ago
- AND the device has stored the elevation tile `10/539/361`, received 1 day ago
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND every elevation tile is not answered
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND 5 s pass
- THEN `#region-1-status` shows `Downloading 1 %`
- AND a progress notification shows the title `Downloading offline map` and the progress `1 %`

#### Scenario: Stored tiles count towards the progress, rounded down on iOS
@ios
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND every map tile is not answered
- AND the device has stored the elevation tile `10/529/361`, received 1 day ago
- AND the device has stored the elevation tile `10/534/361`, received 1 day ago
- AND the device has stored the elevation tile `10/539/361`, received 1 day ago
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND every elevation tile is not answered
- AND the user taps `#download-button`
- AND 5 s pass
- THEN `#region-1-status` shows `Downloading 1 %`

### Requirement: OFF-16 Interrupted download (apps only)
Tiles already stored MUST NOT be fetched again. A tile that fails for any reason other than HTTP 404 MUST be tried again later (NET-10); meanwhile it stays unobtained and the region incomplete.

#### Scenario: Tiles stored before an interruption are not fetched again on Android
@android
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND 30 s pass
- AND the device goes offline
- AND the device goes online
- AND 10 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |
- AND at most 220 elevation tile requests have been sent
- AND exactly 1 request for the elevation tile `12/2137/1445` has been sent
- AND exactly 1 request for the map tile `17/68398/46268` has been sent

#### Scenario: Tiles stored before an interruption are not fetched again on iOS
@ios
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND 30 s pass
- AND the device goes offline
- AND the device goes online
- AND the app goes to the background
- AND the app returns to the foreground
- AND 10 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |
- AND at most 220 elevation tile requests have been sent
- AND exactly 1 request for the elevation tile `12/2137/1445` has been sent
- AND exactly 1 request for the map tile `17/68398/46268` has been sent

#### Scenario: A failed tile is tried again later and keeps the region incomplete on Android
@android
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the map tile `6/33/22` is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND 2 min pass
- THEN `#region-1-status` shows `Downloading <p> %` where:
  | placeholder | value            | tolerance |
  | p           | any whole number |           |
- AND at least 3 requests for the map tile `6/33/22` have been sent
- AND the requests for the map tile `6/33/22` were sent at least 5 s apart, the gaps never shrinking
- WHEN the map tile `6/33/22` is answered normally again
- AND 10 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |

#### Scenario: A failed tile is tried again later and keeps the region incomplete on iOS
@ios
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the map tile `6/33/22` is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND 2 min pass
- THEN `#region-1-status` shows `Downloading <p> %` where:
  | placeholder | value            | tolerance |
  | p           | any whole number |           |
- AND at least 3 requests for the map tile `6/33/22` have been sent
- AND the requests for the map tile `6/33/22` were sent at least 5 s apart, the gaps never shrinking
- WHEN the map tile `6/33/22` is answered normally again
- AND 10 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |

### Requirement: OFF-16 Interrupted download (apps only) – resuming on Android
Android: A download interrupted by the device going offline (DOM-29), by low device storage (STORE-4), by the end of the app's process or by a device restart MUST resume by itself, without user action, once the device is online and the storage is no longer low.

#### Scenario: A download resumes by itself when the network returns on Android
@android
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND 30 s pass
- AND the device goes offline
- THEN `#region-1-status` shows `Incomplete (<p> %) · waiting for network` where:
  | placeholder | value            | tolerance |
  | p           | any whole number |           |
- WHEN the device goes online
- AND 10 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |

#### Scenario: A download resumes by itself when storage is no longer low on Android
@android
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND the device's storage is low
- THEN `#region-1-status` shows `Incomplete (<p> %) · waiting for storage` where:
  | placeholder | value            | tolerance |
  | p           | any whole number |           |
- WHEN the device's storage is sufficient
- AND 10 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |

#### Scenario: A download resumes by itself after the app's process ended on Android
@android
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND the app's process ends
- AND 10 min pass
- THEN at least 100 elevation tile requests have been sent between 2 s and 601 s
- WHEN the app is launched
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |

#### Scenario: A download resumes by itself after a device restart on Android
@android
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND the device restarts
- AND 10 min pass
- THEN at least 100 elevation tile requests have been sent between 2 s and 601 s
- WHEN the app is launched
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |

### Requirement: OFF-16 Interrupted download (apps only) – resuming on iOS
iOS: A download interrupted by the device going offline (DOM-29), by low device storage (IOS-6), by the end of the app's process or by a device restart MUST resume by itself, without user action, once the device is online and the storage is no longer low, at the latest when the app is next in the foreground (IOS-5).

#### Scenario: A download resumes after the network returns on iOS
@ios
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND 30 s pass
- AND the device goes offline
- THEN `#region-1-status` shows `Incomplete (<p> %) · waiting for network` where:
  | placeholder | value            | tolerance |
  | p           | any whole number |           |
- WHEN the device goes online
- AND the app goes to the background
- AND the app returns to the foreground
- AND 10 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |

#### Scenario: A download resumes after storage is no longer low on iOS
@ios
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the device's storage is low
- THEN `#region-1-status` shows `Incomplete (<p> %) · waiting for storage` where:
  | placeholder | value            | tolerance |
  | p           | any whole number |           |
- WHEN the device's storage is sufficient
- AND the app goes to the background
- AND the app returns to the foreground
- AND 10 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |

#### Scenario: A download resumes after the app's process ended on iOS
@ios
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the app's process ends
- AND the app is launched
- AND 10 min pass
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |

#### Scenario: A download resumes after a device restart on iOS
@ios
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the device restarts
- AND the app is launched
- AND 10 min pass
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |

### Requirement: OFF-17 Region list (apps only)
The Offline page MUST list the regions newest first, by when they were added. Each entry (UI-30) MUST show the region's name, its status line (OFF-18) and a delete button with the accessible name `Delete region` (OFF-19). Regions cannot be renamed and are not outlined on the map.

#### Scenario: A region entry shows its name, status and delete button on Android
@android
- GIVEN the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- THEN `#region-1-name` shows `46.6863° N, 7.8632° E` with each number ±0.0001
- AND `#region-1-status` shows `Downloading <p> %` where:
  | placeholder | value            | tolerance |
  | p           | any whole number |           |
- AND the accessible name of `#region-1-delete` is `Delete region`
- WHEN the user taps `#region-1-name`
- THEN no dialog is shown
- AND the on-screen keyboard is not shown
- AND `#region-1-name` shows `46.6863° N, 7.8632° E` with each number ±0.0001

#### Scenario: A region entry shows its name, status and delete button on iOS
@ios
- GIVEN the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN `#region-1-name` shows `46.6863° N, 7.8632° E` with each number ±0.0001
- AND `#region-1-status` shows `Downloading <p> %` where:
  | placeholder | value            | tolerance |
  | p           | any whole number |           |
- AND the accessible name of `#region-1-delete` is `Delete region`
- WHEN the user taps `#region-1-name`
- THEN no dialog is shown
- AND the on-screen keyboard is not shown
- AND `#region-1-name` shows `46.6863° N, 7.8632° E` with each number ±0.0001

#### Scenario: A region is not outlined on the map on Android
@android
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND the user goes back
- AND the user goes back
- AND the user pinches the map to zoom out by 2 levels
- THEN the overlay shows sun in the whole visible area

#### Scenario: A region is not outlined on the map on iOS
@ios
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user goes back
- AND the user goes back
- AND the user pinches the map to zoom out by 2 levels
- THEN the overlay shows sun in the whole visible area

### Requirement: OFF-17 Region list (apps only) – region names
A region's name MUST be the coordinates of the map centre when the Settings page was opened (UI-4), not the middle of the area's rectangle, in the format chosen with `Coordinates` (MAP-10), following a change of that setting.

#### Scenario: The name is the map centre, not the middle of the area's rectangle on Android
@android
- GIVEN the window is 400 × 2000 pt
- AND the horizon at Lauterbrunnen is complete at 0° in every direction
- AND the app is launched showing Lauterbrunnen at map zoom 11
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- THEN `#region-1-name` shows `46.5935° N, 7.9091° E` with each number ±0.0001

#### Scenario: The name is the map centre of a tall view on iOS
@ios
- GIVEN the window is 820 × 1180 pt
- AND the horizon at Lauterbrunnen is complete at 0° in every direction
- AND the app is launched showing Lauterbrunnen at map zoom 11
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN `#region-1-name` shows `46.5935° N, 7.9091° E` with each number ±0.0001

#### Scenario: The name follows the Coordinates setting on Android
@android
- GIVEN the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND the user goes back
- AND the user chooses `Degrees, minutes, seconds` for `Coordinates`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-name` shows `46°41′10.7″ N, 7°51′47.5″ E` with each number ±0.4
- WHEN the user goes back
- AND the user chooses `Swiss grid LV95` for `Coordinates`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-name` shows `2'632'479, 1'170'652` with each number ±11

#### Scenario: The name follows the Coordinates setting on iOS
@ios
- GIVEN the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user goes back
- AND the user chooses `Degrees, minutes, seconds` for `Coordinates`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-name` shows `46°41′10.7″ N, 7°51′47.5″ E` with each number ±0.4
- WHEN the user goes back
- AND the user chooses `Swiss grid LV95` for `Coordinates`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-name` shows `2'632'479, 1'170'652` with each number ±11

### Requirement: OFF-18 Region status lines (apps only)
The status line of a region MUST read, and MUST update while the page is shown, `<date> · <size> MiB` when the region is complete: `<date>` is the day the download completed, in the device's time zone, as `yyyy-MM-dd`; `<size>` is the size of all its tiles, map and elevation (STORE-3), counting tiles it shares with other regions or with browsing in full.

#### Scenario: A complete region shows the day in the device's zone and its full size on Android
@android
- GIVEN the current time is 2025-12-22 00:30
- AND the horizon at Interlaken is complete at 0° in every direction
- AND every map tile is answered with files of 1024 KiB
- AND every elevation tile is answered with files of 1024 KiB
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND the user goes back
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND 10 min pass
- THEN `#region-1-status` shows `2025-12-22 · <size> MiB` where:
  | placeholder | value | tolerance |
  | size        | 230   | ±2 %      |
- AND `#region-2-status` shows `2025-12-22 · <size> MiB` where:
  | placeholder | value | tolerance |
  | size        | 230   | ±2 %      |

#### Scenario: A complete region shows the day in the device's zone and its full size on iOS
@ios
- GIVEN the current time is 2025-12-22 00:30
- AND the horizon at Interlaken is complete at 0° in every direction
- AND every map tile is answered with files of 1024 KiB
- AND every elevation tile is answered with files of 1024 KiB
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user goes back
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND 10 min pass
- THEN `#region-1-status` shows `2025-12-22 · <size> MiB` where:
  | placeholder | value | tolerance |
  | size        | 230   | ±2 %      |
- AND `#region-2-status` shows `2025-12-22 · <size> MiB` where:
  | placeholder | value | tolerance |
  | size        | 230   | ±2 %      |

### Requirement: OFF-18 Region status lines (apps only) – downloading and waiting
The status line MUST read `Downloading <p> %` for the region being downloaded while the download runs, also while only a failed tile waits for its retry (NET-10), and `Waiting` for a region waiting for another region to finish first, and for the next region while its download is about to start. It MUST update while the page is shown.

#### Scenario: A region waits while another downloads on Android
@android
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND the user goes back
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN `#region-1-status` shows `Waiting`
- AND `#region-2-status` shows `Downloading <p> %` where:
  | placeholder | value            | tolerance |
  | p           | any whole number |           |
- WHEN 10 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |
- AND `#region-2-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |

#### Scenario: A region waits while another downloads on iOS
@ios
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user goes back
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN `#region-1-status` shows `Waiting`
- AND `#region-2-status` shows `Downloading <p> %` where:
  | placeholder | value            | tolerance |
  | p           | any whole number |           |
- WHEN 10 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |
- AND `#region-2-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |

### Requirement: OFF-18 Region status lines (apps only) – waiting for network or storage
The status line MUST read `Incomplete (<p> %) · waiting for network` for the next region to download (the oldest one not complete) while the device is offline (DOM-29), also before its download has started, and `Incomplete (<p> %) · waiting for storage` for the next region to download while its download is paused, or cannot start, because the device's storage is low, also before its download has started.

#### Scenario: Only the next region shows that it waits for the network on Android
@android
- GIVEN the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the device goes offline
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- THEN `#region-1-status` shows `Incomplete (<p> %) · waiting for network` where:
  | placeholder | value            | tolerance |
  | p           | any whole number |           |
- WHEN the user goes back
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN `#region-1-status` shows `Waiting`
- AND `#region-2-status` shows `Incomplete (<p> %) · waiting for network` where:
  | placeholder | value            | tolerance |
  | p           | any whole number |           |
- WHEN the device goes online
- AND 10 min pass
- THEN `#region-2-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |

#### Scenario: Only the next region shows that it waits for the network on iOS
@ios
- GIVEN the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the device goes offline
- AND the user taps `#download-button`
- THEN `#region-1-status` shows `Incomplete (<p> %) · waiting for network` where:
  | placeholder | value            | tolerance |
  | p           | any whole number |           |
- WHEN the user goes back
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN `#region-1-status` shows `Waiting`
- AND `#region-2-status` shows `Incomplete (<p> %) · waiting for network` where:
  | placeholder | value            | tolerance |
  | p           | any whole number |           |
- WHEN the device goes online
- AND the app goes to the background
- AND the app returns to the foreground
- AND 10 min pass
- THEN `#region-2-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |

#### Scenario: A region that cannot start for low storage shows that it waits for storage on Android
@android
- GIVEN the device's storage is low
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- THEN `#region-1-status` shows `Incomplete (<p> %) · waiting for storage` where:
  | placeholder | value            | tolerance |
  | p           | any whole number |           |

#### Scenario: A region that cannot start for low storage shows that it waits for storage on iOS
@ios
- GIVEN the device's storage is low
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN `#region-1-status` shows `Incomplete (<p> %) · waiting for storage` where:
  | placeholder | value            | tolerance |
  | p           | any whole number |           |

### Requirement: OFF-19 Delete a region (apps only)
Tapping a region's delete button MUST open a confirmation dialog reading `Delete the offline region <name>?`, with `<name>` as in the entry, and the buttons `Delete` and `Cancel`. Every way of closing it other than `Delete` MUST leave the region unchanged.

#### Scenario: The confirmation names the region as its entry does and Cancel keeps it on Android
@android
- GIVEN the stored settings are:
  | setting     | value                     |
  | Coordinates | Degrees, minutes, seconds |
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND the user taps `#region-1-delete`
- THEN `#delete-dialog-text` shows `Delete the offline region 46°41′10.7″ N, 7°51′47.5″ E?` with each number ±0.4
- AND `Delete` is shown
- AND `Cancel` is shown
- WHEN the user taps `#delete-dialog-cancel`
- THEN no dialog is shown
- AND `#region-1-name` shows `46°41′10.7″ N, 7°51′47.5″ E` with each number ±0.4
- AND `#region-1-status` shows `Downloading <p> %` where:
  | placeholder | value            | tolerance |
  | p           | any whole number |           |

#### Scenario: The confirmation names the region as its entry does and Cancel keeps it on iOS
@ios
- GIVEN the stored settings are:
  | setting     | value                     |
  | Coordinates | Degrees, minutes, seconds |
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user taps `#region-1-delete`
- THEN `#delete-dialog-text` shows `Delete the offline region 46°41′10.7″ N, 7°51′47.5″ E?` with each number ±0.4
- AND `Delete` is shown
- AND `Cancel` is shown
- WHEN the user taps `#delete-dialog-cancel`
- THEN no dialog is shown
- AND `#region-1-name` shows `46°41′10.7″ N, 7°51′47.5″ E` with each number ±0.4
- AND `#region-1-status` shows `Downloading <p> %` where:
  | placeholder | value            | tolerance |
  | p           | any whole number |           |

#### Scenario: Back and a tap outside the confirmation keep the region on Android
@android
- GIVEN the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND the user taps `#region-1-delete`
- AND the user goes back
- THEN no dialog is shown
- AND `#region-1-name` shows `46.6863° N, 7.8632° E` with each number ±0.0001
- WHEN the user taps `#region-1-delete`
- AND the user taps outside the dialog
- THEN no dialog is shown
- AND `#region-1-name` shows `46.6863° N, 7.8632° E` with each number ±0.0001

### Requirement: OFF-19 Delete a region (apps only) – deleting
`Delete` MUST remove the region from the list at once (in the next frame) and stop its download if it runs; no further request MUST be made for it, and the next waiting region then starts. A deletion interrupted by the end of the app's process MUST be completed at the next start; the region does not come back.

#### Scenario: Deleting a downloading region removes it at once and stops its requests on Android
@android
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND the user taps `#region-1-delete`
- AND the user taps `#delete-dialog-confirm`
- THEN `#region-1` is not shown
- AND `#no-regions` shows `No offline regions yet`
- WHEN 10 min pass
- THEN no elevation tile requests have been sent between 2 s and 601 s
- AND no map tile requests have been sent between 2 s and 601 s

#### Scenario: Deleting a downloading region removes it at once and stops its requests on iOS
@ios
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user taps `#region-1-delete`
- AND the user taps `#delete-dialog-confirm`
- THEN `#region-1` is not shown
- AND `#no-regions` shows `No offline regions yet`
- WHEN 10 min pass
- THEN no elevation tile requests have been sent between 2 s and 601 s
- AND no map tile requests have been sent between 2 s and 601 s

#### Scenario: Deleting the downloading region starts the waiting one on Android
@android
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND the user goes back
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user taps `#region-2-delete`
- AND the user taps `#delete-dialog-confirm`
- THEN `#region-2` is not shown
- WHEN 10 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |

#### Scenario: Deleting the downloading region starts the waiting one on iOS
@ios
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user goes back
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user taps `#region-2-delete`
- AND the user taps `#delete-dialog-confirm`
- THEN `#region-2` is not shown
- WHEN 10 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |

#### Scenario: A deleted region does not come back after the process ends on Android
@android
- GIVEN the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND the user taps `#region-1-delete`
- AND the user taps `#delete-dialog-confirm`
- AND the app's process ends
- AND the app is launched
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1` is not shown
- AND `#no-regions` shows `No offline regions yet`

#### Scenario: A deleted region does not come back after the process ends on iOS
@ios
- GIVEN the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user taps `#region-1-delete`
- AND the user taps `#delete-dialog-confirm`
- AND the app's process ends
- AND the app is launched
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1` is not shown
- AND `#no-regions` shows `No offline regions yet`

#### Scenario: A deletion cut off by the end of the process is completed at the next start on Android
@android
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND 10 min pass
- AND the app's process ends while it deletes a region
- AND the user taps `#region-1-delete`
- AND the user taps `#delete-dialog-confirm`
- AND the app is launched
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1` is not shown
- AND `#no-regions` shows `No offline regions yet`

#### Scenario: A deletion cut off by the end of the process is completed at the next start on iOS
@ios
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND 10 min pass
- AND the app's process ends while it deletes a region
- AND the user taps `#region-1-delete`
- AND the user taps `#delete-dialog-confirm`
- AND the app is launched
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1` is not shown
- AND `#no-regions` shows `No offline regions yet`

### Requirement: OFF-20 Shared tiles survive (apps only)
Deleting a region MUST NOT remove any tile that another region uses; such tiles stay in that region. The deleted region's other tiles MUST become browsed tiles with their last use unchanged, which the browsed limit then trims, least recently used first (STORE-2).

#### Scenario: Deleting one of two regions of the same area keeps every shared tile on Android
@android
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the stored settings are:
  | setting             | value   |
  | Browsed tiles limit | 128 MiB |
- AND every map tile is answered with files of 1024 KiB
- AND every elevation tile is answered with files of 1024 KiB
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND the user goes back
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND 10 min pass
- AND the user taps `#region-1-delete`
- AND the user taps `#delete-dialog-confirm`
- AND 10 s pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value | tolerance |
  | size        | 230   | ±2 %      |
- AND `#storage-elevation` shows `Elevation tiles: 211 MiB` with each number ±2 % of its value
- AND the device has stored the elevation tile `10/539/361`

#### Scenario: Deleting one of two regions of the same area keeps every shared tile on iOS
@ios
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the stored settings are:
  | setting             | value   |
  | Browsed tiles limit | 128 MiB |
- AND every map tile is answered with files of 1024 KiB
- AND every elevation tile is answered with files of 1024 KiB
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user goes back
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND 10 min pass
- AND the user taps `#region-1-delete`
- AND the user taps `#delete-dialog-confirm`
- AND 10 s pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value | tolerance |
  | size        | 230   | ±2 %      |
- AND `#storage-elevation` shows `Elevation tiles: 211 MiB` with each number ±2 % of its value
- AND the device has stored the elevation tile `10/539/361`

#### Scenario: The tiles of a deleted region are trimmed as browsed tiles, least recently used first on Android
@android
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the stored settings are:
  | setting             | value    |
  | Browsed tiles limit | 128 MiB  |
  | Details             | expanded |
- AND every elevation tile is answered with files of 1024 KiB
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND 10 min pass
- AND the app is closed
- AND the app is launched
- AND 10 s pass
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#region-1-delete`
- AND the user taps `#delete-dialog-confirm`
- AND 10 s pass
- THEN `#storage-elevation` shows `Elevation tiles: 128 MiB` with each number ±1
- AND the stored elevation tiles take 128 MiB
- AND the device has stored the elevation tile `12/2137/1445`

#### Scenario: The tiles of a deleted region are trimmed as browsed tiles, least recently used first on iOS
@ios
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the stored settings are:
  | setting             | value    |
  | Browsed tiles limit | 128 MiB  |
  | Details             | expanded |
- AND every elevation tile is answered with files of 1024 KiB
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND 10 min pass
- AND the app is closed
- AND the app is launched
- AND 10 s pass
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#region-1-delete`
- AND the user taps `#delete-dialog-confirm`
- AND 10 s pass
- THEN `#storage-elevation` shows `Elevation tiles: 128 MiB` with each number ±1
- AND the stored elevation tiles take 128 MiB
- AND the device has stored the elevation tile `12/2137/1445`

### Requirement: OFF-21 Freshness of stored tiles (apps only)
A stored tile or 404 record, browsed or of a region, MUST be used and revalidated as NET-7 specifies. A changed tile (HTTP 200) MUST replace the stored one and keep its region memberships. Without network, or when the revalidation fails for any reason, the stored tile or record MUST be used whatever its age.

#### Scenario: Without network an old stored tile is used
@android @ios
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the device has stored the elevation tile `12/2137/1445`, received 30 days ago
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the device is offline
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`

#### Scenario: An old stored tile is used when its revalidation fails
@android @ios
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the device has stored the elevation tile `12/2137/1445`, received 30 days ago
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND every elevation tile is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`
- AND at least 1 request for the elevation tile `12/2137/1445` has been sent

#### Scenario: A region tile is revalidated with its validator when it is used online on Android
@android
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the device has stored the map tile `6/33/22`, received 30 days ago with the header `ETag: "v1"`
- AND the map tile `6/33/22` is answered with the header `ETag: "v1"`
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND 10 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |
- AND no requests for the map tile `6/33/22` have been sent
- WHEN the app is closed
- AND the app is launched showing Interlaken at map zoom 5
- THEN exactly 1 request for the map tile `6/33/22` has been sent
- AND the last request for the map tile `6/33/22` carried the header `If-None-Match: "v1"`

#### Scenario: A region tile is revalidated with its validator when it is used online on iOS
@ios
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the device has stored the map tile `6/33/22`, received 30 days ago with the header `ETag: "v1"`
- AND the map tile `6/33/22` is answered with the header `ETag: "v1"`
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND 10 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |
- AND no requests for the map tile `6/33/22` have been sent
- WHEN the app is closed
- AND the app is launched showing Interlaken at map zoom 5
- THEN exactly 1 request for the map tile `6/33/22` has been sent
- AND the last request for the map tile `6/33/22` carried the header `If-None-Match: "v1"`

#### Scenario: A changed region tile replaces the stored one and stays in the region on Android
@android
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the device has stored the map tile `6/33/22`, received 30 days ago with the header `ETag: "v1"`
- AND the map tile `6/33/22` is answered with the header `ETag: "v1"`
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND 10 min pass
- AND the app is closed
- AND the map tile `6/33/22` changes on the server
- AND the app is launched showing Interlaken at map zoom 5
- AND the user taps `#settings-button`
- AND the user taps `#clear-browsed-button`
- THEN the device has stored the map tile `6/33/22`
- AND the device has not stored the map tile `6/34/22`
- WHEN the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |

#### Scenario: A changed region tile replaces the stored one and stays in the region on iOS
@ios
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the device has stored the map tile `6/33/22`, received 30 days ago with the header `ETag: "v1"`
- AND the map tile `6/33/22` is answered with the header `ETag: "v1"`
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND 10 min pass
- AND the app is closed
- AND the map tile `6/33/22` changes on the server
- AND the app is launched showing Interlaken at map zoom 5
- AND the user taps `#settings-button`
- AND the user taps `#clear-browsed-button`
- THEN the device has stored the map tile `6/33/22`
- AND the device has not stored the map tile `6/34/22`
- WHEN the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |

### Requirement: OFF-22 Storage usage (apps only)
The Offline page MUST show the size of all stored tiles, regions and browsed together, per kind, as `Map tiles: <n> MiB` and `Elevation tiles: <n> MiB` (STORE-3), measured again each time the page is shown; a removal of tiles (browsed tiles trimmed or cleared, tiles of a deleted region removed) MUST show in the number of their kind within 10 s (±1 MiB).

#### Scenario: The storage lines are measured again each time the page is shown
@android @ios
- GIVEN the horizon at 46.6863° N, 7.9098° E is complete at 0° in every direction
- AND the horizon at 46.6863° N, 7.9105° E is complete at 0° in every direction
- AND every elevation tile is answered with files of 1024 KiB
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing 46.6863° N, 7.9098° E at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#storage-elevation` shows `Elevation tiles: 1 MiB`
- AND `#storage-map` shows `Map tiles: <n> MiB` where:
  | placeholder | value            | tolerance |
  | n           | any whole number |           |
- WHEN the user goes back
- AND the user goes back
- AND the user taps the map at the map position 46.6863° N, 7.9105° E
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#storage-elevation` shows `Elevation tiles: 2 MiB`

#### Scenario: Cleared browsed tiles show in the storage lines
@android @ios
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND every elevation tile is answered with files of 1024 KiB
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#storage-elevation` shows `Elevation tiles: 1 MiB`
- WHEN the user goes back
- AND the user taps `#clear-browsed-button`
- AND the user taps `#settings-offline-maps`
- THEN `#storage-elevation` shows `Elevation tiles: 0 MiB`

### Requirement: OFF-22 Storage usage (apps only) – limit sentence
Below the storage lines the Offline page MUST show `Browsed tiles are kept up to <n> MiB each for map and elevation; the least recently used are removed first.`, where `<n>` is the chosen `Browsed tiles limit`.

#### Scenario: The limit sentence names the chosen Browsed tiles limit
@android @ios
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#storage-limit-note` shows `Browsed tiles are kept up to 512 MiB each for map and elevation; the least recently used are removed first.`
- WHEN the user goes back
- AND the user chooses `2048 MiB` for `Browsed tiles limit`
- AND the user taps `#settings-offline-maps`
- THEN `#storage-limit-note` shows `Browsed tiles are kept up to 2048 MiB each for map and elevation; the least recently used are removed first.`

### Requirement: OFF-23 Offline use of a region (apps only)
Without network, inside the area of a complete region, the app MUST work as online: the map MUST show no blank tile at map zooms 5 to 17; the altitude MUST be known wherever it is known online; horizon profiles MUST be complete wherever they are complete online; the overlay MUST show the same state for every cell as online, at map zoom 11 or more.

#### Scenario: Offline in a complete region the map, altitude, horizon and overlay work as online on Android
@android
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the stored settings are:
  | setting          | value    |
  | Details          | expanded |
  | Shade resolution | Fast     |
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND 10 min pass
- AND the app is closed
- AND the device goes offline
- AND the app is launched showing 46.6863° N, 7.8637° E at map zoom 17
- THEN the map shows no pixel of the colour #E1E6EB
- AND `#details-altitude` shows `Altitude 500 m`
- AND no strip step is unknown
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows sun in the whole visible area

#### Scenario: Offline in a complete region the map, altitude, horizon and overlay work as online on iOS
@ios
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the stored settings are:
  | setting          | value    |
  | Details          | expanded |
  | Shade resolution | Fast     |
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND 10 min pass
- AND the app is closed
- AND the device goes offline
- AND the app is launched showing 46.6863° N, 7.8637° E at map zoom 17
- THEN the map shows no pixel of the colour #E1E6EB
- AND `#details-altitude` shows `Altitude 500 m`
- AND no strip step is unknown
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows sun in the whole visible area

#### Scenario: Offline in a complete region the map shows its tiles at map zooms 11 and 5 on Android
@android
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND 10 min pass
- AND the app is closed
- AND the device goes offline
- AND the app is launched showing Interlaken at map zoom 11
- THEN the pixel at 40 pt right of the crosshair is #FFFFFF (±8 per channel)
- WHEN the app is closed
- AND the app is launched showing Interlaken at map zoom 5
- THEN the pixel at 40 pt right of the crosshair is #FFFFFF (±8 per channel)

#### Scenario: Offline in a complete region the map shows its tiles at map zooms 11 and 5 on iOS
@ios
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND 10 min pass
- AND the app is closed
- AND the device goes offline
- AND the app is launched showing Interlaken at map zoom 11
- THEN the pixel at 40 pt right of the crosshair is #FFFFFF (±8 per channel)
- WHEN the app is closed
- AND the app is launched showing Interlaken at map zoom 5
- THEN the pixel at 40 pt right of the crosshair is #FFFFFF (±8 per channel)

### Requirement: OFF-24 Clear browsed tiles (apps only)
The button `Clear browsed tiles` in the Settings page's Storage section MUST remove, without asking for confirmation, every browsed map and elevation tile, including the records of unpublished browsed elevation tiles. Region tiles MUST be kept.

#### Scenario: Clear browsed tiles removes browsed tiles and records without asking
@android @ios
- GIVEN the device has stored the map tile `13/4276/2891`, received 1 day ago
- AND the device has stored the elevation tile `14/8551/5783` as not published, received 1 day ago
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#clear-browsed-button`
- THEN no dialog is shown
- AND the device has not stored the map tile `13/4276/2891`
- AND the device has not stored the elevation tile `14/8551/5783` as not published
- AND the device has not stored the elevation tile `12/2137/1445`
- AND the device has not stored the map tile `13/4274/2891`

#### Scenario: Clear browsed tiles keeps the tiles of a region on Android
@android
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the device has stored the map tile `13/4276/2891`, received 1 day ago
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND 10 min pass
- AND the user goes back
- AND the user taps `#clear-browsed-button`
- THEN the device has not stored the map tile `13/4276/2891`
- AND the device has stored the map tile `13/4274/2891`
- AND the device has stored the elevation tile `12/2137/1445`
- WHEN the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |

#### Scenario: Clear browsed tiles keeps the tiles of a region on iOS
@ios
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the device has stored the map tile `13/4276/2891`, received 1 day ago
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND 10 min pass
- AND the user goes back
- AND the user taps `#clear-browsed-button`
- THEN the device has not stored the map tile `13/4276/2891`
- AND the device has stored the map tile `13/4274/2891`
- AND the device has stored the elevation tile `12/2137/1445`
- WHEN the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            | tolerance |
  | size        | any whole number |           |

### Requirement: OFF-24 Clear browsed tiles (apps only) – result line
After `Clear browsed tiles` the line below the button MUST read `Browsed tiles cleared`, or, when some browsed tiles could not be removed, `Browsed tiles could not be cleared`; the other browsed tiles are removed all the same and stay removed. The line MUST stay until the user leaves the Settings page.

#### Scenario: The result line stays until the Settings page is left
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#clear-browsed-button`
- THEN `#clear-browsed-message` shows `Browsed tiles cleared`
- WHEN 5 min pass
- THEN `#clear-browsed-message` shows `Browsed tiles cleared`
- WHEN the user goes back
- AND the user taps `#settings-button`
- THEN `Browsed tiles cleared` is not shown

#### Scenario: A failed removal of browsed tiles is reported
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN removing some browsed tiles fails
- AND the user taps `#settings-button`
- AND the user taps `#clear-browsed-button`
- THEN `#clear-browsed-message` shows `Browsed tiles could not be cleared`

### Requirement: OFF-25 No clearing while regions download (apps only)
While any region is not complete (downloading, waiting or incomplete), `Clear browsed tiles` MUST be disabled and the line below it MUST read `Not available while a region is downloading`; the button is enabled once every region is complete, also while the page is shown. When the Settings page opens, until the regions' state is known, the button MUST be disabled without that line.

#### Scenario: Without regions Clear browsed tiles is available
@android @ios
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#clear-browsed-button` is enabled
- AND `Not available while a region is downloading` is not shown

#### Scenario: Clear browsed tiles is unavailable during a download and available once it completes on Android
@android
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND the user goes back
- THEN `#clear-browsed-button` is disabled
- AND `#clear-browsed-message` shows `Not available while a region is downloading`
- WHEN 10 min pass
- THEN `#clear-browsed-button` is enabled
- AND `Not available while a region is downloading` is not shown

#### Scenario: Clear browsed tiles is unavailable during a download and available once it completes on iOS
@ios
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user goes back
- THEN `#clear-browsed-button` is disabled
- AND `#clear-browsed-message` shows `Not available while a region is downloading`
- WHEN 10 min pass
- THEN `#clear-browsed-button` is enabled
- AND `Not available while a region is downloading` is not shown

#### Scenario: Clear browsed tiles is unavailable while a region waits for the network on Android
@android
- GIVEN the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the device goes offline
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND the user goes back
- THEN `#clear-browsed-button` is disabled
- AND `#clear-browsed-message` shows `Not available while a region is downloading`

#### Scenario: Clear browsed tiles is unavailable while a region waits for the network on iOS
@ios
- GIVEN the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the device goes offline
- AND the user taps `#download-button`
- AND the user goes back
- THEN `#clear-browsed-button` is disabled
- AND `#clear-browsed-message` shows `Not available while a region is downloading`

#### Scenario: Clear browsed tiles waits for the regions' state without the line
@android @ios
- GIVEN the app's stored regions are read only after 5 s
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN `#clear-browsed-button` is disabled
- AND `Not available while a region is downloading` is not shown
- WHEN 6 s pass
- THEN `#clear-browsed-button` is enabled
- AND `Not available while a region is downloading` is not shown
