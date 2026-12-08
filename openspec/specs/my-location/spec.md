# my-location Specification

## Purpose

The location button, access requests, notices and the position dot (spec/SPEC.md 3.9).

## Requirements

### Requirement: LOC-1 Location button
The map screen MUST show a location button, online and offline, also when no map tile of the visible area is available. It SHALL be placed, styled and kept uncovered as UI-12, UI-14, UI-17, UI-23 and UI-24 specify.

#### Scenario: The location button is shown at launch
- **PLATFORMS** @android @ios @web
- **WHEN** the app is launched
- **THEN** "location-button" is shown
- **AND** "location-button" is 48 pt wide and 48 pt tall within 0.5 pt
- **AND** "location-button" spans x 344 to 392 pt within 0.5 pt
- **AND** the accessible name of "location-button" is "My location"

#### Scenario: The location button is shown offline without any map tile
- **PLATFORMS** @android @ios @web
- **GIVEN** the device is offline
- **AND** the server "tile.opentopomap.org" fails every request with a network error
- **WHEN** the app is launched
- **THEN** "location-button" is shown
- **AND** "location-button" lies inside the safe area

### Requirement: LOC-2 Button states
The location button MUST show which of three states it is in, with the icons of UI-37: idle (no fresh position known and the user not waiting for one, or a tap found location switched off; the idle icon fully opaque; idle at launch), waiting (the user tapped while no fresh position was known; the idle icon pulsing as UI-37 and UI-52 specify) and ready (a fresh position known; the ready icon fully opaque).

#### Scenario: The button is idle at launch
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **WHEN** the app is launched
- **THEN** "location-button" shows the icon "location_searching"
- **AND** the icon of "location-button" does not pulse
- **AND** the icon of "location-button" is drawn at 100 % opacity

#### Scenario: The waiting button pulses with the idle icon
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **WHEN** the user taps "location-button"
- **THEN** "location-button" shows the icon "location_searching"
- **AND** the icon of "location-button" pulses

#### Scenario: The ready button shows the ready icon fully opaque
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **WHEN** the device reports the position 46.6863, 7.8632 with an accuracy of 20 m
- **THEN** "location-button" shows the icon "my_location"
- **AND** the icon of "location-button" does not pulse
- **AND** the icon of "location-button" is drawn at 100 % opacity

#### Scenario: Under reduce motion the waiting button does not pulse
- **PLATFORMS** @android @ios @web
- **GIVEN** reduce motion is on
- **AND** location access is "precise"
- **AND** the app is launched
- **WHEN** the user taps "location-button"
- **THEN** "location-button" shows the icon "location_searching"
- **AND** the icon of "location-button" does not pulse
- **AND** the icon of "location-button" is drawn at 60 % opacity

### Requirement: LOC-3 State changes: taps without access
A tap of the location button while access is not allowed MUST ask for access (LOC-4) and keep the button's state, from idle, waiting and ready alike; LOC-5 then handles the answer. "Access allowed" SHALL mean precise or approximate access.

#### Scenario: A tap from idle without access asks and stays idle until the answer
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "not allowed"
- **AND** the app is launched
- **AND** the location dialog will be answered with "precise"
- **WHEN** the user taps "location-button"
- **THEN** the location dialog was shown 1 times
- **AND** the icon of "location-button" pulses

#### Scenario: A tap from idle without access, refused, stays idle
- **PLATFORMS** @android @web
- **GIVEN** location access is "not allowed"
- **AND** the app is launched
- **AND** the location dialog will be answered with "refused"
- **WHEN** the user taps "location-button"
- **THEN** the location dialog was shown 1 times
- **AND** "location-button" shows the icon "location_searching"
- **AND** the icon of "location-button" does not pulse

#### Scenario: A tap from waiting without access asks and stays waiting
- **PLATFORMS** @android @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **AND** the user taps "location-button"
- **AND** the app goes to the background
- **AND** location access is "not allowed"
- **AND** the app returns to the foreground
- **AND** the location dialog will be answered with "refused"
- **WHEN** the user taps "location-button"
- **THEN** the location dialog was shown 1 times
- **AND** "location-button" shows the icon "location_searching"
- **AND** the icon of "location-button" pulses

#### Scenario: A tap from ready without access asks and stays ready
- **PLATFORMS** @android @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **AND** the device reports the position 46.6863, 7.8632 with an accuracy of 20 m
- **AND** the app goes to the background
- **AND** location access is "not allowed"
- **AND** the app returns to the foreground
- **AND** the location dialog will be answered with "refused"
- **WHEN** the user taps "location-button"
- **THEN** the location dialog was shown 1 times
- **AND** "location-button" shows the icon "my_location"

### Requirement: LOC-3 State changes: taps with location switched off
A tap of the location button while access is allowed and location is switched off on the device MUST show the switched-off notice (LOC-10) and make the button idle, from idle, waiting and ready alike.

