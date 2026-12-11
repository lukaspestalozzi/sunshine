# Spec Delta

## MODIFIED Requirements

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
