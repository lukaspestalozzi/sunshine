# visual-style Specification

## Purpose

The visual style of the Sunshine app on every platform: the light appearance only, the interface colours and the map and data colours, the unknown hatching, the typography, the icons, the look of controls under the platform conventions, and motion with reduced motion (spec section 4.4: UI-32 to UI-38 and UI-52).

## Requirements

### Requirement: UI-32 Light appearance only
The app MUST always use the light appearance of section 4.4, whatever the device's dark mode setting: no dark theme, and no colour taken from the wallpaper or another system palette. Where the platform draws status bar or navigation bar icons over the app, they MUST always be dark, also while the device's dark mode is on.

#### Scenario: Dark mode leaves the map screen light
@android @ios @web
- GIVEN the device's dark mode is on
- AND the first-run hint has been dismissed
- AND the app is launched
- THEN the background of `#settings-button` is #FFFFFF
- AND the foreground of `#settings-button` is #14202B
- AND the background of `#sun-panel` is #FFFFFF
- AND the foreground of `#sunshine-headline` is #14202B
- AND the background of `#overlay-option-off` is #FFC400
- AND the foreground of `#overlay-option-off` is #14202B

#### Scenario: Dark mode leaves the pages light
@android @ios @web
- GIVEN the device's dark mode is on
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN the background of `#settings-page` is #FFFFFF
- AND the foreground of `#settings-title` is #14202B
- AND the foreground of `#setting-reuse-searches-note` is #4A5866
- WHEN the user goes back
- AND the user taps `#coordinates-label`
- THEN the background of `#search-field` is #EEF1F4

#### Scenario: The system bars' icons stay dark in dark mode
@android @ios
- GIVEN the device's dark mode is on
- AND the app is launched
- THEN the system bars' icons are dark
- WHEN the user taps `#settings-button`
- THEN the system bars' icons are dark

### Requirement: UI-33 Interface colours
The app's surfaces, texts, icons and controls MUST use only the colours of UI-33's palette, the tokens from Sun to Stale only as their rows say, so that each keeps its meaning; contrast ratios are WCAG 2 ratios of relative luminance (UI-53). Paper #FFFFFF MUST be every surface: floating elements, the information panel, pages and dialogs. Ink #14202B MUST be used for text and icons, outlines of active controls, the needle, the crosshair and the surface of the offline and transient notices.

#### Scenario: The map screen has Paper surfaces with Ink texts and icons
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN the background of `#sun-panel` is #FFFFFF
- AND the foreground of `#sunshine-headline` is #14202B
- AND the background of `#location-button` is #FFFFFF
- AND the foreground of `#location-button` is #14202B
- AND the background of `#attribution` is #FFFFFF
- AND the background of `#overlay-option-sun-shade` is #FFFFFF
- AND the foreground of `#overlay-option-sun-shade` is #14202B

#### Scenario: Pages have Paper surfaces with Ink texts
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN the background of `#settings-page` is #FFFFFF
- AND the foreground of `#settings-title` is #14202B
- AND the foreground of `#about-version` is #14202B

#### Scenario: The offline notice has an Ink surface
@android @ios @web
- GIVEN the device is offline
- AND the first-run hint has been dismissed
- AND the app is launched
- THEN `#offline-notice` shows `You are offline. Map tiles may be missing.`
- AND the background of `#offline-notice` is #14202B
- AND the foreground of `#offline-notice` is #FFFFFF

### Requirement: UI-33 Interface colours – secondary tokens
Slate #4A5866 MUST be used for secondary text and marks, such as values under labels, notes, second lines, the tape's hour labels and ticks and the progress; Outline #5B6875 for outlines of inactive controls; Rule #C5CDD5 for decorative dividers only, never the only cue; and Mist #EEF1F4 for tonal fills, such as the search field, disabled buttons and pressed states.

#### Scenario: The progress and the notes are Slate and the search field Mist
@android @ios @web
- GIVEN the app is launched
- THEN the foreground of `#tape-progress` is #4A5866
- WHEN the user taps `#settings-button`
- THEN the foreground of `#setting-reuse-searches-note` is #4A5866
- WHEN the user goes back
- AND the user taps `#coordinates-label`
- THEN the background of `#search-field` is #EEF1F4

