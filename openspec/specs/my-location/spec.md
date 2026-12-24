# my-location Specification

## Purpose

The user's own position on the map screen: the location button, the permission for location access, the location notices, the position dot and the position updates (SPEC 3.6, POS-1 to POS-5).

## Requirements

### Requirement: POS-1 Location button
The location button MUST always be on the map screen, online or offline.
It MUST be idle at launch (icon `location_searching`), waiting while it waits for a position (the same icon, pulsing), and ready while a fresh position is known (icon `my_location`); it MUST turn idle again when the position gets old.
A fresh position MUST make it ready from every state, also one that arrives without a tap (POS-4).

#### Scenario: The location button is idle at launch
@android @ios @web
- GIVEN the app is launched
- THEN `#location-button` is shown
- AND the location button is idle
- AND `#location-button` shows the symbol `location_searching`

#### Scenario: The location button is on the map screen offline and online
@android @ios @web
- GIVEN the device is offline
- AND the app is launched
- THEN `#location-button` is shown
- WHEN the device goes online
- THEN `#location-button` is shown

#### Scenario: The location button pulses with the same icon while it waits for a position
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN the location button is waiting
- AND `#location-button` shows the symbol `location_searching`
- AND the location button's icon is pulsing

#### Scenario: A fresh position makes the idle button ready without a tap
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the device reports the position Interlaken
- THEN the location button is ready
- AND `#location-button` shows the symbol `my_location`

#### Scenario: A fresh position makes the waiting button ready
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#location-button`
- WHEN the device reports the position Interlaken
- THEN the location button is ready
- AND `#location-button` shows the symbol `my_location`

#### Scenario: The ready button turns idle again when the position gets old
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the device reports the position Interlaken
- AND 19 s pass
- THEN the location button is ready
- WHEN 42 s pass
- THEN the location button is idle
- AND `#location-button` shows the symbol `location_searching`

#### Scenario: A later position makes the button ready again for its own freshness
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the device reports the position Interlaken
- AND 45 s pass
- AND the device reports the position 46.6963° N, 7.8632° E
- AND 19 s pass
- THEN the location button is ready
- AND the position dot is fresh at 46.6963° N, 7.8632° E

### Requirement: POS-1 Location button – taps
A tap MUST move the location button from idle to waiting, from waiting back to idle, and, when ready, MUST centre the map on the latest position at the current zoom, at once.
The map MUST move to the user's position only on such a tap, and once after launch for `Start at` `My location`.

#### Scenario: A tap moves the button from idle to waiting and a second tap back to idle
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN the location button is waiting
- WHEN the user taps `#location-button`
- THEN the location button is idle

#### Scenario: A tap on the ready button centres the map on the latest position at the current zoom
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 14
- WHEN the device reports the position Grindelwald
- AND 2 s pass
- AND the device reports the position Lauterbrunnen
- AND the user taps `#location-button`
- THEN the map centre is Lauterbrunnen
- AND the map zoom is 14
- AND the location button is ready

#### Scenario: A position that arrives without a tap does not move the map
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the device reports the position Grindelwald
- AND 1 s passes
- THEN the location button is ready
- AND the map centre is Interlaken

#### Scenario: A position that arrives while the button waits does not move the map until the next tap
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the device reports the position Grindelwald
- AND 1 s passes
- THEN the location button is ready
- AND the map centre is Interlaken
- WHEN the user taps `#location-button`
- THEN the map centre is Grindelwald
- AND the map zoom is 12

#### Scenario: A tap on the idle button with an old position starts waiting and does not move the map
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the device reports the position 46.6963° N, 7.8632° E
- AND 61 s pass
- THEN the location button is idle
- AND the position dot is old at 46.6963° N, 7.8632° E
- WHEN the user taps `#location-button`
- THEN the location button is waiting
- AND the map centre is Interlaken

#### Scenario: With Start at My location the map moves to the user's position once after launch
@android @ios @web
- GIVEN the app's location access is precise
- AND the stored settings are:
  | setting   | value                     |
  | Start at  | My location               |
  | Last view | Interlaken at map zoom 12 |
- AND the app is launched
- WHEN the device reports the position Grindelwald
- AND 1 s passes
- THEN the map centre is Grindelwald
- AND the map zoom is 12
- WHEN 2 s pass
- AND the device reports the position Lauterbrunnen
- AND 1 s passes
- THEN the map centre is Grindelwald

