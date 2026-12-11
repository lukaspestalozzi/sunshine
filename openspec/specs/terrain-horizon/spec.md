# terrain-horizon Specification

## Purpose

The terrain horizon of spec section 3.5 (HOR-1 to HOR-10): the horizon profile on its 0.25° azimuth grid, the observer's eye, the elevation angle of terrain with curvature and refraction, the terrain and DEM zooms considered, the accuracy of the profile, incomplete horizons with their lower and upper bounds, unknown ground height, and when the horizon of the crosshair is computed.

## Requirements

### Requirement: HOR-1 Horizon profile
For a location, the horizon profile MUST give, for every azimuth on a 0.25° grid (0°, 0.25°, …, 359.75°; 1440 azimuths), the horizon angle: the largest elevation angle (HOR-3) of the terrain (HOR-4) seen from the observer's eye (HOR-2). Between grid azimuths it is taken as DOM-25 says.

#### Scenario: The highest terrain along a ray decides, not the nearest
@android @ios @web
- GIVEN the terrain around Interlaken is:
  | part   | from | to     | azimuths  | height |
  | ground |      |        |           | 500 m  |
  | sector | 1 km | 1.1 km | 160°–190° | at 15° |
  | sector | 3 km | 3.1 km | 160°–190° | at 25° |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Shade`
- AND the sun line is dashed

#### Scenario: A ridge in another direction does not block the sun
@android @ios @web
- GIVEN the terrain around Interlaken is:
  | part   | from | to     | azimuths  | height |
  | ground |      |        |           | 500 m  |
  | sector | 1 km | 1.1 km | 250°–290° | at 25° |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Sun`
- AND the sun line is solid

### Requirement: HOR-2 Observer's eye
The eye MUST be 1.7 m above the ground elevation at the location, interpolated bilinearly at zoom 14 as in ELEV-5, with the fallback of ELEV-4 (REF-46).

#### Scenario: Flat terrain seen from an eye 1.7 m above it
@android @ios @web
- GIVEN the case `ref-45`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The eye is 1.7 m above a ground of 100 m
@android @ios @web
- GIVEN the case `ref-46`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: HOR-3 Elevation angle of terrain
A terrain point of height h at ground distance d from the observer, along the great circle that leaves the observer in azimuth A (DOM-3), MUST appear at the elevation angle α of DOM-24, with h_eye the eye's height (HOR-2), and R and k of the earth model (DOM-3).

