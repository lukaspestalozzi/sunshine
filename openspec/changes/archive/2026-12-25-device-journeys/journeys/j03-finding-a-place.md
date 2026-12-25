## ADDED Requirements

### Requirement: FIND-1 Search page – journey
Apps: on a device the search pill MUST open `Search`, online or offline, with the field empty and focused and the keyboard shown.
Distances, bias and order MUST use the map centre at the time the page opened.

#### Scenario: Journey: Finding a place
@android @ios
- GIVEN every search is answered with these places:
  | osm | lat      | lon     | key     | value | name  | city        | state | countrycode |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger | Grindelwald | Bern  | CH          |
- AND the next request to `photon.komoot.io` is not answered
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#coordinates-label`
- THEN `#search-field` shows `Search places or coordinates`
- AND `#search-field` has the keyboard focus
- AND the on-screen keyboard is shown
- WHEN the user types `eiger`
- AND 1 s passes
- THEN `#search-notice` shows `Searching…`
- WHEN the held requests to `photon.komoot.io` are answered
- THEN `#search-notice` is not shown
- AND the search results are:
  | title | line                         | distance |
  | Eiger | peak · Grindelwald, Bern, CH | 16 km    |
- WHEN the user taps `#search-result-1`
- THEN `#search-page` is not shown
- AND the map centre is Eiger
- AND the map zoom is 13
- WHEN the user taps `#coordinates-label`
- THEN the recent entries are:
  | title | line                         |
  | Eiger | peak · Grindelwald, Bern, CH |
- WHEN the user types `2'632'479, 1'170'652`
- AND 1 s passes
- THEN the search results are:
  | title                | line        |
  | 2'632'479, 1'170'652 | coordinates |
- AND exactly 1 search request has been sent
- WHEN the user taps `#search-result-1`
- THEN the map centre is Interlaken
- WHEN the user searches for `46.5935, 7.9091`
- AND the user taps `#search-result-1`
- THEN the map centre is Lauterbrunnen
- WHEN the user searches for `46°41′10.7″ N, 7°51′47.5″ E`
- AND the user taps `#search-result-1`
- THEN the map centre is Interlaken
- AND `#coordinates-text` shows `46.6863° N, 7.8632° E`
- WHEN the user taps `#settings-button`
- AND the user chooses `Degrees, minutes, seconds` for `Coordinates`
- AND the user taps `#settings-back`
- THEN `#coordinates-text` shows `46°41′10.7″ N, 7°51′47.5″ E`
- WHEN the device goes offline
- AND the user searches for `eig`
- THEN `#search-notice` shows `Offline · showing saved places`
- AND the search results are:
  | title | distance |
  | Eiger | 16 km    |
- WHEN the user replaces the text of `#search-field` with `zzz`
- THEN `#search-none-found` shows `No places found`
- WHEN every search is answered with HTTP 500
- AND the device goes online
- AND the user replaces the text of `#search-field` with `eig`
- AND 1 s passes
- THEN `#search-notice` shows `Search unavailable · showing saved places`
- AND the search results are:
  | title |
  | Eiger |
- WHEN the user goes back
- THEN `#map-screen` is shown
- AND `#search-page` is not shown
- WHEN the user taps `#coordinates-label`
- THEN the recent entries are:
  | title | line                         |
  | eig   | search                       |
  | Eiger | peak · Grindelwald, Bern, CH |
- WHEN the user goes back
- AND the user taps `#settings-button`
- AND the user taps `#clear-saved-button`
- THEN `#clear-saved-message` shows `Saved places cleared`
- WHEN the user taps `#settings-back`
- AND the user taps `#coordinates-label`
- THEN `#search-recent-heading` is not shown
- AND `#search-recent-1` is not shown
