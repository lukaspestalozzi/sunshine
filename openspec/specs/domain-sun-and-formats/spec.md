# domain-sun-and-formats Specification

## Purpose

The domain definitions of the sun, the horizon and the sunshine state, cells, online and offline, kept values and launches, units, locale-independent formats, rounding, special characters, and examples, tolerances and budgets: sections 2.5 to 2.9 of the spec (DOM-20 to DOM-35).

## Requirements

### Requirement: DOM-20 Sun position
For a position and an instant, the sun position MUST consist of the azimuth, the compass direction of the sun's centre, 0° = north, clockwise, in [0°, 360°), and the geometric elevation h, the angle of the sun's centre above the astronomical horizon, without refraction.
It MUST hold for an observer at sea level, ignoring terrain, within ±0.2° in azimuth and ±0.1° in elevation of the NOAA solar position algorithm (SUN-1; REF-1 to REF-5). It MUST need no data and no network.

#### Scenario: The sun position is known offline, its azimuth clockwise from north
@android @ios @web
- GIVEN the device is offline
- AND the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-azimuth` shows `Azimuth 47° NE`
- AND `#details-elevation` shows `Elevation -60.1°` with each number ±0.1

#### Scenario: The sun position ignores the terrain and the observer's height
@android @ios @web
- GIVEN the current time is 2025-12-21 08:20
- AND the terrain is a plain at 3000 m
- AND the horizon at Interlaken is complete at 30° in every direction
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 3000 m`
- AND `#details-azimuth` shows `Azimuth 126° SE`
- AND `#details-elevation` shows `Elevation 0.9°` with each number ±0.1

#### Scenario: Sun position at Interlaken at noon on 21 December
@android @ios @web
- GIVEN the case `ref-1`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Sun position at Interlaken on a summer afternoon in summer time
@android @ios @web
- GIVEN the case `ref-2`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Sun position at Interlaken just above the horizon
@android @ios @web
- GIVEN the case `ref-3`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Sun position at Interlaken below 0° geometric elevation
@android @ios @web
- GIVEN the case `ref-4`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Sun position at Interlaken in the middle of the night
@android @ios @web
- GIVEN the case `ref-5`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: DOM-21 Apparent elevation
The apparent elevation MUST be h + R(h) while h is above 0°, and exactly h while h is at or below 0°, with Sæmundsson's refraction in degrees R(h) = 1.02 / tan(h + 10.3 / (h + 5.11)) / 60, h and the tangent's argument in degrees; tolerance ±0.1° (REF-1 to REF-5).
It jumps by R(0°) = 0.483° (±0.001°) where h crosses 0°, a decided limitation (PSUN-5).

#### Scenario: No refraction is added below 0° geometric elevation
@android @ios @web
- GIVEN the current time is 2025-12-21 08:11
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-elevation` shows `Elevation -0.7°` with each number ±0.1

#### Scenario: Apparent elevation at Interlaken at noon on 21 December
@android @ios @web
- GIVEN the case `ref-1`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Apparent elevation on a summer afternoon in summer time
@android @ios @web
- GIVEN the case `ref-2`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Apparent and geometric elevation of the sun just above the horizon
@android @ios @web
- GIVEN the case `ref-3`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: No refraction below 0°: apparent equals geometric elevation
@android @ios @web
- GIVEN the case `ref-4`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Apparent elevation in the middle of the night
@android @ios @web
- GIVEN the case `ref-5`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: DOM-21 Apparent elevation – the elevation shown and compared
The elevation shown, and the elevation every terrain comparison uses (PSUN-2, SHADE-4), MUST be the apparent elevation.

#### Scenario: The elevation shown includes the refraction above 0°
@android @ios @web
- GIVEN the current time is 2025-12-21 08:20
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-elevation` shows `Elevation 0.9°` with each number ±0.1

#### Scenario: Terrain comparisons use the apparent elevation above a constant 10° horizon
@android @ios @web
- GIVEN the case `ref-21`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: DOM-22 Upper edge
The sun's upper edge MUST have the elevation apparent elevation + 0.266° (the sun's angular radius) and the azimuth of the sun's centre.
Sunshine MUST be decided by the upper edge everywhere: at the crosshair (PSUN-2), in overlay cells (SHADE-2) and for night (DOM-23).