#### Scenario: A result's second line and distance are Slate and its title Ink
@android @ios @web
- GIVEN every search is answered with these places:
  | osm       | lat        | lon       | key     | value | name  | city        | state      | countrycode |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger | Grindelwald | Bern/Berne | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN `#search-result-1-line` shows `peak · Grindelwald, Bern/Berne, CH`
- AND the foreground of `#search-result-1-title` is #14202B
- AND the foreground of `#search-result-1-line` is #4A5866
- AND the foreground of `#search-result-1-distance` is #4A5866

### Requirement: UI-33 Interface colours – tokens with a meaning
Sun #FFC400 MUST be used only for what is selected and the primary action, the sun line, the tape's sun, the needle's marker, the `Sun` badge and the transient notices' action text, and always with Ink text or an Ink edge. Shade #3A6496 MUST be used only for the overlay's shade, the `Shade` swatch, the tape's terrain shade and the `Shade` badge, and Night #0E1B2C only for the tape's night and the `Night` badge.

#### Scenario: The selected segment and the primary button are Sun with Ink text
@android @ios @web
- GIVEN the app is launched
- THEN `#first-run-hint` is shown
- AND the background of `#overlay-option-off` is #FFC400
- AND the foreground of `#overlay-option-off` is #14202B
- AND the background of `#first-run-hint-got-it` is #FFC400
- AND the foreground of `#first-run-hint-got-it` is #14202B

#### Scenario: The Night badge is Night with Paper text
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Night`
- AND the background of `#sun-state` is #0E1B2C
- AND the foreground of `#sun-state` is #FFFFFF

#### Scenario: The Shade swatch of the legend is Shade
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#overlay-notice` shows `Zoom in to see sun and shade`
- AND the background of `#legend-shade-swatch` is #3A6496

### Requirement: UI-33 Interface colours – tokens of unknown and position
Fog #E1E6EB MUST be used only for the map where no tile is shown, the tape's not computed yet, the ground of the unknown hatching on the tape and swatch, and the `Unknown` and `…` badges; Hatch #66717D only for the stripes of the unknown hatching (UI-35); Here #D42A20 only for the fresh position dot and the destructive action `Delete`; and Stale #8A949E only for the old position dot.

#### Scenario: The Unknown badge is Fog with Ink text
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Unknown`
- AND the background of `#sun-state` is #E1E6EB
- AND the foreground of `#sun-state` is #14202B

#### Scenario: The badge of a state not computed yet is Fog with Ink text
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `…`
- AND the background of `#sun-state` is #E1E6EB
- AND the foreground of `#sun-state` is #14202B

### Requirement: UI-34 Map and data colours
The map screen's graphics MUST use these colours: the map background where no tile is shown Fog; the overlay's shade Shade at the chosen `Overlay opacity` (60 % by default), opaque in the legend and on the tape's strip; unknown the hatching of UI-35 in Hatch, on the map at the chosen `Overlay opacity` and clear between the stripes, in the legend's swatch and on the tape's strip opaque, on Fog; and sun on the overlay not tinted.

#### Scenario: A shade cell over a white map pixel at 60 % opacity
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows shade around 100 pt left of the crosshair
- AND the pixel at 100 pt left of the crosshair is #89A2C0 (±2 per channel)

#### Scenario: A shade cell over a white map pixel at 30 % opacity
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Overlay opacity  | 30 %      |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows shade around 100 pt left of the crosshair
- AND the pixel at 100 pt left of the crosshair is #C4D1E0 (±2 per channel)

#### Scenario: Unknown cells show Hatch stripes over a white map with white gaps
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND every elevation tile is answered with HTTP 500
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows unknown around 100 pt left of the crosshair

#### Scenario: Sun cells leave the map untinted
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows sun around 100 pt left of the crosshair
- AND the pixel at 100 pt left of the crosshair is #FFFFFF

#### Scenario: The map is Fog where no tile is shown
@android @ios @web
- GIVEN every map tile is answered with HTTP 500
- AND the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- THEN the pixel at 100 pt left of the crosshair is #E1E6EB

#### Scenario: The legend's swatches are opaque, unknown on Fog
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the background of `#legend-shade-swatch` is #3A6496
- AND the background of `#legend-unknown-swatch` is #E1E6EB
- AND the foreground of `#legend-unknown-swatch` is #66717D

#### Scenario: An unknown stripe over a white map pixel at 60 % opacity
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND every elevation tile is answered with HTTP 500
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the hatching around 100 pt left of the crosshair is #A3AAB1 (±2 per channel) on #FFFFFF

