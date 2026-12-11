# about Specification

## Purpose

How the app credits its data sources and states its licence: the attribution card and button on the map, the About section of the Settings page with its lines and links, and the licence of the code: spec/SPEC.md section 3.11, rules ABOUT-1, ABOUT-2 and ABOUT-4.

## Requirements

### Requirement: ABOUT-1 Attribution on the map
The map screen MUST credit its data sources in the attribution card with exactly these two lines and links: `Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)`, where `OpenStreetMap` links to https://www.openstreetmap.org/copyright, `OpenTopoMap` to https://opentopomap.org and `CC-BY-SA` to https://creativecommons.org/licenses/by-sa/3.0/; and `Elevation: © Mapterhorn and its sources`, where `Mapterhorn` links to https://mapterhorn.com/attribution/.

#### Scenario: The attribution card holds exactly the two lines
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN `#attribution` shows the lines:
  | line                                                                                 |
  | Map data: © OpenStreetMap contributors, SRTM \| Map style: © OpenTopoMap (CC-BY-SA) |
  | Elevation: © Mapterhorn and its sources                                              |

#### Scenario: Each link of the attribution card opens its address
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN the user taps `OpenStreetMap` in `#attribution`
- THEN the address `https://www.openstreetmap.org/copyright` is opened outside the app
- WHEN the user taps `OpenTopoMap` in `#attribution`
- THEN the address `https://opentopomap.org` is opened outside the app
- WHEN the user taps `CC-BY-SA` in `#attribution`
- THEN the address `https://creativecommons.org/licenses/by-sa/3.0/` is opened outside the app
- WHEN the user taps `Mapterhorn` in `#attribution`
- THEN the address `https://mapterhorn.com/attribution/` is opened outside the app
- AND `#attribution` is shown

### Requirement: ABOUT-1 Attribution on the map – shown at launch and collapsed
At every launch the card MUST be shown expanded as the top card, and MUST collapse to the attribution button at the first map gesture, at the first tap on the map, or 5 s after it was shown, whichever comes first; the gesture or tap MUST act on the map as usual.

#### Scenario: The card is shown at launch and collapses 5 s later
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN `#attribution` is shown
- AND `#attribution-button` is not shown
- WHEN the clock reaches 4.9 s
- THEN `#attribution` is shown
- WHEN the clock reaches 5.1 s
- THEN `#attribution` is not shown
- AND `#attribution-button` is shown

#### Scenario: The first map gesture collapses the card and moves the map
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user pans the map to Lauterbrunnen
- THEN `#attribution` is not shown
- AND `#attribution-button` is shown
- AND the map centre is Lauterbrunnen

#### Scenario: A double tap collapses the card and zooms the map
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- WHEN the user double-taps the map at 100 pt right of the crosshair
- THEN `#attribution` is not shown
- AND `#attribution-button` is shown
- AND the map zoom is 13 (±0.02)
- AND the map centre is 46.6863° N, 7.8718° E (±0.0002°)

#### Scenario: The first tap on the map collapses the card and centres the map
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps the map at 100 pt right of the crosshair
- THEN `#attribution` is not shown
- AND `#attribution-button` is shown
- AND the map centre is 46.6863° N, 7.88037° E (±0.0002°)
- AND the map zoom is 12

#### Scenario: Taps on the card and on the panel do not collapse it
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN the user taps `#attribution`
- AND the user taps `#details-toggle`
- THEN `#attribution` is shown
- AND `#attribution-button` is not shown

#### Scenario: Every launch shows the card again
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN the clock reaches 6 s
- THEN `#attribution-button` is shown
- WHEN the app is closed
- AND the app is launched
- THEN `#attribution` is shown
- AND `#attribution-button` is not shown

### Requirement: ABOUT-1 Attribution on the map – attribution button
The attribution button MUST have the accessible description `Map attribution`; a tap on it MUST show the card again, expanded, with the same rule for collapsing. While the first-run hint is shown, it MUST hold the two lines in place of the card (MAP-14). The layout MUST follow UI-14, UI-17 and UI-50.

#### Scenario: The attribution button is read as Map attribution
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN the clock reaches 6 s
- THEN the accessible name of `#attribution-button` is `Map attribution`
- AND `#attribution-button` shows the symbol `info`

#### Scenario: A tap on the button shows the card again for 5 s
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN the clock reaches 6 s
- AND the user taps `#attribution-button`
- THEN `#attribution` is shown
- AND `#attribution-button` is not shown
- WHEN the clock reaches 10.9 s
- THEN `#attribution` is shown
- WHEN the clock reaches 11.1 s
- THEN `#attribution` is not shown
- AND `#attribution-button` is shown

#### Scenario: A card shown again collapses at the next map gesture
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the clock reaches 6 s
- AND the user taps `#attribution-button`
- THEN `#attribution` is shown
- WHEN the user pans the map to Lauterbrunnen
- THEN `#attribution` is not shown
- AND `#attribution-button` is shown

