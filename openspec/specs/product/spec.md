# product Specification

## Purpose

Covers the product principle of section 1.2 of the spec: what "sun" means in Sunshine (PROD-6), the sun's direct light under a clear sky, blocked only by terrain.

## Requirements

### Requirement: PROD-6 Clear sky, bare ground
"Sun" MUST mean the sun's direct light under a clear sky, blocked only by terrain. Clouds, weather, buildings and trees MUST NOT be considered.

#### Scenario: The sun shines where no terrain rises above the horizon
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Sun`
- AND the sun line is solid

#### Scenario: Terrain in the sun's direction alone makes shade
@android @ios @web
- GIVEN the horizon at Interlaken is:
  | azimuths   | angle | upper |
  | 0°–359.75° | 0°    |       |
  | 160°–190°  | 30°   |       |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Shade`
- AND the sun line is dashed

#### Scenario: Terrain away from the sun's direction does not make shade
@android @ios @web
- GIVEN the horizon at Interlaken is:
  | azimuths   | angle | upper |
  | 0°–359.75° | 0°    |       |
  | 250°–280°  | 30°   |       |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Sun`
- AND the sun line is solid

#### Scenario: A ridge of the elevation data in the sun's direction blocks the sun
@android @ios @web
- GIVEN the terrain around Interlaken is:
  | part   | from | to   | azimuths  | height |
  | ground |      |      |           | 500 m  |
  | sector | 1 km | 2 km | 160°–190° | at 30° |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Shade`
- AND the sun line is dashed
