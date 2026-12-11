# Spec Delta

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
