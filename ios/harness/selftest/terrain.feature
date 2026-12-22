# The self-test of the steps 20 to 24 and 202 (STEPS 6.3, design D6.7). The stub reads what the app
# reads: `height <lat> <lon> <zoom>` requests the elevation tile there, decodes it and shows the
# height at the nearest pixel, `horizon <lat> <lon> <azimuth>` and `sun` show what the seam states
# (`SunshineAgent/Handlers/Terrain.swift`).
Feature: terrain

@ios
Scenario: The terrain is a plain at 500 m where nothing is stated, and horizon and sun are computed
Given the app is launched
When the stub does `height 46.6863 7.8632 14`
And the stub does `horizon 46.6863 7.8632 180`
And the stub does `sun`
Then `#stub-height` shows `500 m`
And `#stub-horizon` shows `computed`
And `#stub-sun` shows `computed`

@ios
Scenario: Step 20 gives every position the height, to 1/256 m
Given the terrain is a plain at 1234.6 m
And the app is launched
When the stub does `height 46.6863 7.8632 14`
Then `#stub-height` shows `1234.602 m`
When the stub does `height -33.9 151.2 10`
Then `#stub-height` shows `1234.602 m`

@ios
@expect-fail: found `4000 m`
Scenario: Step 20 is seen when the default plain is expected
Given the terrain is a plain at 4000 m
And the app is launched
When the stub does `height 46.6863 7.8632 14`
Then `#stub-height` shows `500 m`

@ios
Scenario: Step 21 gives each part its height, the first part that holds a position before the others
Given the terrain around Interlaken is:
  | part   | from   | to     | azimuths   | height                  |
  | ground |        |        |            | 600 m                   |
  | plain  |        |        |            | 700 m                   |
  | sector | 1 km   | 1.3 km | 0°–359.75° | at 30°                  |
  | sector | 0.5 km | 3 km   | 80°–100°   | 1000 m above the ground |
  | sector | 2 km   | 3 km   | 260°–280°  | 1800 m                  |
  | band   | 1 km   | 5 km   |            | 900 m                   |
  | band   | -100 m | 3 km   |            | 800 m                   |
And the app is launched
When the stub does `height 46.6863 7.8632 14`
Then `#stub-height` shows `600 m`
# 1.1 km to the east: the first sector, at 600 + 1100 · tan 30° + 0.1 m.
When the stub does `height 46.6863 7.877622 14`
Then `#stub-height` shows `1235.2 m` with each number ±2
# 2 km to the east: the second sector.
When the stub does `height 46.6863 7.889421 14`
Then `#stub-height` shows `1600 m`
# 2.5 km to the west: the third.
When the stub does `height 46.6863 7.830424 12`
Then `#stub-height` shows `1800 m`
# 4 km to the north: the first band. 300 m to the north: the second. 1.5 km to the south: the plain.
When the stub does `height 46.722273 7.8632 14`
Then `#stub-height` shows `900 m`
When the stub does `height 46.688998 7.8632 14`
Then `#stub-height` shows `800 m`
When the stub does `height 46.67281 7.8632 14`
Then `#stub-height` shows `700 m`

@ios
Scenario: Step 21 answers a tile that touches a part without heights with HTTP 500
Given the terrain around Interlaken is:
  | part       | from  | to    | azimuths   | height |
  | ground     |       |       |            | 500 m  |
  | no heights | 20 km | 25 km | 0°–359.75° |        |
And the app is launched
When the stub does `height 46.6863 7.8632 14`
Then `#stub-height` shows `500 m`
# 22 km to the north, and a tile of zoom 10 around the anchor, which reaches the part.
When the stub does `height 46.884151 7.8632 14`
Then `#stub-height` shows `HTTP 500`
When the stub does `height 46.6863 7.8632 8`
Then `#stub-height` shows `HTTP 500`

@ios
@expect-fail: found `1500 m`
Scenario: Step 21 is seen when the plain is expected
Given the terrain around Interlaken is:
  | part   | from  | to     | azimuths | height |
  | ground |       |        |          | 500 m  |
  | band   | 1 km  | 200 km |          | 1500 m |
And the app is launched
When the stub does `height 46.7313 7.8632 12`
Then `#stub-height` shows `500 m`

