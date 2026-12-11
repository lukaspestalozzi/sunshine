# my-location Specification

## Purpose

The user's own position on the map: the location button and its three states, asking for
location access from the button and the Settings page, the location notices, the position dot
with its accuracy circle, fresh and old positions, centring the map, waiting for a position and
receiving position updates only while the map is visible, as section 3.9 of the spec (LOC-1 to
LOC-15) specifies.

## Requirements

### Requirement: LOC-1 Location button
The map screen MUST show a location button, online and offline, also when no map tile of the visible area is available.
It MUST be placed, styled and kept uncovered as UI-12, UI-14, UI-17 and UI-23 specify.

#### Scenario: The location button is shown at launch, whole and 48 pt square
@android @ios @web
- GIVEN the app is launched
- THEN `#location-button` is shown
- AND `#location-button` is fully visible
- AND `#location-button` is 48 × 48 pt
- AND the location button is idle

#### Scenario: The location button is shown while the device is offline
@android @ios @web
- GIVEN the device is offline
- AND the app is launched
- THEN `#offline-notice` is shown
- AND `#location-button` is fully visible
- AND the location button is idle

#### Scenario: The location button is shown and works when no map tile is available
@android @ios @web
- GIVEN every map tile is answered with HTTP 404
- AND the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#location-button` is fully visible
- WHEN the user taps `#location-button`
- THEN the location button is waiting

### Requirement: LOC-2 Button states
The button MUST show which of three states it is in, with the icons of UI-37.
It MUST be idle when no fresh position (LOC-12) is known and the user is not waiting for one, or a tap found location switched off on the device, or location access was found withdrawn (LOC-3): the idle icon, fully opaque.
The button MUST be idle at launch.

#### Scenario: The button is idle at launch with its idle icon steady
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- THEN the location button is idle
- AND `#location-button` shows the symbol `location_searching`
- AND the location button's icon is steady

#### Scenario: A tap that finds location switched off makes the button idle though a fresh position is known
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the device reports the position 46.6900° N, 7.8700° E
- THEN the location button is ready
- WHEN location is switched off on the device
- AND the user taps `#location-button`
- THEN the location button is idle
- AND `#location-button` shows the symbol `location_searching`
- AND the position dot is fresh at 46.6900° N, 7.8700° E

### Requirement: LOC-2 Button states – waiting
The button MUST be waiting when the user tapped it while no fresh position was known (LOC-14): the idle icon, pulsing as UI-37 and UI-52 specify.

#### Scenario: The waiting button pulses its idle icon
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN the location button is waiting
- AND `#location-button` shows the symbol `location_searching`
- AND the location button's icon is pulsing

#### Scenario: Under reduce motion the waiting button shows its idle icon dimmed
@android @ios @web
- GIVEN the device's reduce-motion setting is on
- AND the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN `#location-button` shows the symbol `location_searching`
- AND the location button's icon is dimmed

### Requirement: LOC-2 Button states – ready
The button MUST be ready when a fresh position is known, and since it arrived no tap found location switched off and access was not found withdrawn (LOC-3): the ready icon, fully opaque.

#### Scenario: The ready button shows the ready icon steady
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the device reports the position 46.6900° N, 7.8700° E
- THEN the location button is ready
- AND `#location-button` shows the symbol `my_location`
- AND the location button's icon is steady

### Requirement: LOC-3 State changes
The button's state MUST change only as the table of LOC-3 says, the actions happening in the order listed; access allowed means precise or approximate access.
A tap while access is not allowed MUST ask for access (LOC-4): an idle button stays idle, and a waiting or a ready button MUST turn idle (access withdrawn).
LOC-5 handles the answer to an access request; LOC-9 adds a notice to taps under approximate access.

#### Scenario: A tap without access asks for it and the idle button stays idle
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN the location permission dialog is shown
- AND the location button is idle
- AND `#location-notice` is not shown

#### Scenario: A tap that finds access withdrawn while waiting asks for access and turns the button idle
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN the location button is waiting
- WHEN the app's location access is not decided
- AND the user taps `#location-button`
- THEN the location permission dialog is shown
- AND the location button is idle

#### Scenario: A tap that finds access refused for good while ready removes the dot and turns the button idle
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the device reports the position 46.6900° N, 7.8700° E
- THEN the location button is ready
- WHEN the app's location access is refused for good
- AND the user taps `#location-button`
- THEN the location permission dialog is not shown
- AND `#location-notice` is shown
- AND `#position-dot` is not shown
- AND the location button is idle
- AND the map centre is Interlaken