#### Scenario: A tap from idle with location switched off shows the notice and stays idle
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** location is switched off on the device
- **AND** the app is launched
- **WHEN** the user taps "location-button"
- **THEN** the text of "location-notice" contains "Location is switched off."
- **AND** "location-button" shows the icon "location_searching"
- **AND** the icon of "location-button" does not pulse

#### Scenario: A tap from waiting with location switched off shows the notice and turns idle
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **AND** the user taps "location-button"
- **AND** location is switched off on the device
- **WHEN** the user taps "location-button"
- **THEN** the text of "location-notice" contains "Location is switched off."
- **AND** "location-button" shows the icon "location_searching"
- **AND** the icon of "location-button" does not pulse

#### Scenario: A tap from ready with location switched off shows the notice and turns idle
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **AND** the map is centred on 46.5935, 7.9091 at zoom 12
- **AND** the device reports the position 46.6863, 7.8632 with an accuracy of 20 m
- **AND** location is switched off on the device
- **WHEN** the user taps "location-button"
- **THEN** the text of "location-notice" contains "Location is switched off."
- **AND** "location-button" shows the icon "location_searching"
- **AND** the map centre is 46.5935, 7.9091 within 0.0001°

### Requirement: LOC-3 State changes: taps with location on
A tap of the location button while access is allowed and location is on MUST turn an idle button into waiting, a waiting button into idle, and centre the map on the position from ready (LOC-13), the button staying ready.

#### Scenario: A tap from idle with location on starts waiting
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **WHEN** the user taps "location-button"
- **THEN** the icon of "location-button" pulses
- **AND** "location-notice" is not shown

#### Scenario: A tap from waiting with location on turns idle
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **AND** the user taps "location-button"
- **WHEN** the user taps "location-button"
- **THEN** "location-button" shows the icon "location_searching"
- **AND** the icon of "location-button" does not pulse

#### Scenario: A tap from ready with location on centres the map and stays ready
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **AND** the map is centred on 46.5935, 7.9091 at zoom 12
- **AND** the device reports the position 46.6863, 7.8632 with an accuracy of 20 m
- **WHEN** the user taps "location-button"
- **THEN** the map centre is 46.6863, 7.8632 within 0.0001°
- **AND** "location-button" shows the icon "my_location"

### Requirement: LOC-3 State changes: positions
A fresh position arriving MUST make the button ready from idle, waiting and ready alike. When the position turns old (LOC-12), an idle button SHALL stay idle, a waiting button MUST stay waiting and a ready button MUST turn idle.

#### Scenario: A fresh position makes an idle button ready
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **WHEN** the device reports the position 46.6863, 7.8632 with an accuracy of 20 m
- **THEN** "location-button" shows the icon "my_location"

#### Scenario: A fresh position makes a waiting button ready
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **AND** the user taps "location-button"
- **WHEN** the device reports the position 46.6863, 7.8632 with an accuracy of 20 m
- **THEN** "location-button" shows the icon "my_location"
- **AND** the icon of "location-button" does not pulse

#### Scenario: A further fresh position keeps the button ready and moves the dot
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the device reports the position 46.6863, 7.8632 with an accuracy of 20 m
- **WHEN** the device reports the position 46.6870, 7.8640 with an accuracy of 20 m
- **THEN** "location-button" shows the icon "my_location"
- **AND** the position dot is at 46.6870, 7.8640 within 0.0001°

#### Scenario: A ready button turns idle when its position turns old
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **AND** the device reports the position 46.6863, 7.8632 with an accuracy of 20 m
- **WHEN** the clock advances by 31.0 s
- **THEN** "location-button" shows the icon "location_searching"
- **AND** the icon of "location-button" does not pulse

#### Scenario: An idle button stays idle when its position turns old
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **AND** the device reports the position 46.6863, 7.8632 with an accuracy of 20 m
- **AND** location is switched off on the device
- **AND** the user taps "location-button"
- **WHEN** the clock advances by 31.0 s
- **THEN** "location-button" shows the icon "location_searching"
- **AND** the icon of "location-button" does not pulse
- **AND** the position dot is "old"

#### Scenario: A waiting button stays waiting when the position turns old
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **AND** the device reports the position 46.6863, 7.8632 with an accuracy of 20 m
- **AND** location is switched off on the device
- **AND** the user taps "location-button"
- **AND** location is switched on on the device
- **AND** the user taps "location-button"
- **WHEN** the clock advances by 31.0 s
- **THEN** the position dot is "old"
- **AND** the icon of "location-button" pulses

### Requirement: LOC-4 Asking for location access
The app MUST ask for location access only when access is not allowed yet and the user either taps the location button or selects `My location` for `Start at` (LOC-6); it MUST NOT ask at launch or at any other moment. It MUST ask for access while the app is in use only, offering precise and approximate location where the platform offers that choice, and MUST NOT ask for access in the background.

#### Scenario: No dialog at launch or while using the map
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "not allowed"
- **AND** the app is launched
- **WHEN** the user drags the map by 100 pt right and 50 pt down
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **AND** the app goes to the background
- **AND** the app returns to the foreground
- **THEN** the location dialog was not shown

