# elevation Specification

## Purpose

Elevation data of spec section 3.4 (ELEV-1 to ELEV-8, ELEV-11): Mapterhorn's Terrarium-encoded tiles and their exact decoding, the DEM zooms and their fallback where a zoom is not published, the elevation at a location and when it is unknown, the altitude cell of the details with its texts, and when elevation tiles are fetched and the altitude is determined again.

## Requirements

### Requirement: ELEV-1 Elevation source
Ground heights MUST come only from Mapterhorn's elevation tiles (Appendix A), addressed by tile key (DOM-6): 512 × 512 px lossless WebP images without alpha channel, Terrarium-encoded as DOM-8 specifies, a resolution of 1/256 m (REF-25).

#### Scenario: Three Terrarium colours give their heights
@android @ios @web
- GIVEN the case `ref-25`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The altitude of Interlaken comes from its Mapterhorn tile
@android @ios @web
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN a request to `https://tiles.mapterhorn.com/12/2137/1445.webp` has been sent
- AND every request to `tiles.mapterhorn.com` has an address of the form `https://tiles.mapterhorn.com/<z>/<x>/<y>.webp`
- AND `#details-altitude` shows `Altitude 500 m`

### Requirement: ELEV-2 Exact decoding
Decoding a tile MUST reproduce the R, G and B values stored in the file exactly: no colour management, gamma correction or alpha handling may change them. Every pixel of a decodable tile MUST be a known height, including areas where Mapterhorn fills gaps of the national terrain models with a global surface model.

#### Scenario: Terrarium colours decode exactly to 0.0 m, 568.0 m and −0.5 m
@android @ios @web
- GIVEN the case `ref-25`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The four pinned pixels at Interlaken decode exactly
@android @ios @web
- GIVEN the case `ref-42-interlaken`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The four pinned pixels at the Jungfrau summit decode exactly
@android @ios @web
- GIVEN the case `ref-42-jungfrau`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The four pinned pixels at Kleine Scheidegg decode exactly
@android @ios @web
- GIVEN the case `ref-42-kleine-scheidegg`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The four pinned pixels at a tile corner decode exactly
@android @ios @web
- GIVEN the case `ref-42-tile-corner`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: A height of 0 m is a known height
@android @ios @web
- GIVEN the terrain is a plain at 0 m
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 0 m`

### Requirement: ELEV-2 Exact decoding – undecodable tiles
A tile MUST count as undecodable when its file cannot be decoded, when its image is not 512 × 512 px, or when any of its pixels holds a height below −1000 m or above 15 383.5 m. An undecodable tile MUST be unavailable (DOM-10).

#### Scenario: A tile file that is no WebP leaves the altitude unknown
@android @ios @web
- GIVEN every elevation tile is answered with an undecodable file
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude unknown`

#### Scenario: A tile of 256 × 256 px leaves the altitude unknown
@android @ios @web
- GIVEN every elevation tile is answered with an image of 256 × 256 px
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude unknown`

#### Scenario: A pixel below −1000 m makes the whole tile undecodable
@android @ios @web
- GIVEN every elevation tile is answered with a pixel of -1000.5 m
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude unknown`

#### Scenario: A pixel of exactly −1000 m keeps the tile decodable
@android @ios @web
- GIVEN every elevation tile is answered with a pixel of -1000 m
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`

#### Scenario: A pixel above 15 383.5 m makes the whole tile undecodable
@android @ios @web
- GIVEN every elevation tile is answered with a pixel of 15384 m
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude unknown`

#### Scenario: A pixel of exactly 15 383.5 m keeps the tile decodable
@android @ios @web
- GIVEN every elevation tile is answered with a pixel of 15383.5 m
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`

### Requirement: ELEV-3 Zooms and resolution
The app MUST use DEM zooms 10 to 14 (DOM-8) for the uses that ELEV-4, ELEV-5, HOR-2 and HOR-4 give them; in sections 3.4 to 3.6, zoom 13 serves only as fallback for zoom 14 (ELEV-4). These zooms define the resolution of every correct result of the app in sections 3.4 to 3.6: finer or coarser data gives a different result; the reference data of PSUN-8 is the one exception. At DEM zoom n and latitude φ a pixel is 2π × R × cos φ / (2^n × 512) wide, with R of DOM-3.

#### Scenario: At map zoom 17 the app requests no DEM zoom finer than 14
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 17
- THEN no elevation tile requests of zoom 15 to 24 have been sent
- AND no elevation tile requests of zoom 13 have been sent
- AND at least 1 request for the elevation tile `12/2137/1445` has been sent
- AND at least 1 elevation tile request of zoom 14 has been sent

#### Scenario: At map zoom 5 the app requests no DEM zoom coarser than 10
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 5
- THEN no elevation tile requests of zoom 0 to 9 have been sent
- AND no elevation tile requests of zoom 13 have been sent
- AND at least 1 elevation tile request of zoom 10 has been sent
- AND at least 1 request for the elevation tile `12/2137/1445` has been sent

### Requirement: ELEV-4 Zooms not published
Mapterhorn publishes zooms 0–12 wherever it has data, and zooms 13 and finer only where its source data is fine enough; it answers HTTP 404 for a tile it does not publish. A 404 at zoom 13 or 14 MUST mean "not published at this zoom": the data of the next coarser zoom MUST be used there instead, down to zoom 12 (zoom 14 → 13 → 12), interpolated bilinearly to the finer tile's pixel centres.

#### Scenario: Zoom 13 replaces a zoom 14 that is not published
@android @ios @web
- GIVEN every elevation tile of zoom 14 is answered with HTTP 404
- AND the app is launched showing Interlaken at map zoom 12
- THEN at least 1 elevation tile request of zoom 13 has been sent
- AND `#sunshine-headline` shows `Sunshine <start>–<end>` where:
  | placeholder | value    |
  | start       | any time |
  | end         | any time |