#### Scenario: A ridge 1000 m above the eye at 5 km appears at 11.29°
@android @ios @web
- GIVEN the case `ref-43`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: A peak 4000 m above the eye at 100 km appears at 1.90°
@android @ios @web
- GIVEN the case `ref-44`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Flat terrain lies at −0.039° from an eye 1.7 m above it
@android @ios @web
- GIVEN the case `ref-45`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The lowest possible horizon lies at −2.80°
@android @ios @web
- GIVEN the case `ref-56`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: HOR-4 Terrain considered and its resolution
The terrain MUST be considered from 5 m to 150 km from the observer. At distance d, the terrain height is the bilinear interpolation, at pixel centres as in ELEV-5, of zoom 14 for 5 m ≤ d < 1.5 km, zoom 12 for 1.5 km ≤ d < 6 km, zoom 11 for 6 km ≤ d < 25 km and zoom 10 for 25 km ≤ d ≤ 150 km, with the fallback of ELEV-4. Evaluating α at points along the ray at most half a pixel apart (of the zoom in use there, at the observer's latitude; ELEV-3) is the accepted approximation of the maximum.

#### Scenario: The flat horizon's highest sample about 5 km away is found
@android @ios @web
- GIVEN the case `ref-45`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Terrain out to 150 km sets the lowest possible horizon
@android @ios @web
- GIVEN the case `ref-56`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Terrain 140 km away blocks the low morning sun
@android @ios @web
- GIVEN the current time is 2025-12-21 08:20
- AND the terrain around Interlaken is:
  | part   | from   | to     | azimuths  | height |
  | ground |        |        |           | 500 m  |
  | sector | 140 km | 141 km | 110°–140° | at 3°  |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Shade`

#### Scenario: Terrain beyond 150 km is not considered
@android @ios @web
- GIVEN the current time is 2025-12-21 08:20
- AND the terrain around Interlaken is:
  | part   | from   | to     | azimuths  | height |
  | ground |        |        |           | 500 m  |
  | sector | 155 km | 156 km | 110°–140° | at 3°  |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Sun`

### Requirement: HOR-5 Accuracy of the profile
Any method that meets HOR-1 to HOR-8 and their tolerances is correct. Where all terrain data is available, each grid azimuth's angle MUST be within ±0.05° of the value defined by HOR-1 to HOR-4 (REF-43 to REF-45). The profile MUST be exact wherever it can decide the sun's visibility on some day of the year.

#### Scenario: A ridge just below the noon sun's upper edge leaves the sun shining
@android @ios @web
- GIVEN the terrain around Interlaken is:
  | part   | from | to     | azimuths  | height   |
  | ground |      |        |           | 500 m    |
  | sector | 1 km | 1.1 km | 160°–190° | at 19.5° |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Sun`

#### Scenario: A ridge just above the noon sun's upper edge casts shade
@android @ios @web
- GIVEN the terrain around Interlaken is:
  | part   | from | to     | azimuths  | height   |
  | ground |      |        |           | 500 m    |
  | sector | 1 km | 1.1 km | 160°–190° | at 20.5° |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Shade`

### Requirement: HOR-5 Accuracy of the profile – stopping early
At azimuths the sun never reaches, or at angles the sun never reaches at an azimuth, a profile MAY stop early and record only that the sun is always blocked there, or that terrain cannot block it there; the sunshine (section 3.6) MUST then be the same as with the full profile, also where terrain data is unavailable (REF-83).

#### Scenario: A profile that stops early still gives unknown, not shade, over unavailable tiles
@android @ios @web
- GIVEN the case `ref-83`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The low sun over unavailable tiles to the north-west is unknown
@android @ios @web
- GIVEN the current time is 2025-06-13 21:43
- AND the terrain around Interlaken is:
  | part       | from | to     | azimuths  | height |
  | ground     |      |        |           | 500 m  |
  | plain      |      |        |           | 0 m    |
  | no heights | 3 km | 151 km | 300°–320° |        |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Unknown`
- AND the sun line is dotted

### Requirement: HOR-6 Incomplete horizon: lower bound
A point of a ray is missing when a height its value needs lies in an unavailable tile (ELEV-4, ELEV-6). At an azimuth whose ray has missing points, the horizon MUST be incomplete unless HOR-7 makes it complete. Its angle is then a lower bound: the largest α of all available points of the ray up to 150 km, including those beyond the missing points; the ray MUST continue past missing data. The app MUST NOT assume flat terrain, a height of 0 m or any other default height in place of missing data.

#### Scenario: A near ridge makes the horizon complete despite unavailable data at 40 km
@android @ios @web
- GIVEN the case `ref-47`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The lower bound is the 2° of the available terrain before the gap
@android @ios @web
- GIVEN the case `ref-48`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Terrain beyond the gap raises the lower bound to 6°
@android @ios @web
- GIVEN the case `ref-49`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The lower bound over unavailable tiles beyond 3 km leaves the low sun unknown
@android @ios @web
- GIVEN the case `ref-83`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Terrain beyond missing data still blocks the sun
@android @ios @web
- GIVEN the current time is 2025-12-21 08:20
- AND the terrain around Interlaken is:
  | part       | from  | to    | azimuths  | height |
  | ground     |       |       |           | 500 m  |
  | no heights | 20 km | 25 km | 115°–135° |        |
  | sector     | 80 km | 81 km | 115°–135° | at 3°  |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Shade`

#### Scenario: Missing data is not replaced by a default height
@android @ios @web
- GIVEN the current time is 2025-12-21 08:20
- AND the terrain around Interlaken is:
  | part       | from  | to    | azimuths   | height |
  | ground     |       |       |            | 500 m  |
  | no heights | 20 km | 25 km | 0°–359.75° |        |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Unknown`
- AND the sun line is dotted

### Requirement: HOR-7 Incomplete horizon: upper bound
An incomplete azimuth MUST also have an upper bound: the largest angle at which terrain could appear at the distance of the ray's nearest missing point, d_gap, or beyond, if it rose to the height bound H there: upper = atan(max over d_gap ≤ d ≤ 150 km of (H − h_eye − d² × (1 − k) / (2R)) / d), with h_eye, R and k as in HOR-3, and H the height bound of DOM-25.

#### Scenario: The upper bound from unavailable data at 20 km is 12.09°
@android @ios @web
- GIVEN the case `ref-48`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Terrain beyond the gap leaves the upper bound at 12.09°
@android @ios @web
- GIVEN the case `ref-49`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The upper bound seen from an eye at 2500 m is 6.51°
@android @ios @web
- GIVEN the case `ref-51-horizon`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The sun above the upper bound 6.51° is sun
@android @ios @web
- GIVEN the case `ref-51-point`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The height bound H is 4810 m in the Alps and 8849 m elsewhere
@android @ios @web
- GIVEN the case `ref-52`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The upper bound over unavailable tiles beyond 3 km leaves the low sun unknown
@android @ios @web
- GIVEN the case `ref-83`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The noon sun above the upper bound of a far gap shines
@android @ios @web
- GIVEN the terrain around Interlaken is:
  | part       | from  | to    | azimuths  | height   |
  | ground     |       |       |           | 2498.3 m |
  | no heights | 60 km | 65 km | 165°–185° |          |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Sun`
- AND the sun line is solid

### Requirement: HOR-7 Incomplete horizon: upper bound – complete azimuths
When the upper bound is at or below the lower bound, the azimuth MUST be complete, and its angle exact. A complete azimuth's upper bound MUST equal its angle. The upper bound is never below the lower bound.

#### Scenario: A lower bound of 30° above the upper bound makes the azimuth complete
@android @ios @web
- GIVEN the case `ref-47`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: HOR-8 Unknown ground height
When the ground height at the location (HOR-2) cannot be obtained, there MUST be no profile; the sunshine at every instant and the sun periods of every day at that location are then unknown (DOM-26, PSUN-7).

#### Scenario: Without ground height at the crosshair the sunshine is unknown all day
@android @ios @web
- GIVEN the terrain around Interlaken is:
  | part       | from | to    | azimuths   | height |
  | no heights | 0 m  | 100 m | 0°–359.75° |        |
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude unknown`
- AND `#sunshine-headline` shows `Sunshine unknown`
- AND `#sun-state` shows `Unknown`
- AND the strip steps from 09:00 to 15:00 are unknown

### Requirement: HOR-9 Horizon limits
The horizon MUST be derived from the elevation data alone, a height field of the bare ground (PROD-6): overhangs, holes and arches in rock, trees and buildings are not part of it.

#### Scenario: On bare level ground nothing but terrain could block the noon sun
@android @ios @web
- GIVEN the terrain is a plain at 500 m
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Sun`
- AND the sun line is solid
- AND every request to `tiles.mapterhorn.com` has an address of the form `https://tiles.mapterhorn.com/<z>/<x>/<y>.webp`

### Requirement: HOR-10 When the horizon is computed
The horizon of the crosshair MUST be computed once the camera is at rest at a location (DOM-12; budget: PERF-5). It MUST be computed again when the crosshair rests at another location, unless a complete profile of that location is still kept (which profiles are kept is the agent's), and when the network returns (DOM-29) and the current profile is incomplete at some azimuth or the ground height was unknown.

#### Scenario: The horizon is computed only once the camera rests
@android @web
- GIVEN the app is launched showing Interlaken at map zoom 10
- WHEN 2 s pass
- AND the user starts dragging the map at the crosshair
- AND the user moves the finger 150 pt down
- THEN no elevation tile requests of zoom 13 and 14 have been sent between 2 s and 3 s
- AND no elevation tile requests of zoom 10 and 11 have been sent between 2 s and 3 s
- WHEN the user lifts the finger
- THEN at least 1 elevation tile request of zoom 14 has been sent between 3 s and 4 s

#### Scenario: The horizon is computed again when the crosshair rests at another location
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN 2 s pass
- AND the user pans the map to Lauterbrunnen
- THEN at least 1 elevation tile request of zoom 14 has been sent between 3 s and 60 s
- AND `#sunshine-headline` shows `Sunshine <start>–<end>` where:
  | placeholder | value    |
  | start       | any time |
  | end         | any time |

#### Scenario: An incomplete horizon is computed again when the network returns
@android @ios @web
- GIVEN every elevation tile of zoom 11 fails with a network error
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine unknown`
- WHEN the device goes offline
- AND every elevation tile of zoom 11 is answered normally again
- AND 2 s pass
- AND the device goes online
- AND 5 s pass
- THEN `#sunshine-headline` shows `Sunshine <start>–<end>` where:
  | placeholder | value    |
  | start       | any time |
  | end         | any time |

#### Scenario: A horizon whose ground height was unknown is computed when the network returns
@android @ios @web
- GIVEN the device is offline
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine unknown`
- WHEN 2 s pass
- AND the device goes online
- AND 5 s pass
- THEN at least 1 elevation tile request of zoom 14 has been sent between 3 s and 8 s
- AND `#sunshine-headline` shows `Sunshine <start>–<end>` where:
  | placeholder | value    |
  | start       | any time |
  | end         | any time |

### Requirement: HOR-10 When the horizon is computed – not computed again
The horizon MUST NOT be computed again when only the map zoom, the date or the time changes, when the network is lost, or when the network returns and the current profile is complete. When only the date or time changes, the existing profile MUST be used: no terrain data is read again (no DEM request and no stored tile read), and the sunshine for the new date or time is derived from the profile.

#### Scenario: Changing only the date, the time or the zoom requests no elevation tile
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN 2 s pass
- AND the user selects the date 2025-06-21
- AND the user selects the time 15:00
- AND the user performs the accessibility action `Zoom in` on `#map`
- AND 2 s pass
- THEN no elevation tile requests have been sent between 2 s and 6 s
- AND `#sunshine-headline` shows `Sunshine <start>–<end>` where:
  | placeholder | value    |
  | start       | any time |
  | end         | any time |

#### Scenario: A complete horizon is not computed again when the network is lost and returns
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN 2 s pass
- AND the device goes offline
- AND 2 s pass
- AND the device goes online
- AND 5 s pass
- THEN no elevation tile requests have been sent between 2 s and 10 s
- AND `#sunshine-headline` shows `Sunshine <start>–<end>` where:
  | placeholder | value    |
  | start       | any time |
  | end         | any time |

#### Scenario: Changing only the date, the time or the zoom computes no horizon
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN 2 s pass
- AND the user selects the date 2025-06-21
- AND the user selects the time 15:00
- AND the user performs the accessibility action `Zoom in` on `#map`
- AND 2 s pass
- THEN at least 1 horizon computation has started between 0 s and 1 s
- AND no horizon computations have started between 3 s and 6 s

#### Scenario: Changing only the date or the time reads no stored elevation tile
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- AND the app is closed
- AND the app is launched showing Interlaken at map zoom 12
- WHEN 2 s pass
- AND the user selects the date 2025-06-21
- AND the user selects the time 15:00
- AND 2 s pass
- THEN at least 1 stored elevation tile has been read between 1 s and 2 s
- AND no stored elevation tiles have been read between 4 s and 6 s
- AND no horizon computations have started between 4 s and 6 s
