# terrain Specification

## Purpose

The elevation data and its decoding, missing and unavailable tiles, the altitude of a position, and the terrain horizon with its bounds where data is missing: the rules TERR-1 to TERR-5 of section 2.2 of spec/SPEC.md.

## Requirements

### Requirement: TERR-1 Elevation data
The elevation source MUST be Mapterhorn (SRC-1), DEM zooms 10 to 14.
A pixel MUST hold the height at its centre: height = R·256 + G + B/256 − 32768 m, from the exact RGB values.
Tiles MUST be decoded without colour conversion, premultiplied alpha or resampling.

#### Scenario: Elevation tiles are requested from Mapterhorn at zooms 10 to 14 only
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN every request to `tiles.mapterhorn.com` has an address of the form `https://tiles.mapterhorn.com/<z>/<x>/<y>.webp`
- AND at least 1 elevation tile request of zoom 12 has been sent
- AND no elevation tile requests of zoom 0 to 9 have been sent
- AND no elevation tile requests of zoom 15 to 24 have been sent

#### Scenario: The altitude uses the fraction of a metre that the blue channel holds
@android @ios @web
- GIVEN the terrain is a plain at 1234.6 m
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 1235 m`

#### Scenario: The Terrarium decoding of three colours
@android @ios @web
- GIVEN the case `ref-25`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: TERR-1 Elevation data – pixel centres and interpolation
Pixel centres MUST lie at whole global pixel coordinates: at DEM zoom n, with N = 512 · 2^n, a position is at x = (λ + 180) / 360 · N − 0.5 and y = (1 − ln(tan φ + 1 / cos φ) / π) / 2 · N − 0.5.
A height between pixel centres MUST be the bilinear interpolation of the four surrounding ones, across tile borders and the 180° meridian.

#### Scenario: Heights are read across the 180° meridian
@android @ios @web
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing 46.6863° N, 179.9999° E at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`
- AND at least 1 request for the elevation tile `12/0/1445` has been sent
- AND no strip step is unknown

#### Scenario: Bilinear interpolation at pixel centres on a synthetic 2 × 2 tile
@android @ios @web
- GIVEN the case `ref-26`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The interpolation at the 180° meridian needs the tiles on both sides
@android @ios @web
- GIVEN the case `ref-27-antimeridian`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The interpolation needs one, two or four zoom-12 tiles
@android @ios @web
- GIVEN the case `ref-27-tiles`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The pinned zoom-12 tiles are interpolated at Interlaken, on flat ground
@android @ios @web
- GIVEN the case `ref-28`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The pinned zoom-12 tiles are interpolated at Kleine Scheidegg, on a pass
@android @ios @web
- GIVEN the case `ref-29`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The pinned zoom-12 tiles are interpolated at the point in the Lauterbrunnen valley where four tiles meet
@android @ios @web
- GIVEN the case `ref-30`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The pinned zoom-12 tiles are interpolated at the Jungfrau summit
@android @ios @web
- GIVEN the case `ref-31`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The pinned zoom-12 tiles are interpolated at the Eiger summit
@android @ios @web
- GIVEN the case `ref-32`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The pinned zoom-12 tiles are interpolated at the Finsteraarhorn summit
@android @ios @web
- GIVEN the case `ref-33`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The pinned zoom-12 tiles are interpolated at a sample point with a slope of 0°
@android @ios @web
- GIVEN the case `ref-34`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The pinned zoom-12 tiles are interpolated at Lauterbrunnen
@android @ios @web
- GIVEN the case `ref-35`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The pinned zoom-12 tiles are interpolated at Grindelwald
@android @ios @web
- GIVEN the case `ref-36`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The pinned zoom-12 tiles are interpolated at Mürren
@android @ios @web
- GIVEN the case `ref-37`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The pinned zoom-12 tiles are interpolated at a sample point with a slope of 12°
@android @ios @web
- GIVEN the case `ref-38`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The pinned zoom-12 tiles are interpolated at a sample point with a slope of 26°
@android @ios @web
- GIVEN the case `ref-39`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The pinned zoom-12 tiles are interpolated at a sample point with a slope of 41°
@android @ios @web
- GIVEN the case `ref-40`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The pinned zoom-12 tiles are interpolated at a sample point with a slope of 72°
@android @ios @web
- GIVEN the case `ref-41`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Four pinned pixels are decoded, indexed and interpolated at Interlaken
@android @ios @web
- GIVEN the case `ref-42-interlaken`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Four pinned pixels are decoded, indexed and interpolated at the Jungfrau summit
@android @ios @web
- GIVEN the case `ref-42-jungfrau`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Four pinned pixels are decoded, indexed and interpolated at Kleine Scheidegg
@android @ios @web
- GIVEN the case `ref-42-kleine-scheidegg`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Four pinned pixels are decoded, indexed and interpolated at a tile corner in the Lauterbrunnen valley
@android @ios @web
- GIVEN the case `ref-42-tile-corner`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: TERR-1 Elevation data – unavailable tiles
A tile that does not decode, is not 512 × 512 px, or holds a height below −1000 m or above 15383.5 m MUST be unavailable.

