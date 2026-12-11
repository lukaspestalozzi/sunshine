# Spec Delta

## MODIFIED Requirements

### Requirement: LOC-3 State changes – a fresh position arrives
When a fresh position arrives, the button MUST turn ready, whether it was idle, waiting or ready.

#### Scenario: A fresh position turns a waiting button ready and keeps a ready button ready
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN the location button is waiting
- WHEN the device reports the position 46.6900° N, 7.8700° E
- THEN the location button is ready
- WHEN the device reports the position 46.6830° N, 7.8580° E
- AND 1 s passes
- THEN the location button is ready
- AND the position dot is fresh at 46.6830° N, 7.8580° E

#### Scenario: A fresh position turns an idle button ready
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the user taps `#location-button`
- THEN the location button is idle
- WHEN the device reports the position 46.6900° N, 7.8700° E
- THEN the location button is ready

### Requirement: LOC-11 Position dot
While location access is allowed and the map screen is visible, the map MUST show the device's latest position as a dot at that position (±0.0001°), with a translucent circle around it whose radius is the position's reported horizontal accuracy (±10 %).
Before any position is known, no dot MUST be drawn.

#### Scenario: The dot and its accuracy circle show the latest position
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the device reports the position 46.6900° N, 7.8700° E with an accuracy of 200 m
- THEN the position dot is fresh at 46.6900° N, 7.8700° E
- AND the accuracy circle has a radius of 200 m
- WHEN the device reports the position 46.6830° N, 7.8580° E with an accuracy of 500 m
- AND 1 s passes
- THEN the position dot is fresh at 46.6830° N, 7.8580° E
- AND the accuracy circle has a radius of 500 m

#### Scenario: No dot is drawn before any position is known
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#position-dot` is not shown
- WHEN the user taps `#location-button`
- THEN the location button is waiting
- AND `#position-dot` is not shown
- AND `#position-accuracy` is not shown

#### Scenario: With access allowed at launch the dot appears without a tap
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- THEN the app is receiving position updates
- WHEN the device reports the position 46.6900° N, 7.8700° E
- THEN the position dot is fresh at 46.6900° N, 7.8700° E
- AND the map centre is Interlaken

### Requirement: LOC-15 Updates only while visible
The app MUST receive position updates only while the map screen is visible, at most one per second (it takes at most one position per second, however often the platform reports one), requested at the platform's highest accuracy (satellite positioning, plus network-based positions when available).
It MUST stop them when the app goes to the background, when the screen turns off and when a page (Settings, Offline, Search) replaces the map, and MUST resume them when the map screen is visible again.

#### Scenario: Position updates stop in the background and resume in the foreground
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN the app is receiving position updates
- WHEN the app goes to the background
- THEN the app is not receiving position updates
- WHEN the app returns to the foreground
- THEN the app is receiving position updates

#### Scenario: Position updates stop when the screen turns off
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN the app is receiving position updates
- WHEN the screen turns off
- THEN the app is not receiving position updates
- WHEN the screen turns on
- THEN the app is receiving position updates

#### Scenario: Position updates stop while the Settings or the Search page replaces the map
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the user taps `#settings-button`
- THEN the app is not receiving position updates
- WHEN the user taps `#settings-back`
- THEN the app is receiving position updates
- WHEN the user taps `#coordinates-label`
- THEN the app is not receiving position updates
- WHEN the user taps `#search-back`
- THEN the app is receiving position updates

#### Scenario: Position updates stop while the Offline page replaces the map
@android @ios
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN the app is not receiving position updates
- WHEN the user taps `#offline-back`
- AND the user taps `#settings-back`
- THEN the app is receiving position updates

#### Scenario: Position updates are requested at the platform's highest accuracy
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN the app is receiving position updates
- AND the app's request for positions asks for the platform's highest accuracy

#### Scenario: The app takes at most one position per second
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the device reports the position 46.6900° N, 7.8700° E
- AND the device reports the position 46.6901° N, 7.8701° E
- AND the device reports the position 46.6902° N, 7.8702° E
- THEN the app has taken at most 1 position between 2 s and 2 s
- WHEN 1 s passes
- THEN the app has taken at least 1 position between 2 s and 3 s
