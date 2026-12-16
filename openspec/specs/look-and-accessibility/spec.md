# look-and-accessibility Specification

## Purpose

The look and the accessibility of section 3.11 of `spec/SPEC.md` (LOOK-1 to LOOK-6): the colours and what each means, the typeface and the icons, the hatching of unknown, motion, the accessibility rules (touch targets, contrast, accessible names, status messages, zoom actions, text size) and the test ids with the states that tests read.

## Requirements

### Requirement: LOOK-1 Colours
The app MUST have a light appearance only. Its colours MUST carry meaning and MUST be used only for it: Paper #FFFFFF for every surface, Ink #14202B for text and icons, and Slate #4A5866 for secondary text.

#### Scenario: Surfaces are Paper and icons are Ink
@android @ios @web
- GIVEN the app is launched
- THEN the background of `#sun-panel` is #FFFFFF
- AND the background of `#coordinates-label` is #FFFFFF
- AND the background of `#first-run-hint` is #FFFFFF
- AND the foreground of `#settings-button` is #14202B
- AND the foreground of `#location-button` is #14202B
- WHEN the user taps `#settings-button`
- THEN the background of `#settings-page` is #FFFFFF

#### Scenario: Text is Ink
@android @ios @web
- GIVEN the app is launched
- THEN the foreground of `#sunshine-headline` is #14202B
- AND the foreground of `#coordinates-text` is #14202B
- AND the foreground of `#date-button` is #14202B
- WHEN the user taps `#settings-button`
- THEN the foreground of `#settings-title` is #14202B

#### Scenario: The appearance stays light when the device's dark mode is on
@android @ios @web
- GIVEN the device's dark mode is on
- AND the app is launched
- THEN the background of `#sun-panel` is #FFFFFF
- AND the foreground of `#settings-button` is #14202B
- AND the pixel at 100 pt left of the crosshair is #FFFFFF
- WHEN the user taps `#settings-button`
- THEN the background of `#settings-page` is #FFFFFF

### Requirement: LOOK-1 Colours – sun, shade and night
Sun #FFC400 MUST mean sun, and also what is selected and the primary action, always with Ink text or an Ink edge. Shade #3A6496 MUST mean terrain shade, and Night #0E1B2C night. Each MUST be used only for its meaning.

#### Scenario: The selected segment of the overlay toggle is Sun with Ink text
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 10
- THEN the background of `#overlay-option-off` is #FFC400
- AND the foreground of `#overlay-option-off` is #14202B
- AND the background of `#overlay-option-sun-shade` is #FFFFFF
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the background of `#overlay-option-sun-shade` is #FFC400
- AND the foreground of `#overlay-option-sun-shade` is #14202B
- AND the background of `#overlay-option-off` is #FFFFFF

#### Scenario: Sun is drawn in Sun on the tape and in the sun symbol
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN the state badge is sun
- AND the strip step at 12:20 is sun
- AND the pixel at the time tape at 12:20 is #FFC400
- AND the pixel at the centre of `#sun-symbol` is #FFC400

#### Scenario: Terrain shade is drawn in Shade on the map, on the tape and in the legend
@android @ios @web
- GIVEN the terrain around Interlaken is:
  | part   | from | to   | azimuths   | height |
  | ground |      |      |            | 500 m  |
  | sector | 1 km | 3 km | 0°–359.75° | 4000 m |
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 15
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the state badge is shade
- AND the overlay shows shade in the whole visible area
- AND the pixel at (-8, -8) pt from the crosshair is #89A2C0 (±2 per channel)
- AND the pixel at the time tape at 12:20 is #3A6496
- AND the background of `#legend-shade-swatch` is #3A6496

#### Scenario: Night is drawn in Night on the tape and in the sun symbol
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the app is launched showing Interlaken at map zoom 12
- THEN the state badge is night
- AND the strip step at 02:20 is night
- AND the pixel at the time tape at 02:20 is #0E1B2C
- AND the pixel at the centre of `#sun-symbol` is #0E1B2C

### Requirement: LOOK-1 Colours – fog and hatch
Fog #E1E6EB MUST mean no tile, not computed yet and the ground of the unknown hatching, and Hatch #66717D the stripes of the unknown hatching. Each MUST be used only for its meaning.