#### Scenario: A tile that does not decode is unavailable
@android @ios @web
- GIVEN every elevation tile of zoom 12 is answered with an undecodable file
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude unknown`

#### Scenario: A tile that is not 512 × 512 px is unavailable
@android @ios @web
- GIVEN every elevation tile of zoom 12 is answered with an image of 256 × 256 px
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude unknown`

#### Scenario: A tile that holds a height below −1000 m is unavailable
@android @ios @web
- GIVEN every elevation tile of zoom 12 is answered with a pixel of -1001 m
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude unknown`

#### Scenario: A tile that holds a height above 15383.5 m is unavailable
@android @ios @web
- GIVEN every elevation tile of zoom 12 is answered with a pixel of 15384 m
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude unknown`

#### Scenario: A tile that holds a height of −1000 m is available
@android @ios @web
- GIVEN every elevation tile of zoom 12 is answered with a pixel of -1000 m
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`

#### Scenario: A tile that holds a height of 15383.5 m is available
@android @ios @web
- GIVEN every elevation tile of zoom 12 is answered with a pixel of 15383.5 m
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`

### Requirement: TERR-2 Missing tiles
A 404 at zoom 13 or 14 MUST mean "not published": the whole tile is replaced by the next coarser published zoom, down to zoom 12, resampled bilinearly at its pixel centres.
A 404 at zoom 12 or coarser MUST mean open sea: the height there is 0 m.
This MUST be the only case in which a missing tile stands for a value.

#### Scenario: A 404 at zoom 14 is replaced by zoom 13
@android @ios @web
- GIVEN every elevation tile of zoom 14 is answered with HTTP 404
- AND the app is launched showing Interlaken at map zoom 12
- THEN at least 1 elevation tile request of zoom 13 has been sent
- AND the state badge is sun
- AND no strip step is unknown

#### Scenario: A 404 at zooms 13 and 14 is replaced by zoom 12
@android @ios @web
- GIVEN every elevation tile of zoom 13 and 14 is answered with HTTP 404
- AND the app is launched showing Interlaken at map zoom 12
- THEN the state badge is sun
- AND no strip step is unknown
- AND the strip steps from 09:35 to 15:20 are sun

#### Scenario: A 404 at zoom 12 is open sea at 0 m
@android @ios @web
- GIVEN every elevation tile of zoom 12 is answered with HTTP 404
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 0 m`

#### Scenario: A 404 at zoom 10 is open sea and leaves the horizon complete
@android @ios @web
- GIVEN every elevation tile of zoom 10 is answered with HTTP 404
- AND the app is launched showing Interlaken at map zoom 12
- THEN the state badge is sun
- AND no strip step is unknown

### Requirement: TERR-2 Missing tiles – other failures
Any other failure MUST make the tile unavailable, with no fallback.
A height that needs an unavailable tile MUST be unknown.

#### Scenario: A zoom-12 tile that fails makes the altitude unknown
@android @ios @web
- GIVEN every elevation tile of zoom 12 is answered with HTTP 403
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude unknown`

#### Scenario: A zoom-14 tile that fails is not replaced by a coarser zoom
@android @ios @web
- GIVEN every elevation tile of zoom 14 is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 12
- THEN no elevation tile requests of zoom 13 have been sent
- AND the state badge is unknown
- AND `#sunshine-headline` shows `Sunshine unknown`

#### Scenario: A zoom-10 tile that fails is not taken for open sea
@android @ios @web
- GIVEN every elevation tile of zoom 10 fails with a network error
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine unknown`

### Requirement: TERR-3 Altitude
The altitude at a position MUST be read at zoom 12.
Against swissALTI3D (2 m grid), it MUST be within ±1 m where the slope is below 10°, ±2 m at 10–30°, ±3 m at 30–45° and ±10 m above; on summits it MUST be between 10 m below and 1 m above the reference.

#### Scenario: The altitude needs no tile of another zoom than 12
@android @ios @web
- GIVEN every elevation tile of zoom 10 and 11 is answered with HTTP 500
- AND every elevation tile of zoom 13 and 14 is answered with HTTP 500
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`