### Requirement: LOC-3 State changes – tap with location switched off
A tap while access is allowed and location is switched off on the device MUST show the switched-off notice (LOC-10) and leave the button idle, whether it was idle, waiting or ready.

#### Scenario: From waiting a tap with location switched off shows the notice and turns the button idle
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN the location button is waiting
- WHEN location is switched off on the device
- AND the user taps `#location-button`
- THEN `#location-notice` is shown
- AND the location button is idle
- AND the map centre is Interlaken

#### Scenario: From ready a tap with location switched off shows the notice and turns the button idle
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the device reports the position 46.6900° N, 7.8700° E
- THEN the location button is ready
- WHEN location is switched off on the device
- AND the user taps `#location-button`
- THEN `#location-notice` is shown
- AND the location button is idle
- AND the map centre is Interlaken

### Requirement: LOC-3 State changes – tap with location on
A tap while access is allowed and location is on MUST turn an idle button waiting and a waiting button idle; on a ready button it MUST centre the map (LOC-13), and the button stays ready.

#### Scenario: From idle a tap with location on starts waiting without moving the map
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN the location button is waiting
- AND the location permission dialog is not shown
- AND `#location-notice` is not shown
- AND the map centre is Interlaken

#### Scenario: From waiting a tap with location on turns the button idle
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the user taps `#location-button`
- THEN the location button is idle
- AND `#location-notice` is not shown

#### Scenario: From ready a tap with location on centres the map and the button stays ready
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the device reports the position 46.6900° N, 7.8700° E
- AND the user taps `#location-button`
- THEN the map centre is 46.6900° N, 7.8700° E
- AND the location button is ready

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

### Requirement: LOC-3 State changes – the position turns old
When the position turns old (LOC-12), an idle button MUST stay idle, a waiting button MUST stay waiting, and a ready button MUST turn idle.

#### Scenario: A ready button turns idle when its position turns old
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the device reports the position 46.6900° N, 7.8700° E
- THEN the location button is ready
- WHEN the clock reaches 63 s
- THEN the position dot is old at 46.6900° N, 7.8700° E
- AND the location button is idle

#### Scenario: A waiting button stays waiting when the position turns old
@android @ios @web
- GIVEN the window is 1180 × 820 pt
- AND the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the device reports the position 46.6900° N, 7.8700° E
- AND location is switched off on the device
- AND the user taps `#location-button`
- THEN the location button is idle
- WHEN location is switched on on the device
- AND the user taps `#location-button`
- THEN the location button is waiting
- AND the position dot is fresh at 46.6900° N, 7.8700° E
- WHEN the clock reaches 63 s
- THEN the position dot is old at 46.6900° N, 7.8700° E
- AND the location button is waiting

### Requirement: LOC-3 State changes – access found withdrawn
When access is found withdrawn as it is read (LOC-7), the app MUST remove the dot (LOC-11) without a notice, and the button MUST stay or turn idle, whether it was idle, waiting or ready.

#### Scenario: Access found withdrawn on the return to the foreground removes the dot of a ready button without a notice
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the device reports the position 46.6900° N, 7.8700° E
- THEN the location button is ready
- WHEN the app goes to the background
- AND the app's location access is refused for good
- AND the app returns to the foreground
- THEN `#position-dot` is not shown
- AND `#location-notice` is not shown
- AND the location permission dialog is not shown
- AND the location button is idle

#### Scenario: Access found withdrawn on the return to the foreground ends the waiting without a notice
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN the location button is waiting
- WHEN the app goes to the background
- AND the app's location access is refused for good
- AND the app returns to the foreground
- THEN the location button is idle
- AND `#location-notice` is not shown
- AND the location permission dialog is not shown

#### Scenario: Access found withdrawn on the return to the foreground removes the old dot of an idle button
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the device reports the position 46.6900° N, 7.8700° E
- AND the clock reaches 63 s
- THEN the position dot is old at 46.6900° N, 7.8700° E
- AND the location button is idle
- WHEN the app goes to the background
- AND the app's location access is refused for good
- AND the app returns to the foreground
- THEN `#position-dot` is not shown
- AND `#location-notice` is not shown
- AND the location button is idle