#### Scenario: A map tile that is not available is Fog
@android @ios @web
- GIVEN the device is offline
- AND the app is launched showing Interlaken at map zoom 12
- THEN the pixel at 100 pt left of the crosshair is #E1E6EB
- AND the pixel at 100 pt right of the crosshair is #E1E6EB

#### Scenario: A step that is not computed yet is Fog on the tape and in the sun symbol
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- THEN the strip step at 12:20 is not computed
- AND the pixel at the time tape at 12:20 is #E1E6EB
- AND the sun symbol's fill is fog
- AND the pixel at the centre of `#sun-symbol` is #E1E6EB

#### Scenario: The swatch of unknown is Hatch stripes on Fog
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the hatching around the centre of `#legend-unknown-swatch` is #66717D on #E1E6EB

### Requirement: LOOK-1 Colours – positions and destructive actions
Here #D42A20 MUST mean the fresh position and destructive actions, and Stale #8A949E an old position. Each MUST be used only for its meaning.

#### Scenario: The position dot is Here while fresh and Stale when old, and the map has neither colour without it
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- THEN the map shows no pixel of the colour #D42A20
- AND the map shows no pixel of the colour #8A949E
- WHEN the device reports the position 46.6863° N, 7.8803° E
- THEN the position dot is fresh at 46.6863° N, 7.8803° E
- AND the pixel at the map position 46.6863° N, 7.8803° E is #D42A20
- WHEN 61 s pass
- THEN the position dot is old at 46.6863° N, 7.8803° E
- AND the pixel at the map position 46.6863° N, 7.8803° E is #8A949E

#### Scenario: The confirmation of a region's deletion is in Here
@android @ios
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#region-1-delete`
- THEN `#delete-dialog` is shown
- AND the foreground of `#delete-dialog-confirm` is #D42A20

### Requirement: LOOK-2 Type and icons
Text MUST be set in Atkinson Hyperlegible Next (the debug box in its Mono cut), and icons MUST be Material Symbols Rounded, both bundled with the app.

#### Scenario: The app's text is set in Atkinson Hyperlegible Next
@android @web
- GIVEN the app is launched
- THEN the text of `#sunshine-headline` is set in `Atkinson Hyperlegible Next`
- AND the text of `#coordinates-text` is set in `Atkinson Hyperlegible Next`
- AND the text of `#first-run-hint-text` is set in `Atkinson Hyperlegible Next`
- AND the text of `#date-button` is set in `Atkinson Hyperlegible Next`
- WHEN the user taps `#settings-button`
- THEN the text of `#settings-title` is set in `Atkinson Hyperlegible Next`
- AND the text of `#setting-coordinates` is set in `Atkinson Hyperlegible Next`

#### Scenario: The debug box is set in the Mono cut
@android @web
- GIVEN the stored settings are:
  | setting | value |
  | Timings | on    |
- AND the app is launched
- THEN `#debug-box` is shown
- AND the text of `#debug-box` is set in `Atkinson Hyperlegible Mono`

#### Scenario: Every icon of the map screen and of the pages is a Material Symbols Rounded symbol
@android @web
- GIVEN the app is launched
- THEN every icon on the screen is a `Material Symbols Rounded` symbol
- WHEN the user taps `#settings-button`
- THEN every icon on the screen is a `Material Symbols Rounded` symbol
- WHEN the user taps `#settings-back`
- AND the user taps `#coordinates-label`
- AND the user types `eig`
- THEN `#search-clear` is shown
- AND every icon on the screen is a `Material Symbols Rounded` symbol

#### Scenario: The location button shows its Material symbols by name
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched
- THEN `#location-button` shows the symbol `location_searching`
- WHEN the device reports the position Interlaken
- THEN `#location-button` shows the symbol `my_location`

#### Scenario: The bundled typefaces hold the characters of the app's texts
@android @ios @web
- GIVEN the app is launched
- THEN the bundled typeface `Atkinson Hyperlegible Next` has a glyph for every character of `Sunshine 10:09–14:51, 15:11–15:52 … Offline · © OpenStreetMap | 60 % Sun & shade 2 × 3 km (CC-BY-SA) UTC+5:30`
- AND the bundled typeface `Atkinson Hyperlegible Mono` has a glyph for every character of `Timings 0123456789.5 ms %`

#### Scenario: The bundled typeface holds the marks of coordinates
@android @ios @web
- GIVEN the app is launched
- THEN the bundled typeface `Atkinson Hyperlegible Next` has a glyph for every character of `46°49′05.5″ N, 8°13′39.0″ E 2'632'479, 1'170'652`