#### Scenario: The upper edge decides the crosshair's sun period above a 10° horizon
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 10° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine 09:33–15:21` with each time ±1 min

#### Scenario: One sun period above a constant 10° horizon at Interlaken on 21 December
@android @ios @web
- GIVEN the case `ref-21`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The upper edge behind a peak at Interlaken at 15:00 on 21 December gives shade
@android @ios @web
- GIVEN the case `ref-58-point`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The upper edge at Interlaken at 12:00 on 21 December gives sun
@android @ios @web
- GIVEN the case `ref-59-point`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Interlaken has two sun periods on 21 December
@android @ios @web
- GIVEN the case `ref-60`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Lauterbrunnen has one short sun period on 21 December
@android @ios @web
- GIVEN the case `ref-61`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Interlaken has one long sun period on 21 June
@android @ios @web
- GIVEN the case `ref-62`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: DOM-23 Sun thresholds
Four thresholds MUST be applied as defined here, each under its own name, and MUST NOT be confused.
Above the horizon (below: otherwise) holds when the geometric elevation of the centre is at or above −0.833° (the upper edge on a sea-level mathematical horizon, with standard refraction); it is the criterion of sunrise and sunset, so it changes exactly at them (SUN-4), and of the day length (SUN-5).
Civil twilight: the centre crosses −6° geometric, for civil dawn and civil dusk (SUN-4).

#### Scenario: Sun events ignore the terrain and the observer's height
@android @ios @web
- GIVEN the terrain is a plain at 3000 m
- AND the horizon at Interlaken is complete at 30° in every direction
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-civil-dawn` shows `Civil dawn 07:35` with each time ±2 min
- AND `#details-sunrise` shows `Sunrise 08:10` with each time ±2 min
- AND `#details-sunset` shows `Sunset 16:43` with each time ±2 min
- AND `#details-civil-dusk` shows `Civil dusk 17:19` with each time ±2 min
- AND `#details-day-length` shows `Day length 8 h 33 min` with each number ±2

#### Scenario: Sun above the horizon although its shown elevation is negative
@android @ios @web
- GIVEN the case `ref-6`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Sun below the horizon six minutes earlier
@android @ios @web
- GIVEN the case `ref-7`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Civil dawn, sunrise, sunset and civil dusk at Interlaken on 21 June
@android @ios @web
- GIVEN the case `ref-8`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Civil dawn, sunrise, sunset and civil dusk at Interlaken on 21 December
@android @ios @web
- GIVEN the case `ref-9`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Sunrise and sunset at Interlaken at the March equinox
@android @ios @web
- GIVEN the case `ref-10`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Sunrise and sunset at Interlaken at the September equinox
@android @ios @web
- GIVEN the case `ref-11`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Sunrise and sunset on the day the clocks go forward
@android @ios @web
- GIVEN the case `ref-12`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Sunrise and sunset on the day the clocks go back
@android @ios @web
- GIVEN the case `ref-13`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Sunrise and sunset in Tokyo, in the device zone Asia/Tokyo
@android @ios @web
- GIVEN the case `ref-14`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Day length at Interlaken on 21 June
@android @ios @web
- GIVEN the case `ref-15`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Day length at Interlaken on 21 December
@android @ios @web
- GIVEN the case `ref-16`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: DOM-23 Sun thresholds – night
Night MUST hold when the upper edge is at or below 0°, i.e. the apparent elevation of the centre is at or below −0.266°; it is used by the strip (TIME-14), PSUN-7 and the state badge's `Night` (SUN-6).