### Requirement: POS-2 Permission
The app MUST ask for location access only on a tap of the button or when the user chooses `Start at` `My location`; never at launch and never for background use.
It MUST offer precise and approximate access.
When the user allows access in the dialog a tap opened, that tap MUST go on as a tap with access.

#### Scenario: No location permission dialog is shown at launch or on a return to the app
@android @ios @web
- GIVEN the app is launched
- THEN the location permission dialog is not shown
- AND the app is not receiving position updates
- WHEN the app goes to the background
- AND the app returns to the foreground
- THEN the location permission dialog is not shown

#### Scenario: No location permission dialog is shown at a launch with Start at My location
@android @ios @web
- GIVEN the stored settings are:
  | setting  | value       |
  | Start at | My location |
- AND the app is launched
- THEN the location permission dialog is not shown

#### Scenario: A tap of the location button asks for location access
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#location-button`
- THEN the location permission dialog is shown

#### Scenario: Choosing My location for Start at asks for location access
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN the location permission dialog is not shown
- WHEN the user chooses `My location` for `Start at`
- THEN the location permission dialog is shown

#### Scenario: A tap asks again after a refusal that was not for good
@android @web
- GIVEN the app's location access is refused
- AND the app is launched
- THEN the location permission dialog is not shown
- WHEN the user taps `#location-button`
- THEN the location permission dialog is shown

#### Scenario: The app does not ask for location access in the background
@android @ios
- GIVEN the app is launched
- WHEN the user taps `#location-button`
- AND the user allows precise access in the location permission dialog
- THEN the app has not asked for location access in the background

#### Scenario: The location permission dialog offers precise and approximate access
@android @ios
- GIVEN the app is launched
- WHEN the user taps `#location-button`
- THEN the location permission dialog offers precise and approximate access

#### Scenario: A tap goes on as a tap with access when the user allows access in its dialog
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the user allows precise access in the location permission dialog
- THEN the location permission dialog is not shown
- AND the location button is waiting
- AND the app is receiving position updates
- WHEN the device reports the position Interlaken
- THEN the location button is ready
- AND the position dot is fresh at Interlaken

#### Scenario: A tap goes on as a tap with access when the user allows access once
@ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the user allows access once in the location permission dialog
- THEN the location button is waiting
- AND the app is receiving position updates

### Requirement: POS-2 Permission – access refused for good
When access is refused for good, a tap MUST show `Location access is off for Sunshine.` with a `Settings` action that opens the app's system settings.

#### Scenario: A tap with access refused for good shows the notice and no dialog
@android @ios @web
- GIVEN the app's location access is refused for good
- AND the app is launched
- THEN `#location-notice` is not shown
- WHEN the user taps `#location-button`
- THEN the location permission dialog is not shown
- AND `#location-notice` is shown
- AND `Location access is off for Sunshine.` is shown

#### Scenario: A tap after the user refused for good in the dialog shows the notice
@android @ios @web
- GIVEN the app is launched
- AND the user taps `#location-button`
- AND the user refuses for good in the location permission dialog
- WHEN the user taps `#location-button`
- THEN the location permission dialog is not shown
- AND `#location-notice` is shown
- AND `Location access is off for Sunshine.` is shown

#### Scenario: The Settings action of the refused notice opens the app's system settings
@android @ios
- GIVEN the app's location access is refused for good
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN `#location-notice-action` shows `Settings`
- WHEN the user taps `#location-notice-action`
- THEN the system settings are opened at the app's page

### Requirement: POS-2 Permission – location switched off
When the device's location is switched off, a tap MUST show `Location is switched off.` with a `Settings` action that opens the location settings.

#### Scenario: A tap with the device's location switched off shows the notice
@android @ios @web
- GIVEN location is switched off on the device
- AND the app's location access is precise
- AND the app is launched
- THEN `#location-notice` is not shown
- WHEN the user taps `#location-button`
- THEN `#location-notice` is shown
- AND `Location is switched off.` is shown

#### Scenario: The Settings action of the switched-off notice opens the location settings
@android
- GIVEN location is switched off on the device
- AND the app's location access is precise
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN `#location-notice-action` shows `Settings`
- WHEN the user taps `#location-notice-action`
- THEN the system settings are opened at the location settings

