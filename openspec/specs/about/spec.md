# about Specification

## Purpose

The attribution on the map and the About section: credits, version and licence (spec/SPEC.md 3.11, ABOUT-1 to ABOUT-4).

## Requirements

### Requirement: ABOUT-1 Attribution on the map: lines and links
The map screen MUST credit its data sources in the attribution card with exactly two lines: `Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)`, with `OpenStreetMap` linking to https://www.openstreetmap.org/copyright, `OpenTopoMap` to https://opentopomap.org and `CC-BY-SA` to https://creativecommons.org/licenses/by-sa/3.0/; and `Elevation: © Mapterhorn and its sources`, with `Mapterhorn` linking to https://mapterhorn.com/attribution/.

#### Scenario: The card holds the two lines
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "First-run hint" is "dismissed"
- **WHEN** the app is launched
- **THEN** the text of "attribution" is "Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA) Elevation: © Mapterhorn and its sources"

#### Scenario: The card's links open their addresses
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **WHEN** the user taps the link "OpenStreetMap" in "attribution"
- **THEN** the link "https://www.openstreetmap.org/copyright" was opened outside the app
- **WHEN** the user taps the link "OpenTopoMap" in "attribution"
- **THEN** the link "https://opentopomap.org" was opened outside the app
- **WHEN** the user taps the link "CC-BY-SA" in "attribution"
- **THEN** the link "https://creativecommons.org/licenses/by-sa/3.0/" was opened outside the app
- **WHEN** the user taps the link "Mapterhorn" in "attribution"
- **THEN** the link "https://mapterhorn.com/attribution/" was opened outside the app
- **AND** "map-screen" is shown

### Requirement: ABOUT-1 Attribution on the map: shown and collapsed
At every launch the card MUST be shown expanded as the top card, and MUST collapse to the attribution button at the first map gesture, at the first tap on the map, or 5 s after it was shown, whichever comes first; the gesture or tap acts on the map as usual. The button has the accessible description `Map attribution`; a tap on it MUST show the card again, expanded, with the same rule. While the first-run hint is shown, it holds the two lines in place of the card (MAP-14).

#### Scenario: The card collapses to the button 5 s after launch
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **AND** "attribution" is shown
- **AND** "attribution-button" is not shown
- **WHEN** the clock advances by 4.9 s
- **THEN** "attribution" is shown
- **AND** "attribution" disappears within 0.2 s
- **AND** "attribution-button" is shown
- **AND** the accessible name of "attribution-button" is "Map attribution"

#### Scenario: The first map gesture collapses the card and moves the map
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "First-run hint" is "dismissed"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user drags the map by 100 pt right and 0 pt down
- **THEN** "attribution" is not shown
- **AND** "attribution-button" is shown
- **AND** the map centre is 46.6863, 7.8460 within 0.0005°

#### Scenario: The first tap on the map collapses the card and centres the map
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "First-run hint" is "dismissed"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the user taps the map at 100 pt right and 0 pt down from the crosshair
- **AND** the app settles
- **THEN** "attribution" is not shown
- **AND** "attribution-button" is shown
- **AND** the map centre is 46.6863, 7.8804 within 0.0005°

#### Scenario: Taps on the card and its links do not collapse it
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **WHEN** the user taps "attribution"
- **AND** the user taps the link "Mapterhorn" in "attribution"
- **AND** the clock advances by 2.0 s
- **THEN** "attribution" is shown
- **AND** "attribution-button" is not shown

#### Scenario: The button shows the card again for 5 s
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **AND** the clock advances by 6.0 s
- **AND** "attribution-button" is shown
- **WHEN** the user taps "attribution-button"
- **THEN** "attribution" is shown
- **AND** "attribution-button" is not shown
- **AND** "attribution" is still shown after 4.9 s
- **AND** "attribution" disappears within 0.2 s
- **AND** "attribution-button" is shown

#### Scenario: The card is shown expanded at every launch
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **AND** the clock advances by 6.0 s
- **AND** "attribution" is not shown
- **AND** the user closes the app
- **WHEN** the app is launched
- **THEN** "attribution" is shown
- **AND** "attribution-button" is not shown

#### Scenario: On the website the card is shown again after a reload
- **PLATFORMS** @web
- **GIVEN** the stored setting "First-run hint" is "dismissed"
- **AND** the app is launched
- **AND** the clock advances by 6.0 s
- **WHEN** the page is reloaded
- **THEN** "attribution" is shown

#### Scenario: The first-run hint holds the two lines in place of the card
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is freshly installed
- **WHEN** the app is launched
- **THEN** "first-run-hint" is shown
- **AND** the text of "first-run-hint" contains "Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA) Elevation: © Mapterhorn and its sources"
- **AND** "attribution" is not shown
- **AND** "attribution-button" is not shown

#### Scenario: With Sun & shade the hint is hidden and the button is shown
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is freshly installed
- **AND** the app is launched
- **AND** the user drags the map by 50 pt right and 0 pt down
- **WHEN** the user taps "overlay-option-sun-shade"
- **THEN** "first-run-hint" is not shown
- **AND** "attribution-button" is shown