#### Scenario: An instant above the horizon is night while the upper edge is below 0°
@android @ios @web
- GIVEN the current time is 2025-12-21 08:11
- AND the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Night`
- AND the sun line is dashed
- AND the strip step at 08:10 is night
- AND the strip step at 08:20 is sun

### Requirement: DOM-23 Sun thresholds – overlay night step
The overlay night step MUST hold when the upper edge at the computed area's reference point is below −3.5°; it is used by SHADE-5 and DEBUG-4, and for the dashed sun line and the `Night` badge while the crosshair's state is unknown or not computed yet (SUN-9, SUN-6).

#### Scenario: The overlay night step, not night, decides the badge and the sun line of an unknown state
@android @ios @web
- GIVEN the device is offline
- AND the current time is 2025-12-21 07:30
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Night`
- AND the sun line is dashed
- WHEN the user selects the time 08:05
- THEN `#sun-state` shows `Unknown`
- AND the sun line is dotted
- AND the strip step at 08:05 is night

#### Scenario: Overlay at night at map zoom 12 reads only the tiles that SHADE-5 allows
@android @ios @web
- GIVEN the case `ref-64-z12`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Overlay at night at map zoom 17 reads only the tiles that SHADE-5 allows
@android @ios @web
- GIVEN the case `ref-64-z17`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: DOM-23 Sun thresholds – night and the sunshine state
Shade at an instant that is not night is terrain shade. Where the app tells them apart (the strip, TIME-14), night MUST take precedence over the sunshine state.
Where the terrain horizon lies below 0°, e.g. on a summit, the upper edge can be above the horizon and at or below 0°: such an instant MUST be night on the strip while its sunshine state is sun, and a sun period of the headline (PSUN-6, PSUN-9) can include it. This is accepted.

#### Scenario: Night on the strip while the sunshine state above a horizon of -1.0° is sun
@android @ios @web
- GIVEN the current time is 2025-12-21 08:11
- AND the horizon at Interlaken is complete at -1.0° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN the strip step at 08:10 is night
- AND `#sun-state` shows `Sun`
- AND the sun line is solid
- AND `#sunshine-headline` shows `Sunshine <start>–<end>` where:
  | placeholder | value    | tolerance |
  | start       | 08:08    | ±3 min    |
  | end         | any time |           |

### Requirement: DOM-24 Horizon angle
The horizon angle at azimuth A MUST be the largest elevation angle α = atan((h − h_eye − d² · (1 − k) / (2R)) / d) of the terrain along the great circle that leaves the observer in azimuth A, from 5 m to 150 km, h taken from the DEM zoom for its distance d and h_eye being the eye height (HOR-1 to HOR-4). Reference values: REF-43 to REF-45.

#### Scenario: Horizon of a ridge 1000 m above the eye at 5 km, with curvature and refraction
@android @ios @web
- GIVEN the case `ref-43`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Horizon of a peak 4000 m above the eye at 100 km, with curvature and refraction
@android @ios @web
- GIVEN the case `ref-44`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Horizon of flat terrain seen from 1.7 m
@android @ios @web
- GIVEN the case `ref-45`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: DOM-24 Horizon angle – point and cell horizons
The point horizon (the horizon profile) MUST hold the horizon angle on HOR-1's azimuth grid. A cell's horizon MUST be the same angle in the one direction of the sun, with the data zooms of SHADE-3. The horizon MUST depend on the place only, never on the date or time.

#### Scenario: A change of the date reads no terrain again
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- AND 5 s pass
- WHEN the user selects the date 2025-06-21
- AND 1 s passes
- THEN no elevation tile requests have been sent between 6 s and 7 s

### Requirement: DOM-25 Complete and incomplete horizons
Where terrain data along a direction is unavailable, the horizon MUST carry bounds instead of a default (HOR-6, HOR-7, SHADE-4): the lower bound is the largest α of the available terrain, including terrain beyond the gap; the upper bound is the largest angle at which terrain rising to the height bound H could appear at the distance of the nearest gap or beyond.
It is complete with no gap, or with an upper bound at or below the lower bound; then angle, lower and upper bound are equal.

