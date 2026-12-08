# elevation Specification

## Purpose

Ground heights from Mapterhorn elevation tiles: decoding, zooms, fallback, interpolation, unknown elevation and the altitude shown (spec/SPEC.md 3.4).

## Requirements

### Requirement: ELEV-1 Elevation source
Ground heights MUST come only from Mapterhorn's elevation tiles (Appendix A), addressed by tile key (DOM-6): 512 × 512 px lossless WebP images without alpha channel, Terrarium-encoded as DOM-8 specifies, at a resolution of 1/256 m (REF-25). Proven by the case ref-25.

#### Scenario: Elevation tiles are requested from Mapterhorn by tile key
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** every request to "tiles.mapterhorn.com" matches "https://tiles.mapterhorn.com/<z>/<x>/<y>.webp"
- **AND** the elevation tile "12/2137/1445" was requested
- **AND** every request went to a server of NET-3

#### Scenario: The altitude is the Terrarium height of the tile
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at 568.0 m
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude 568 m"

#### Scenario: Case ref-25 proves ELEV-1
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-25`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

### Requirement: ELEV-2 Exact decoding
Decoding a tile MUST reproduce the stored R, G and B values exactly, without colour management, gamma correction or alpha handling. A tile SHALL be undecodable, and so unavailable (DOM-10), when its file cannot be decoded, its image is not 512 × 512 px, or any pixel holds a height below −1000 m or above 15 383.5 m. Every pixel of a decodable tile is a known height. Proven by the cases ref-25, ref-42-interlaken, ref-42-jungfrau, ref-42-kleine-scheidegg and ref-42-tile-corner.

#### Scenario: The highest decodable height is known
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile of zoom 12 is served as a flat tile at 15383.5 m
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude 15384 m"

#### Scenario: A height above 15383.5 m makes the tile undecodable
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile of zoom 12 is served as a flat tile at 15384.0 m
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude unknown"

#### Scenario: The lowest decodable height is known
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile of zoom 12 is served as a flat tile at -1000.0 m
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude -1000 m"

#### Scenario: A height below −1000 m makes the tile undecodable
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile of zoom 12 is served as a flat tile at -1000.5 m
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude unknown"

#### Scenario: A tile that is not 512 × 512 px is undecodable
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tile "12/2137/1445" is served as a flat tile of 256 × 256 px at 500.0 m
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude unknown"

#### Scenario: A file that is not a WebP image is undecodable
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tile "12/2137/1445" is served as an undecodable file
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude unknown"

#### Scenario: The pinned tile of Lauterbrunnen decodes to its exact height
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tiles of the set "T-LAU" are served
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude 785 m"

#### Scenario: Case ref-25 proves ELEV-2
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-25`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-42-interlaken proves ELEV-2
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-42-interlaken`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-42-jungfrau proves ELEV-2
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-42-jungfrau`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-42-kleine-scheidegg proves ELEV-2
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-42-kleine-scheidegg`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-42-tile-corner proves ELEV-2
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-42-tile-corner`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

### Requirement: ELEV-3 Zooms and resolution
The app MUST use DEM zooms 10 to 14 (DOM-8) for the uses that ELEV-4, ELEV-5, HOR-2 and HOR-4 give them; in sections 3.4 to 3.6 zoom 13 SHALL serve only as fallback for zoom 14 (ELEV-4). These zooms define the resolution of every correct result of sections 3.4 to 3.6: finer or coarser data gives a different result.

#### Scenario: Where zoom 14 is published, no zoom-13 tile is requested
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** no elevation tile of zoom 13 was requested
- **AND** an elevation tile of zoom 14 was requested
- **AND** every elevation tile requested is of zoom 10 to 14

#### Scenario: The altitude uses zoom 12, not finer data
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at 500.0 m
- **AND** every elevation tile of zoom 13 is served as a flat tile at 900.0 m
- **AND** every elevation tile of zoom 14 is served as a flat tile at 700.0 m
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude 500 m"

### Requirement: ELEV-4 Zooms not published
A 404 at zoom 13 or 14 MUST mean "not published at this zoom": the next coarser zoom's data, down to zoom 12, SHALL be used there, interpolated bilinearly to the finer pixel centres. A 404 at zoom 12 or coarser means no elevation data: the tile is unavailable, also for rays over it (HOR-6). Any other failure at zoom 13 or 14 (no network, server error, undecodable file) MUST make the tile unavailable, without falling back to a coarser zoom.