### Requirement: UI-34 Map and data colours – strip and position
The tape's strip MUST show sun, terrain shade and night in Sun, Shade and Night, unknown as Hatch stripes on Fog, and not computed yet in Fog. The position dot of a fresh position MUST be a Here disc in a Paper ring, its accuracy circle filled with Here at 12 % opacity (#1FD42A20) with an outline of Here at 40 % opacity (#66D42A20); for an old position (LOC-12) both are drawn the same in Stale (#1F8A949E fill, #668A949E outline).

#### Scenario: The strip shows sun in Sun and terrain shade in Shade
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-INT`
- AND the current time is 2025-12-21 13:30
- AND the app is launched showing Interlaken at map zoom 12
- THEN the strip step at 12:00 is sun
- AND the pixel at the time tape at 12:00 is #FFC400
- AND the strip step at 15:00 is shade
- AND the pixel at the time tape at 15:00 is #3A6496

#### Scenario: The strip shows night in Night and steps not computed yet in Fog
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the current time is 2025-12-21 07:30
- AND the app is launched showing Interlaken at map zoom 12
- THEN the strip step at 06:30 is night
- AND the pixel at the time tape at 06:30 is #0E1B2C
- AND the strip step at 08:30 is not computed
- AND the pixel at the time tape at 08:30 is #E1E6EB

#### Scenario: A fresh position dot is Here and an old one Stale
@android @ios @web
- GIVEN the app's location access is precise
- AND the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the device reports the position 46.6863° N, 7.8804° E
- THEN the position dot is fresh at 46.6863° N, 7.8804° E
- AND the pixel at the map position 46.6863° N, 7.8804° E is #D42A20
- WHEN 61 s pass
- THEN the position dot is old at 46.6863° N, 7.8804° E
- AND the pixel at the map position 46.6863° N, 7.8804° E is #8A949E

### Requirement: UI-35 Unknown hatching
Wherever the app shows unknown graphically, it MUST use one hatching pattern: diagonal stripes in Hatch rising to the right, narrower than the gaps between them, in the colours of UI-34. The pattern MUST be continuous across neighbouring cells on the overlay, where it is fixed to the terrain like the overlay (SHADE-8), and across neighbouring steps on the tape's strip, where it moves with the strip.

#### Scenario: The legend's unknown swatch has Hatch stripes narrower than the Fog gaps
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the background of `#legend-unknown-swatch` is #E1E6EB
- AND the foreground of `#legend-unknown-swatch` is #66717D

#### Scenario: Unknown cells of the overlay carry the hatching
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND every elevation tile is answered with HTTP 500
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows unknown around 100 pt left of the crosshair
- AND the overlay shows unknown around 100 pt right of the crosshair

#### Scenario: The strip's unknown steps and the legend's swatch carry Hatch stripes on Fog
@android @ios @web
- GIVEN every elevation tile is answered with HTTP 500
- AND the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- THEN the strip steps from 12:20 to 12:40 are unknown
- AND the hatching around the time tape at 12:30 is #66717D on #E1E6EB
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the hatching around the centre of `#legend-unknown-swatch` is #66717D on #E1E6EB

### Requirement: UI-35 Unknown hatching – distinguishable from shade
Unknown MUST be clearly distinguishable from shade at every map zoom: every unknown area of at least 16 × 16 pt MUST show both stripes and gaps.

#### Scenario: An unknown area shows stripes and gaps at map zoom 11
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND every elevation tile is answered with HTTP 500
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 11
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows unknown around 100 pt left of the crosshair

#### Scenario: An unknown area shows stripes and gaps at map zoom 17
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND every elevation tile is answered with HTTP 500
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows unknown around 100 pt left of the crosshair

### Requirement: UI-36 Typography
Every text on the app's own surfaces MUST use the typeface Atkinson Hyperlegible Next (Braille Institute, SIL Open Font License 1.1), and the debug box Atkinson Hyperlegible Mono, both shipped with each implementation, on every platform; they are credited in the About section (ABOUT-2). Native controls and dialogs of the platform keep the platform's font, its sizes and its letter case (UI-38).

#### Scenario: The map screen's texts are set in Atkinson Hyperlegible
@android @web
- GIVEN the stored settings are:
  | setting        | value     |
  | Timings        | on        |
  | First-run hint | dismissed |