#### Scenario: Unavailable terrain gives the horizon bounds, not a default height
@android @ios @web
- GIVEN the current time is 2025-12-21 08:20
- AND the terrain around Interlaken is:
  | part       | from  | to    | azimuths   | height |
  | ground     |       |       |            | 500 m  |
  | no heights | 20 km | 25 km | 0°–359.75° |        |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Unknown`
- AND the strip step at 08:20 is unknown

#### Scenario: A near ridge at 30° makes the horizon complete despite unavailable data at 40 km
@android @ios @web
- GIVEN the case `ref-47`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Incomplete horizon with a lower bound of 2° and an upper bound from unavailable data at 20 km
@android @ios @web
- GIVEN the case `ref-48`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Terrain beyond the gap raises the lower bound of an incomplete horizon
@android @ios @web
- GIVEN the case `ref-49`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Upper bound of an incomplete horizon seen from an eye at 2500 m
@android @ios @web
- GIVEN the case `ref-51-horizon`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Horizon bounds where the tiles beyond 3 km to the north-west are unavailable
@android @ios @web
- GIVEN the case `ref-83`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: DOM-25 Complete and incomplete horizons – height bound
The height bound H MUST be 4810 m where the observer lies at latitudes 35° N to 72° N and longitudes 25° W to 35° E, bounds included, and 8849 m elsewhere (REF-52).

#### Scenario: Height bound H by region
@android @ios @web
- GIVEN the case `ref-52`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: DOM-25 Complete and incomplete horizons – between grid azimuths
Between two neighbouring grid azimuths of a profile (HOR-1; the last and 0° are neighbours), the angle and the lower bound MUST be interpolated linearly, the horizon MUST be complete only if both neighbours are, and the upper bound MUST be the larger of the two neighbours' upper bounds; at a grid azimuth only its own values count. Reference values: REF-47 to REF-52.

#### Scenario: A direction next to an incomplete grid azimuth is incomplete
@android @ios @web
- GIVEN the horizon at Interlaken is:
  | azimuths   | angle | upper |
  | 0°–359.75° | 0°    |       |
  | 173.5°     | 0°    | 30°   |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Unknown`
- AND the sun line is dotted

#### Scenario: Between grid azimuths the larger upper bound counts
@android @ios @web
- GIVEN the horizon at Interlaken is:
  | azimuths   | angle | upper |
  | 0°–359.75° | 0°    |       |
  | 173.25°    | 0°    | 25°   |
  | 173.5°     | 0°    | 10°   |
  | 173.75°    | 0°    | 25°   |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Unknown`
- AND the sun line is dotted

### Requirement: DOM-26 Sunshine state
At an instant, a place's sunshine state MUST be sun when the upper edge is above the horizon angle where the horizon is complete, or above the upper bound; shade when the upper edge is at or below the horizon angle, or at or below the lower bound where the horizon is incomplete; unknown when the horizon is incomplete and the upper edge is above its lower bound and at or below its upper bound, and at every instant when the place's ground height is unknown. Reference values: REF-50, REF-51.

#### Scenario: Between the bounds of an incomplete horizon the state is unknown
@android @ios @web
- GIVEN the horizon at Interlaken is:
  | azimuths   | angle | upper |
  | 0°–359.75° | 10°   | 30°   |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Unknown`
- AND the sun line is dotted

#### Scenario: Above the upper bound of an incomplete horizon the state is sun
@android @ios @web
- GIVEN the horizon at Interlaken is:
  | azimuths   | angle | upper |
  | 0°–359.75° | 10°   | 19.0° |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Sun`
- AND the sun line is solid

#### Scenario: At or below the lower bound of an incomplete horizon the state is shade
@android @ios @web
- GIVEN the horizon at Interlaken is:
  | azimuths   | angle | upper |
  | 0°–359.75° | 21.0° | 30°   |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Shade`
- AND the sun line is dashed