#### Scenario: A 404 at zoom 14 falls back to the data of zoom 13
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at 500.0 m
- **AND** every elevation tile of zoom 14 is answered with status 404
- **AND** every elevation tile of zoom 13 is served as a flat tile at 300.0 m
- **AND** the current time is "2025-12-21 08:50"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** an elevation tile of zoom 13 was requested
- **AND** the text of "sun-state" is "Shade"
- **AND** the state badge shows the state "shade"

#### Scenario: A 404 at zooms 14 and 13 falls back to zoom 12
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at 500.0 m
- **AND** every elevation tile of zoom 14 is answered with status 404
- **AND** every elevation tile of zoom 13 is answered with status 404
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** an elevation tile of zoom 13 was requested
- **AND** the state badge shows the state "sun"
- **AND** the times in "sunshine-headline" are "08:14, 16:40" within 2 min

#### Scenario: A 404 at zoom 10 leaves the rays over it without data
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at 500.0 m
- **AND** every elevation tile of zoom 10 is answered with status 404
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "sunshine-headline" is "Sunshine unknown"
- **AND** the strip state at "09:15" is "unknown"

#### Scenario: A server error at zoom 14 makes the tile unavailable without a fallback
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at 500.0 m
- **AND** every elevation tile of zoom 14 is answered with status 503
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** no elevation tile of zoom 13 was requested
- **AND** the text of "sun-state" is "Unknown"
- **AND** the text of "sunshine-headline" is "Sunshine unknown"

#### Scenario: An undecodable tile at zoom 14 makes it unavailable without a fallback
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at 500.0 m
- **AND** the elevation tile "14/8549/5783" is served as an undecodable file
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the elevation tile "13/4274/2891" was not requested
- **AND** the text of "sunshine-headline" is "Sunshine unknown"

### Requirement: ELEV-5 Elevation at a location
For a location within the Web-Mercator latitude limit (DOM-2), the elevation MUST be the bilinear interpolation of DOM-8 at DEM zoom 12; a sample outside the location's tile SHALL come from the neighbouring tile, so 1, 2 or 4 tiles are needed. Proven by the cases ref-26, ref-27-antimeridian, ref-27-beyond-limit, ref-27-tiles, ref-42-interlaken, ref-42-jungfrau, ref-42-kleine-scheidegg and ref-42-tile-corner.

#### Scenario: Inside a tile only that tile is needed
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the elevation tile "12/2137/1445" was requested
- **AND** at most 1 elevation tiles were requested
- **AND** the text of "details-altitude" is "Altitude 500 m"

#### Scenario: Next to a tile border the neighbouring tile is needed too
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.91016 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the elevation tile "12/2137/1445" was requested
- **AND** the elevation tile "12/2138/1445" was requested
- **AND** at most 2 elevation tiles were requested

#### Scenario: Where four tiles meet the four are interpolated bilinearly
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tile "12/2137/1447" is served as a flat tile at 1000.0 m
- **AND** the elevation tile "12/2138/1447" is served as a flat tile at 2000.0 m
- **AND** the elevation tile "12/2137/1448" is served as a flat tile at 3000.0 m
- **AND** the elevation tile "12/2138/1448" is served as a flat tile at 4000.0 m
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.55886, 7.91016 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude 2527 m"

#### Scenario: Case ref-26 proves ELEV-5
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-26`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-27-antimeridian proves ELEV-5
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-27-antimeridian`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-27-beyond-limit proves ELEV-5
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-27-beyond-limit`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-27-tiles proves ELEV-5
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-27-tiles`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-42-interlaken proves ELEV-5
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-42-interlaken`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-42-jungfrau proves ELEV-5
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-42-jungfrau`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-42-kleine-scheidegg proves ELEV-5
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-42-kleine-scheidegg`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-42-tile-corner proves ELEV-5
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-42-tile-corner`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

### Requirement: ELEV-5 Elevation at a location: accuracy on real terrain
On real terrain the elevation of ELEV-5 MUST agree with swissALTI3D 2 m interpolated bilinearly within ±1 m on gentle terrain, within the tolerance of B.5 on steeper slopes, and on summits from 10 m below to 1 m above the reference. Proven by the cases ref-28, ref-29, ref-30, ref-31, ref-32, ref-33, ref-34, ref-35, ref-36, ref-37, ref-38, ref-39, ref-40 and ref-41.

