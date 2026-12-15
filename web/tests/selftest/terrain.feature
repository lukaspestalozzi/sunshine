# The self-test of the steps of terrain, horizon and sun (openspec/STEPS.md 6.3: steps 20 to 24 and
# 202) and of the check of 4.7 on real terrain. Written by hand, in the generator's format; it runs
# against the stub page. The stage terrain-tiles asks for the elevation tiles 14/8549/5783,
# 12/2137/1445 and 10/534/361 around Interlaken and shows their answers as the browser decodes
# them; the stage terrain-horizons shows the stated horizons and sun that reach the page.
Feature: terrain

@web @stage-terrain-tiles
Scenario: The default terrain is a plain at 500 m
Given the app is launched
Then `#details-altitude` shows `200: 512 × 512 px, 500 m to 500 m`
And `#details-day-length` shows `200: 512 × 512 px, 500 m to 500 m`
And `#details-sunrise` shows `200: 512 × 512 px, 500 m to 500 m`

@web @stage-terrain-tiles
Scenario: A plain at another height before the launch
Given the terrain is a plain at 1200 m
And the app is launched
Then `#details-altitude` shows `200: 512 × 512 px, 1200 m to 1200 m`
And `#details-sunrise` shows `200: 512 × 512 px, 1200 m to 1200 m`

@web @stage-terrain-tiles
Scenario: A terrain given while the app runs answers the tiles asked for from then on
Given the app is launched
When the terrain is a plain at 2000.25 m
Then `#details-altitude` shows `200: 512 × 512 px, 500 m to 500 m`
When the user taps `#now-button`
Then `#details-altitude` shows `200: 512 × 512 px, 2000.25 m to 2000.25 m`
And `#details-day-length` shows `200: 512 × 512 px, 2000.25 m to 2000.25 m`

@web @fails-at-1
Scenario: A plain at a height that Terrarium cannot encode fails its step
Given the terrain is a plain at 40000 m

@web @stage-terrain-tiles
Scenario: A part without heights makes every tile that it touches unavailable
Given the terrain around Interlaken is:
| part       | from | to   | azimuths   | height |
| no heights | 5 km | 6 km | 0°–359.75° |        |
And the app is launched
Then `#details-altitude` shows `200: 512 × 512 px, 500 m to 500 m`
And `#details-day-length` shows `500`
And `#details-sunrise` shows `500`

@web @stage-terrain-tiles
Scenario: A ring without heights far away leaves the near tiles whole
Given the terrain around Interlaken is:
| part       | from  | to    | azimuths   | height |
| no heights | 20 km | 25 km | 0°–359.75° |        |
And the app is launched
Then `#details-altitude` shows `200: 512 × 512 px, 500 m to 500 m`
And `#details-day-length` shows `200: 512 × 512 px, 500 m to 500 m`
And `#details-sunrise` shows `500`

@web @stage-terrain-tiles
Scenario: A sector rises from the plain in the tiles that it touches
Given the terrain around Interlaken is:
| part   | from | to     | azimuths   | height |
| sector | 1 km | 1.3 km | 0°–359.75° | 1500 m |
And the app is launched
Then `#details-altitude` shows `200: 512 × 512 px, 500 m to 1500 m`
And `#details-day-length` shows `200: 512 × 512 px, 500 m to 1500 m`
And `#details-sunrise` shows `200: 512 × 512 px, 500 m to 1500 m`

@web @stage-terrain-tiles
Scenario: A band holds its height at every longitude
Given the terrain around Interlaken is:
| part   | from   | to  | azimuths | height |
| band   | -100 m | 0 m |          | 1500 m |
| ground |        |     |          | 600 m  |
| plain  |        |     |          | 500 m  |
And the app is launched
Then `#details-altitude` shows `200: 512 × 512 px, 500 m to 1500 m`
And `#details-sunrise` shows `200: 512 × 512 px, 500 m to 1500 m`

@web @stage-terrain-tiles
Scenario: The ground is the height within 5 m of the anchor
Given the terrain around Interlaken is:
| part   | from | to | azimuths | height |
| ground |      |    |          | 800 m  |
| plain  |      |    |          | 500 m  |
And the app is launched
Then `#details-altitude` shows `200: 512 × 512 px, 500 m to 800 m`
And `#details-sunrise` shows `200: 512 × 512 px, 500 m to 500 m`

@web @fails-at-1
Scenario: A sector without its distances fails its step
Given the terrain around Interlaken is:
| part   | from | to | azimuths  | height |
| sector | 1 km |    | 170°–190° | 1500 m |

@web @fails-at-1
Scenario: A part that step 21 does not know fails its step
Given the terrain around Interlaken is:
| part | from | to | azimuths | height |
| hill |      |    |          | 1500 m |