#### Scenario: An unknown ground height makes the state unknown
@android @ios @web
- GIVEN the device is offline
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Unknown`
- AND the sun line is dotted

#### Scenario: Point sunshine with an incomplete horizon: sun above the upper bound, unknown between the bounds
@android @ios @web
- GIVEN the case `ref-50-point`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Point sunshine is sun above the upper bound 6.51°
@android @ios @web
- GIVEN the case `ref-51-point`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Point state at Interlaken on 21 December at 15:00: shade behind a peak
@android @ios @web
- GIVEN the case `ref-58-point`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Point state at Interlaken on 21 December at 12:00: sun
@android @ios @web
- GIVEN the case `ref-59-point`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Point sunshine with the tiles beyond 3 km unavailable is unknown, not shade
@android @ios @web
- GIVEN the case `ref-83`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: DOM-26 Sunshine state – one rule for the crosshair and the cells
This one rule MUST decide the crosshair (PSUN-2) and every cell (SHADE-4). "Not computed yet" and `…` MUST be display states, meaning that the value is not known yet, which differs from unknown. Night (DOM-23) is the only state known without terrain.

#### Scenario: Night is known at once while the horizon is still being computed
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `…`
- AND the strip step at 12:00 is not computed
- AND the strip step at 02:00 is night
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#sun-state` shows `Sun`
- AND the strip step at 12:00 is sun

#### Scenario: Overlay cell with an incomplete horizon and the upper edge at 20.0° is sun
@android @ios @web
- GIVEN the case `ref-50-cell-sun`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Overlay cell with an incomplete horizon and the upper edge at 5.0° is unknown
@android @ios @web
- GIVEN the case `ref-50-cell-unknown`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: DOM-28 Cells and shade resolution
A cell MUST be a square of the map whose side is a number of pt on screen, so that its size on the ground depends on the map zoom and the latitude (DOM-5). Its state is decided at one sample point and applies to the whole cell. The shade resolution MUST set the cell side and the step of the overlay (SHADE-15, SET-11); the cells of `Sun & shade` are those of SHADE-1.

#### Scenario: The cell side stays the same number of pt at another map zoom
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | Day state        | on        |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- AND 5 s pass
- THEN `#debug-box` shows the lines:
  | line                             |
  | Day 144/144 steps, 4 pt / 10 min |
  | Area <w>×<h> pt, zoom 12.0       |
  | Reused 0 %                       |
  | Cache <cache>                    |
- WHEN the user double-taps the map at the crosshair
- THEN `#debug-box` shows the lines:
  | line                             |
  | Day 144/144 steps, 4 pt / 10 min |
  | Area <w>×<h> pt, zoom 13.0       |
  | Reused <reused> %                |
  | Cache <cache>                    |

### Requirement: DOM-29 Online and offline
The device MUST count as online while it has a working internet connection. "The network returns" MUST be the change from offline to online. These meanings apply in every section, also to resuming downloads (OFF-16).

#### Scenario: The network returning makes the unknown altitude known
@android @ios @web
- GIVEN the device is offline
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#offline-notice` shows `You are offline. Map tiles may be missing.`
- AND `#details-altitude` shows `Altitude unknown`
- WHEN the device goes online
- AND 5 s pass
- THEN `#offline-notice` is not shown
- AND `#details-altitude` shows `Altitude 500 m`

### Requirement: DOM-29 Online and offline – a network without internet access in the apps
In the apps, a connected network without internet access MUST count as offline.

#### Scenario: A network without internet access counts as offline until internet returns
@android @ios
- GIVEN the device is connected to a network without internet access
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#offline-notice` shows `You are offline. Map tiles may be missing.`
- AND `#details-altitude` shows `Altitude unknown`
- WHEN the device goes online
- AND 5 s pass
- THEN `#offline-notice` is not shown
- AND `#details-altitude` shows `Altitude 500 m`

### Requirement: DOM-29 Online and offline – the website
Web: online and offline MUST be what the browser reports.

#### Scenario: The website follows the browser's online state
@web
- GIVEN the device is connected to a network without internet access
- AND the app is launched
- THEN `#offline-notice` is not shown
- WHEN the device goes offline
- THEN `#offline-notice` shows `You are offline. Map tiles may be missing.`

### Requirement: DOM-30 Kept values and launches
A value kept while the app runs MUST be kept across screen rotation, visits to pages and returns from the background, but not across launches.

#### Scenario: The selected time is kept across rotation, pages and the background, not across launches
@android @ios @web
- GIVEN the app is launched
- WHEN the user selects the time 15:00
- AND the device is rotated to landscape
- AND the user taps `#settings-button`
- AND the user goes back
- AND the app goes to the background
- AND the app returns to the foreground
- THEN `#selected-time` shows `15:00`
- WHEN the app is closed
- AND the app is launched
- THEN `#selected-time` shows `12:00`

