## ADDED Requirements

### Requirement: POS-2 Permission – journey
Apps: on a device the app MUST ask for location access only on a tap of the button or when the user chooses `Start at` `My location`; never at launch.
When the user allows access in the dialog a tap opened, that tap MUST go on as a tap with access.
When access is refused for good, a tap MUST show `Location access is off for Sunshine.` with a `Settings` action that opens the app's system settings.

#### Scenario: Journey: Where am I
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN the location permission dialog is not shown
- AND the location button is idle
- WHEN the user taps `#location-button`
- THEN the location permission dialog is shown
- AND the location permission dialog offers precise and approximate access
- WHEN the user allows approximate access in the location permission dialog
- THEN the location button is waiting
- AND `Approximate location only. Allow precise location for your exact position.` is shown
- WHEN the device reports the position Grindelwald with an accuracy of 2 km
- THEN the location button is ready
- WHEN the user taps `#location-button`
- THEN the map centre is Grindelwald (±0.04°)
- AND the position dot is fresh at Grindelwald (±0.04°)
- AND the accuracy circle has a radius of 2 km
- WHEN 61 s pass
- THEN the position dot is old at Grindelwald (±0.04°)
- AND the location button is idle
- WHEN the app goes to the background
- AND the app's location access is precise
- AND the app returns to the foreground
- THEN the position dot is old at Grindelwald (±0.04°)
- WHEN the device reports the position Lauterbrunnen
- THEN the location button is ready
- WHEN the user taps `#location-button`
- THEN the map centre is Lauterbrunnen
- AND the position dot is fresh at Lauterbrunnen
- WHEN 2 s pass
- AND the device reports the position 46.5935° N, 7.9262° E
- THEN the pixel at the map position 46.5935° N, 7.9262° E is #D42A20
- WHEN the app goes to the background
- AND the app returns to the foreground
- THEN the position dot is old at 46.5935° N, 7.9262° E
- AND the pixel at the map position 46.5935° N, 7.9262° E is #8A949E
- WHEN the user taps `#settings-button`
- AND the user chooses `My location` for `Start at`
- THEN the location permission dialog is not shown
- WHEN the app is closed
- AND 2 s pass
- AND the app is launched
- THEN the map centre is Lauterbrunnen
- AND `#position-dot` is not shown
- WHEN the device reports the position Grindelwald
- THEN the map centre is Grindelwald
- WHEN 2 s pass
- AND the device reports the position Lauterbrunnen
- THEN the map centre is Grindelwald
- WHEN 61 s pass
- AND location is switched off on the device
- AND the user taps `#location-button`
- THEN `Location is switched off.` is shown
- AND `#location-notice-action` shows `Settings`
- WHEN location is switched on on the device
- AND the app is closed
- AND the app's location access is not decided
- AND the app is launched
- THEN the location permission dialog is not shown
- WHEN the user taps `#location-button`
- THEN the location permission dialog is shown
- WHEN the user refuses for good in the location permission dialog
- AND the device's screen reader is on
- AND the user taps `#location-button`
- AND 60 s pass
- THEN the location permission dialog is not shown
- AND `Location access is off for Sunshine.` is shown
- WHEN the user dismisses `#location-notice`
- THEN `#location-notice` is not shown
- WHEN the user taps `#location-button`
- AND the user taps `#location-notice-action`
- THEN the system settings are opened at the app's page