#### Scenario: At zoom 5 and at zoom 17 the card or the button is visible
- **PLATFORMS** @android @ios @web
- **GIVEN** the stored setting "First-run hint" is "dismissed"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 5
- **AND** the app is launched
- **AND** "attribution" is shown
- **WHEN** the map is centred on 46.6863, 7.8632 at zoom 17
- **AND** the clock advances by 6.0 s
- **THEN** "attribution-button" is shown
- **AND** "attribution-button" lies inside the safe area

### Requirement: ABOUT-2 About section
The About section MUST show exactly these lines, in this order: `Sunshine <version name>`; `Licence: Apache-2.0`; the map data line of ABOUT-1; the elevation line of ABOUT-1; `Search: Photon by komoot, © OpenStreetMap contributors`; `Icons: Material Symbols (Apache License 2.0)`; `Font: Atkinson Hyperlegible Next and Mono (SIL Open Font License 1.1)`. Tapping the licence and the three attribution lines MUST open their addresses (ABOUT-2's table); the other lines are not links.

#### Scenario: The About lines in order
- **PLATFORMS** @android @ios @web
- **GIVEN** the app's version name is "0.1.0"
- **AND** the app is launched
- **WHEN** the user taps "settings-button"
- **AND** the user scrolls "settings-page" by 2000 pt
- **THEN** the text of "about-version" is "Sunshine 0.1.0"
- **AND** the text of "about-licence" is "Licence: Apache-2.0"
- **AND** the text of "about-map-attribution" is "Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)"
- **AND** the text of "about-elevation-attribution" is "Elevation: © Mapterhorn and its sources"
- **AND** the text of "about-search-attribution" is "Search: Photon by komoot, © OpenStreetMap contributors"
- **AND** the text of "about-icons" is "Icons: Material Symbols (Apache License 2.0)"
- **AND** the text of "about-font" is "Font: Atkinson Hyperlegible Next and Mono (SIL Open Font License 1.1)"
- **AND** "settings-section-about" lies above "about-version"
- **AND** "about-version" lies above "about-licence"
- **AND** "about-licence" lies above "about-map-attribution"
- **AND** "about-map-attribution" lies above "about-elevation-attribution"
- **AND** "about-elevation-attribution" lies above "about-search-attribution"
- **AND** "about-search-attribution" lies above "about-icons"
- **AND** "about-icons" lies above "about-font"

#### Scenario: The linked About lines open their addresses
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "about-licence"
- **THEN** the link "https://www.apache.org/licenses/LICENSE-2.0" was opened outside the app
- **WHEN** the user taps "about-map-attribution"
- **THEN** the link "https://www.openstreetmap.org/copyright" was opened outside the app
- **WHEN** the user taps "about-elevation-attribution"
- **THEN** the link "https://mapterhorn.com/attribution/" was opened outside the app
- **WHEN** the user taps "about-search-attribution"
- **THEN** the link "https://photon.komoot.io/" was opened outside the app
- **AND** "settings-page" is shown

#### Scenario: The version, icon and font lines are not links
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "about-version"
- **AND** the user taps "about-icons"
- **AND** the user taps "about-font"
- **THEN** no link was opened
- **AND** "settings-page" is shown

### Requirement: ABOUT-4 Licence
The code of each of the three implementations (the Android app, the iOS app and the website) MUST be licensed under the Apache License, version 2.0 (SPDX `Apache-2.0`). The map, elevation and search data, the icons and the fonts SHALL keep their own licences, credited in the About section.

#### Scenario: The About section names the licence
- **PLATFORMS** @android @ios @web
- **GIVEN** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** the text of "about-licence" is "Licence: Apache-2.0"
- **AND** the text of "about-icons" contains "Apache License 2.0"
- **AND** the text of "about-font" contains "SIL Open Font License 1.1"

#### Scenario: Manual check: the Android app's code is licensed under Apache-2.0
- **PLATFORMS** @android
- **GIVEN** the repository at the commit of the Android build
- **WHEN** the person opens the repository's licence file and the build files and source files under `android/`
- **THEN** the licence file holds the text of the Apache License, Version 2.0, every licence declaration of the Android code (build files, headers or notices) names `Apache-2.0` and no other licence, and the only other licences named under `android/` are those of the bundled icons (Apache License 2.0), fonts (SIL Open Font License 1.1) and third-party libraries

#### Scenario: Manual check: the iOS app's code is licensed under Apache-2.0
- **PLATFORMS** @ios
- **GIVEN** the repository at the commit of the iOS build
- **WHEN** the person opens the repository's licence file and the project and source files under `ios/`
- **THEN** the licence file holds the text of the Apache License, Version 2.0, every licence declaration of the iOS code names `Apache-2.0` and no other licence, and the only other licences named under `ios/` are those of the bundled icons (Apache License 2.0), fonts (SIL Open Font License 1.1) and third-party libraries

#### Scenario: Manual check: the website's code is licensed under Apache-2.0
- **PLATFORMS** @web
- **GIVEN** the repository at the commit of the website build
- **WHEN** the person opens the repository's licence file and the build and source files under `web/`
- **THEN** the licence file holds the text of the Apache License, Version 2.0, every licence declaration of the website's own code (build files, headers or notices) names `Apache-2.0` and no other licence, and the only other licences named under `web/` are those of the bundled icons (Apache License 2.0), fonts (SIL Open Font License 1.1) and third-party libraries