### Requirement: DOM-30 Kept values and launches – stored values in the apps
In the apps, a kept (stored) value MUST be kept in the app's persistent storage across restarts, updates and device restarts, and MUST NOT be removed when the cache is cleared (STORE-1).

#### Scenario: A stored value survives a device restart and a cleared cache
@android @ios
- GIVEN the app is launched
- WHEN the user taps `#details-toggle`
- AND the app is closed
- AND the device restarts
- AND the app's cache is cleared
- AND the app is launched
- THEN `#details` is shown

#### Scenario: A stored value survives an app update
@android @ios
- GIVEN the app is launched
- WHEN the user taps `#details-toggle`
- AND the app is closed
- AND the app is updated to a newer version
- AND the app is launched
- THEN `#details` is shown

### Requirement: DOM-30 Kept values and launches – stored values on the website
Web: a kept (stored) value MUST be kept in the browser's storage for the site until the user clears the site's data.

#### Scenario: The website keeps a stored value until the site's data is cleared
@web
- GIVEN the app is launched
- WHEN the user taps `#details-toggle`
- AND the user reloads the page
- THEN `#details` is shown
- WHEN the app is closed
- AND the app is launched
- THEN `#details` is shown
- WHEN the app is closed
- AND the user clears the app's data
- AND the app is launched
- THEN `#details` is not shown

### Requirement: DOM-30 Kept values and launches – launches and the background in the apps
In the apps, a launch MUST be a start of the app by the user that is not a restoration by the platform (UI-7, UI-8), and going to the background MUST be the app leaving the screen: home, another app or the screen turning off.

#### Scenario: A recreation by the platform is not a launch
@android @ios
- GIVEN the app is launched
- WHEN the user selects the time 15:00
- AND the app goes to the background
- AND the platform ends the app in the background
- AND the app returns to the foreground
- THEN `#selected-time` shows `15:00`
- WHEN the app is closed
- AND the app is launched
- THEN `#selected-time` shows `12:00`

#### Scenario: Leaving the screen or turning it off is going to the background
@android @ios
- GIVEN the app's location access is precise
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN the app is receiving position updates
- WHEN the app goes to the background
- THEN the app is not receiving position updates
- WHEN the app returns to the foreground
- THEN the app is receiving position updates
- WHEN the screen turns off
- THEN the app is not receiving position updates

### Requirement: DOM-30 Kept values and launches – launches and the background on the website
Web: every page load MUST be a launch, and going to the background MUST be the page becoming hidden or being closed.

#### Scenario: A reload is a launch
@web
- GIVEN the app is launched
- WHEN the user selects the time 15:00
- AND the user reloads the page
- THEN `#selected-time` shows `12:00`

#### Scenario: A hidden page is in the background
@web
- GIVEN the app's location access is precise
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN the app is receiving position updates
- WHEN the app goes to the background
- THEN the app is not receiving position updates
- WHEN the app returns to the foreground
- THEN the app is receiving position updates

### Requirement: DOM-31 Units
Sizes on screen MUST be given in pt, independent of pixel density: dp on Android, pt on iOS, CSS px on the web; a text that shows a size MUST say pt on every platform. Text sizes MUST be given in pt at the default text size (UI-47).

#### Scenario: A text that shows a size says pt on every platform
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-custom-resolution`
- THEN `#custom-sun-shade-cell-value` shows `2 pt`
- AND `#custom-sun-shade-step-value` shows `5 min`

#### Scenario: Sizes on screen do not change with the pixel density
@android @ios @web
- GIVEN the display has 3 pixels per pt
- AND the first-run hint has been dismissed
- AND the app is launched
- THEN `#settings-button` is 48 × 48 pt
- AND `#location-button` is 48 × 48 pt
- AND `#overlay-toggle` is 48 pt tall or more
- WHEN the user drags the time tape 70 pt left
- THEN `#selected-time` shows `13:00`

