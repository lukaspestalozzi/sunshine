# product Specification

## Purpose

What Sunshine means by sun: direct light under a clear sky, blocked only by terrain (spec/SPEC.md section 1).

## Requirements

### Requirement: PROD-6 Clear sky, bare ground
"Sun" MUST mean the sun's direct light under a clear sky, blocked only by terrain. Clouds, weather, buildings and trees SHALL NOT be considered.

#### Scenario: Sun at noon on open terrain, whatever the weather
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at 568.0 m
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the state badge shows the state "sun"
- **AND** the text of "sun-state" is "Sun"
- **AND** the sun line is "solid"
- **AND** every request went to a server of NET-3

#### Scenario: Only terrain blocks the sun
- **PLATFORMS** @android @ios @web
- **GIVEN** every elevation tile is served as a flat tile at 500.0 m
- **AND** every elevation tile of zoom 12 is served as a flat tile at 1500.0 m
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the state badge shows the state "shade"
- **AND** the text of "sun-state" is "Shade"
- **AND** the sun line is "dashed"

#### Scenario: The sun periods of a day are those of a clear sky over the terrain
- **PLATFORMS** @android @ios @web
- **GIVEN** the horizon of every location is a complete 10.0° at every azimuth
- **AND** the current time is "2025-12-21 12:00"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the times in "sunshine-headline" are "09:33, 15:21" within 1 min