#### Scenario: No dialog at launch with Start at My location
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "not allowed"
- **AND** the stored setting "Start at" is "My location"
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** the location dialog was not shown

#### Scenario: A tap of the location button asks once
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "not allowed"
- **AND** the app is launched
- **AND** the location dialog will be answered with "precise"
- **WHEN** the user taps "location-button"
- **THEN** the location dialog was shown 1 times

#### Scenario: Selecting My location for Start at asks
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "not allowed"
- **AND** the app is launched
- **AND** the location dialog will be answered with "precise"
- **WHEN** the user taps "settings-button"
- **AND** the user taps "setting-start-at"
- **AND** the user taps "choice-option-my-location"
- **THEN** the location dialog was shown 1 times

#### Scenario: Manual check: Android asks for access while in use, with precise and approximate
- **PLATFORMS** @android
- **GIVEN** Sunshine is freshly installed on the reference phone (Android 12 or later) and has never been granted location access
- **WHEN** the person launches Sunshine, waits 10 s, then taps the location button
- **THEN** no permission dialog appears before the tap; after the tap the system dialog offers `Precise` and `Approximate` and the options `While using the app`, `Only this time` and `Don't allow`, without `Allow all the time`; after `While using the app`, Settings, Apps, Sunshine, Permissions, Location lists no `Allow all the time` option

#### Scenario: Manual check: iOS asks for access while in use only
- **PLATFORMS** @ios
- **GIVEN** Sunshine is freshly installed on the reference iPhone and has never been granted location access
- **WHEN** the person launches Sunshine, waits 10 s, then taps the location button
- **THEN** no permission dialog appears before the tap; after the tap the system dialog shows the purpose text `Sunshine shows where you are on the map and can move the map there.`, the `Precise` switch, and the options `Allow Once`, `Allow While Using App` and `Don't Allow`; Settings, Privacy & Security, Location Services, Sunshine never offers `Always`

#### Scenario: Manual check: the website asks through the browser's prompt only on a tap
- **PLATFORMS** @web
- **GIVEN** the published website opened in a current Chromium-based browser whose site settings for it are reset
- **WHEN** the person loads the page, waits 10 s, then clicks the location button
- **THEN** no location prompt appears before the click; after the click the browser's own location prompt for the site appears

### Requirement: LOC-5 Answer to a request from the button
After the user answers the dialog a tap asked for: precise or approximate access MUST make the tap a tap with that access (LOC-3); a refusal after which the platform would show the dialog again MUST change nothing, and the next tap asks again; a refusal for good MUST show the notice `Location access is off for Sunshine.`, whose `Settings` opens the app's page in the system settings, and turn the button idle. While refused for good, every tap MUST show that notice again and the button stays idle.

#### Scenario: Access allowed in the dialog makes the tap start waiting
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "not allowed"
- **AND** the app is launched
- **AND** the location dialog will be answered with "precise"
- **WHEN** the user taps "location-button"
- **THEN** the icon of "location-button" pulses
- **AND** "location-notice" is not shown
- **WHEN** the device reports the position 46.6863, 7.8632 with an accuracy of 20 m
- **THEN** "location-button" shows the icon "my_location"

#### Scenario: Approximate access allowed in the dialog makes the tap start waiting
- **PLATFORMS** @android @ios
- **GIVEN** location access is "not allowed"
- **AND** the app is launched
- **AND** the location dialog will be answered with "approximate"
- **WHEN** the user taps "location-button"
- **THEN** the icon of "location-button" pulses

#### Scenario: A refusal that the platform would ask again changes nothing
- **PLATFORMS** @android @web
- **GIVEN** location access is "not allowed"
- **AND** the app is launched
- **AND** the location dialog will be answered with "refused"
- **WHEN** the user taps "location-button"
- **THEN** "location-notice" is not shown
- **AND** the icon of "location-button" does not pulse
- **AND** the location dialog will be answered with "refused"
- **WHEN** the user taps "location-button"
- **THEN** the location dialog was shown 2 times
- **AND** "location-notice" is not shown

#### Scenario: A refusal for good shows the access notice with Settings
- **PLATFORMS** @android @ios
- **GIVEN** location access is "not allowed"
- **AND** the app is launched
- **AND** the location dialog will be answered with "refused for good"
- **WHEN** the user taps "location-button"
- **THEN** the text of "location-notice" contains "Location access is off for Sunshine."
- **AND** the text of "location-notice-action" is "Settings"
- **AND** "location-button" shows the icon "location_searching"
- **AND** the icon of "location-button" does not pulse

#### Scenario: Settings in the access notice opens the app's page in the system settings
- **PLATFORMS** @android @ios
- **GIVEN** location access is "refused for good"
- **AND** the app is launched
- **AND** the user taps "location-button"
- **WHEN** the user taps "location-notice-action"
- **THEN** the app's page in the system settings was opened