### Requirement: DOM-31 Units – other quantities
Angles MUST be given in degrees, azimuth 0° = north, clockwise; distances and heights in m and km; durations in ms, s, min and h; data sizes in MiB = 1 048 576 bytes (STORE-3), tile sizes as KiB or MB where stated; colours as #RRGGBB when opaque and #AARRGGBB with the alpha first. These are the units of the spec's quantities. A text in backticks carries its own units and MUST be shown as written (0.2), for example `7 days`.

#### Scenario: Angles, heights and durations are shown in degrees, m, h and min
@android @ios @web
- GIVEN the current time is 2025-12-21 08:20
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-azimuth` shows `Azimuth 126° SE`
- AND `#details-altitude` shows `Altitude 500 m`
- AND `#details-day-length` shows `Day length 8 h <minutes> min` where:
  | placeholder | value            |
  | minutes     | any whole number |

### Requirement: DOM-32 Locale-independent formats
Every number, date and time the app shows MUST look the same whatever the device's language and region, except inside the platform's own pickers and dialogs (UI-48): ASCII digits and a dot as decimal separator; no thousands separator, except the apostrophe ' (U+0027) between groups of LV95 metres; a hyphen-minus - before negative values, and never -0: a value that rounds to zero is shown without sign, and a hemisphere letter comes from the rounded value.

#### Scenario: Numbers look the same in a language with other number formats
@android @ios @web
- GIVEN the device's language is `Swedish (Sweden)`
- AND the current time is 2025-12-21 02:00
- AND the terrain is a plain at 1500 m
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 1500 m`
- AND `#details-elevation` shows `Elevation -60.1°` with each number ±0.1
- AND `#coordinates-text` shows `46.6863° N, 7.8632° E` with each number ±0.0001
- AND `#tape-progress` shows `100 %`

#### Scenario: A value that rounds to zero is shown without a sign
@android @ios @web
- GIVEN the terrain is a plain at -0.4 m
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 0 m`

#### Scenario: LV95 text with apostrophes as thousands separators
@android @ios @web
- GIVEN the case `ref-73-text`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Degrees, minutes and seconds text of Interlaken
@android @ios @web
- GIVEN the case `ref-77`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: DOM-32 Locale-independent formats – units and times
Every number, date and time the app shows MUST also follow these forms whatever the device's language and region: a space between a number and its unit, % included (568 m, 25 %), except °, ′ and ″, which follow the number directly; times as 24-hour HH:mm with leading zeros; dates as each section specifies.

#### Scenario: Times are shown in 24-hour form under a 12-hour clock setting
@android @ios @web
- GIVEN the device's 12-hour clock is on
- AND the current time is 2025-12-21 15:00
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#selected-time` shows `15:00`
- AND `#details-sunrise` shows `Sunrise 08:10` with each time ±2 min
- AND `#details-sunset` shows `Sunset 16:43` with each time ±2 min
- AND the time tape's hour labels are `0 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23`

#### Scenario: A time keeps its colon and leading zero in a language with other time formats
@android @ios @web
- GIVEN the device's language is `Finnish (Finland)`
- AND the current time is 2025-12-21 08:05
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#selected-time` shows `08:05`
- AND `#tape-progress` shows `100 %`

### Requirement: DOM-33 Rounding
Each section names one of these rules, which MUST be applied as defined: half up, ⌊x + 0.5⌋ at the given precision, so halves go towards +∞; half away from zero, halves go away from 0; nearest minute, 30 s and more round up, applied to the exact instant, never to a time first rounded to the second; down, ⌊x⌋ (truncation); up, ⌈x⌉.

#### Scenario: The current time is truncated to the minute, not rounded
@android @ios @web
- GIVEN the current time is 2025-12-21 12:00:30
- AND the app is launched
- THEN `#selected-time` shows `12:00`

### Requirement: DOM-33 Rounding – ties and times
Where a rule rounds or selects to the nearest value without naming a direction for halves, an exact tie of a continuous value MAY go either way. A number MUST be rounded as the decimal it stands for, as typed or as the shortest decimal that reads back as the same binary value, so that a decimal tie goes the way the rule names. Times MUST be rounded or truncated, as their rule says, to minutes of the wall clock in the device's zone, also where its offset has seconds.