@ios
@expect-fail: has no part `sectors`
Scenario: Step 21 refuses a part that it does not know
Given the terrain around Interlaken is:
  | part    | from | to   | azimuths | height |
  | sectors | 1 km | 2 km | 80°–100° | 900 m  |
And the app is launched
Then `#now-button` is shown

@ios
Scenario: Step 22 serves the pinned tiles of the sets
Given the terrain is the pinned tile sets `T-INT` and `T-LAU`
And the app is launched
When the stub does `height 46.6863 7.8632 14`
Then `#stub-height` shows `568 m`
When the stub does `height 46.5935 7.9091 14`
Then `#stub-height` shows `785.625 m`

@ios
@expect-fail: requested the elevation tile 14/8551/5789, which is not in T-INT (STEPS 4.7)
Scenario: Step 22 fails the scenario for a tile outside the sets
Given the terrain is the pinned tile set `T-INT`
And the app is launched
When the stub does `height 46.5935 7.9091 14`
Then `#stub-height` is shown

@ios
Scenario: Step 23 states a horizon at a location and near it, and nowhere else
Given the horizon at Interlaken is complete at -1° in every direction
And the app is launched
When the stub does `horizon 46.6863 7.8632 0`
Then `#stub-horizon` shows `-1°`
When the stub does `horizon 46.6864 7.8631 359.75`
Then `#stub-horizon` shows `-1°`
When the stub does `horizon 46.6865 7.8632 0`
Then `#stub-horizon` shows `computed`

@ios
@expect-fail: found `80°`
Scenario: Step 23 is seen when another angle is expected
Given the app is launched
When the horizon at Interlaken is complete at 80° in every direction
And the stub does `horizon 46.6863 7.8632 180`
Then `#stub-horizon` shows `30°`

@ios
Scenario: Step 24 states a horizon by rows, later rows over earlier ones
Given the horizon at Interlaken is:
  | azimuths   | angle | upper |
  | 0°–359.75° | -1°   |       |
  | 165°–185°  | 10°   | 60°   |
  | 174°–174.5° | 40°  |       |
  | 90.25°     | 5.5°  |       |
  | 350°–10°   | 2°    |       |
And the app is launched
When the stub does `horizon 46.6863 7.8632 164.75`
Then `#stub-horizon` shows `-1°`
When the stub does `horizon 46.6863 7.8632 185`
Then `#stub-horizon` shows `10° to 60°`
When the stub does `horizon 46.6863 7.8632 174.5`
Then `#stub-horizon` shows `40°`
When the stub does `horizon 46.6863 7.8632 90.25`
Then `#stub-horizon` shows `5.5°`
When the stub does `horizon 46.6863 7.8632 0`
Then `#stub-horizon` shows `2°`

@ios
@expect-fail: found `10° to 60°`
Scenario: Step 24 is seen when a complete horizon is expected
Given the horizon at Interlaken is:
  | azimuths   | angle | upper |
  | 0°–359.75° | 10°   | 60°   |
And the app is launched
When the stub does `horizon 46.6863 7.8632 180`
Then `#stub-horizon` shows `10°`

@ios
@expect-fail: no row gives the horizon at 0.25°
Scenario: Step 24 refuses rows that leave an azimuth out
Given the horizon at Interlaken is:
  | azimuths   | angle |
  | 0°         | 10°   |
  | 0.5°–359.75° | 10° |
And the app is launched
Then `#now-button` is shown

@ios
Scenario: Step 202 states the sun, also while the app runs
Given the sun at the crosshair is at the azimuth 150° and the geometric elevation 20.5°
And the app is launched
When the stub does `sun`
Then `#stub-sun` shows `150° at 20.5°`
When the sun at the crosshair is at the azimuth 270° and the geometric elevation -0.8°
And the stub does `sun`
Then `#stub-sun` shows `270° at -0.8°`

@ios
@expect-fail: found `270° at -0.8°`
Scenario: Step 202 is seen when a computed sun is expected
Given the sun at the crosshair is at the azimuth 270° and the geometric elevation -0.8°
And the app is launched
When the stub does `sun`
Then `#stub-sun` shows `computed`