- AND the app is launched
- THEN the text of `#sunshine-headline` is set in `Atkinson Hyperlegible Next`
- AND the text of `#coordinates-text` is set in `Atkinson Hyperlegible Next`
- AND the text of `#overlay-option-off` is set in `Atkinson Hyperlegible Next`
- AND the text of `#date-button` is set in `Atkinson Hyperlegible Next`
- AND the text of `#tape-progress` is set in `Atkinson Hyperlegible Next`
- AND the text of `#debug-box` is set in `Atkinson Hyperlegible Mono`

#### Scenario: The pages' texts are set in Atkinson Hyperlegible Next
@android @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN the text of `#settings-title` is set in `Atkinson Hyperlegible Next`
- AND the text of `#setting-reuse-searches-note` is set in `Atkinson Hyperlegible Next`
- AND the text of `#about-font` is set in `Atkinson Hyperlegible Next`
- WHEN the user goes back
- AND the user taps `#coordinates-label`
- AND the user types `bern`
- THEN the text of `#search-field` is set in `Atkinson Hyperlegible Next`

#### Scenario: The About section credits the fonts
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#about-font` shows `Font: Atkinson Hyperlegible Next and Mono (SIL Open Font License 1.1)`

#### Scenario: Manual check: the iOS app sets its texts in Atkinson Hyperlegible
@ios
- GIVEN the iOS app on the simulator, with the debug switch `Timings` on and the first-run hint dismissed
- WHEN the user looks at the map screen, the Settings page, and the Search page with `eiger` typed and its results shown
- THEN every text on the app's own surfaces is set in Atkinson Hyperlegible Next, the debug box in Atkinson Hyperlegible Mono, compared with the glyphs of the bundled font files, and only native controls and dialogs use the system font

### Requirement: UI-36 Typography – fonts of the website
Web: the website MUST serve Atkinson Hyperlegible Next and Atkinson Hyperlegible Mono from its own origin (WEB-6).

#### Scenario: The website draws its texts with fonts from its own origin
@web
- GIVEN the stored settings are:
  | setting        | value     |
  | Timings        | on        |
  | First-run hint | dismissed |
- AND the app is launched
- THEN the text of `#sunshine-headline` is set in `Atkinson Hyperlegible Next`
- AND the text of `#debug-box` is set in `Atkinson Hyperlegible Mono`

### Requirement: UI-36 Typography – sizes and letter case
Texts MUST use a few sizes in a clear hierarchy: page titles, the headline, headings, body text and secondary text (values under labels, notes, second lines, statuses), each role the same size throughout an implementation. At the default text size no text MUST be smaller than 12 pt, and body text (entry labels, option texts, About lines, region names, storage lines, result titles, the search field, dialog texts) MUST be at least 16 pt. No label MUST be written in capitals only.

#### Scenario: Body text is at least 16 pt and other text at least 12 pt
@android @web
- GIVEN every search is answered with these places:
  | osm       | lat        | lon       | key     | value | name  | city        | state      | countrycode |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger | Grindelwald | Bern/Berne | CH          |
- AND the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- THEN the text of `#tape-progress` is set in `Atkinson Hyperlegible Next` at least 12 pt
- AND the text of `#sunshine-headline` is set in `Atkinson Hyperlegible Next` at least 12 pt
- AND the text of `#coordinates-text` is set in `Atkinson Hyperlegible Next` at least 12 pt
- WHEN the user searches for `eiger`
- THEN the text of `#search-field` is set in `Atkinson Hyperlegible Next` at least 16 pt
- AND the text of `#search-result-1-title` is set in `Atkinson Hyperlegible Next` at least 16 pt
- AND the text of `#search-result-1-line` is set in `Atkinson Hyperlegible Next` at least 12 pt
- WHEN the user taps `#search-back`
- AND the user taps `#settings-button`
- THEN the text of `#about-version` is set in `Atkinson Hyperlegible Next` at least 16 pt
- AND the text of `#setting-reuse-searches-note` is set in `Atkinson Hyperlegible Next` at least 12 pt

#### Scenario: Labels are not written in capitals only
@android @ios @web
- GIVEN the app is launched
- THEN `#first-run-hint-got-it` shows `Got it`
- AND `#overlay-option-off` shows `Off`
- AND `#now-button` shows `Now`
- WHEN the user taps `#settings-button`
- THEN `#settings-section-display` shows `Display`
- AND `#settings-section-about` shows `About`
- AND `#clear-saved-button` shows `Clear saved places`