#### Scenario: The app shows the altitude of Interlaken from the pinned tiles
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-INT`
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 568 m` with each number ±1

#### Scenario: The app shows the altitude of Kleine Scheidegg from the pinned tiles
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-KS`
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Kleine Scheidegg at map zoom 12
- THEN `#details-altitude` shows `Altitude 2061 m` with each number ±1

#### Scenario: The altitude at the 180° meridian reads zoom-12 tiles on both sides
@android @ios @web
- GIVEN the case `ref-27-antimeridian`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The altitude beyond the Web Mercator limit is unknown and reads no tile
@android @ios @web
- GIVEN the case `ref-27-beyond-limit`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The altitude reads only the zoom-12 tiles of its four pixel centres
@android @ios @web
- GIVEN the case `ref-27-tiles`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The altitude at Interlaken, on flat ground is within 1 m of swissALTI3D
@android @ios @web
- GIVEN the case `ref-28`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The altitude at Kleine Scheidegg, on a pass is within 1 m of swissALTI3D
@android @ios @web
- GIVEN the case `ref-29`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The altitude at the point in the Lauterbrunnen valley where four tiles meet is within 1 m of swissALTI3D
@android @ios @web
- GIVEN the case `ref-30`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The altitude at the Jungfrau summit is between 10 m below and 1 m above swissALTI3D
@android @ios @web
- GIVEN the case `ref-31`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The altitude at the Eiger summit is between 10 m below and 1 m above swissALTI3D
@android @ios @web
- GIVEN the case `ref-32`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The altitude at the Finsteraarhorn summit is between 10 m below and 1 m above swissALTI3D
@android @ios @web
- GIVEN the case `ref-33`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The altitude at a sample point with a slope of 0° is within 1 m of swissALTI3D
@android @ios @web
- GIVEN the case `ref-34`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The altitude at Lauterbrunnen is within 1 m of swissALTI3D
@android @ios @web
- GIVEN the case `ref-35`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The altitude at Grindelwald is within 1 m of swissALTI3D
@android @ios @web
- GIVEN the case `ref-36`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The altitude at Mürren is within 1 m of swissALTI3D
@android @ios @web
- GIVEN the case `ref-37`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The altitude at a sample point with a slope of 12° is within 2 m of swissALTI3D
@android @ios @web
- GIVEN the case `ref-38`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The altitude at a sample point with a slope of 26° is within 2 m of swissALTI3D
@android @ios @web
- GIVEN the case `ref-39`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The altitude at a sample point with a slope of 41° is within 3 m of swissALTI3D
@android @ios @web
- GIVEN the case `ref-40`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The altitude at a sample point with a slope of 72° is within 10 m of swissALTI3D
@android @ios @web
- GIVEN the case `ref-41`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The altitude at Interlaken is the interpolation of its four zoom-12 pixels
@android @ios @web
- GIVEN the case `ref-42-interlaken`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The altitude at the Jungfrau summit is the interpolation of its four zoom-12 pixels
@android @ios @web
- GIVEN the case `ref-42-jungfrau`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The altitude at Kleine Scheidegg is the interpolation of its four zoom-12 pixels
@android @ios @web
- GIVEN the case `ref-42-kleine-scheidegg`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The altitude at a tile corner in the Lauterbrunnen valley is the interpolation of its four zoom-12 pixels
@android @ios @web
- GIVEN the case `ref-42-tile-corner`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: TERR-4 Horizon
The horizon of a position MUST be, for each of 1440 azimuths (every 0.25°), the largest elevation angle atan((h − h_eye − d²(1 − k)/(2R)) / d) of the terrain along the great circle, for distances d from 5 m to 150 km.
The horizon MUST be seen from the ground itself, not from eye level: h_eye is the ground height at the position, read at zoom 14.
Only bare ground counts.

#### Scenario: A ridge towards the sun puts the crosshair in shade
@android @ios @web
- GIVEN the terrain around Interlaken is:
  | part   | from | to   | azimuths  | height |
  | sector | 5 km | 6 km | 150°–200° | at 40° |
- AND the app is launched showing Interlaken at map zoom 12
- THEN the state badge is shade

#### Scenario: A ridge away from the sun leaves the crosshair in sun
@android @ios @web
- GIVEN the terrain around Interlaken is:
  | part   | from | to   | azimuths  | height |
  | sector | 5 km | 6 km | 240°–290° | at 40° |