### Requirement: LOC-4 Asking for location access
The app MUST ask for location access only when access is not allowed yet and the user either taps the location button or selects `My location` for `Start at` (LOC-6); it MUST NOT ask at launch or at any other moment.
It MUST ask for access while the app is in use only, offering precise and approximate location where the platform offers that choice, and MUST NOT ask for access in the background.

#### Scenario: The app does not ask for access at launch or when the map is shown again
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN the location permission dialog is not shown
- WHEN 10 s pass
- AND the app goes to the background
- AND the app returns to the foreground
- AND the user taps `#settings-button`
- AND the user taps `#settings-back`
- THEN the location permission dialog is not shown
- AND no dialog is shown
- AND the location button is idle

#### Scenario: With Start at My location the app does not ask for access at launch
@android @ios @web
- GIVEN the stored settings are:
  | setting   | value                     |
  | Start at  | My location               |
  | Last view | Interlaken at map zoom 12 |
- AND the app is launched
- THEN the location permission dialog is not shown
- AND the map centre is Interlaken
- WHEN the user taps `#settings-button`
- THEN the location permission dialog is not shown

#### Scenario: A tap asks for access while access is refused but not for good
@android @web
- GIVEN the app's location access is refused
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN the location permission dialog is shown

#### Scenario: A tap with access allowed does not ask
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN the location permission dialog is not shown
- AND the location button is waiting

#### Scenario: Approximate access allowed in the dialog is access allowed
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN the location permission dialog is shown
- WHEN the user allows approximate access in the location permission dialog
- THEN the location button is waiting
- WHEN the device reports the position 46.6900° N, 7.8700° E with an accuracy of 1 km
- THEN the position dot is fresh at 46.6900° N, 7.8700° E
- AND the accuracy circle has a radius of 1 km

#### Scenario: The app asks for location access while in use only
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN the location permission dialog is shown
- AND the app has not asked for location access in the background
- WHEN the user allows precise access in the location permission dialog
- AND the app goes to the background
- AND the app returns to the foreground
- THEN the app has not asked for location access in the background

### Requirement: LOC-5 Answer to a request from the button
After the user answers the dialog that a tap asked for with precise or approximate access allowed, the tap MUST be handled as a tap with that access (LOC-3): centring when ready, otherwise waiting.

#### Scenario: Access allowed in the dialog starts waiting and the next position makes the button ready
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN the location permission dialog is shown
- WHEN the user allows precise access in the location permission dialog
- THEN no dialog is shown
- AND the location button is waiting
- AND the app is receiving position updates
- WHEN the device reports the position 46.6900° N, 7.8700° E
- THEN the location button is ready
- AND the position dot is fresh at 46.6900° N, 7.8700° E
- AND the map centre is Interlaken

### Requirement: LOC-5 Answer to a request from the button – refusal that asks again
After the user refuses access in the dialog that a tap asked for, and the platform would show the dialog again, nothing else MUST happen: the button keeps its state, and the next tap asks again.

#### Scenario: A refusal that the platform would ask again changes nothing and the next tap asks again
@android @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the user refuses in the location permission dialog
- THEN no dialog is shown
- AND `#location-notice` is not shown
- AND the location button is idle
- WHEN the user taps `#location-button`
- THEN the location permission dialog is shown

#### Scenario: A prompt closed without deciding changes nothing and the next tap asks again
@web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the user closes the prompt without deciding in the location permission dialog
- THEN no dialog is shown
- AND `#location-notice` is not shown
- AND the location button is idle
- WHEN the user taps `#location-button`
- THEN the location permission dialog is shown

### Requirement: LOC-5 Answer to a request from the button – refused for good
After the user refuses access and the platform no longer shows the dialog (refused for good), the notice `Location access is off for Sunshine.` MUST be shown, whose `Settings` opens the app's page in the system settings, and the button MUST turn idle.
While access is refused for good, every tap MUST show that notice again (the platform answers without a dialog), and the button MUST stay idle.

#### Scenario: Refusing for good shows the access notice whose Settings opens the app's page
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the user refuses for good in the location permission dialog
- THEN `#location-notice` shows `Location access is off for Sunshine. Settings`
- AND the location button is idle
- WHEN the user taps `#location-notice-action`
- THEN the system settings are opened at the app's page

#### Scenario: Refusing for good shows the access notice and leaves the button idle
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the user refuses for good in the location permission dialog
- THEN `Location access is off for Sunshine.` is shown
- AND the location permission dialog is not shown
- AND the location button is idle