#### Scenario: Manual check: the iOS app keeps the minimum text sizes
@ios
- GIVEN the iOS app on the simulator at the default Dynamic Type size Large, with Xcode's view debugger or Accessibility Inspector
- WHEN the user inspects the map screen, the Settings page and the Search page with results of `eiger`
- THEN no text of the app's own surfaces is smaller than 12 pt, entry labels, About lines, result titles and the search field are at least 16 pt, and each role (titles, headline, headings, body, secondary text) has one size throughout

#### Scenario: Texts of one role have one size
@android @web
- GIVEN every search is answered with these places:
  | osm       | lat        | lon       | key     | value | name  | city        | state      | countrycode |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger | Grindelwald | Bern/Berne | CH          |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- THEN the text of `#search-result-1-line` is set at the same size as the text of `#search-result-1-distance`
- WHEN the user taps `#search-back`
- AND the user taps `#settings-button`
- AND the user taps `#clear-saved-button`
- THEN the text of `#clear-saved-message` is set at the same size as the text of `#setting-reuse-searches-note`
- AND the text of `#about-version` is set at the same size as the text of `#about-font`

### Requirement: UI-36 Typography – characters
The bundled font files MUST include every character the texts of this specification use, among them − U+2212, … U+2026, · U+00B7, © U+00A9, ° U+00B0, ’ U+2019, – U+2013 and × U+00D7; font subsets that omit some of them MUST NOT be used. Where the typeface lacks a character, the platform's fallback font draws it at the same size, and the text itself MUST NOT be altered.

#### Scenario: Texts with special characters are shown unaltered
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#coordinates-text` shows `46.6863° N, 7.8632° E` with each number ±0.0001
- AND `#sunshine-headline` shows `Sunshine …`
- WHEN the user taps `#settings-button`
- THEN `#about-map-attribution` shows `Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)`

#### Scenario: Typed characters and notices keep their characters
@android @ios @web
- GIVEN the device is offline
- AND the app is launched
- WHEN the user taps `#coordinates-label`
- THEN `#search-notice` shows `Offline · showing saved places`
- WHEN the user types `2’632’479 −1`
- THEN `#search-field` shows `2’632’479 −1`

#### Scenario: Debug lines keep the dash and the multiplication sign
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Day state        | on        |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN 5 s pass
- THEN `#debug-box` shows the lines:
  | line       |
  | Day –      |
  | Area –     |
  | Reused <r> |
  | Cache <k>  |
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#debug-box` shows the lines:
  | line                         |
  | Day <c> steps, 4 pt / 10 min |
  | Area <w>×<h> pt, zoom 12.0   |
  | Reused <r> %                 |
  | Cache <k>                    |

#### Scenario: The bundled typefaces have a glyph for each special character
@android @ios @web
- GIVEN the app is launched
- THEN the bundled typeface `Atkinson Hyperlegible Next` has a glyph for every character of `−…·©°’–×`
- AND the bundled typeface `Atkinson Hyperlegible Mono` has a glyph for every character of `–×…`

### Requirement: UI-37 Icons
Every icon on the app's own surfaces MUST be a Material Symbols Rounded symbol, shipped with each implementation, in one weight and style throughout, each symbol chosen to match its function; native controls and dialogs of the platform keep their own symbols (UI-38). The icons are credited in the About section (ABOUT-2). Icons MUST be Ink; on a Sun fill Ink, and on a Shade, Night or Ink fill Paper.

#### Scenario: The map screen's icons are Ink
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN the foreground of `#settings-button` is #14202B
- AND the foreground of `#location-button` is #14202B
- AND the foreground of `#coordinates-search-icon` is #14202B
- WHEN 5 s pass
- THEN the foreground of `#attribution-button` is #14202B

#### Scenario: The About section credits the icons
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#about-icons` shows `Icons: Material Symbols (Apache License 2.0)`

#### Scenario: The map screen's icons are Material Symbols Rounded of one weight and style
@android @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN 5 s pass
- THEN every icon on the screen is a `Material Symbols Rounded` symbol of one weight and style

### Requirement: UI-37 Icons – fixed symbols
The Settings button MUST show the symbol `settings`, the location button `location_searching` while idle or waiting and `my_location` while ready, and the attribution button `info`. The overlay toggle MUST have text labels and no icons. While waiting, the location button's icon pulses (LOC-2, UI-52).