@web @stage-terrain-tiles
Scenario: The pinned tile set answers its tiles unchanged
Given the terrain is the pinned tile set `T-INT`
And the app is launched
Then `#details-altitude` shows `200: 512 × 512 px, 557.5 m to 1154.5 m`
And `#details-sunset` shows `111436 bytes`
And `#details-day-length` shows `200: 512 × 512 px, 557.5 m to 1817.5 m`
And `#details-sunrise` shows `200: 512 × 512 px, 558 m to 4052 m`

@web @stage-terrain-tiles
Scenario: Two pinned tile sets answer the tiles of both
Given the terrain is the pinned tile sets `T-INT-O` and `T-LAU`
And the app is launched
Then `#details-altitude` shows `200: 512 × 512 px, 557.5 m to 1154.5 m`
And `#details-sunrise` shows `200: 512 × 512 px, 558 m to 4052 m`

@web @stage-terrain-tiles @fails-at-3
Scenario: On real terrain a request for a tile outside the sets fails the scenario
Given the terrain is the pinned tile set `T-INT`
And the app is launched
When the user taps `#settings-button`

@web @stage-terrain-tiles
Scenario: On synthetic terrain every elevation tile is answered
Given the app is launched
When the user taps `#settings-button`
Then `#details-civil-dawn` shows `200: 512 × 512 px, 500 m to 500 m`

@web @fails-at-1
Scenario: A tile set that SETS.md does not name fails its step
Given the terrain is the pinned tile set `T-NOWHERE`

@web @fails-at-1
Scenario: The plural with one tile set fails its step
Given the terrain is the pinned tile sets `T-INT`

@web @stage-terrain-horizons
Scenario: Nothing is stated by default
Given the app is launched
Then `#details-azimuth` shows `seed: none`
And `#details-elevation` shows `seed: none`

@web @stage-terrain-horizons
Scenario: A complete horizon stated before the launch is in the seed
Given the horizon at Interlaken is complete at 12.5° in every direction
And the horizon at 78.2232° N, 15.6267° E is complete at -30° in every direction
And the app is launched
Then `#details-azimuth` shows `seed: 46.6863, 7.8632: 1440 angles; 0° 12.5, 10° 12.5, 80° 12.5, 90° 12.5, 90.25° 12.5, 100° 12.5, 180° 12.5, 350° 12.5 | 78.2232, 15.6267: 1440 angles; 0° -30, 10° -30, 80° -30, 90° -30, 90.25° -30, 100° -30, 180° -30, 350° -30`

@web @stage-terrain-horizons
Scenario: A horizon stated while the app runs reaches it through the hook and replaces the one of its position
Given the horizon at Interlaken is complete at 80° in every direction
And the app is launched
When the horizon at Interlaken is complete at 0° in every direction
Then `#details-azimuth` shows `hook: 46.6863, 7.8632: 1440 angles; 0° 0, 10° 0, 80° 0, 90° 0, 90.25° 0, 100° 0, 180° 0, 350° 0`

@web @stage-terrain-horizons
Scenario: A horizon by rows, later rows overriding earlier ones, with upper bounds
Given the horizon at Interlaken is:
| azimuths   | angle | upper |
| 0°–359.75° | -1°   |       |
| 80°–100°   | 10°   | 30°   |
| 90.25°     | 40°   |       |
| 350°–10°   | 5°    | 60°   |
And the app is launched
Then `#details-azimuth` shows `seed: 46.6863, 7.8632: 1440 angles; 0° 5 to 60, 10° 5 to 60, 80° 10 to 30, 90° 10 to 30, 90.25° 40, 100° 10 to 30, 180° -1, 350° 5 to 60`

@web @fails-at-1
Scenario: A horizon by rows that leave out a grid azimuth fails its step
Given the horizon at Interlaken is:
| azimuths   | angle | upper |
| 0°–359.5°  | 10°   |       |

@web @fails-at-1
Scenario: A horizon by rows at an azimuth off the grid fails its step
Given the horizon at Interlaken is:
| azimuths   | angle | upper |
| 0°–359.75° | 10°   |       |
| 90.1°      | 20°   |       |

@web @stage-terrain-horizons
Scenario: A sun stated before the launch is in the seed, and one stated later reaches the hook
Given the sun at the crosshair is at the azimuth 125° and the geometric elevation -0.2°
And the app is launched
Then `#details-elevation` shows `seed: azimuth 125°, elevation -0.2°`
When the sun at the crosshair is at the azimuth 90.1° and the geometric elevation 30°
Then `#details-elevation` shows `hook: azimuth 90.1°, elevation 30°`

@web @fails-at-1
Scenario: A sun below the nadir fails its step
Given the sun at the crosshair is at the azimuth 90° and the geometric elevation -95°