### Requirement: POS-2 Permission – location switched off on iOS
iOS: the `Settings` action of the notice `Location is switched off.` MUST open the app's page (APPLE-2).

#### Scenario: On iOS the Settings action of the switched-off notice opens the app's page
@ios
- GIVEN location is switched off on the device
- AND the app's location access is precise
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN `Location is switched off.` is shown
- AND `#location-notice-action` shows `Settings`
- WHEN the user taps `#location-notice-action`
- THEN the system settings are opened at the app's page

### Requirement: POS-2 Permission – approximate access
With approximate access only, each tap MUST also show `Approximate location only. Allow precise location for your exact position.` With approximate access the app MUST use a position as the platform gives it, which MAY lie up to 0.04° in latitude and in longitude from the device's own; a tap MUST centre the map there.

#### Scenario: A tap with approximate access shows the approximate notice and still starts waiting
@android @ios
- GIVEN the app's location access is approximate
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN `#location-notice` is shown
- AND `Approximate location only. Allow precise location for your exact position.` is shown
- AND the location button is waiting

#### Scenario: Each tap with approximate access shows the approximate notice again
@android @ios
- GIVEN the app's location access is approximate
- AND the app is launched
- AND the user taps `#location-button`
- AND the user dismisses `#location-notice`
- WHEN the user taps `#location-button`
- THEN `#location-notice` is shown
- AND `Approximate location only. Allow precise location for your exact position.` is shown
- AND the location button is idle

#### Scenario: A tap on the ready button with approximate access centres the map and shows the approximate notice
@android @ios
- GIVEN the app's location access is approximate
- AND the app is launched showing Interlaken at map zoom 12
- AND the device reports the position Grindelwald with an accuracy of 2 km
- WHEN the user taps `#location-button`
- THEN the map centre is Grindelwald (±0.04°)
- AND `#location-notice` is shown
- AND `Approximate location only. Allow precise location for your exact position.` is shown

#### Scenario: A tap that the user answers with approximate access shows the approximate notice
@android @ios
- GIVEN the app is launched
- WHEN the user taps `#location-button`
- AND the user allows approximate access in the location permission dialog
- THEN `#location-notice` is shown
- AND `Approximate location only. Allow precise location for your exact position.` is shown
- AND the location button is waiting

#### Scenario: A tap with precise access shows no notice
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN the location button is waiting
- AND `#location-notice` is not shown

### Requirement: POS-2 Permission – withdrawn access
A withdrawn access, found at a tap or on return to the app, MUST remove the dot without a notice.

#### Scenario: An access withdrawn while the app was in the background removes the dot without a notice
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- AND the device reports the position Interlaken
- WHEN the app goes to the background
- AND the app's location access is refused for good
- AND the app returns to the foreground
- THEN `#position-dot` is not shown
- AND `#location-notice` is not shown

#### Scenario: A withdrawn access found at a tap removes the dot without a notice
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- AND the device reports the position Interlaken
- WHEN the app's location access is not decided
- AND the user taps `#location-button`
- THEN `#position-dot` is not shown
- AND `#location-notice` is not shown

### Requirement: POS-2 Permission – Start at My location
`My location` MUST stay selected for `Start at` whatever the answer; while access is missing, Settings MUST note `Location access is off: the map opens at the last view.`

#### Scenario: My location stays selected and Settings notes the missing access after a refusal for good
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user chooses `My location` for `Start at`
- AND the user refuses for good in the location permission dialog
- THEN `#setting-start-at-note` shows `Location access is off: the map opens at the last view.`
- WHEN the user taps `#setting-start-at`
- THEN `#choice-option-my-location` is selected

#### Scenario: My location stays selected and Settings notes the missing access after a refusal that is not for good
@android @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user chooses `My location` for `Start at`
- AND the user refuses in the location permission dialog
- THEN `#setting-start-at-note` shows `Location access is off: the map opens at the last view.`
- WHEN the user taps `#setting-start-at`
- THEN `#choice-option-my-location` is selected

#### Scenario: My location stays selected and Settings notes the missing access after the prompt is closed
@web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user chooses `My location` for `Start at`
- AND the user closes the prompt without deciding in the location permission dialog
- THEN `#setting-start-at-note` shows `Location access is off: the map opens at the last view.`
- WHEN the user taps `#setting-start-at`
- THEN `#choice-option-my-location` is selected

