# platforms Specification

## Purpose

The fixture's second capability, for the self-tests of tools/: OFF-1, AND-1, WEB-1 and DATA-1.

## Requirements

### Requirement: OFF-1 Kept tiles (apps only)
The apps MUST keep the tiles they fetch.

#### Scenario: A browsed map tile is kept
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the device goes offline
- THEN the device has stored the map tile `12/2137/1445`

### Requirement: AND-1 Android version
The app MUST run on Android 10 and later.

#### Scenario: Manual check: the app runs on Android 10
@android
- GIVEN a phone with Android 10
- WHEN the user installs and opens the app
- THEN the map is shown

### Requirement: WEB-1 Browsers
Web: the website MUST run in current browsers.

#### Scenario: The page is not indexed
@web
- GIVEN the app is launched
- THEN the page's robots directive is `noindex, nofollow`

### Requirement: DATA-1 Map tiles
The map tiles MUST come from OpenTopoMap.

#### Scenario: The altitude at a tile corner is ready in under 0.1 ms
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-ELE`
- AND the timed view is 400 × 850 pt at map zoom 12 centred on 46.55886° N, 7.91016° E, at 2025-12-21 12:00
- WHEN the altitude at the timed view's centre is measured as `corner`
- THEN the measurement `corner` is less than 0.1 ms

#### Scenario: Map tiles come from OpenTopoMap
@android @ios @web
- GIVEN the app is launched
- THEN every request to `tile.opentopomap.org` has an address of the form `https://tile.opentopomap.org/<z>/<x>/<y>.png`