#### Scenario: While access is refused for good every tap shows the notice again without a dialog
@android @ios
- GIVEN the app's location access is refused for good
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN the location permission dialog is not shown
- AND `#location-notice` shows `Location access is off for Sunshine. Settings`
- AND the location button is idle
- WHEN the user dismisses `#location-notice`
- THEN `#location-notice` is not shown
- WHEN the user taps `#location-button`
- THEN the location permission dialog is not shown
- AND `#location-notice` shows `Location access is off for Sunshine. Settings`
- AND the location button is idle

#### Scenario: While access is refused for good a tap shows the notice without a dialog
@android @ios @web
- GIVEN the app's location access is refused for good
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN the location permission dialog is not shown
- AND `Location access is off for Sunshine.` is shown
- AND the location button is idle

### Requirement: LOC-5 Answer to a request from the button – iOS
iOS: the platform shows its dialog only once: after a refusal, every tap of the location button MUST show `Location access is off for Sunshine.` (IOS-4), and the button MUST stay idle.

#### Scenario: On iOS a refusal in the dialog is for good
@ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the user refuses for good in the location permission dialog
- THEN `Location access is off for Sunshine.` is shown
- WHEN the user dismisses `#location-notice`
- AND the user taps `#location-button`
- THEN the location permission dialog is not shown
- AND `Location access is off for Sunshine.` is shown
- AND the location button is idle

### Requirement: LOC-6 Asking from the Settings page
When the user selects `My location` for `Start at` (SET-8) while access is not allowed, the app MUST ask for access whenever the platform would still show the dialog, also when `My location` is selected again.
`My location` MUST stay selected whatever the answer, and the map MUST NOT move then.
The Settings page shows the note of SET-8 and none of the notices of LOC-8.

#### Scenario: Selecting My location asks for access and stays selected after a refusal for good
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user chooses `My location` for `Start at`
- THEN the location permission dialog is shown
- WHEN the user refuses for good in the location permission dialog
- THEN `#setting-start-at-note` shows `Location access is off: the map opens at the last view.`
- AND `#location-notice` is not shown
- WHEN the user taps `#setting-start-at`
- THEN the choice dialog `Start at` lists the options `Last view`, `My location` and `Alps overview`, with `My location` marked
- WHEN the user taps `#choice-dialog-cancel`
- AND the user taps `#settings-back`
- THEN the map centre is Interlaken (±0.0002°)
- AND `#location-notice` is not shown

#### Scenario: Selecting My location again asks again while the platform would show the dialog
@android @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user chooses `My location` for `Start at`
- AND the user refuses in the location permission dialog
- THEN no dialog is shown
- AND `#setting-start-at-note` shows `Location access is off: the map opens at the last view.`
- WHEN the user chooses `My location` for `Start at`
- THEN the location permission dialog is shown

#### Scenario: With access refused for good selecting My location shows neither a dialog nor a notice
@android @ios @web
- GIVEN the app's location access is refused for good
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user chooses `My location` for `Start at`
- THEN no dialog is shown
- AND `#location-notice` is not shown
- AND `#setting-start-at-note` shows `Location access is off: the map opens at the last view.`

#### Scenario: Access allowed from the Settings page does not move the map
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#settings-button`
- AND the user chooses `My location` for `Start at`
- AND the user allows precise access in the location permission dialog
- THEN `#setting-start-at-note` is not shown
- WHEN the user taps `#settings-back`
- AND the device reports the position 46.6900° N, 7.8700° E
- THEN the position dot is fresh at 46.6900° N, 7.8700° E
- AND the map centre is Interlaken (±0.0002°)

### Requirement: LOC-7 Access changed outside the app
The app MUST read the current location access at each tap of the location button and each time it returns to the foreground.
When the user allowed access in the system settings meanwhile, the position dot MUST appear once a position arrives, without a further tap, and the note of SET-8 MUST disappear.

#### Scenario: Access allowed outside the app is read at the next tap
@android @ios @web
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the app's location access is precise
- AND the user taps `#location-button`
- THEN the location permission dialog is not shown
- AND the location button is waiting

#### Scenario: Access allowed in the system settings shows the dot without a further tap
@android @ios @web
- GIVEN the app's location access is refused for good
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN `#location-notice` is shown
- WHEN the app goes to the background
- AND the app's location access is precise
- AND the app returns to the foreground
- THEN the app is receiving position updates
- WHEN the device reports the position 46.6900° N, 7.8700° E
- THEN the position dot is fresh at 46.6900° N, 7.8700° E
- AND the location button is ready