#### Scenario: While refused for good every tap shows the notice again without a dialog
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "refused for good"
- **AND** the app is launched
- **WHEN** the user taps "location-button"
- **AND** the user swipes "location-notice" away sideways
- **AND** the user taps "location-button"
- **THEN** the text of "location-notice" contains "Location access is off for Sunshine."
- **AND** the location dialog was not shown
- **AND** the icon of "location-button" does not pulse

#### Scenario: On the website a remembered refusal shows the access notice without Settings
- **PLATFORMS** @web
- **GIVEN** location access is "not allowed"
- **AND** the app is launched
- **AND** the location dialog will be answered with "refused for good"
- **WHEN** the user taps "location-button"
- **THEN** the text of "location-notice" is "Location access is off for Sunshine."
- **AND** "location-notice-action" is not shown
- **AND** the icon of "location-button" does not pulse

### Requirement: LOC-6 Asking from the Settings page
When the user selects `My location` for `Start at` (SET-8) while access is not allowed, the app MUST ask for access whenever the platform would still show the dialog, also when `My location` is selected again. `My location` MUST stay selected whatever the answer, and the map MUST NOT move then. The Settings page SHALL show the note of SET-8 and none of the notices of LOC-8.

#### Scenario: A refusal keeps My location selected and shows the note
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "not allowed"
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the location dialog will be answered with "refused"
- **WHEN** the user taps "setting-start-at"
- **AND** the user taps "choice-option-my-location"
- **THEN** the location dialog was shown 1 times
- **AND** the text of "setting-start-at" contains "My location"
- **AND** the text of "setting-start-at-note" is "Location access is off: the map opens at the last view."
- **AND** "location-notice" is not shown

#### Scenario: Selecting My location again asks again while the platform would show the dialog
- **PLATFORMS** @android @web
- **GIVEN** location access is "not allowed"
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the location dialog will be answered with "refused"
- **AND** the user taps "setting-start-at"
- **AND** the user taps "choice-option-my-location"
- **AND** the location dialog will be answered with "refused"
- **WHEN** the user taps "setting-start-at"
- **AND** the user taps "choice-option-my-location"
- **THEN** the location dialog was shown 2 times
- **AND** the text of "setting-start-at" contains "My location"

#### Scenario: Refused for good selects My location without a dialog or notice
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "refused for good"
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user taps "setting-start-at"
- **AND** the user taps "choice-option-my-location"
- **THEN** the location dialog was not shown
- **AND** the text of "setting-start-at" contains "My location"
- **AND** "setting-start-at-note" is shown
- **AND** "location-notice" is not shown

#### Scenario: Allowing access from the Settings page does not move the map
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "not allowed"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 12
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the location dialog will be answered with "precise"
- **WHEN** the user taps "setting-start-at"
- **AND** the user taps "choice-option-my-location"
- **THEN** the text of "setting-start-at" contains "My location"
- **AND** "setting-start-at-note" is not shown
- **WHEN** the user goes back
- **AND** the device reports the position 46.6863, 7.8632 with an accuracy of 20 m
- **AND** the app settles
- **THEN** the map centre is 46.5935, 7.9091 within 0.0001°

### Requirement: LOC-7 Access changed outside the app
The app MUST read the current location access at each tap of the location button and each time it returns to the foreground. When the user allowed access in the system settings meanwhile, the position dot MUST appear once a position arrives, without a further tap, and the note of SET-8 MUST disappear.

#### Scenario: Access allowed outside the app shows the dot without a tap
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "refused for good"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app goes to the background
- **AND** location access is "precise"
- **WHEN** the app returns to the foreground
- **AND** the device reports the position 46.6863, 7.8632 with an accuracy of 20 m
- **THEN** "position-dot" is shown
- **AND** the position dot is at 46.6863, 7.8632 within 0.0001°

#### Scenario: Access allowed outside the app removes the Start at note
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "refused for good"
- **AND** the stored setting "Start at" is "My location"
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** "setting-start-at-note" is shown
- **AND** the app goes to the background
- **AND** location access is "precise"
- **WHEN** the app returns to the foreground
- **THEN** "setting-start-at-note" is not shown

#### Scenario: Access refused outside the app is read at the next tap
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **AND** location access is "refused for good"
- **WHEN** the user taps "location-button"
- **THEN** the text of "location-notice" contains "Location access is off for Sunshine."
- **AND** the icon of "location-button" does not pulse

### Requirement: LOC-8 Notices
The location notices MUST be shown as UI-22 specifies, each with one text and the button `Settings`. A notice MUST disappear when its button is tapped, when it is swiped away sideways, or 10 s (±1 s) after it appeared; while a screen reader is on, it stays until its button is tapped, it is swiped away or another notice replaces it. A new notice MUST replace the one shown instead of waiting behind it.

#### Scenario: A notice disappears 10 s after it appeared
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "refused for good"
- **AND** the app is launched
- **WHEN** the user taps "location-button"
- **THEN** "location-notice" is still shown after 9.0 s
- **AND** "location-notice" disappears within 2.0 s

