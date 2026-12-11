# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: UI-47 Text size – sizes that do not change`
- TO: `### Requirement: UI-47 Text size – level in scope and sizes that do not change`

## MODIFIED Requirements

### Requirement: UI-46 Descriptions for screen readers – status messages
Status messages MUST be announced by screen readers when they appear or change, politely (after the current speech) and without moving the focus: the offline notice and the website's request-limit notice (MAP-12), the status card's notice (SHADE-10), the location notices (LOC-8), the Search page's notices and changes of its results count (SRCH-3), and the result of `Clear saved places` (SRCH-29). The strip's progress (TIME-17) and the state badge are not announced on change.

#### Scenario: The map screen's notices are announced politely
@android @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN the user taps `#overlay-option-sun-shade`
- THEN `#overlay-notice` shows `Zoom in to see sun and shade`
- AND `#overlay-notice` is announced politely when it changes
- WHEN the device goes offline
- THEN `#offline-notice` is announced politely when it changes

#### Scenario: A location notice is announced politely
@android @web
- GIVEN the app's location access is refused for good
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN `#location-notice` is announced politely when it changes

#### Scenario: The Search page's notice and the result of clearing saved places are announced politely
@android @web
- GIVEN every search is not answered
- AND the app is launched
- WHEN the user searches for `eiger`
- THEN `#search-notice` shows `Searching…`
- AND `#search-notice` is announced politely when it changes
- WHEN the user taps `#search-back`
- AND the user taps `#settings-button`
- AND the user taps `#clear-saved-button`
- THEN `#clear-saved-message` shows `Saved places cleared`
- AND `#clear-saved-message` is announced politely when it changes

#### Scenario: Manual check: VoiceOver announces the status messages politely
@ios
- GIVEN the iOS app on a device with VoiceOver on, at the Alps overview, with location access refused for good
- WHEN the user selects `Sun & shade`, turns on airplane mode, taps the location button, searches for `eiger`, and on the Settings page taps `Clear saved places`
- THEN VoiceOver announces `Zoom in to see sun and shade`, the offline notice, `Location access is off for Sunshine.`, the Search page's notice and `Saved places cleared` each after the current speech, without moving the VoiceOver focus, and does not announce changes of the progress or the state badge

#### Scenario: The strip's progress and the state badge are not announced when they change
@android @web
- GIVEN every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `…`
- AND `#sun-state` is not announced when it changes
- AND `#tape-progress` is not announced when it changes
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#sun-state` shows `Sun`
- AND `#sun-state` is not announced when it changes
- AND `#tape-progress` is not announced when it changes

### Requirement: UI-47 Text size
Texts MUST follow the platform's text size setting, up to the level in scope. Elements that hold text grow to fit it: the pill and the headline wrap (the coordinates after the comma), the toggle's labels wrap between words and the toggle grows, the chips and rows grow, the date/time row takes further lines (UI-18), and the details, entries and results wrap. No text MUST be cut off, except the debug box's lower lines (UI-21); content that does not fit scrolls (UI-14, UI-17).

#### Scenario: At 200 % text size the texts stay whole and the panel's content scrolls
@android @ios @web
- GIVEN the text size is 200 %
- AND the stored settings are:
  | setting        | value     |
  | Details        | expanded  |
  | First-run hint | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#coordinates-text` shows `46.6863° N, 7.8632° E` with each number ±0.0001
- AND `#overlay-option-sun-shade` shows `Sun & shade`
- AND `#date-button` shows `Sunday 21 Dec`
- AND the content of `#sun-panel` does scroll
- WHEN the user scrolls `#sun-panel` until `#details-time-zone` is in view
- THEN `#details-time-zone` is fully visible
- AND `#details-time-zone` shows `Time zone Europe/Zurich`

#### Scenario: At 200 % text size no text is cut off on the map screen and the pages
@android @web
- GIVEN the text size is 200 %
- AND every search is answered with these places:
  | osm       | lat        | lon       | key     | value | name  | city        | state      | countrycode |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger | Grindelwald | Bern/Berne | CH          |
- AND the stored settings are:
  | setting        | value     |
  | Details        | expanded  |
  | First-run hint | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- THEN no text on the screen is truncated or cut off
- WHEN the user taps `#settings-button`
- THEN no text on the screen is truncated or cut off
- WHEN the user goes back
- AND the user searches for `eiger`
- THEN `#search-result-1-line` shows `peak · Grindelwald, Bern/Berne, CH`
- AND no text on the screen is truncated or cut off

### Requirement: UI-47 Text size – level in scope and sizes that do not change
The level in scope is the one that the platform's section names (AND-13, IOS-12, WEB-19); beyond it the layout is best effort. Sizes in pt of non-text elements MUST NOT change with the text size: the buttons' 48 pt, the attribution button's circle, the crosshair, the sun line, the tape's strip and its 70 pt per hour. The fit statements of UI-18, UI-23 and UI-24 are required at the default text size.

#### Scenario: At 200 % text size the buttons stay 48 pt and the tape keeps 70 pt per hour
@android @ios @web
- GIVEN the text size is 200 %
- AND the first-run hint has been dismissed
- AND the app is launched
- THEN `#settings-button` is 48 × 48 pt
- AND `#location-button` is 48 × 48 pt
- WHEN the user drags the time tape 70 pt left
- THEN `#selected-time` shows `13:00`