#### Scenario: The note of Start at disappears when access was allowed outside the app
@android @ios @web
- GIVEN the stored settings are:
  | setting  | value       |
  | Start at | My location |
- AND the app's location access is refused for good
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN `#setting-start-at-note` shows `Location access is off: the map opens at the last view.`
- WHEN the app goes to the background
- AND the app's location access is precise
- AND the app returns to the foreground
- THEN `#setting-start-at-note` is not shown

### Requirement: LOC-8 Notices
The notices of section 3.9 MUST be transient, non-blocking messages that follow the platform's conventions, shown as UI-22 specifies, each with one text and the action `Settings`.

#### Scenario: A location notice has one text and the action Settings
@android @ios
- GIVEN the app's location access is refused for good
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN `#location-notice` shows `Location access is off for Sunshine. Settings`
- AND `#location-notice-action` shows `Settings`
- WHEN the user taps `#location-notice-action`
- THEN the system settings are opened at the app's page

#### Scenario: A location notice does not block the map
@android @ios @web
- GIVEN the app's location access is precise
- AND location is switched off on the device
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN `#location-notice` is shown
- WHEN the user taps the map at the map position 46.6900° N, 7.8700° E
- THEN the map centre is 46.6900° N, 7.8700° E

### Requirement: LOC-8 Notices – duration and replacement
A notice MUST stay at least 8 s unless the user uses its action or dismisses it, or another notice replaces it; while a screen reader is on, where the platform can tell, it MUST stay until one of these happens (WCAG 2.2.1).
A new notice MUST replace the one shown instead of waiting behind it.

#### Scenario: A location notice stays at least 8 s
@android @ios @web
- GIVEN the app's location access is precise
- AND location is switched off on the device
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the clock reaches 8.9 s
- THEN `#location-notice` is shown

#### Scenario: A new notice replaces the one shown at once
@android @ios @web
- GIVEN the window is 1180 × 820 pt
- AND the app's location access is precise
- AND location is switched off on the device
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN `Location is switched off.` is shown
- WHEN the app's location access is refused for good
- AND the user taps `#location-button`
- THEN `Location access is off for Sunshine.` is shown
- AND `Location is switched off.` is not shown
- WHEN the app's location access is precise
- AND the user taps `#location-button`
- THEN `Location is switched off.` is shown
- AND `Location access is off for Sunshine.` is not shown

#### Scenario: While a screen reader is on a notice stays until it is dismissed
@android @ios
- GIVEN the device's screen reader is on
- AND the app's location access is precise
- AND location is switched off on the device
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND 60 s pass
- THEN `#location-notice` is shown
- WHEN the user dismisses `#location-notice`
- THEN `#location-notice` is not shown

### Requirement: LOC-8 Notices – website
Web: the notices MUST have no action (WEB-13) and MUST be announced as status messages (UI-46).

#### Scenario: A notice of the website has no action and is announced politely
@web
- GIVEN the app's location access is precise
- AND location is switched off on the device
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN `#location-notice` shows `Location is switched off.`
- AND `#location-notice-action` is not shown
- AND `#location-notice` is announced politely when it changes

### Requirement: LOC-9 Approximate location
When only approximate access is allowed, the dot and its accuracy circle MUST be drawn as for any position, with the accuracy the device reports.

#### Scenario: Under approximate access the dot and its circle show the reported accuracy
@android @ios @web
- GIVEN the app's location access is approximate
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the device reports the position 46.6900° N, 7.8700° E with an accuracy of 1 km
- THEN the position dot is fresh at 46.6900° N, 7.8700° E
- AND the accuracy circle has a radius of 1 km

### Requirement: LOC-9 Approximate location – notice of the apps
When only approximate access is allowed, each tap of the location button with location on MUST also show the notice `Approximate location only. Allow precise location for your exact position.`, after the centring when the button is ready; its `Settings` opens the app's page in the system settings.

#### Scenario: Under approximate access a tap that starts waiting shows the approximate notice
@android @ios
- GIVEN the app's location access is approximate
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN the location button is waiting
- AND `#location-notice` shows `Approximate location only. Allow precise location for your exact position. Settings`
- WHEN the user taps `#location-notice-action`
- THEN the system settings are opened at the app's page

