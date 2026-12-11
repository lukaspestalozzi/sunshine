# Spec Delta

## MODIFIED Requirements

### Requirement: UI-54 Drawn states readable by tests – badge, position dot and icons
Each implementation MUST also expose, for UI tests only and without showing them to the user: the state that the badge's text shows (`sun`, `shade`, `night`, `unknown` or `not computed` for `Sun`, `Shade`, `Night`, `Unknown` or `…`); whether the position dot's position is fresh or old; the symbol shown by each element of UI-37's table, such as `my_location`; and the location button's icon: `pulsing` while waiting, `dimmed` while waiting under the reduce-motion setting (UI-52), else `steady`.

#### Scenario: The location button exposes its symbol and its icon, and the dot its freshness
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#location-button` shows the symbol `location_searching`
- AND the location button's icon is steady
- WHEN the user taps `#location-button`
- THEN `#location-button` shows the symbol `location_searching`
- AND the location button's icon is pulsing
- WHEN the device reports the position 46.6863° N, 7.8804° E
- THEN `#location-button` shows the symbol `my_location`
- AND the location button's icon is steady
- AND the position dot is fresh at 46.6863° N, 7.8804° E
- WHEN 61 s pass
- THEN the position dot is old at 46.6863° N, 7.8804° E
- AND `#location-button` shows the symbol `location_searching`

#### Scenario: Under the reduce-motion setting the waiting icon is exposed as dimmed
@android @ios @web
- GIVEN the device's reduce-motion setting is on
- AND the app's location access is precise
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN the location button's icon is dimmed
- AND `#location-button` shows the symbol `location_searching`

#### Scenario: The Settings and attribution buttons expose their symbols
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN `#settings-button` shows the symbol `settings`
- WHEN 5 s pass
- THEN `#attribution-button` shows the symbol `info`

#### Scenario: The badge's state is shown only as its text
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Night`

#### Scenario: The badge exposes the state that its text shows
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `…`
- AND the state badge is not computed
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#sun-state` shows `Sun`
- AND the state badge is sun
- WHEN the user selects the time 02:00
- THEN `#sun-state` shows `Night`
- AND the state badge is night