#### Scenario: The buttons of the map screen show their fixed symbols
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN `#settings-button` shows the symbol `settings`
- AND `#location-button` shows the symbol `location_searching`
- WHEN 5 s pass
- THEN `#attribution-button` shows the symbol `info`

#### Scenario: The location button shows location_searching while waiting and my_location when ready
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN `#location-button` shows the symbol `location_searching`
- AND the location button's icon is pulsing
- WHEN the device reports the position 46.8182° N, 8.2275° E
- THEN `#location-button` shows the symbol `my_location`
- AND the location button's icon is steady

#### Scenario: The overlay toggle's segments hold their labels only
@android @ios @web
- GIVEN the app is launched
- THEN `#overlay-option-off` shows `Off`
- AND `#overlay-option-sun-shade` shows `Sun & shade`
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#overlay-option-off` shows `Off`
- AND `#overlay-option-sun-shade` shows `Sun & shade`

### Requirement: UI-37 Icons – icons of the website
Web: the website MUST serve its icons from its own origin (WEB-6).

#### Scenario: The website draws its icons from its own origin
@web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN `#settings-button` shows the symbol `settings`
- AND the foreground of `#settings-button` is #14202B
- AND the foreground of `#location-button` is #14202B

### Requirement: UI-38 Controls and platform conventions
Controls, pickers, dialogs, top bars, transient notices, pressed and focus feedback and accessibility actions MUST follow the platform's conventions: Material Design on Android, Apple's Human Interface Guidelines on iOS, native HTML elements on the web (AND-14, IOS-13, WEB-11). Native controls and dialogs of the platform keep the platform's fonts and symbols, and MUST use the palette's colours wherever the platform lets the app set them; elsewhere they keep the platform's colours.

#### Scenario: The Settings page's controls are native controls
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-back` is announced as a button
- AND `#setting-keep-screen-on` is announced as a switch
- AND `#setting-overlay-opacity` is announced as a slider
- AND `#clear-saved-button` is announced as a button
- AND `#debug-switch-timings` is announced as a switch

#### Scenario: The search field is a native text field
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#coordinates-label`
- THEN `#search-field` is announced as a text field
- AND `#search-field` has the keyboard focus
- AND `#search-back` is announced as a button

### Requirement: UI-38 Controls and platform conventions – overlay toggle
The overlay toggle MUST be one row of two segments of equal width, as wide as its column; the selected segment Sun with its label in Ink, the other Paper with its label in Ink. Labels are centred and wrap between words when they do not fit on one line, the toggle growing; they MUST never be truncated. No check mark or other addition alters a segment's width. The toggle MUST NOT scroll or extend beyond its column.

#### Scenario: The selected segment is Sun and the other Paper
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN the background of `#overlay-option-off` is #FFC400
- AND the foreground of `#overlay-option-off` is #14202B
- AND the background of `#overlay-option-sun-shade` is #FFFFFF
- AND the foreground of `#overlay-option-sun-shade` is #14202B
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the background of `#overlay-option-sun-shade` is #FFC400
- AND the foreground of `#overlay-option-sun-shade` is #14202B
- AND the background of `#overlay-option-off` is #FFFFFF
- AND the foreground of `#overlay-option-off` is #14202B

#### Scenario: The toggle is one row of two segments as wide as its column
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN `#overlay-toggle` and `#coordinates-label` share their left edge
- AND `#overlay-toggle` and `#settings-button` share their right edge
- AND `#overlay-option-off` and `#overlay-option-sun-shade` share their top edge
- AND `#overlay-option-off` lies left of `#overlay-option-sun-shade`
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#overlay-toggle` and `#coordinates-label` share their left edge
- AND `#overlay-toggle` and `#settings-button` share their right edge
- AND `#overlay-option-off` lies left of `#overlay-option-sun-shade`

#### Scenario: At a large text size the toggle keeps its labels whole and stays in its column
@android @ios @web
- GIVEN the text size is 200 %
- AND the first-run hint has been dismissed
- AND the app is launched
- THEN `#overlay-option-off` shows `Off`
- AND `#overlay-option-sun-shade` shows `Sun & shade`
- AND the content of `#overlay-toggle` does not scroll
- AND `#overlay-toggle` and `#coordinates-label` share their left edge
- AND `#overlay-toggle` and `#settings-button` share their right edge
- AND `#overlay-option-off` lies left of `#overlay-option-sun-shade`