#### Scenario: Under approximate access a tap on the ready button centres the map and shows the notice
@android @ios
- GIVEN the app's location access is approximate
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the user dismisses `#location-notice`
- AND the device reports the position 46.6900° N, 7.8700° E with an accuracy of 1 km
- THEN the location button is ready
- AND `#location-notice` is not shown
- WHEN the user taps `#location-button`
- THEN the map centre is 46.6900° N, 7.8700° E
- AND the location button is ready
- AND `#location-notice` shows `Approximate location only. Allow precise location for your exact position. Settings`

#### Scenario: Approximate access allowed in the dialog shows the approximate notice
@android @ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the user allows approximate access in the location permission dialog
- THEN the location button is waiting
- AND `#location-notice` shows `Approximate location only. Allow precise location for your exact position. Settings`
- WHEN the user taps `#location-notice-action`
- THEN the system settings are opened at the app's page

#### Scenario: Under approximate access a tap with location switched off shows only the switched-off notice
@android @ios @web
- GIVEN the app's location access is approximate
- AND location is switched off on the device
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN `Location is switched off.` is shown
- AND `Approximate location only. Allow precise location for your exact position.` is not shown
- AND the location button is idle

### Requirement: LOC-9 Approximate location – website
Web: browsers do not tell precise from approximate access, so the website MUST show no approximate notice (WEB-13).

#### Scenario: Web: a tap under approximate access shows no approximate notice
@web
- GIVEN the app's location access is approximate
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN the location button is waiting
- AND `#location-notice` is not shown
- AND `Approximate location only. Allow precise location for your exact position.` is not shown

### Requirement: LOC-10 Location switched off
When access is allowed, location is switched off on the device and the user taps the location button, the app MUST show the notice `Location is switched off.`; the button MUST turn or stay idle, and the map MUST NOT move.
A dot already shown stays and turns old (LOC-12), as no fresh position arrives.

#### Scenario: A tap with location switched off shows the notice and leaves the map in place
@android @ios @web
- GIVEN the app's location access is precise
- AND location is switched off on the device
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN `Location is switched off.` is shown
- AND the location permission dialog is not shown
- AND the location button is idle
- AND the map centre is Interlaken

#### Scenario: A dot already shown stays and turns old after a tap with location switched off
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the device reports the position 46.6900° N, 7.8700° E
- AND location is switched off on the device
- AND the user taps `#location-button`
- THEN `#location-notice` is shown
- AND the location button is idle
- AND the map centre is Interlaken
- AND `#position-dot` is shown
- WHEN the clock reaches 63 s
- THEN the position dot is old at 46.6900° N, 7.8700° E
- AND the location button is idle

### Requirement: LOC-10 Location switched off – action of the notice
The `Settings` of the notice `Location is switched off.` MUST open the device's location settings.

#### Scenario: Settings in the switched-off notice opens the location settings
@android
- GIVEN the app's location access is precise
- AND location is switched off on the device
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN `#location-notice` shows `Location is switched off. Settings`
- WHEN the user taps `#location-notice-action`
- THEN the system settings are opened at the location settings

### Requirement: LOC-10 Location switched off – action on iOS
iOS: the `Settings` of the notice `Location is switched off.` MUST open the app's page in the Settings app (IOS-4).

#### Scenario: On iOS Settings in the switched-off notice opens the app's page
@ios
- GIVEN the app's location access is precise
- AND location is switched off on the device
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN `#location-notice` shows `Location is switched off. Settings`
- WHEN the user taps `#location-notice-action`
- THEN the system settings are opened at the app's page

### Requirement: LOC-10 Location switched off – website
Web: when the browser reports the position as unavailable, which is how it reports a switched-off location, a tap MUST show `Location is switched off.` alone, without `Settings` (WEB-13).

#### Scenario: Web: a tap with location switched off shows the notice alone
@web
- GIVEN the app's location access is precise
- AND location is switched off on the device
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN `#location-notice` shows `Location is switched off.`
- AND `#location-notice-action` is not shown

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

### Requirement: LOC-11 Position dot – position without an accuracy
A position whose accuracy is not reported MUST be drawn without a circle (apps only: browsers always report an accuracy).

#### Scenario: A position without an accuracy is drawn without a circle
@android @ios
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the device reports the position 46.6900° N, 7.8700° E without an accuracy
- THEN the position dot is fresh at 46.6900° N, 7.8700° E
- AND `#position-accuracy` is not shown

### Requirement: LOC-11 Position dot – fresh and old
A fresh position MUST be drawn in red, an old one in grey (LOC-12), in the colours of UI-34 and the stacking order of UI-11.
The dot MUST NOT show a direction (no heading arrow, no compass).

