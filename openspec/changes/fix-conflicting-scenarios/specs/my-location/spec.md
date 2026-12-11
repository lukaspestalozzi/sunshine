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