#### Scenario: Case ref-28 proves ELEV-5 on real terrain
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-28`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-29 proves ELEV-5 on real terrain
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-29`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-30 proves ELEV-5 on real terrain
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-30`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-31 proves ELEV-5 on real terrain
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-31`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-32 proves ELEV-5 on real terrain
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-32`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-33 proves ELEV-5 on real terrain
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-33`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-34 proves ELEV-5 on real terrain
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-34`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-35 proves ELEV-5 on real terrain
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-35`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-36 proves ELEV-5 on real terrain
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-36`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-37 proves ELEV-5 on real terrain
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-37`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-38 proves ELEV-5 on real terrain
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-38`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-39 proves ELEV-5 on real terrain
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-39`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-40 proves ELEV-5 on real terrain
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-40`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

#### Scenario: Case ref-41 proves ELEV-5 on real terrain
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-41`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

### Requirement: ELEV-6 Unknown elevation
The elevation of a location MUST be unknown when any tile it needs is unavailable (DOM-10), and beyond the Web-Mercator latitude limit, where no tile is requested (DOM-2). The app MUST NOT substitute a default height, the nearest available sample, or a value from another location. Tiles that did load SHALL be kept for later use even when a neighbouring tile fails. Proven by the case ref-27-beyond-limit.

#### Scenario: One unavailable tile of two makes the elevation unknown
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the elevation tile "12/2138/1445" is answered with status 503
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.91016 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude unknown"

#### Scenario: A loaded tile is kept when its neighbour fails
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the elevation tile "12/2138/1445" is answered with status 503
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.91016 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **WHEN** the map is centred on 46.6863, 7.8632 at zoom 12
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude 500 m"
- **AND** the request "https://tiles.mapterhorn.com/12/2137/1445.webp" was sent 1 times

#### Scenario: No value of another location replaces an unknown elevation
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the elevation tile "12/2138/1445" is answered with status 503
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **AND** the text of "details-altitude" is "Altitude 500 m"
- **WHEN** the map is centred on 46.6863, 7.92 at zoom 12
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude unknown"

#### Scenario: Case ref-27-beyond-limit proves ELEV-6
- **PLATFORMS** @android @ios @web
- **GIVEN** the case `ref-27-beyond-limit`
- **WHEN** the case runs
- **THEN** the result of the case is as expected

### Requirement: ELEV-7 Altitude in the information panel
The details MUST show the crosshair's elevation in the altitude cell: `Altitude <m> m` when known, rounded half away from zero to whole metres (DOM-32, DOM-33); `Altitude …` while it is being determined, never a value from a previous location; `Altitude unknown` when unknown (ELEV-6). The value MUST follow the crosshair while the map moves; with its tiles held it MUST update in the same frame, without `Altitude …`.

#### Scenario: A half metre rounds away from zero
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile of zoom 12 is served as a flat tile at 568.5 m
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude 569 m"

#### Scenario: A negative half metre rounds away from zero
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile of zoom 12 is served as a flat tile at -0.5 m
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude -1 m"

#### Scenario: A height that rounds to zero is shown without sign
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile of zoom 12 is served as a flat tile at -0.25 m
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude 0 m"

#### Scenario: While its tile is loading the altitude reads Altitude …
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the server "tiles.mapterhorn.com" answers every request after 60 s
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude …"
- **WHEN** the clock advances by 61 s
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude 500 m"

#### Scenario: The previous location's altitude is not shown for the new one
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Details" is "expanded"
- **AND** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 12
- **AND** the app settles
- **AND** the text of "details-altitude" is "Altitude 500 m"
- **AND** the server "tiles.mapterhorn.com" answers every request after 60 s
- **WHEN** the map is centred on 46.5935, 7.9091 at zoom 12
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude …"