#### Scenario: A notice disappears when it is swiped away
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "refused for good"
- **AND** the app is launched
- **AND** the user taps "location-button"
- **WHEN** the user swipes "location-notice" away sideways
- **THEN** "location-notice" is not shown

#### Scenario: A notice disappears when its button is tapped
- **PLATFORMS** @android @ios
- **GIVEN** location access is "refused for good"
- **AND** the app is launched
- **AND** the user taps "location-button"
- **WHEN** the user taps "location-notice-action"
- **THEN** "location-notice" is not shown

#### Scenario: With a screen reader on a notice stays until it is swiped away
- **PLATFORMS** @android @ios @web
- **GIVEN** a screen reader is on
- **AND** location access is "refused for good"
- **AND** the app is launched
- **AND** the user taps "location-button"
- **WHEN** the clock advances by 30.0 s
- **THEN** "location-notice" is shown
- **WHEN** the user swipes "location-notice" away sideways
- **THEN** "location-notice" is not shown

#### Scenario: A new notice replaces the one shown and starts its own 10 s
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "refused for good"
- **AND** the app is launched
- **AND** the user taps "location-button"
- **AND** the clock advances by 5.0 s
- **WHEN** the user taps "location-button"
- **THEN** "location-notice" is still shown after 8.0 s
- **AND** "location-notice" disappears within 3.0 s

#### Scenario: Another notice replaces the shown one at once
- **PLATFORMS** @android @ios
- **GIVEN** location access is "approximate"
- **AND** the app is launched
- **AND** the user taps "location-button"
- **AND** the text of "location-notice" contains "Approximate location only. Allow precise location for your exact position."
- **AND** location is switched off on the device
- **WHEN** the user taps "location-button"
- **THEN** the text of "location-notice" contains "Location is switched off."
- **AND** the text of "location-notice" does not contain "Approximate location only."

#### Scenario: With a screen reader on another notice replaces the shown one
- **PLATFORMS** @android @ios
- **GIVEN** a screen reader is on
- **AND** location access is "approximate"
- **AND** the app is launched
- **AND** the user taps "location-button"
- **AND** location is switched off on the device
- **WHEN** the user taps "location-button"
- **THEN** the text of "location-notice" contains "Location is switched off."
- **AND** "location-notice" is still shown after 20.0 s

#### Scenario: On the website a notice has no Settings button
- **PLATFORMS** @web
- **GIVEN** location access is "refused for good"
- **AND** the app is launched
- **WHEN** the user taps "location-button"
- **THEN** "location-notice" is shown
- **AND** "location-notice-action" is not shown

### Requirement: LOC-9 Approximate location
When only approximate access is allowed (apps only; web: browsers do not tell it apart, so the website shows no approximate notice), the dot and its accuracy circle MUST be drawn as for any position, with the reported accuracy. Each tap of the location button with location on MUST then also show the notice `Approximate location only. Allow precise location for your exact position.`, after the centring when the button is ready; its `Settings` opens the app's page in the system settings.

#### Scenario: An approximate position is drawn with its reported accuracy
- **PLATFORMS** @android @ios
- **GIVEN** location access is "approximate"
- **AND** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 12
- **WHEN** the device reports the position 46.6900, 7.8700 with an accuracy of 1500 m
- **THEN** the position dot is at 46.6900, 7.8700 within 0.0001°
- **AND** the accuracy circle has a radius of 1500 m within 10 %

#### Scenario: A tap without a fresh position waits and shows the approximate notice
- **PLATFORMS** @android @ios
- **GIVEN** location access is "approximate"
- **AND** the app is launched
- **WHEN** the user taps "location-button"
- **THEN** the icon of "location-button" pulses
- **AND** the text of "location-notice" contains "Approximate location only. Allow precise location for your exact position."
- **AND** the text of "location-notice-action" is "Settings"

#### Scenario: A tap when ready centres and then shows the approximate notice
- **PLATFORMS** @android @ios
- **GIVEN** location access is "approximate"
- **AND** the app is launched
- **AND** the map is centred on 46.5935, 7.9091 at zoom 12
- **AND** the device reports the position 46.6863, 7.8632 with an accuracy of 1500 m
- **WHEN** the user taps "location-button"
- **THEN** the map centre is 46.6863, 7.8632 within 0.0001°
- **AND** the text of "location-notice" contains "Approximate location only. Allow precise location for your exact position."

#### Scenario: Settings in the approximate notice opens the app's page in the system settings
- **PLATFORMS** @android @ios
- **GIVEN** location access is "approximate"
- **AND** the app is launched
- **AND** the user taps "location-button"
- **WHEN** the user taps "location-notice-action"
- **THEN** the app's page in the system settings was opened

#### Scenario: Precise access shows no approximate notice
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **AND** the device reports the position 46.6863, 7.8632 with an accuracy of 1500 m
- **WHEN** the user taps "location-button"
- **THEN** "location-notice" is not shown