#### Scenario: My location stays selected without a note once access is allowed
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user chooses `My location` for `Start at`
- AND the user allows precise access in the location permission dialog
- THEN `#setting-start-at-note` is not shown
- WHEN the user taps `#setting-start-at`
- THEN `#choice-option-my-location` is selected

#### Scenario: Settings notes the missing access while access is not decided
@android @ios @web
- GIVEN the stored settings are:
  | setting  | value       |
  | Start at | My location |
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN `#setting-start-at-note` shows `Location access is off: the map opens at the last view.`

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
- THEN the position dot is fresh at Lauterbrunnen
- AND the location button is ready
- WHEN the user taps `#location-button`
- THEN the map centre is Lauterbrunnen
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

### Requirement: POS-3 Notices
Location notices MUST be short and non-blocking, with one text and at most one action.
Each MUST stay at least 8 s, or until the user acts while a screen reader is on.
A new notice MUST replace the old one.

#### Scenario: A location notice stays at least 8 s
@android @ios @web
- GIVEN the app's location access is refused for good
- AND the app is launched
- WHEN the user taps `#location-button`
- AND 6.9 s pass
- THEN `#location-notice` is shown
- AND `Location access is off for Sunshine.` is shown

#### Scenario: A location notice does not block the map
@android @ios @web
- GIVEN the app's location access is refused for good
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN `#location-notice` is shown
- AND no dialog is shown
- WHEN the user pans the map to Grindelwald
- THEN the map centre is Grindelwald

#### Scenario: A new location notice replaces the old one
@android @ios @web
- GIVEN the app's location access is refused for good
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN `Location access is off for Sunshine.` is shown
- WHEN the app's location access is precise
- AND location is switched off on the device
- AND the user taps `#location-button`
- THEN `Location is switched off.` is shown
- AND `Location access is off for Sunshine.` is not shown

#### Scenario: With a screen reader on a location notice stays until the user acts
@android @ios
- GIVEN the device's screen reader is on
- AND the app's location access is refused for good
- AND the app is launched
- WHEN the user taps `#location-button`
- AND 60 s pass
- THEN `#location-notice` is shown
- AND `Location access is off for Sunshine.` is shown
- WHEN the user dismisses `#location-notice`
- THEN `#location-notice` is not shown

### Requirement: POS-3 Notices – website
Web: a location notice MUST have no action, and it MUST be announced as a status message.

#### Scenario: The website's location notice has one text and no action and is announced as a status message
@web
- GIVEN the app's location access is refused for good
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN `#location-notice` shows `Location access is off for Sunshine.`
- AND `#location-notice-action` is not shown
- AND `#location-notice` is announced politely when it changes

### Requirement: POS-4 Position dot
While access is allowed and the map screen is visible, the map MUST show the user's latest position, without a tap; access granted in the system's settings MUST show it with the next position.
It MUST be a red dot with a translucent circle of the reported accuracy; there MUST be no heading.
There MUST be no dot before the first position.

#### Scenario: The dot shows a reported position without a tap
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the device reports the position 46.6863° N, 7.8732° E
- THEN the position dot is fresh at 46.6863° N, 7.8732° E

#### Scenario: The dot moves to the latest position
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the device reports the position 46.6863° N, 7.8732° E
- AND 2 s pass
- AND the device reports the position 46.6963° N, 7.8632° E
- THEN the position dot is fresh at 46.6963° N, 7.8632° E

#### Scenario: Access granted in the system's settings shows the dot with the next position
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the app goes to the background
- AND the app's location access is precise
- AND the app returns to the foreground
- AND the device reports the position Interlaken
- THEN the position dot is fresh at Interlaken
- AND the location permission dialog is not shown

#### Scenario: The fresh dot is red with a circle of the reported accuracy
@android @ios @web
- GIVEN the app's location access is precise
- AND the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the device reports the position 46.6913° N, 7.8732° E with an accuracy of 300 m
- THEN the position dot is fresh at 46.6913° N, 7.8732° E
- AND the accuracy circle has a radius of 300 m
- AND the pixel at the map position 46.6913° N, 7.8732° E is #D42A20

#### Scenario: A reported heading shows no direction at the dot
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the device reports the position 46.6863° N, 7.8732° E
- AND the device reports the heading 90°
- THEN the position dot shows no direction