- AND the app is launched showing Interlaken at map zoom 12
- THEN the state badge is sun

#### Scenario: Terrain 100 km away belongs to the horizon
@android @ios @web
- GIVEN the terrain around Interlaken is:
  | part   | from   | to     | azimuths | height |
  | sector | 100 km | 101 km | 80°–100° | at 5°  |
- AND the sun at the crosshair is at the azimuth 90° and the geometric elevation 3°
- AND the app is launched showing Interlaken at map zoom 12
- THEN the state badge is shade
- WHEN the sun at the crosshair is at the azimuth 90° and the geometric elevation 8°
- AND the user selects the time 12:05
- THEN the state badge is sun

#### Scenario: Terrain beyond 150 km does not belong to the horizon
@android @ios @web
- GIVEN the terrain around Interlaken is:
  | part   | from   | to     | azimuths | height |
  | sector | 155 km | 160 km | 80°–100° | at 4°  |
- AND the sun at the crosshair is at the azimuth 90° and the geometric elevation 2°
- AND the app is launched showing Interlaken at map zoom 12
- THEN the state badge is sun

#### Scenario: The horizon is seen from the ground height itself
@android @ios @web
- GIVEN the case `ref-46`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: A near ridge at 30° is the horizon although data is unavailable at 40 km
@android @ios @web
- GIVEN the case `ref-47`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The largest angle of the available terrain is the angle of an incomplete azimuth
@android @ios @web
- GIVEN the case `ref-48`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Terrain at 30 km counts although data is missing at 20 km
@android @ios @web
- GIVEN the case `ref-49`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: An east-west ridge 1000 m high shades the plain 2741 m to its north
@android @ios @web
- GIVEN the case `ref-53`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: A peak 100 km towards the sun shades a cell with the upper edge at 1.80°
@android @ios @web
- GIVEN the case `ref-54-shade`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: A peak 100 km towards the sun leaves a cell in sun with the upper edge at 2.00°
@android @ios @web
- GIVEN the case `ref-54-sun`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: TERR-4 Horizon – zoom by distance
The terrain MUST be read at a zoom that depends on the distance; the overlay MUST read it the same way around the visible area: below 1.5 km at zoom 14, falling back as TERR-2 says; from 1.5 to 6 km at zoom 12; from 6 to 25 km at zoom 11; from 25 to 150 km at zoom 10.

#### Scenario: The horizon of the crosshair reads each zoom only within its distance
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN at most 9 different elevation tiles of zoom 14 have been sent
- AND at most 9 different elevation tiles of zoom 12 have been sent
- AND at most 20 different elevation tiles of zoom 11 have been sent
- AND at least 1 elevation tile request of zoom 11 has been sent
- AND at least 1 elevation tile request of zoom 10 has been sent
- AND no elevation tile requests of zoom 13 have been sent

#### Scenario: The overlay reads each zoom only within its distance of the visible area
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN at most 54 different elevation tiles of zoom 14 have been sent
- AND at most 12 different elevation tiles of zoom 12 have been sent
- AND at most 30 different elevation tiles of zoom 11 have been sent
- AND at most 169 different elevation tiles of zoom 10 have been sent
- AND no elevation tile requests of zoom 13 have been sent

### Requirement: TERR-4 Horizon – accuracy and interpolation
Where the data is complete, each azimuth MUST be within ±0.05° of this definition.
Any method that gives the same sunshine as the full profile is allowed, such as stopping where the sun can never be.
Between grid azimuths, angles MUST be interpolated linearly.

#### Scenario: Between two grid azimuths the horizon is interpolated linearly
@android @ios @web
- GIVEN the horizon at Interlaken is:
  | azimuths   | angle | upper |
  | 0°–359.75° | 0°    |       |
  | 90.25°     | 40°   |       |
- AND the sun at the crosshair is at the azimuth 90.125° and the geometric elevation 25°
- AND the app is launched showing Interlaken at map zoom 12
- THEN the state badge is sun
- WHEN the sun at the crosshair is at the azimuth 90.125° and the geometric elevation 15°
- AND the user selects the time 12:05
- THEN the state badge is shade

#### Scenario: The horizon of a ridge 1000 m above the observer at 5 km is within 0.05° of 11.29°
@android @ios @web
- GIVEN the case `ref-43`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The horizon of a peak 4000 m above the observer at 100 km is within 0.05° of 1.90°
@android @ios @web
- GIVEN the case `ref-44`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The horizon of flat terrain seen from the ground is 0°
@android @ios @web
- GIVEN the case `ref-45`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: A horizon far below 0° is kept, out to 150 km
@android @ios @web
- GIVEN the case `ref-56`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: TERR-5 Incomplete horizon
Where data is missing along a ray, the ray MUST go on past the gap.
The direction then MUST have a lower bound, the largest angle of the terrain that is available, and an upper bound, the largest angle that terrain rising to the height bound H could reach where data is missing.
A direction MUST be complete when its upper bound is at or below its lower bound.

