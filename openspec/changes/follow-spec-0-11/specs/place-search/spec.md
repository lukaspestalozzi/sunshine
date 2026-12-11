# Spec Delta

## MODIFIED Requirements

### Requirement: SRCH-20 Saved places and saved answers
Every result Photon returns that SRCH-11 does not leave out MUST be saved on the device as a saved place, and every answer as a saved answer, empty answers included and whether or not it is shown, with what SRCH-17, SRCH-19, SRCH-21 and SRCH-28 need to show them later, also offline, and nothing more. Saved places and saved answers MUST be stored (STORE-1) until the user clears them (SRCH-29).

#### Scenario: Places and answers are saved and shown after a relaunch while offline
@android @ios @web
- GIVEN the search for `eig` is answered with these places:
  | osm       | lat      | lon     | key     | value       | type   | name         | city        | state      | countrycode |
  | N31664302 | 46.57763 | 8.00547 | natural | peak        |        | Eiger        | Grindelwald | Bern/Berne | CH          |
  | W1003     | 46.68377 | 7.84393 | highway | residential | street | Eigerstrasse | Unterseen   | Bern/Berne | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user searches for `eig`
- WHEN the app is closed
- AND the device goes offline
- AND the app is launched
- AND the user searches for `eiger`
- THEN the search results are:
  | title        | line                               | distance |
  | Eigerstrasse | street · Unterseen, Bern/Berne, CH | 1.5 km   |
  | Eiger        | peak · Grindelwald, Bern/Berne, CH | 16 km    |
- AND the app has saved exactly 2 places
- AND the app has saved an answer to `eig`

#### Scenario: An empty answer is saved and reused
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- AND the user searches for `xyz`
- AND the user taps `#search-back`
- WHEN the user searches for `xyz`
- AND 1 s passes
- THEN exactly 1 search request has been sent
- AND `#search-none-found` shows `No places found`
- AND the app has saved an answer to `xyz`

#### Scenario: A saved place keeps its area for the zoom on choosing it offline
@android @ios @web
- GIVEN the search for `big region` is answered with these places:
  | osm   | lat  | lon | key   | value  | name       | extent                   |
  | R9301 | 46.0 | 8.0 | place | region | Big Region | -12.0, 66.0, 28.0, 26.0 |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user searches for `big region`
- AND the user taps `#search-back`
- WHEN the device goes offline
- AND the user searches for `big`
- AND the user taps `#search-result-1`
- THEN the map centre is 46.0° N, 8.0° E
- AND the map zoom is 5
