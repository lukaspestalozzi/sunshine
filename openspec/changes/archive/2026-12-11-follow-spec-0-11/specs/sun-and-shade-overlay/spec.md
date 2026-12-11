# Spec Delta

## MODIFIED Requirements

### Requirement: SHADE-6 Agreement with the point's sunshine
For at least 99.5 % of the cells at map zoom 12 or more, and for at least 99 % of the cells at map zoom 11 to 12 (12 excluded), the state MUST equal the point sunshine state (PSUN-2) at the cell's sample point, evaluated with the sun position of SHADE-2, also when elevation tiles are unavailable; then only the cells whose state and point state read the same available elevation data count.

#### Scenario: The cell at the map centre of Interlaken agrees with the point's shade at 15:00
@android @ios @web
- GIVEN the case `ref-58-overlay`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: The cell at the map centre of Interlaken agrees with the point's sun at 12:00
@android @ios @web
- GIVEN the case `ref-59-overlay`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: At least 99.5 % of the cells at Lauterbrunnen agree with point sunshine
@android @ios @web
- GIVEN the case `ref-65`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Without elevation data the cells and the point are both unknown
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows unknown around (-16, -16) pt from the crosshair
- AND `#sun-state` shows `Unknown`