#### Scenario: Terrain beyond a gap sets the lower bound, and the gap the upper bound
@android @ios @web
- GIVEN the terrain around Interlaken is:
  | part       | from  | to    | azimuths   | height |
  | no heights | 20 km | 25 km | 0°–359.75° |        |
  | sector     | 70 km | 72 km | 0°–359.75° | at 8°  |
- AND the sun at the crosshair is at the azimuth 90° and the geometric elevation 3°
- AND the app is launched showing Interlaken at map zoom 12
- THEN the state badge is shade
- WHEN the sun at the crosshair is at the azimuth 90° and the geometric elevation 10°
- AND the user selects the time 12:05
- THEN the state badge is unknown
- WHEN the sun at the crosshair is at the azimuth 180° and the geometric elevation 30°
- AND the user selects the time 12:10
- THEN the state badge is sun

#### Scenario: A near ridge above the upper bound makes the horizon complete despite missing data
@android @ios @web
- GIVEN the terrain around Interlaken is:
  | part       | from  | to      | azimuths   | height |
  | sector     | 1 km  | 1.3 km  | 0°–359.75° | at 30° |
  | no heights | 40 km | 66.8 km | 0°–359.75° |        |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine none this day`
- AND the state badge is shade

#### Scenario: Missing terrain makes the day's sun periods unknown
@android @ios @web
- GIVEN the terrain around Interlaken is:
  | part       | from  | to    | azimuths   | height |
  | ground     |       |       |            | 500 m  |
  | no heights | 20 km | 25 km | 0°–359.75° |        |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine unknown`

#### Scenario: A direction whose upper bound lies below its lower bound of 30° is complete
@android @ios @web
- GIVEN the case `ref-47`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: An incomplete direction has the lower bound 2° and the upper bound 12.09°
@android @ios @web
- GIVEN the case `ref-48`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The ray goes on past the gap, and terrain beyond it raises the lower bound to 6°
@android @ios @web
- GIVEN the case `ref-49`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: An overlay cell above the upper bound of an incomplete horizon is in sun
@android @ios @web
- GIVEN the case `ref-50-cell-sun`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: An overlay cell between the bounds of an incomplete horizon is unknown
@android @ios @web
- GIVEN the case `ref-50-cell-unknown`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: A point is in sun above the upper bound and unknown between the bounds
@android @ios @web
- GIVEN the case `ref-50-point`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The upper bound is counted from the ground height at the position
@android @ios @web
- GIVEN the case `ref-51-horizon`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: A point is in sun above the upper bound 6.51°
@android @ios @web
- GIVEN the case `ref-51-point`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: At night an incomplete horizon gives shade, not unknown
@android @ios @web
- GIVEN the case `ref-83`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: TERR-5 Incomplete horizon – height bound
H MUST be 4810 m for positions within 35–72° N and 25° W–35° E, and 8849 m elsewhere.

#### Scenario: The height bound H by region
@android @ios @web
- GIVEN the case `ref-52`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: TERR-5 Incomplete horizon – between grid azimuths
Between grid azimuths, a direction MUST be complete only if both neighbours are; its upper bound MUST be the larger of theirs.

#### Scenario: Between a complete and an incomplete grid azimuth the direction is incomplete, with the larger upper bound
@android @ios @web
- GIVEN the horizon at Interlaken is:
  | azimuths   | angle | upper |
  | 0°–359.75° | 0°    |       |
  | 90.25°     | 0°    | 60°   |
- AND the sun at the crosshair is at the azimuth 90.1° and the geometric elevation 30°
- AND the app is launched showing Interlaken at map zoom 12
- THEN the state badge is unknown
- WHEN the sun at the crosshair is at the azimuth 89.9° and the geometric elevation 30°
- AND the user selects the time 12:05
- THEN the state badge is sun

### Requirement: TERR-5 Incomplete horizon – no ground height
Where the ground height at the position itself is unknown, there MUST be no horizon.

#### Scenario: Without the ground height at the crosshair there is no horizon
@android @ios @web
- GIVEN every elevation tile of zoom 14 is answered with HTTP 500
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`
- AND the state badge is unknown
- AND `#sunshine-headline` shows `Sunshine unknown`