#### Scenario: The dot is drawn as fresh and then as old with its circle
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the device reports the position 46.6900° N, 7.8700° E with an accuracy of 200 m
- THEN the position dot is fresh at 46.6900° N, 7.8700° E
- AND `#position-accuracy` is shown
- WHEN the clock reaches 63 s
- THEN the position dot is old at 46.6900° N, 7.8700° E
- AND the accuracy circle has a radius of 200 m

#### Scenario: The position dot shows no direction whatever the heading
@android @ios @web
- GIVEN the app's location access is precise
- AND the first-run hint has been dismissed
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the device reports the position 46.6863° N, 7.8804° E
- AND the device reports the heading 90°
- THEN the position dot is fresh at 46.6863° N, 7.8804° E
- AND the position dot shows no direction
- WHEN the device reports the heading 225°
- THEN the position dot shows no direction

### Requirement: LOC-12 Fresh and old positions
A position MUST count as fresh when it was received while the map screen was visible, at most F ago, F being a time from 20 s to 60 s that the agent chooses (PROJ-14).
Any other position MUST count as old: the device's last known position from before the map screen was shown (app launch, or return from a page), or a position received more than F ago.
The next fresh position MUST turn the dot back to red, at the new position.

#### Scenario: A position is still fresh 19 s after it arrived and old 61 s after
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the device reports the position 46.6900° N, 7.8700° E
- AND the clock reaches 21 s
- THEN the position dot is fresh at 46.6900° N, 7.8700° E
- AND the location button is ready
- WHEN the clock reaches 63 s
- THEN the position dot is old at 46.6900° N, 7.8700° E
- AND the location button is idle

#### Scenario: The next fresh position turns the dot fresh again at the new position
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the device reports the position 46.6900° N, 7.8700° E
- AND the clock reaches 63 s
- THEN the position dot is old at 46.6900° N, 7.8700° E
- WHEN the device reports the position 46.6830° N, 7.8580° E
- THEN the position dot is fresh at 46.6830° N, 7.8580° E
- AND the location button is ready

#### Scenario: The last known position at launch is old however recently it was received
@android @ios
- GIVEN the device's last known position is 46.6900° N, 7.8700° E, received 5 s ago
- AND the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- THEN the position dot is old at 46.6900° N, 7.8700° E
- AND the location button is idle
- WHEN the user taps `#location-button`
- THEN the location button is waiting
- WHEN the device reports the position 46.6830° N, 7.8580° E
- THEN the position dot is fresh at 46.6830° N, 7.8580° E
- AND the location button is ready

#### Scenario: The last known position on the return from a page is old
@android @ios
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the user taps `#settings-button`
- AND the device reports the position 46.6900° N, 7.8700° E
- AND the user taps `#settings-back`
- THEN the position dot is old at 46.6900° N, 7.8700° E
- AND the location button is waiting

### Requirement: LOC-12 Fresh and old positions – website
Web: where the browser gives no last known position, no grey dot MUST be drawn before the first position (WEB-13).

#### Scenario: Web: no grey dot is drawn before the first position
@web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#position-dot` is not shown
- WHEN the user taps `#location-button`
- THEN `#position-dot` is not shown
- WHEN the device reports the position 46.6900° N, 7.8700° E
- THEN the position dot is fresh at 46.6900° N, 7.8700° E

### Requirement: LOC-12 Fresh and old positions – time in the background
Time in the background MUST NOT make a position old: a position that was fresh when the app went to the background is still fresh when the map screen returns, and turns old at the latest F after the return unless a new position arrives first.

#### Scenario: Time in the background does not make a position old
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the device reports the position 46.6900° N, 7.8700° E
- AND the app goes to the background
- AND 300 s pass
- AND the app returns to the foreground
- THEN the position dot is fresh at 46.6900° N, 7.8700° E
- AND the location button is ready
- WHEN the clock reaches 363 s
- THEN the position dot is old at 46.6900° N, 7.8700° E
- AND the location button is idle

### Requirement: LOC-13 Centre on the position
A tap of the location button in the ready state MUST move the map so that its centre is the latest fresh position (±0.0001°), keeping the zoom level (±0.01). The move happens at once (UI-52).
Apart from such a tap, the map MUST move to the position only once after launch when `Start at` is `My location` (MAP-5); a new position MUST never move the map by itself.