### Requirement: LOC-10 Location switched off
When access is allowed, location is switched off on the device and the user taps the location button, the app MUST show the notice `Location is switched off.`, whose `Settings` opens the device's location settings (iOS: the app's page in the Settings app, IOS-4; web: no `Settings`, WEB-13). The button MUST turn or stay idle and the map MUST NOT move. A dot already shown SHALL stay and turn old (LOC-12).

#### Scenario: The switched-off notice on Android opens the location settings
- **PLATFORMS** @android
- **GIVEN** location access is "precise"
- **AND** location is switched off on the device
- **AND** the app is launched
- **AND** the user taps "location-button"
- **AND** the text of "location-notice" contains "Location is switched off."
- **WHEN** the user taps "location-notice-action"
- **THEN** the device's location settings were opened

#### Scenario: The switched-off notice on iOS opens the app's page in Settings
- **PLATFORMS** @ios
- **GIVEN** location access is "precise"
- **AND** location is switched off on the device
- **AND** the app is launched
- **AND** the user taps "location-button"
- **AND** the text of "location-notice" contains "Location is switched off."
- **WHEN** the user taps "location-notice-action"
- **THEN** the app's page in the system settings was opened

#### Scenario: On the website the switched-off notice stands alone
- **PLATFORMS** @web
- **GIVEN** location access is "precise"
- **AND** location is switched off on the device
- **AND** the app is launched
- **WHEN** the user taps "location-button"
- **THEN** the text of "location-notice" is "Location is switched off."
- **AND** "location-notice-action" is not shown

#### Scenario: Location switched off keeps the map and turns the dot old
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **AND** the map is centred on 46.5935, 7.9091 at zoom 10
- **AND** the device reports the position 46.6863, 7.8632 with an accuracy of 20 m
- **AND** location is switched off on the device
- **WHEN** the user taps "location-button"
- **AND** the clock advances by 31.0 s
- **THEN** the map centre is 46.5935, 7.9091 within 0.0001°
- **AND** "position-dot" is shown
- **AND** the position dot is "old"
- **AND** the icon of "location-button" does not pulse

### Requirement: LOC-11 Position dot
While location access is allowed and the map screen is visible, the map MUST show the device's latest position as a dot at that position (±0.0001°) with a translucent circle of the reported horizontal accuracy as radius (±10 %); without a reported accuracy, no circle. Before any position is known no dot MUST be drawn. A fresh position MUST be drawn in red, an old one in grey (UI-34, UI-11). The dot MUST NOT show a direction.

#### Scenario: No dot before any position
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** "position-dot" is not shown
- **AND** "position-accuracy" is not shown

#### Scenario: The dot and its accuracy circle at the reported position
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 12
- **WHEN** the device reports the position 46.6880, 7.8800 with an accuracy of 120 m
- **THEN** the position dot is at 46.6880, 7.8800 within 0.0001°
- **AND** the accuracy circle has a radius of 120 m within 10 %
- **AND** the position dot is "fresh"

#### Scenario: A position without a reported accuracy has no circle
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the device reports the position 46.6880, 7.8800 without an accuracy
- **THEN** "position-dot" is shown
- **AND** "position-accuracy" is not shown

#### Scenario: A fresh position is drawn in red with a white ring
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 12
- **WHEN** the device reports the position 46.6863, 7.8800 with an accuracy of 5 m
- **THEN** the pixel of "position-dot" at 10, 10 pt has the colour "#D42A20" within 8 per channel
- **AND** the pixel of "position-dot" at 10, 1.5 pt has the colour "#FFFFFF" within 8 per channel

#### Scenario: An old position is drawn in grey
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **AND** the map is centred on 46.6863, 7.8632 at zoom 12
- **AND** the device reports the position 46.6863, 7.8800 with an accuracy of 5 m
- **WHEN** the clock advances by 31.0 s
- **THEN** the position dot is "old"
- **AND** the pixel of "position-dot" at 10, 10 pt has the colour "#8A949E" within 8 per channel

#### Scenario: No dot without location access
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "refused for good"
- **AND** the app is launched
- **WHEN** the device reports the position 46.6863, 7.8632 with an accuracy of 20 m
- **THEN** "position-dot" is not shown

#### Scenario: Manual check: the dot shows no direction
- **PLATFORMS** @android @ios @web
- **GIVEN** Sunshine on the platform's reference device (web: the website in the Android reference phone's browser), location access allowed, outdoors with a clear sky
- **WHEN** the person taps the location button, waits for the red dot, then turns the device slowly through a full circle and walks 20 m
- **THEN** the dot stays a red disc with a white ring and its translucent circle, without any arrow, cone, beam or compass indication of a direction at any time

### Requirement: LOC-12 Fresh and old positions
A position MUST be fresh when it was received while the map screen was visible, at most 30 s (±1 s) ago; any other position is old, such as the device's last known position from before the map screen was shown. The next fresh position MUST turn the dot red at the new position. Time in the background MUST NOT make a position old: a position fresh when the app went to the background is still fresh at the return and turns old at the latest 30 s (±1 s) after it unless a new one arrives.