#### Scenario: Manual check: text and icons on iOS are the bundled typeface and symbols
@ios
- GIVEN the app on an iPhone, with the `Timings` debug switch on
- WHEN the user looks at the map screen, the Settings page and the Search page
- THEN all text of the app's own surfaces is set in Atkinson Hyperlegible Next, the debug box in Atkinson Hyperlegible Mono, and every icon is a Material Symbols Rounded symbol

### Requirement: LOOK-2 Type and icons – sizes and capitals
Body text MUST be at least 16 pt and no text below 12 pt; a label MUST NOT be set in capitals only.

#### Scenario: Body text is at least 16 pt and other text at least 12 pt
@android @web
- GIVEN the app is launched
- THEN the text of `#first-run-hint-text` is set in `Atkinson Hyperlegible Next` at least 16 pt
- AND the text of `#sunshine-headline` is set in `Atkinson Hyperlegible Next` at least 12 pt
- AND the text of `#coordinates-text` is set in `Atkinson Hyperlegible Next` at least 12 pt
- AND the text of `#date-button` is set in `Atkinson Hyperlegible Next` at least 12 pt
- AND the text of `#tape-progress` is set in `Atkinson Hyperlegible Next` at least 12 pt
- AND the text of `#attribution-map` is set in `Atkinson Hyperlegible Next` at least 12 pt

#### Scenario: Labels are written in mixed case, not in capitals only
@android @ios @web
- GIVEN the app is launched
- THEN `#now-button` shows `Now`
- AND `#overlay-option-off` shows `Off`
- AND `#first-run-hint-got-it` shows `Got it`
- AND `#details-toggle` shows `Details`
- WHEN the user taps `#settings-button`
- THEN `#settings-title` shows `Settings`
- AND `#settings-section-display` shows `Display`
- AND `#settings-section-map` shows `Map`
- AND `#settings-section-calculation` shows `Calculation`
- AND `#settings-section-storage` shows `Storage`
- AND `#settings-section-debug` shows `Debug`
- AND `#settings-section-about` shows `About`
- AND `#clear-saved-button` shows `Clear saved places`

#### Scenario: Manual check: text sizes on iOS
@ios
- GIVEN the app on an iPhone at the default text size
- WHEN the user looks at the map screen with the first-run hint, the Settings page and the Search page
- THEN body text, such as the first-run hint, is at least 16 pt, and no text of the app's own surfaces is below 12 pt

### Requirement: LOOK-2 Type and icons – native controls
Native controls and dialogs MUST keep the platform's own fonts and icons.