#### Scenario: With its tiles held the altitude follows the finger without Altitude …
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tile "12/2137/1445" is served as a flat tile at 500.0 m
- **AND** the elevation tile "12/2138/1445" is served as a flat tile at 1500.0 m
- **AND** the stored setting "Details" is "expanded"
- **AND** the app is launched
- **AND** the map is centred on 46.6863, 7.92 at zoom 12
- **AND** the app settles
- **AND** the map is centred on 46.6863, 7.90 at zoom 12
- **AND** the app settles
- **AND** the text of "details-altitude" is "Altitude 500 m"
- **WHEN** the user drags the map by -116.5 pt right and 0 pt down and keeps the finger down
- **THEN** the text of "coordinates-label" is "46.6863° N, 7.9200° E"
- **AND** the text of "details-altitude" is "Altitude 1500 m"

#### Scenario: An unknown elevation reads Altitude unknown
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile of zoom 12 is answered with status 503
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude unknown"

### Requirement: ELEV-8 Fetching on demand
DEM tiles MUST be requested only as NET-4 specifies, with no prefetching around the crosshair, and within the limits of NET-5. When the crosshair moves on before its altitude is known, the work for the previous location MUST be abandoned and its requests SHOULD be cancelled: a slow tile SHALL never delay the new location's altitude, and its result is never shown.

#### Scenario: No tile around the crosshair is prefetched
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **AND** the recorded requests are cleared
- **WHEN** the user drags the map by 20 pt right and 0 pt down
- **AND** the app settles
- **THEN** no request was sent to "tiles.mapterhorn.com"

#### Scenario: At most 5 elevation tiles are requested at once
- **PLATFORMS** @android @ios @web
- **GIVEN** the server "tiles.mapterhorn.com" answers every request after 0.5 s
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** at most 5 requests to "tiles.mapterhorn.com" were in progress at once
- **AND** the text of "sunshine-headline" is not "Sunshine …"

#### Scenario: A slow tile of the previous location does not delay the new altitude
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the elevation tile "12/2137/1445" is answered after 60 s
- **AND** the elevation tile "12/2138/1445" is served as a flat tile at 1500.0 m
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.90 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **AND** the text of "details-altitude" is "Altitude …"
- **WHEN** the map is centred on 46.6863, 7.92 at zoom 12
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude 1500 m"
- **WHEN** the clock advances by 61 s
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude 1500 m"

### Requirement: ELEV-11 Determined again
The altitude MUST be determined again when the crosshair moves to another location (not on a zoom alone) and when the network returns (DOM-29). An unknown altitude MUST become known within 5 s of the network returning, without the user moving the map, when its tiles can now be fetched. A failed tile MUST NOT be retried in a loop (NET-10): a location's altitude SHALL be evaluated once, and again only after the crosshair moves or the network returns.

#### Scenario: A move to another location determines the altitude again
- **PLATFORMS** @android @ios @web
- **GIVEN** the elevation tile "12/2138/1445" is served as a flat tile at 1500.0 m
- **AND** the stored setting "Details" is "expanded"
- **AND** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 12
- **AND** the app settles
- **AND** the text of "details-altitude" is "Altitude 500 m"
- **WHEN** the map is centred on 46.6863, 7.92 at zoom 12
- **AND** the app settles
- **THEN** the text of "details-altitude" is "Altitude 1500 m"

#### Scenario: A zoom alone reads no elevation data
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **AND** the recorded requests are cleared
- **WHEN** the user pinches the map by 1 zoom levels
- **AND** the app settles
- **THEN** no elevation tile was read
- **AND** the map centre is 46.6863, 7.8632 within 0.0001°

#### Scenario: The altitude becomes known within 5 s of the network returning
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the device is offline
- **AND** the app is launched
- **AND** the app settles
- **AND** the text of "details-altitude" is "Altitude unknown"
- **WHEN** the device is online
- **THEN** the text of "details-altitude" becomes "Altitude 500 m" within 5 s

#### Scenario: A failed tile is not retried in a loop
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the elevation tile "12/2137/1445" is answered with status 503
- **AND** the stored setting "Details" is "expanded"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **WHEN** the clock advances by 60 s
- **AND** the app settles
- **THEN** the request "https://tiles.mapterhorn.com/12/2137/1445.webp" was sent 1 times
- **AND** the text of "details-altitude" is "Altitude unknown"
- **WHEN** the device is offline
- **AND** the device is online
- **AND** the app settles
- **THEN** the request "https://tiles.mapterhorn.com/12/2137/1445.webp" was sent 2 times