#### Scenario: The first-run hint holds the attribution lines and links
@android @ios @web
- GIVEN the app is launched
- THEN `#first-run-hint` is shown
- AND `#attribution` is not shown
- AND `#attribution-button` is not shown
- WHEN the user taps `OpenStreetMap` in `#first-run-hint`
- THEN the address `https://www.openstreetmap.org/copyright` is opened outside the app
- WHEN the user taps `Mapterhorn` in `#first-run-hint`
- THEN the address `https://mapterhorn.com/attribution/` is opened outside the app

#### Scenario: The card or the button is visible at the lowest and the highest zoom
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 5
- THEN `#attribution` is fully visible
- WHEN the clock reaches 6 s
- THEN `#attribution-button` is fully visible
- WHEN the app is closed
- AND the app is launched showing Interlaken at map zoom 17
- THEN `#attribution` is fully visible
- WHEN the clock reaches 13 s
- THEN `#attribution-button` is fully visible

#### Scenario: After Got it the attribution button takes over from the hint
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#first-run-hint-got-it`
- THEN `#first-run-hint` is not shown
- AND `#attribution` is not shown
- AND `#attribution-button` is fully visible

#### Scenario: The attribution follows the hint when Sun & shade hides it
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user pans the map to Lauterbrunnen
- AND the user taps `#overlay-option-sun-shade`
- THEN `#first-run-hint` is not shown
- AND `#attribution` is not shown
- AND `#attribution-button` is fully visible
- WHEN the user taps `#overlay-option-off`
- THEN `#first-run-hint` is shown
- AND `#attribution-button` is not shown

### Requirement: ABOUT-2 About section
The About section MUST show exactly these lines, in this order (UI-27): `Sunshine <version name>` (AND-2, IOS-2, WEB-2); `Licence: Apache-2.0` (ABOUT-4); the map data line of ABOUT-1; the elevation line of ABOUT-1; `Search: Photon by komoot, © OpenStreetMap contributors`; `Icons: Material Symbols (Apache License 2.0)`; `Font: Atkinson Hyperlegible Next and Mono (SIL Open Font License 1.1)`.

#### Scenario: The About section shows its seven lines
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#about-version` shows `Sunshine <version>`
- AND `#about-licence` shows `Licence: Apache-2.0`
- AND `#about-map-attribution` shows `Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)`
- AND `#about-elevation-attribution` shows `Elevation: © Mapterhorn and its sources`
- AND `#about-search-attribution` shows `Search: Photon by komoot, © OpenStreetMap contributors`
- AND `#about-icons` shows `Icons: Material Symbols (Apache License 2.0)`
- AND `#about-font` shows `Font: Atkinson Hyperlegible Next and Mono (SIL Open Font License 1.1)`

#### Scenario: The About lines follow in their order
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-section-about` lies above `#about-version`
- AND `#about-version` lies above `#about-licence`
- AND `#about-licence` lies above `#about-map-attribution`
- AND `#about-map-attribution` lies above `#about-elevation-attribution`
- AND `#about-elevation-attribution` lies above `#about-search-attribution`
- AND `#about-search-attribution` lies above `#about-icons`
- AND `#about-icons` lies above `#about-font`

### Requirement: ABOUT-2 About section – links
Tapping an About line MUST open the address given for it: the licence line https://www.apache.org/licenses/LICENSE-2.0, the map attribution https://www.openstreetmap.org/copyright, the elevation attribution https://mapterhorn.com/attribution/ (Appendix A) and the search attribution https://photon.komoot.io/. The version, icon credit and font credit lines MUST NOT be links.

#### Scenario: Each linked About line opens its address
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#about-licence`
- THEN the address `https://www.apache.org/licenses/LICENSE-2.0` is opened outside the app
- WHEN the user taps `#about-map-attribution`
- THEN the address `https://www.openstreetmap.org/copyright` is opened outside the app
- WHEN the user taps `#about-elevation-attribution`
- THEN the address `https://mapterhorn.com/attribution/` is opened outside the app
- WHEN the user taps `#about-search-attribution`
- THEN the address `https://photon.komoot.io/` is opened outside the app
- AND `#settings-page` is shown

#### Scenario: The version and credit lines open nothing
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#about-version`
- AND the user taps `#about-icons`
- AND the user taps `#about-font`
- THEN no address has been opened outside the app
- AND `#settings-page` is shown

### Requirement: ABOUT-4 Licence
The code of each of the three implementations (the Android app, the iOS app and the website) MUST be licensed under the Apache License, version 2.0 (SPDX `Apache-2.0`). The map, elevation and search data, the icons and the fonts keep their own licences, credited in the About section.

#### Scenario: The app states its Apache-2.0 licence and links its text
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#about-licence` shows `Licence: Apache-2.0`
- WHEN the user taps `#about-licence`
- THEN the address `https://www.apache.org/licenses/LICENSE-2.0` is opened outside the app

#### Scenario: The data, icons and fonts are credited with their own licences
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#about-map-attribution` shows `Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)`
- AND `#about-icons` shows `Icons: Material Symbols (Apache License 2.0)`
- AND `#about-font` shows `Font: Atkinson Hyperlegible Next and Mono (SIL Open Font License 1.1)`