#### Scenario: There is no dot before the first position
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- THEN the app is receiving position updates
- AND `#position-dot` is not shown

#### Scenario: A last known position of the device from before the launch shows no dot
@android @ios @web
- GIVEN the app's location access is precise
- AND the device's last known position is Interlaken, received 5 s ago
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#position-dot` is not shown
- AND the location button is idle

### Requirement: POS-4 Position dot – fresh and old
A position MUST be fresh for F after it was received with the map screen visible, where F is between 20 s and 60 s (GEN-3).
When the app returns from the background, the last position MUST be old until a new one arrives.
An old position MUST be drawn grey.

#### Scenario: A position stays fresh for at least 20 s and at most 60 s
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the device reports the position Interlaken
- THEN the position dot is fresh at Interlaken
- WHEN 19 s pass
- THEN the position dot is fresh at Interlaken
- WHEN 42 s pass
- THEN the position dot is old at Interlaken

#### Scenario: The last position is old after a return from the background until a new one arrives
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- AND the device reports the position Interlaken
- WHEN the app goes to the background
- AND the app returns to the foreground
- THEN the position dot is old at Interlaken
- AND the location button is idle
- WHEN 2 s pass
- AND the device reports the position 46.6963° N, 7.8632° E
- THEN the position dot is fresh at 46.6963° N, 7.8632° E
- AND the location button is ready

#### Scenario: An old position is drawn grey
@android @ios @web
- GIVEN the app's location access is precise
- AND the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the device reports the position 46.6913° N, 7.8732° E
- AND 61 s pass
- THEN the position dot is old at 46.6913° N, 7.8732° E
- AND the pixel at the map position 46.6913° N, 7.8732° E is #8A949E

### Requirement: POS-5 Updates
Positions MUST be received only while the map screen is visible, at most once per second, at the highest accuracy, also without network.
They MUST stop in the background, with the screen off and on every page.

#### Scenario: Positions are received at the highest accuracy while the map screen is visible
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched
- THEN the app is receiving position updates
- AND the app's request for positions asks for the platform's highest accuracy

#### Scenario: At most one position is taken per second
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the device reports the position 46.6863° N, 7.8732° E
- AND 0.5 s pass
- AND the device reports the position 46.6873° N, 7.8732° E
- AND 0.4 s pass
- AND the device reports the position 46.6883° N, 7.8732° E
- THEN the app has taken exactly 1 position between 1 s and 1.9 s
- WHEN 2 s pass
- AND the device reports the position 46.6963° N, 7.8632° E
- THEN the position dot is fresh at 46.6963° N, 7.8632° E

#### Scenario: Positions are received without network
@android @ios @web
- GIVEN the device is offline
- AND the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- THEN the app is receiving position updates
- WHEN the device reports the position Interlaken
- THEN the position dot is fresh at Interlaken
- AND the location button is ready

#### Scenario: Position updates stop in the background and go on after the return
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched
- WHEN the app goes to the background
- THEN the app is not receiving position updates
- WHEN the app returns to the foreground
- THEN the app is receiving position updates

#### Scenario: Position updates stop while the screen is off
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched
- WHEN the screen turns off
- THEN the app is not receiving position updates
- WHEN the screen turns on
- THEN the app is receiving position updates

#### Scenario: Position updates stop on the Settings page and on the Search page
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN the app is not receiving position updates
- WHEN the user taps `#settings-back`
- THEN the app is receiving position updates
- WHEN the user taps `#coordinates-label`
- THEN the app is not receiving position updates
- WHEN the user taps `#search-back`
- THEN the app is receiving position updates

#### Scenario: Position updates stop on the Custom resolution page
@android @ios @web
- GIVEN the app's location access is precise
- AND the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-custom-resolution`
- THEN `#custom-resolution-page` is shown
- AND the app is not receiving position updates

#### Scenario: Position updates stop on the Offline maps page
@android @ios
- GIVEN the app's location access is precise
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#offline-page` is shown
- AND the app is not receiving position updates

#### Scenario: A position reported while a page is open is not received
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#settings-button`
- WHEN the device reports the position Interlaken
- AND the user taps `#settings-back`
- THEN the app has taken no positions
- AND `#position-dot` is not shown
