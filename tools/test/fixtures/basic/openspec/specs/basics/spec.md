# basics Specification

## Purpose

The fixture's first capability, for the self-tests of tools/: PROD-1, DOM-4 and NET-3.

## Requirements

### Requirement: PROD-1 Sun at a point
The app MUST show whether the sun shines at a point.

#### Scenario: The map is shown at launch
@android @ios @web
- GIVEN the app is launched
- THEN `#map` is shown

#### Scenario: Stored settings are read at launch
@android @ios @web
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-toggle` is shown

#### Scenario: Manual check: the sun is seen on a device
@android @ios
- GIVEN a phone outdoors at noon
- WHEN the user opens the app
- THEN the headline names the sun

### Requirement: DOM-4 Default location
The default location MUST be the Alps overview.

#### Scenario: Interlaken at noon on 21 December
@android @ios @web
- GIVEN the case `ref-1`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: NET-3 Servers
The app MUST send requests only to these servers.

#### Scenario: No search is sent at launch
@android @ios @web
- GIVEN the app is launched
- WHEN 2 s pass
- THEN no request to `photon.komoot.io` has been sent