#### Scenario: Manual check: native controls and dialogs keep the platform's fonts and icons
@android @ios @web
- GIVEN the app on a device of the platform, freshly installed
- WHEN the user opens the date picker and the clock picker, and taps the location button
- THEN each control or dialog that the platform draws (in the apps the pickers and the permission dialog; on the web the browser's permission prompt) shows the platform's own font and icons, unchanged by the app

### Requirement: LOOK-3 Unknown hatching
One pattern of diagonal Hatch stripes on Fog MUST mean unknown everywhere: on the map, the tape and the legend. On the map it MUST be fixed to the terrain, continuous across cells and steps, and always distinguishable from shade.

#### Scenario: Unknown cells of the map are diagonal Hatch stripes on Fog
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows unknown in the whole visible area
- AND the hatching around 100 pt left of the crosshair is #A3AAB1 on #EDF0F3
- AND the hatching around 100 pt right of the crosshair is #A3AAB1 on #EDF0F3

#### Scenario: Unknown steps of the tape are diagonal Hatch stripes on Fog
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 12
- THEN the strip step at 12:00 is unknown
- AND the hatching around 24 pt right of the time tape's needle is #66717D on #E1E6EB

#### Scenario: The legend's row Unknown shows the same stripes
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#legend-unknown` shows `Unknown`
- AND the hatching around the centre of `#legend-unknown-swatch` is #66717D on #E1E6EB

#### Scenario: At the lowest opacity unknown is still striped and shade is still plain
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
  | Overlay opacity  | 20 %  |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows unknown around 100 pt left of the crosshair
- AND the hatching around 100 pt left of the crosshair is #E0E3E5 on #F9FAFB
- WHEN the user selects the time 02:00
- THEN the overlay shows shade around 100 pt left of the crosshair

### Requirement: LOOK-4 Motion
Motion MUST happen only in answer to the user: expanding the details, tap to centre, zooming by double tap, page transitions, and the waiting pulse of the location button. Each MUST end within 300 ms, except the pulse.

#### Scenario: The location button pulses only while it waits after a tap
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched
- THEN the location button's icon is steady
- WHEN the user taps `#location-button`
- THEN the location button is waiting
- AND the location button's icon is pulsing
- WHEN the user taps `#location-button`
- THEN the location button is idle
- AND the location button's icon is steady

#### Scenario: A page transition has ended 300 ms after the tap
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND 300 ms pass
- THEN `#settings-title` is fully visible
- WHEN the user taps `#settings-back`
- AND 300 ms pass
- THEN `#coordinates-label` is fully visible
- AND `#settings-page` is not shown

#### Scenario: A launch shows the stored view without a motion of the map
@android @ios @web
- GIVEN the app is launched showing Lauterbrunnen at map zoom 13
- THEN the map centre is Lauterbrunnen
- AND the map has drawn no frame with another camera since the launch

#### Scenario: Manual check: each motion ends within 300 ms and nothing moves by itself
@android @ios @web
- GIVEN the app on a device of the platform, with reduced motion off
- WHEN the user expands the details, taps the map to centre it, double-taps the map, and opens and leaves the Settings page
- THEN each of these motions ends within 300 ms, and nothing else on the screen moves without an input of the user, except the waiting pulse of the location button

### Requirement: LOOK-4 Motion – the wheel on the web
Web: zooming by the wheel MUST also be a motion in answer to the user, and MUST end within 300 ms.

#### Scenario: Manual check: a zoom by the mouse wheel ends within 300 ms
@web
- GIVEN the website in a desktop browser with a mouse, with reduced motion off
- WHEN the user turns the mouse wheel by one notch over the map
- THEN the map's zoom motion ends within 300 ms

### Requirement: LOOK-4 Motion – reduced motion
With reduced motion on, all of these motions MUST happen at once and the pulse MUST become a steady, dimmed icon.

#### Scenario: With reduced motion on, the waiting icon is steady and dimmed
@android @ios @web
- GIVEN the device's reduce-motion setting is on
- AND the app's location access is precise
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN the location button is waiting
- AND the location button's icon is dimmed

#### Scenario: With reduced motion on, a page and the details are in place at once
@android @ios @web
- GIVEN the device's reduce-motion setting is on
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-title` is fully visible
- WHEN the user taps `#settings-back`
- THEN `#coordinates-label` is fully visible
- AND `#settings-page` is not shown
- WHEN the user taps `#details-toggle`
- THEN `#details` is shown

### Requirement: LOOK-4 Motion – drags
Drags MUST follow the finger.

#### Scenario: The map has moved by the length of a drag
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user drags the map 100 pt down
- THEN the map centre is 46.698075° N, 7.8632° E (±0.0002°)

#### Scenario: The map follows the finger while the finger is still down
@android @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user starts dragging the map at the crosshair
- AND the user moves the finger 100 pt down
- THEN the map centre's latitude is between 46.6979° and 46.6983°
- WHEN the user moves the finger 100 pt up
- THEN the map centre's latitude is between 46.6861° and 46.6865°
- WHEN the user lifts the finger
- THEN the map centre's latitude is between 46.6861° and 46.6865°

### Requirement: LOOK-5 Accessibility
Touch targets MUST be at least 48 × 48 pt; links inside text at least 24 × 24 pt.

#### Scenario: The controls of the map screen are at least 48 × 48 pt to touch
@android @ios @web
- GIVEN the app is launched
- THEN `#settings-button` is at least 48 × 48 pt to touch
- AND `#location-button` is at least 48 × 48 pt to touch
- AND `#coordinates-label` is at least 48 × 48 pt to touch
- AND `#overlay-option-off` is at least 48 × 48 pt to touch
- AND `#overlay-option-sun-shade` is at least 48 × 48 pt to touch
- AND `#first-run-hint-got-it` is at least 48 × 48 pt to touch
- AND `#date-button` is at least 48 × 48 pt to touch
- AND `#selected-time` is at least 48 × 48 pt to touch
- AND `#now-button` is at least 48 × 48 pt to touch
- AND `#details-toggle` is at least 48 × 48 pt to touch

#### Scenario: The controls of the pages are at least 48 × 48 pt to touch
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-back` is at least 48 × 48 pt to touch
- AND `#setting-coordinates` is at least 48 × 48 pt to touch
- AND `#setting-keep-screen-on` is at least 48 × 48 pt to touch
- AND `#clear-saved-button` is at least 48 × 48 pt to touch
- WHEN the user taps `#settings-back`
- AND the user taps `#coordinates-label`
- AND the user types `eig`
- THEN `#search-back` is at least 48 × 48 pt to touch
- AND `#search-clear` is at least 48 × 48 pt to touch

#### Scenario: The attribution button and the time tape are at least 48 × 48 pt to touch
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- AND 6 s pass
- THEN `#attribution` is not shown
- AND `#attribution-button` is at least 48 × 48 pt to touch
- AND `#time-tape` is at least 48 × 48 pt to touch

#### Scenario: The controls of the Offline maps page are at least 48 × 48 pt to touch
@android @ios
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-offline-maps` is at least 48 × 48 pt to touch
- WHEN the user taps `#settings-offline-maps`
- THEN `#offline-back` is at least 48 × 48 pt to touch
- AND `#download-button` is at least 48 × 48 pt to touch
- AND `#region-1-delete` is at least 48 × 48 pt to touch

#### Scenario: The links of the attribution lines are at least 24 × 24 pt to touch
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN `#attribution` is shown
- AND `OpenStreetMap` is at least 24 × 24 pt to touch
- AND `OpenTopoMap` is at least 24 × 24 pt to touch
- AND `CC-BY-SA` is at least 24 × 24 pt to touch
- AND `Mapterhorn` is at least 24 × 24 pt to touch

### Requirement: LOOK-5 Accessibility – text contrast
Text contrast MUST be at least 7:1, except the destructive red, placeholders and disabled labels, and white on Shade, which MUST be at least 5:1.

#### Scenario: Text of the map screen has a contrast of at least 7:1
@android @ios @web
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN the contrast of the foreground of `#sunshine-headline` against its background is at least 7:1
- AND the contrast of the foreground of `#sun-state` against its background is at least 7:1
- AND the contrast of the foreground of `#coordinates-text` against its background is at least 7:1
- AND the contrast of the foreground of `#date-button` against its background is at least 7:1
- AND the contrast of the foreground of `#selected-time` against its background is at least 7:1
- AND the contrast of the foreground of `#now-button` against its background is at least 7:1
- AND the contrast of the foreground of `#overlay-option-off` against its background is at least 7:1
- AND the contrast of the foreground of `#overlay-option-sun-shade` against its background is at least 7:1
- AND the contrast of the foreground of `#first-run-hint-text` against its background is at least 7:1
- AND the contrast of the foreground of `#details-altitude` against its background is at least 7:1
- AND the contrast of the foreground of `#tape-progress` against its background is at least 7:1

#### Scenario: Text of the Settings page has a contrast of at least 7:1
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN the contrast of the foreground of `#settings-title` against its background is at least 7:1
- AND the contrast of the foreground of `#settings-section-display` against its background is at least 7:1
- AND the contrast of the foreground of `#setting-coordinates` against its background is at least 7:1
- AND the contrast of the foreground of `#setting-overlay-opacity-value` against its background is at least 7:1
- WHEN the user scrolls `#settings-page` until `#about-version` is in view
- THEN the contrast of the foreground of `#about-version` against its background is at least 7:1

#### Scenario: Text of the Search page has a contrast of at least 7:1
@android @ios @web
- GIVEN every search is answered with these places:
  | osm | lat      | lon     | key     | value | name  | city        | state | countrycode |
  | N1  | 46.57763 | 8.00547 | natural | peak  | Eiger | Grindelwald | Bern  | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN `#search-result-1-title` shows `Eiger`
- AND the contrast of the foreground of `#search-result-1-title` against its background is at least 7:1
- AND the contrast of the foreground of `#search-result-1-line` against its background is at least 7:1
- AND the contrast of the foreground of `#search-result-1-distance` against its background is at least 7:1
- AND the contrast of the foreground of `#search-attribution` against its background is at least 7:1

#### Scenario: The placeholder of the search field has a contrast of at least 5:1
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#coordinates-label`
- THEN `#search-field` shows `Search places or coordinates`
- AND the contrast of the foreground of `#search-field` against its background is at least 5:1

#### Scenario: The badge has a contrast of at least 5:1 in shade and of at least 7:1 at night
@android @ios @web
- GIVEN the horizon at Interlaken is complete at 80° in every direction
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Shade`
- AND the contrast of the foreground of `#sun-state` against its background is at least 5:1
- WHEN the user selects the time 02:00
- THEN `#sun-state` shows `Night`
- AND the contrast of the foreground of `#sun-state` against its background is at least 7:1

#### Scenario: A disabled label and the destructive red have a contrast of at least 5:1
@android @ios
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` is disabled
- AND the contrast of the foreground of `#download-button` against its background is at least 5:1
- WHEN the user taps `#region-1-delete`
- THEN the contrast of the foreground of `#delete-dialog-confirm` against its background is at least 5:1

### Requirement: LOOK-5 Accessibility – accessible names
A control without visible text MUST have a fixed accessible name, such as `Settings`, `My location`, `Map attribution`, `Search places`, `Show details`, `Back`, `Clear` or `Delete region`.

#### Scenario: The controls of the map screen have their accessible names
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- AND 6 s pass
- THEN the accessible name of `#settings-button` is `Settings`
- AND the accessible name of `#location-button` is `My location`
- AND the accessible name of `#attribution-button` is `Map attribution`
- AND the accessible name of `#coordinates-label` is `Search places`
- AND the accessible name of `#details-toggle` is `Show details`

#### Scenario: The names stay the same when the button's state and the coordinates change
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the device reports the position Interlaken
- AND the user taps the map at 100 pt right of the crosshair
- THEN the location button is ready
- AND the accessible name of `#location-button` is `My location`
- AND the accessible name of `#coordinates-label` is `Search places`

#### Scenario: The back arrows and the clear button of the pages have their accessible names
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN the accessible name of `#settings-back` is `Back`
- WHEN the user taps `#settings-back`
- AND the user taps `#coordinates-label`
- AND the user types `eig`
- THEN the accessible name of `#search-back` is `Back`
- AND the accessible name of `#search-clear` is `Clear`

#### Scenario: The delete button of a region has its accessible name
@android @ios
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN the accessible name of `#region-1-delete` is `Delete region`
- AND the accessible name of `#offline-back` is `Back`

### Requirement: LOOK-5 Accessibility – status messages
Status messages MUST be announced without moving the focus.

#### Scenario: The notices of the map screen and of the search are polite status messages
@android @web
- GIVEN the device is offline
- AND the app is launched
- THEN `#offline-notice` is announced politely when it changes
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#overlay-notice` shows `Zoom in to see sun and shade`
- AND `#overlay-notice` is announced politely when it changes
- WHEN the user searches for `eiger`
- THEN `#search-notice` shows `Offline · showing saved places`
- AND `#search-notice` is announced politely when it changes

#### Scenario: A status message leaves the focus in the search field
@android @ios @web
- GIVEN every search is answered with HTTP 500
- AND the app is launched
- WHEN the user searches for `eiger`
- THEN `#search-notice` shows `Search unavailable · showing saved places`
- AND `#search-field` has the keyboard focus

#### Scenario: Manual check: VoiceOver announces status messages without moving its focus
@ios
- GIVEN the app on an iPhone with VoiceOver on, the VoiceOver focus on the overlay toggle
- WHEN the user selects `Sun & shade` at a map zoom below 11, and then switches the device to flight mode
- THEN VoiceOver reads `Zoom in to see sun and shade` and then `You are offline. Map tiles may be missing.`, and its focus stays on the overlay toggle

### Requirement: LOOK-5 Accessibility – map zoom actions
The map MUST offer `Zoom in` and `Zoom out` actions.

#### Scenario: The map offers the actions Zoom in and Zoom out
@android @ios @web
- GIVEN the app is launched
- THEN `#map` offers the accessibility actions `Zoom in` and `Zoom out`

### Requirement: LOOK-5 Accessibility – text size
Text MUST follow the system text size up to each platform's limit (section 6); layouts MUST grow, wrap or scroll and never cut text.

#### Scenario: At a text size of 200 % the text is twice as large and nothing on the map screen is cut
@android @web
- GIVEN the text size is 200 %
- AND the app is launched showing Interlaken at map zoom 12
- THEN the text of `#tape-progress` is set in `Atkinson Hyperlegible Next` at least 24 pt
- AND the text of `#sunshine-headline` is set in `Atkinson Hyperlegible Next` at least 24 pt
- AND the text of `#coordinates-text` is set in `Atkinson Hyperlegible Next` at least 24 pt
- AND no text on the screen is truncated or cut off

#### Scenario: At a text size of 200 % nothing on the pages is cut
@android @web
- GIVEN the text size is 200 %
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN the text of `#setting-coordinates` is set in `Atkinson Hyperlegible Next` at least 24 pt
- AND no text on the screen is truncated or cut off
- WHEN the user taps `#settings-back`
- AND the user searches for `eiger`
- THEN `#search-none-found` shows `No places found`
- AND no text on the screen is truncated or cut off

#### Scenario: At a text size of 200 % the floating elements keep apart and clear of the crosshair
@android @ios @web
- GIVEN the text size is 200 %
- AND the app is launched showing Interlaken at map zoom 12
- THEN the floating elements are at least 0 pt apart and do not overlap
- AND no floating element lies within 0 pt of the crosshair's box
- AND `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible

#### Scenario: Manual check: text follows the text size on iOS and is never cut
@ios
- GIVEN the app on an iPhone
- WHEN the user sets the system text size to the largest Dynamic Type size and looks at the map screen, the Settings page and the Search page
- THEN the app's text is larger than at the default size, and every text is shown whole: it wraps, or its container grows or scrolls

### Requirement: LOOK-6 Test ids
Every element that the shared tests touch or read MUST carry a stable test id, the same on every platform: unique on its screen, independent of language, state and content. `openspec/STEPS.md` MUST list the ids, and the states that tests read but users do not see, such as a tape step's state or the sun line's style.

#### Scenario: The map and its floating elements are found by their test ids
@android @ios @web
- GIVEN the app is launched
- THEN `#map-screen` is shown
- AND `#map` is shown
- AND `#crosshair` is shown
- AND `#sun-line` is shown
- AND `#sun-symbol` is shown
- AND `#coordinates-label` is shown
- AND `#coordinates-text` is shown
- AND `#settings-button` is shown
- AND `#location-button` is shown
- AND `#overlay-toggle` is shown
- AND `#overlay-option-off` is shown
- AND `#overlay-option-sun-shade` is shown
- AND `#first-run-hint` is shown

#### Scenario: The parts of the information panel are found by their test ids
@android @ios @web
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched
- THEN `#sun-panel` is shown
- AND `#date-button` is shown
- AND `#selected-time` is shown
- AND `#now-button` is shown
- AND `#sun-state` is shown
- AND `#sunshine-headline` is shown
- AND `#time-tape` is shown
- AND `#time-tape-strip` is shown
- AND `#time-tape-needle` is shown
- AND `#tape-progress` is shown
- AND `#details-toggle` is shown
- AND `#details` is shown
- AND `#details-time-zone` is shown

#### Scenario: The elements of the pages are found by their test ids
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-page` is shown
- AND `#settings-back` is shown
- AND `#settings-title` is shown
- AND `#setting-coordinates` is shown
- AND `#clear-saved-button` is shown
- AND `#about-version` is shown
- WHEN the user taps `#settings-back`
- AND the user taps `#coordinates-label`
- THEN `#search-page` is shown
- AND `#search-back` is shown
- AND `#search-field` is shown

#### Scenario: The ids are the same whatever the device's language, the state and the content
@android @ios @web
- GIVEN the device's language is `German (Switzerland)`
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Lauterbrunnen at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- AND the user selects the time 02:00
- THEN `#overlay-option-sun-shade` is selected
- AND `#overlay-notice` shows `Zoom in to see sun and shade`
- AND `#selected-time` shows `02:00`
- AND `#sun-state` shows `Night`
- AND `#coordinates-text` shows `46.5935° N, 7.9091° E`
- AND `#details-altitude` shows `Altitude 500 m`

#### Scenario: A tape step's state, the sun line's style and the other hidden states are read at night
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the app is launched showing Interlaken at map zoom 12
- THEN the strip step at 02:00 is night
- AND the sun line is dashed
- AND the sun symbol's fill is night
- AND the state badge is night
- AND the time under the needle is 02:00
- AND `#location-button` shows the symbol `location_searching`
- AND the location button's icon is steady

#### Scenario: A tape step's state and the sun line's style are read in sun
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN the strip step at 12:00 is sun
- AND the sun line is solid
- AND the sun symbol's fill is sun
- AND the state badge is sun
- AND the time under the needle is 12:00