#### Scenario: At a large text size no label of the toggle is truncated
@android @web
- GIVEN the text size is 200 %
- AND the first-run hint has been dismissed
- AND the app is launched
- THEN `#overlay-option-sun-shade` shows `Sun & shade`
- AND no text on the screen is truncated or cut off

#### Scenario: The toggle's two segments are equally wide
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN `#overlay-option-off` and `#overlay-option-sun-shade` are equally wide
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#overlay-option-off` and `#overlay-option-sun-shade` are equally wide

### Requirement: UI-38 Controls and platform conventions – buttons
Primary buttons (`Download visible area`, `Got it`) MUST be Sun with Ink text; other buttons (`Now`, `Clear browsed tiles`, `Clear saved places`) visibly buttons, less prominent than primary buttons; text buttons of dialogs and notices (`Cancel`, `OK`, `Delete`, `Settings`) Ink in dialogs, `Delete` in Here, Sun on a transient notice; disabled buttons visibly dimmed, their text at UI-53's contrast; and switches, radio buttons and sliders on or selected in Ink or Sun.

#### Scenario: Got it is a primary button
@android @ios @web
- GIVEN the app is launched
- THEN the background of `#first-run-hint-got-it` is #FFC400
- AND the foreground of `#first-run-hint-got-it` is #14202B
- AND `#first-run-hint-got-it` is announced as a button

#### Scenario: The text buttons of dialogs are Ink
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-coordinates`
- THEN the foreground of `#choice-dialog-cancel` is #14202B
- WHEN the user taps `#choice-dialog-cancel`
- AND the user goes back
- AND the user taps `#date-button`
- THEN the foreground of `#date-dialog-ok` is #14202B
- AND the foreground of `#date-dialog-cancel` is #14202B

### Requirement: UI-38 Controls and platform conventions – buttons of the apps (apps only)
In the apps, the primary button `Download visible area` MUST be Sun with Ink text and, while disabled, visibly dimmed with its text at UI-53's contrast, and the text button `Settings` of a transient notice MUST be Sun on the notice's Ink surface (3.8, LOC-8).

#### Scenario: Download visible area is a primary button
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` is enabled
- AND the background of `#download-button` is #FFC400
- AND the foreground of `#download-button` is #14202B

#### Scenario: A disabled Download visible area is dimmed to Slate on Mist
@android @ios
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` is disabled
- AND the background of `#download-button` is #EEF1F4
- AND the foreground of `#download-button` is #4A5866

#### Scenario: The action of a transient notice is Sun on Ink
@android @ios
- GIVEN the app's location access is refused for good
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN `#location-notice-action` shows `Settings`
- AND the foreground of `#location-notice-action` is #FFC400
- AND the background of `#location-notice` is #14202B

### Requirement: UI-38 Controls and platform conventions – pressed feedback
A control MUST show the platform's pressed feedback while pressed.

#### Scenario: Manual check: controls show the platform's pressed feedback
@android @ios @web
- GIVEN the app on a device of the platform (web: in a phone browser and in a desktop browser)
- WHEN the user presses and holds, one after the other, the Settings button, the location button, a segment of the overlay toggle, `Now`, a Settings entry and a search result
- THEN each control shows the platform's pressed feedback while it is held (Android: Material's ripple or state layer; iOS: the system's highlight; web: the element's active state) and none shows the feedback of another platform

### Requirement: UI-38 Controls and platform conventions – focus ring
The element that has the keyboard focus MUST show a ring around it, at least 2 pt thick, whose pixels contrast at least 3:1 with the same pixels unfocused (WCAG 2.4.13; WEB-11).

#### Scenario: The focused button and tape show a focus ring
@web
- GIVEN the user uses a mouse and keyboard
- AND the first-run hint has been dismissed
- AND the app is launched
- WHEN the user presses `Enter` on `#now-button`
- THEN `#now-button` has the keyboard focus
- AND `#now-button` shows a focus ring at least 2 pt thick with a contrast of at least 3:1
- WHEN the user presses `ArrowRight` on `#time-tape`
- THEN `#time-tape` has the keyboard focus
- AND `#time-tape` shows a focus ring at least 2 pt thick with a contrast of at least 3:1

#### Scenario: A focused switch on the Settings page shows a focus ring
@web
- GIVEN the user uses a mouse and keyboard
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user presses `Space` on `#debug-switch-timings`
- THEN `#debug-switch-timings` is on
- AND `#debug-switch-timings` has the keyboard focus
- AND `#debug-switch-timings` shows a focus ring at least 2 pt thick with a contrast of at least 3:1