#### Scenario: Zoom 12 replaces zooms 14 and 13 that are not published
@android @ios @web
- GIVEN every elevation tile of zoom 13 and 14 is answered with HTTP 404
- AND the app is launched showing Interlaken at map zoom 12
- THEN at least 1 elevation tile request of zoom 13 has been sent
- AND `#sunshine-headline` shows `Sunshine <start>–<end>` where:
  | placeholder | value    |
  | start       | any time |
  | end         | any time |

### Requirement: ELEV-4 Zooms not published – coarser tiles needed
A coarser pixel that the fallback interpolation of a tile not published at zoom 13 or 14 needs and that lies in a neighbouring coarser tile MUST come from that tile, as in ELEV-5; when that tile is unavailable, so is the finer tile.

#### Scenario: An unavailable zoom-13 tile makes the unpublished zoom-14 tile unavailable
@android @ios @web
- GIVEN every elevation tile of zoom 14 is answered with HTTP 404
- AND every elevation tile of zoom 13 is answered with HTTP 500
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine unknown`
- AND `#details-altitude` shows `Altitude 500 m`

#### Scenario: A failed neighbouring zoom-13 tile makes the unpublished zoom-14 tile unavailable
@android @ios @web
- GIVEN every elevation tile of zoom 14 is answered with HTTP 404
- AND the elevation tile `13/4276/2895` is answered with HTTP 500
- AND the app is launched showing 46.55131° N, 7.92114° E at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine unknown`

### Requirement: ELEV-4 Zooms not published – zoom 12 or coarser
A 404 at zoom 12 or coarser MUST mean that there is no elevation data there (e.g. open sea): the tile is unavailable, also for rays over it (HOR-6).

#### Scenario: A zoom-12 tile that is not published leaves altitude and sun periods unknown
@android @ios @web
- GIVEN every elevation tile of zoom 12 is answered with HTTP 404
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude unknown`
- AND `#sunshine-headline` shows `Sunshine unknown`

### Requirement: ELEV-4 Zooms not published – other failures
Any other failure at zoom 13 or 14 (no network, server error, undecodable file) MUST make that tile unavailable, without falling back to a coarser zoom.

#### Scenario: A server error at zoom 14 is not replaced by zoom 13
@android @ios @web
- GIVEN every elevation tile of zoom 14 is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 12
- THEN no elevation tile requests of zoom 13 have been sent
- AND `#sunshine-headline` shows `Sunshine unknown`

#### Scenario: An undecodable zoom-14 tile is not replaced by zoom 13
@android @ios @web
- GIVEN every elevation tile of zoom 14 is answered with an undecodable file
- AND the app is launched showing Interlaken at map zoom 12
- THEN no elevation tile requests of zoom 13 have been sent
- AND `#sunshine-headline` shows `Sunshine unknown`

#### Scenario: Without network no zoom-13 tile stands in for zoom 14
@android @ios @web
- GIVEN the device is offline
- AND the app is launched showing Interlaken at map zoom 12
- THEN no elevation tile requests of zoom 13 have been sent
- AND `#sunshine-headline` shows `Sunshine unknown`

### Requirement: ELEV-5 Elevation at a location
For a location within the Web-Mercator latitude limit (DOM-2), the elevation MUST be the bilinear interpolation of DOM-8 at DEM zoom 12; a sample outside the location's tile comes from the neighbouring tile, so 1, 2 or 4 tiles are needed.