#### Scenario: A position is fresh for 30 s and then old
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **AND** the device reports the position 46.6863, 7.8632 with an accuracy of 20 m
- **WHEN** the clock advances by 29.0 s
- **THEN** the position dot is "fresh"
- **WHEN** the clock advances by 2.0 s
- **THEN** the position dot is "old"

#### Scenario: The next fresh position turns the dot red at the new position
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the device reports the position 46.6863, 7.8632 with an accuracy of 20 m
- **AND** the clock advances by 31.0 s
- **WHEN** the device reports the position 46.6870, 7.8640 with an accuracy of 20 m
- **THEN** the position dot is "fresh"
- **AND** the position dot is at 46.6870, 7.8640 within 0.0001°

#### Scenario: The last known position from before launch is old
- **PLATFORMS** @android @ios
- **GIVEN** location access is "precise"
- **AND** the device's last known position is 46.6863, 7.8632 with an accuracy of 50 m
- **WHEN** the app is launched
- **THEN** the position dot is "old"
- **AND** the position dot is at 46.6863, 7.8632 within 0.0001°
- **AND** "location-button" shows the icon "location_searching"

#### Scenario: On the website no grey dot is drawn before the first position
- **PLATFORMS** @web
- **GIVEN** location access is "precise"
- **WHEN** the app is launched
- **AND** the app settles
- **THEN** "position-dot" is not shown

#### Scenario: Time in the background does not make a position old
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **AND** the device reports the position 46.6863, 7.8632 with an accuracy of 20 m
- **AND** the app goes to the background
- **AND** the clock advances by 300.0 s
- **WHEN** the app returns to the foreground
- **THEN** the position dot is "fresh"
- **AND** "location-button" shows the icon "my_location"
- **WHEN** the clock advances by 31.0 s
- **THEN** the position dot is "old"

### Requirement: LOC-13 Centre on the position
A tap of the location button in the ready state MUST move the map so that its centre is the latest fresh position (±0.0001°), keeping the zoom (±0.01), at once (UI-52). Apart from such a tap, the map MUST move to the position only once after launch when `Start at` is `My location` (MAP-5); a new position MUST never move the map by itself.

#### Scenario: A tap when ready centres at once and keeps the zoom
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **AND** the map is centred on 46.5935, 7.9091 at zoom 13.5
- **AND** the device reports the position 46.6863, 7.8632 with an accuracy of 20 m
- **AND** the device reports the position 46.6870, 7.8640 with an accuracy of 20 m
- **WHEN** the user taps "location-button"
- **THEN** the map centre is 46.6870, 7.8640 within 0.0001°
- **AND** the map zoom is 13.5 within 0.01
- **AND** the last camera move happened at once

#### Scenario: A new position never moves the map by itself
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **AND** the map is centred on 46.5935, 7.9091 at zoom 12
- **AND** the device reports the position 46.6863, 7.8632 with an accuracy of 20 m
- **AND** the user taps "location-button"
- **WHEN** the device reports the position 46.6900, 7.8700 with an accuracy of 20 m
- **AND** the app settles
- **THEN** the map centre is 46.6863, 7.8632 within 0.0001°

#### Scenario: With Start at Last view the first position does not move the map
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 12
- **AND** the app is launched
- **WHEN** the device reports the position 46.6863, 7.8632 with an accuracy of 20 m
- **AND** the app settles
- **THEN** the map centre is 46.5935, 7.9091 within 0.0001°

#### Scenario: With Start at My location the first fresh position moves the map once
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the stored setting "Start at" is "My location"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 12
- **AND** the app is launched
- **WHEN** the device reports the position 46.6863, 7.8632 with an accuracy of 20 m
- **AND** the app settles
- **THEN** the map centre is 46.6863, 7.8632 within 0.0001°
- **AND** the map zoom is 12 within 0.01
- **WHEN** the device reports the position 46.6900, 7.8700 with an accuracy of 20 m
- **AND** the app settles
- **THEN** the map centre is 46.6863, 7.8632 within 0.0001°

### Requirement: LOC-14 Wait for a position
The waiting state MUST last without a time limit and without a timeout message until a fresh position arrives; the button then shows ready and the map MUST NOT move (a second tap centres it). A tap that ends the waiting MUST NOT move the map; position updates continue and the dot is still drawn. The waiting state MUST survive rotations and page visits (UI-3, UI-6).

#### Scenario: Waiting lasts without a time limit or message
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **AND** the user taps "location-button"
- **WHEN** the clock advances by 600.0 s
- **THEN** the icon of "location-button" pulses
- **AND** "location-notice" is not shown