#### Scenario: A time is truncated on the wall clock of a zone whose offset has seconds
@android @ios @web
- GIVEN the device's time zone is `Africa/Monrovia`
- AND the current time is 1971-06-01 12:00:10
- AND the app is launched
- THEN `#selected-time` shows `12:00`

### Requirement: DOM-34 Special characters
Texts MUST use exactly these characters where the sections show them: ° (U+00B0) in angles and coordinates; ′ and ″ (U+2032, U+2033) in DMS coordinates; ' (U+0027) as the LV95 thousands separator; · (U+00B7), with a space on each side, in search notices and second lines and region status lines; – (U+2013) in sun periods and for a debug value not yet known; … (U+2026) for a value or result being computed or requested; × (U+00D7) in the download estimate and debug areas.

#### Scenario: Values being requested show the ellipsis, and a sun period the en dash
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude …`
- AND `#sunshine-headline` shows `Sunshine …`
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#details-altitude` shows `Altitude 500 m`
- AND `#sunshine-headline` shows `Sunshine <start>–<end>` where:
  | placeholder | value    |
  | start       | any time |
  | end         | any time |

#### Scenario: A search notice uses the middle dot with a space on each side
@android @ios @web
- GIVEN the device is offline
- AND the app is launched
- WHEN the user taps `#coordinates-label`
- THEN `#search-notice` shows `Offline · showing saved places`

#### Scenario: A debug value not yet known is shown as an en dash
@android @ios @web
- GIVEN the stored settings are:
  | setting        | value     |
  | Day state      | on        |
  | First-run hint | dismissed |
- AND the app is launched
- WHEN 5 s pass
- THEN `#debug-box` shows the lines:
  | line          |
  | Day –         |
  | Area –        |
  | Reused –      |
  | Cache <cache> |

#### Scenario: Degrees, minutes and seconds text of Interlaken uses the prime and the double prime
@android @ios @web
- GIVEN the case `ref-77`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: DOM-35 Examples, tolerances and budgets
A number followed by (±x), in a rule or an example, MUST be met within x. In an example, a number or a text without a tolerance MUST match exactly, except that a value that depends on a detail left to the agent is met within that detail's bounds (PROJ-14).

#### Scenario: Each time of an example with a tolerance is met within it
@android @ios @web
- GIVEN the device's time zone is `America/New_York`
- AND the current time is 2025-03-09 12:00
- AND the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sunshine-headline` shows `Sunshine 00:56 UTC-5–13:23` with each time ±1 min

#### Scenario: A value left to the agent is met within the bounds of its detail
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched
- WHEN the user taps `#location-button`
- AND the device reports the position 46.6863° N, 7.8632° E
- THEN the position dot is fresh at 46.6863° N, 7.8632° E
- WHEN 19 s pass
- THEN the position dot is fresh at 46.6863° N, 7.8632° E
- WHEN 42 s pass
- THEN the position dot is old at 46.6863° N, 7.8632° E

### Requirement: DOM-35 Examples, tolerances and budgets – drawn output
In drawn output, unless a tolerance is stated, a position or a size MUST be met within ±0.5 pt and the colour of an anti-aliased, blurred or translucent pixel within ±8 per channel.

#### Scenario: A drawn size without a stated tolerance is met within half a pt
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN `#settings-button` is 48 × 48 pt
- AND `#location-button` is 48 × 48 pt

### Requirement: DOM-35 Examples, tolerances and budgets – budgets
Performance budgets MUST be met on the reference setup of PERF-1. "A mid-range phone" and "the reference phone" in a feature section MUST mean the platform's reference device of PERF-1.

#### Scenario: The sun position budget holds on the reference view
@android @ios @web
- GIVEN the timed view is 400 × 850 pt at map zoom 12 centred on Lauterbrunnen, at 2025-12-21 12:00
- WHEN the sun position, events and day length at the timed view's centre is measured as `sun`
- THEN the measurement `sun` is at most 5 ms