#### Scenario: Bilinear interpolation at pixel centres of a synthetic 2 × 2 tile
@android @ios @web
- GIVEN the case `ref-26`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: A point needs one, two or four zoom-12 tiles
@android @ios @web
- GIVEN the case `ref-27-tiles`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Columns wrap around the 180° meridian
@android @ios @web
- GIVEN the case `ref-27-antimeridian`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: No zoom-12 tile is needed beyond the Web-Mercator limit
@android @ios @web
- GIVEN the case `ref-27-beyond-limit`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Bilinear interpolation of the four pinned pixels at Interlaken
@android @ios @web
- GIVEN the case `ref-42-interlaken`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Bilinear interpolation of the four pinned pixels at the Jungfrau summit
@android @ios @web
- GIVEN the case `ref-42-jungfrau`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Bilinear interpolation of the four pinned pixels at Kleine Scheidegg
@android @ios @web
- GIVEN the case `ref-42-kleine-scheidegg`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Bilinear interpolation of four pinned pixels from four tiles
@android @ios @web
- GIVEN the case `ref-42-tile-corner`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: ELEV-5 Elevation at a location – accuracy
Against swissALTI3D 2 m interpolated bilinearly, the elevation MUST be within ±1 m on gentle terrain, within the tolerance that B.5 gives on steeper slopes, and on summits, where the data reads low, between 10 m below and 1 m above the reference (REF-26 to REF-42).

#### Scenario: Zoom-12 elevation at Interlaken (Höhematte), flat
@android @ios @web
- GIVEN the case `ref-28`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Zoom-12 elevation at the Kleine Scheidegg pass
@android @ios @web
- GIVEN the case `ref-29`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Zoom-12 elevation in the Lauterbrunnen valley where four tiles meet
@android @ios @web
- GIVEN the case `ref-30`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Zoom-12 elevation at the Jungfrau summit
@android @ios @web
- GIVEN the case `ref-31`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Zoom-12 elevation at the Eiger summit
@android @ios @web
- GIVEN the case `ref-32`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Zoom-12 elevation at the Finsteraarhorn summit
@android @ios @web
- GIVEN the case `ref-33`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Zoom-12 elevation at a sample point with slope 0°
@android @ios @web
- GIVEN the case `ref-34`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Zoom-12 elevation at Lauterbrunnen
@android @ios @web
- GIVEN the case `ref-35`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Zoom-12 elevation at Grindelwald
@android @ios @web
- GIVEN the case `ref-36`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Zoom-12 elevation at Mürren
@android @ios @web
- GIVEN the case `ref-37`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Zoom-12 elevation at a sample point with slope 12°
@android @ios @web
- GIVEN the case `ref-38`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Zoom-12 elevation at a sample point with slope 26°
@android @ios @web
- GIVEN the case `ref-39`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Zoom-12 elevation at a sample point with slope 41°
@android @ios @web
- GIVEN the case `ref-40`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Zoom-12 elevation at a sample point with slope 72°
@android @ios @web
- GIVEN the case `ref-41`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The altitude at Interlaken on the pinned tiles is 568 m
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-INT`
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 568 m`

#### Scenario: The altitude at Kleine Scheidegg on the pinned tiles is 2061 m
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-KS`
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Kleine Scheidegg at map zoom 12
- THEN `#details-altitude` shows `Altitude 2061 m`

### Requirement: ELEV-6 Unknown elevation
The elevation of a location MUST be unknown when any tile it needs is unavailable (DOM-10), and beyond the Web-Mercator latitude limit, where no tile is requested (DOM-2). The app MUST NOT substitute a default height (such as 0 m), the nearest available sample, or a value from another location. Tiles that did load MUST be kept for later use even when a neighbouring tile fails.

#### Scenario: The elevation beyond the Web-Mercator limit is unknown
@android @ios @web
- GIVEN the case `ref-27-beyond-limit`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: A failed neighbouring tile makes the altitude unknown and the loaded tile is kept
@android @ios @web
- GIVEN the elevation tile `12/2138/1445` is answered with HTTP 500
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing 46.6863° N, 7.91016° E at map zoom 12
- THEN `#details-altitude` shows `Altitude unknown`
- WHEN the user pans the map to Interlaken
- THEN `#details-altitude` shows `Altitude 500 m`
- AND exactly 1 request for the elevation tile `12/2137/1445` has been sent

### Requirement: ELEV-7 Altitude in the information panel
The details (SUN-7) MUST show the crosshair's elevation in the altitude cell, whose text is `Altitude <m> m` when it is known, rounded half away from zero to whole metres (DOM-33) and formatted as DOM-32 specifies, and `Altitude unknown` when it is unknown (ELEV-6).

#### Scenario: The altitude is rounded to whole metres without a thousands separator
@android @ios @web
- GIVEN the terrain is a plain at 2061.6 m
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 2062 m`

#### Scenario: A negative altitude is rounded away from zero with a hyphen-minus
@android @ios @web
- GIVEN the terrain is a plain at -3.6 m
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude -4 m`