#### Scenario: The position that ends the waiting does not move the map
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **AND** the map is centred on 46.5935, 7.9091 at zoom 12
- **AND** the user taps "location-button"
- **WHEN** the device reports the position 46.6863, 7.8632 with an accuracy of 20 m
- **AND** the app settles
- **THEN** "location-button" shows the icon "my_location"
- **AND** the map centre is 46.5935, 7.9091 within 0.0001°
- **WHEN** the user taps "location-button"
- **THEN** the map centre is 46.6863, 7.8632 within 0.0001°

#### Scenario: A tap that ends the waiting keeps the map and the updates
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **AND** the map is centred on 46.5935, 7.9091 at zoom 10
- **AND** the user taps "location-button"
- **WHEN** the user taps "location-button"
- **AND** the device reports the position 46.6863, 7.8632 with an accuracy of 20 m
- **AND** the app settles
- **THEN** the map centre is 46.5935, 7.9091 within 0.0001°
- **AND** the app receives position updates
- **AND** the position dot is at 46.6863, 7.8632 within 0.0001°

#### Scenario: Waiting survives a rotation and a page visit
- **PLATFORMS** @android @ios
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **AND** the user taps "location-button"
- **WHEN** the device is rotated to 850 × 400 pt with the insets top 0, bottom 0, left 0 and right 0
- **AND** the user taps "settings-button"
- **AND** the user goes back
- **THEN** the icon of "location-button" pulses

#### Scenario: On the website waiting survives a window resize and a page visit
- **PLATFORMS** @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **AND** the user taps "location-button"
- **WHEN** the window is resized to 850 × 400 pt
- **AND** the user taps "settings-button"
- **AND** the user goes back
- **THEN** the icon of "location-button" pulses

### Requirement: LOC-15 Updates only while visible
The app MUST receive position updates only while the map screen is visible, at most one per second, at the platform's highest accuracy (satellite positioning, plus network-based positions when available). It MUST stop them when the app goes to the background, when the screen turns off and when a page (Settings, Offline, Search) replaces the map, and resume them when the map screen is visible again. Positions MUST also be received without any network connection.

#### Scenario: Updates run while the map screen is visible
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **WHEN** the app is launched
- **THEN** the app receives position updates

#### Scenario: Updates stop in the background and resume on return
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **WHEN** the app goes to the background
- **THEN** the app receives no position updates
- **WHEN** the app returns to the foreground
- **THEN** the app receives position updates

#### Scenario: Updates stop while the Settings page replaces the map
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **WHEN** the user taps "settings-button"
- **THEN** the app receives no position updates
- **WHEN** the user goes back
- **THEN** the app receives position updates

#### Scenario: Updates stop while the Search page replaces the map
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **WHEN** the user taps "coordinates-label"
- **THEN** the app receives no position updates
- **WHEN** the user goes back
- **THEN** the app receives position updates

#### Scenario: Updates stop while the Offline page replaces the map
- **PLATFORMS** @android @ios
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **WHEN** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **THEN** the app receives no position updates

#### Scenario: Positions are received without a network connection
- **PLATFORMS** @android @ios @web
- **GIVEN** location access is "precise"
- **AND** the device is offline
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **WHEN** the device reports the position 46.6863, 7.8632 with an accuracy of 8 m
- **THEN** "position-dot" is shown
- **AND** "location-button" shows the icon "my_location"

#### Scenario: Manual check: Android requests one position per second at high accuracy and stops with the screen off
- **PLATFORMS** @android
- **GIVEN** Sunshine on the reference phone with precise location access, connected to a computer with `adb`
- **WHEN** the person shows the map screen and runs `adb shell dumpsys location`, then turns the screen off and runs it again, then opens the Settings page and runs it again
- **THEN** with the map shown the output lists a request of `com.sunshine.app` for the `gps` provider (and `network` where present) with an interval of at least 1000 ms and high accuracy; with the screen off and on the Settings page it lists no active location request of `com.sunshine.app`, and the status bar's location indicator is off

#### Scenario: Manual check: iOS stops location with the screen off and on pages
- **PLATFORMS** @ios
- **GIVEN** Sunshine on the reference iPhone with precise location access
- **WHEN** the person shows the map screen, then opens the Settings page, then returns and locks the screen for 1 min, then unlocks it
- **THEN** the location arrow in the status bar (or Control Center's location indicator) is shown for Sunshine only while the map screen is visible, and not while the Settings page is shown or the screen is locked

#### Scenario: Manual check: positions from satellites alone
- **PLATFORMS** @android @ios
- **GIVEN** the reference device outdoors with a clear sky, in airplane mode with Wi-Fi and mobile data off and location on, Sunshine with precise access
- **WHEN** the person opens Sunshine and taps the location button
- **THEN** within 5 min the button turns ready and a red dot appears with an accuracy circle of at most 50 m radius at the person's place

#### Scenario: Manual check: the website stops updates while its tab is hidden
- **PLATFORMS** @web
- **GIVEN** the published website in the Android reference phone's browser, location allowed for the site
- **WHEN** the person shows the map, then switches to another tab for 1 min, then returns
- **THEN** the system's location indicator for the browser goes off while the other tab is shown, and the dot turns red again within 30 s of the return