#### Scenario: A tap on the ready button centres the map on the position and keeps the zoom
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 13.5
- WHEN the user taps `#location-button`
- AND the device reports the position Eiger
- THEN the location button is ready
- AND the map centre is Interlaken
- WHEN the user taps `#location-button`
- THEN the map centre is Eiger
- AND the map zoom is 13.5 (±0.02)
- AND the location button is ready

#### Scenario: A new position never moves the map and a tap centres on the latest one
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the device reports the position Eiger
- AND the user taps `#location-button`
- THEN the map centre is Eiger
- WHEN the device reports the position Grindelwald
- THEN the map centre is Eiger
- WHEN the user taps `#location-button`
- THEN the map centre is Grindelwald

#### Scenario: A tap after the position turned old waits instead of centring
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the device reports the position 46.6900° N, 7.8700° E
- AND the clock reaches 63 s
- THEN the location button is idle
- WHEN the user taps `#location-button`
- THEN the location button is waiting
- AND the map centre is Interlaken

#### Scenario: With Start at My location the map moves once to the first fresh position
@android @ios @web
- GIVEN the stored settings are:
  | setting   | value                     |
  | Start at  | My location               |
  | Last view | Interlaken at map zoom 12 |
- AND the app's location access is precise
- AND the app is launched
- THEN the map centre is Interlaken
- WHEN the device reports the position Eiger
- THEN the map centre is Eiger
- AND the map zoom is 12
- WHEN the device reports the position Grindelwald
- THEN the map centre is Eiger

### Requirement: LOC-14 Wait for a position
The waiting state (LOC-3) MUST last without a time limit and without a timeout message until a fresh position arrives; the button then shows ready, and the map MUST NOT move (a second tap centres it), apart from the start move of MAP-5.
A tap that ends the waiting MUST NOT move the map; position updates continue and the dot is still drawn. Location access found withdrawn also ends it (LOC-3).

#### Scenario: Waiting lasts without a time limit and without a timeout message
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND 10 min pass
- THEN the location button is waiting
- AND `#location-notice` is not shown
- AND the app is receiving position updates
- WHEN the device reports the position 46.6900° N, 7.8700° E
- THEN the location button is ready

#### Scenario: The position that ends the waiting does not move the map and a second tap centres it
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the device reports the position 46.6900° N, 7.8700° E
- THEN the location button is ready
- AND the map centre is Interlaken
- WHEN the user taps `#location-button`
- THEN the map centre is 46.6900° N, 7.8700° E

#### Scenario: A tap that ends the waiting leaves the map in place and the updates running
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the user taps `#location-button`
- THEN the location button is idle
- AND the map centre is Interlaken
- AND the app is receiving position updates
- WHEN the device reports the position 46.6900° N, 7.8700° E
- THEN the position dot is fresh at 46.6900° N, 7.8700° E
- AND the map centre is Interlaken

#### Scenario: With Start at My location the first position after a waiting tap moves the map once
@android @ios @web
- GIVEN the stored settings are:
  | setting   | value                     |
  | Start at  | My location               |
  | Last view | Interlaken at map zoom 12 |
- AND the app's location access is precise
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN the location button is waiting
- AND the map centre is Interlaken
- WHEN the device reports the position Eiger
- THEN the map centre is Eiger
- AND the location button is ready

### Requirement: LOC-14 Wait for a position – rotations and page visits
The waiting state MUST survive rotations and page visits (UI-3, UI-6).

#### Scenario: Waiting survives rotations
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the device is rotated to landscape
- THEN the location button is waiting
- WHEN the device is rotated to portrait
- THEN the location button is waiting

#### Scenario: Waiting survives visits to the Settings and Search pages
@android @ios @web
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the user taps `#settings-button`
- AND the user taps `#settings-back`
- THEN the location button is waiting
- WHEN the user taps `#coordinates-label`
- AND the user taps `#search-back`
- THEN the location button is waiting
- WHEN the device reports the position 46.6900° N, 7.8700° E
- THEN the location button is ready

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

### Requirement: LOC-15 Updates only while visible – without network
Positions MUST also be received without any network connection (satellite positioning alone).

#### Scenario: Positions arrive without a network connection
@android @ios @web
- GIVEN the device is offline
- AND the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN the location button is waiting
- WHEN the device reports the position 46.6900° N, 7.8700° E
- THEN the position dot is fresh at 46.6900° N, 7.8700° E
- AND the location button is ready