#### Scenario: An altitude that rounds to zero is shown without a sign
@android @ios @web
- GIVEN the terrain is a plain at -0.4 m
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 0 m`

#### Scenario: An altitude whose tile fails is shown as unknown
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude unknown`

### Requirement: ELEV-7 Altitude in the information panel – while being determined
While the crosshair's elevation is being determined, the altitude cell MUST show `Altitude …`; a value from a previous location MUST NOT be shown instead.

#### Scenario: Altitude … is shown while the tile loads, also after a move from a known altitude
@android @ios @web
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude …`
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#details-altitude` shows `Altitude 500 m`
- WHEN every elevation tile is not answered
- AND the user pans the map to Lauterbrunnen
- THEN `#details-altitude` shows `Altitude …`

### Requirement: ELEV-7 Altitude in the information panel – following the crosshair
The altitude MUST follow the crosshair while the map moves, without waiting for the camera to rest. When the tiles it needs are held (DOM-10), it MUST update in the same frame as the crosshair, without `Altitude …`.

#### Scenario: The altitude follows the crosshair during a drag without loading
@android @web
- GIVEN the terrain around Interlaken is:
  | part   | from  | to   | azimuths | height |
  | ground |       |      |          | 500 m  |
  | band   | 500 m | 5 km |          | 900 m  |
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`
- WHEN every elevation tile is not answered
- AND the user starts dragging the map at the crosshair
- AND the user moves the finger 150 pt down
- THEN `#details-altitude` shows `Altitude 900 m`

#### Scenario: With its tile held, the altitude of a new location is shown without loading
@android @ios @web
- GIVEN the terrain around Interlaken is:
  | part   | from  | to   | azimuths | height |
  | ground |       |      |          | 500 m  |
  | band   | 500 m | 5 km |          | 900 m  |
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN every elevation tile is not answered
- AND the user drags the map 150 pt down
- THEN `#details-altitude` shows `Altitude 900 m`

### Requirement: ELEV-8 Fetching on demand
DEM tiles MUST be requested only as NET-4 specifies, with no prefetching around the crosshair, and within the limits of NET-5. When the crosshair moves on before its altitude is known, the previous location's tiles MUST NOT delay the new location's altitude, and the previous location's altitude MUST NOT be shown.

#### Scenario: Slow elevation tiles are fetched at most five at a time
@android @ios @web
- GIVEN every elevation tile is answered after 2 s
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN 60 s pass
- THEN at most 5 requests to `tiles.mapterhorn.com` were in progress at the same time
- AND `#details-altitude` shows `Altitude 500 m`

#### Scenario: No elevation tile is requested while nothing new is evaluated
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN 60 s pass
- THEN no elevation tile requests have been sent between 2 s and 61 s
- AND at most 9 different elevation tiles of zoom 12 have been sent

#### Scenario: Held tiles of the previous location do not delay the new altitude
@android @ios @web
- GIVEN the terrain around Interlaken is:
  | part   | from   | to    | azimuths | height |
  | ground |        |       |          | 500 m  |
  | band   | -20 km | -5 km |          | 1200 m |
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude …`
- WHEN every elevation tile is answered normally again
- AND the user pans the map to Lauterbrunnen
- THEN `#details-altitude` shows `Altitude 1200 m`
- WHEN the held requests to `tiles.mapterhorn.com` are answered
- THEN `#details-altitude` shows `Altitude 1200 m`

### Requirement: ELEV-11 Determined again
The altitude MUST be determined again when the crosshair moves to another location (not on a zoom alone) and when the network returns (DOM-29). An unknown altitude MUST become known within 5 s of the network returning, without the user moving the map, when its tiles can now be fetched. A failed tile MUST NOT be retried in a loop: a location's altitude is evaluated once, and again only after the crosshair moves or the network returns; a tile that failed is requested again only as NET-10 allows.

#### Scenario: An unknown altitude becomes known within 5 s of the network returning
@android @ios @web
- GIVEN the device is offline
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude unknown`
- WHEN the device goes online
- AND 5 s pass
- THEN `#details-altitude` shows `Altitude 500 m`

#### Scenario: A failed altitude tile is not retried in a loop
@android @ios @web
- GIVEN the elevation tile `12/2137/1445` is answered with HTTP 500
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN 60 s pass
- THEN `#details-altitude` shows `Altitude unknown`
- AND at most 2 requests for the elevation tile `12/2137/1445` have been sent

#### Scenario: A zoom alone does not determine the altitude again, a move does
@android @ios @web
- GIVEN the elevation tile `12/2137/1445` is answered with HTTP 500
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude unknown`
- WHEN the elevation tile `12/2137/1445` is answered normally again
- AND the user performs the accessibility action `Zoom in` on `#map`
- THEN `#details-altitude` shows `Altitude unknown`
- WHEN the user drags the map 100 pt down
- THEN `#details-altitude` shows `Altitude 500 m`