#### Scenario: A button focused from a hardware keyboard shows a focus ring in the apps
@android @ios
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN the user presses `Space` on `#now-button`
- THEN `#now-button` has the keyboard focus
- AND `#now-button` shows a focus ring at least 2 pt thick with a contrast of at least 3:1

### Requirement: UI-52 Motion and reduced motion
The app MUST move things on the screen only in answer to an action of the user, and only these: the details expanding and collapsing (SUN-7); the camera's move of a tap to centre (MAP-8); a double-tap zoom, one level about the tapped point (MAP-1), and on the website a wheel zoom (WEB-11); page transitions (UI-9); the location button's waiting pulse (UI-37). Each of these motions except the pulse MUST end within 300 ms of its start.

#### Scenario: Only the waiting location button pulses
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched
- THEN the location button's icon is steady
- WHEN the user taps `#location-button`
- THEN the location button is waiting
- AND the location button's icon is pulsing
- WHEN the device reports the position 46.8182° N, 8.2275° E
- THEN the location button is ready
- AND the location button's icon is steady

#### Scenario: Manual check: each motion ends within 300 ms
@android @ios @web
- GIVEN the app on a phone (web: also in a desktop browser) at Interlaken at map zoom 12, and a screen recording at 60 frames per second or more
- WHEN the user taps the details toggle twice, taps a point of the map, double-taps the map, opens the Settings page and goes back, and on the website zooms with one notch of the mouse wheel
- THEN each of these motions ends within 300 ms of its start (18 frames at 60 frames per second), and nothing else on the screen moves

### Requirement: UI-52 Motion and reduced motion – reduce-motion setting
Under the platform's reduce-motion setting each of these motions MUST happen at once, and the waiting location button MUST show its icon steady and dimmed instead of pulsing.

#### Scenario: Under the reduce-motion setting the waiting button is dimmed
@android @ios @web
- GIVEN the device's reduce-motion setting is on
- AND the app's location access is precise
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN the location button is waiting
- AND the location button's icon is dimmed
- AND `#location-button` shows the symbol `location_searching`

#### Scenario: Under the reduce-motion setting a double tap still zooms in by one level about the tapped point
@android @ios @web
- GIVEN the device's reduce-motion setting is on
- AND the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- WHEN the user double-taps the map at 100 pt right of the crosshair
- THEN the map zoom is 13 (±0.01)
- AND the map centre is 46.6863° N, 7.871783° E (±0.0001°)

#### Scenario: Manual check: under the reduce-motion setting the motions happen at once
@android @ios @web
- GIVEN the platform's reduce-motion setting on (web: the system setting that the browser reports as reduced motion), the app at Interlaken at map zoom 12, and a screen recording at 60 frames per second or more
- WHEN the user taps the details toggle, taps a point of the map, double-taps the map, opens the Settings page and goes back, and taps the location button with location access allowed and no position yet
- THEN each change appears from one frame to the next without intermediate frames, and the waiting location button's icon is steady and dimmed

### Requirement: UI-52 Motion and reduced motion – other changes at once
Every other change MUST happen at once: cards, notices, the status card and the attribution button appear and disappear without animation, and a chosen search result (SRCH-27) and a tap of the location button (LOC-13) show the map at its new place at once. No animation MUST run at launch. The map's and the tape's drags and flings follow the user's finger and are not animations in this sense; they MUST behave the same under the reduce-motion setting.

#### Scenario: Drags follow the finger under the reduce-motion setting
@android @ios @web
- GIVEN the device's reduce-motion setting is on
- AND the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user drags the map 100 pt left
- THEN the map centre is 46.6863° N, 7.880366° E
- WHEN the user drags the time tape until the needle is at 13:00
- THEN `#selected-time` shows `13:00`

#### Scenario: Manual check: cards, notices and moves of the map appear at once
@android @ios @web
- GIVEN the app not running, location access allowed, and a screen recording at 60 frames per second or more
- WHEN the user launches the app, waits until the attribution card collapses, taps the attribution button, selects `Sun & shade`, turns the network off and on again, taps the location button twice once a position is known, and chooses a search result
- THEN nothing is animated at launch, and the cards, the status card, the offline notice and the attribution button appear and disappear, and the map shows its new place, from one frame to the next
