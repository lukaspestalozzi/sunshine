# ios Specification

## Purpose

What the iOS app does beyond the common sections, from section 7 of `spec/SPEC.md` (IOS-1 to IOS-13): supported versions, identity, location, region downloads and the overlay's day in the background, low storage, back navigation, state restoration, storage, safe area, Dynamic Type and platform conventions.

## Requirements

### Requirement: IOS-1 Supported versions
The app MUST run on iOS 18 and every newer version, on iPhone and iPad, in portrait and landscape. Split View and Slide Over windows are windows for UI-13.

#### Scenario: The app runs on an iPhone in portrait and in landscape
@ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN `#map-screen` is shown
- WHEN the device is rotated to landscape
- THEN `#map-screen` is shown
- AND `#sun-panel` is shown
- AND the map centre is Interlaken
- AND the map zoom is 12

#### Scenario: The app runs on an iPad in the wide layout
@ios
- GIVEN the window is 820 × 1180 pt
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#map-screen` is shown
- AND the wide layout is shown
- WHEN the device is rotated to landscape
- THEN the wide layout is shown
- AND the map centre is Interlaken

#### Scenario: Split View and Slide Over windows choose the layout
@ios
- GIVEN the window is 820 × 1180 pt
- AND the device is rotated to landscape
- AND the app is launched showing Interlaken at map zoom 12
- THEN the wide layout is shown
- WHEN the app is shown in Split View at two-thirds of the screen's width
- THEN the wide layout is shown
- WHEN the app is shown in Split View at one-third of the screen's width
- THEN the compact layout is shown
- WHEN the app is shown in Slide Over
- THEN the compact layout is shown
- AND the map centre is Interlaken

### Requirement: IOS-2 Identity and distribution
The app MUST be an iOS app named `Sunshine`. Its bundle identifier MUST be `com.sunshine.app` where that identifier is free, else the identifier that the product owner names in phase 1 of the iOS generation (9.9). Its version string is the `<version name>` of the About section (ABOUT-2) and the `<version>` of the User-Agent (NET-1). Release signing, the distribution channel and version 1.0.0 are decided as on Android (AND-2).

#### Scenario: The installed app is named Sunshine
@ios
- GIVEN the app is launched
- THEN the installed app's name is `Sunshine`

#### Scenario: The version string is shown in About and sent in the User-Agent
@ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- AND the user taps `#search-back`
- AND the user taps `#settings-button`
- THEN `#about-version` shows `Sunshine <version>`
- AND at least 1 map tile request has been sent
- AND at least 1 elevation tile request has been sent
- AND exactly 1 request to `photon.komoot.io` has been sent
- AND every request to `tile.opentopomap.org` carried the header `User-Agent: Sunshine/<version> (iOS; <bundle identifier>)`
- AND every request to `tiles.mapterhorn.com` carried the header `User-Agent: Sunshine/<version> (iOS; <bundle identifier>)`
- AND every request to `photon.komoot.io` carried the header `User-Agent: Sunshine/<version> (iOS; <bundle identifier>)`

### Requirement: IOS-4 Location on iOS
The app MUST ask only for access while the app is in use, never for "always" (LOC-4). The app MUST provide the purpose text that the platform shows in its location dialog: `Sunshine shows where you are on the map and can move the map there.`

#### Scenario: The location dialog shows the purpose text
@ios
- GIVEN the app is launched
- THEN the location permission dialog is not shown
- WHEN the user taps `#location-button`
- THEN the location permission dialog is shown with the text `Sunshine shows where you are on the map and can move the map there.`

#### Scenario: Access while in use gives no updates in the background and no later prompt
@ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the user allows precise access in the location permission dialog
- AND the device reports the position 46.6870° N, 7.8640° E
- AND the app goes to the background
- THEN the app is not receiving position updates
- WHEN 1 min passes
- AND the app returns to the foreground
- THEN the location permission dialog is not shown
- AND the app is receiving position updates

### Requirement: IOS-4 Location on iOS – refusal
The platform shows its dialog only once: after a refusal, every tap of the location button MUST show `Location access is off for Sunshine.` (LOC-5).

#### Scenario: After a refusal every tap shows the access-off notice without the dialog
@ios
- GIVEN the app is launched
- WHEN the user taps `#location-button`
- AND the user refuses for good in the location permission dialog
- THEN `Location access is off for Sunshine.` is shown
- AND the location button is idle
- WHEN the user dismisses `#location-notice`
- AND the user taps `#location-button`
- THEN the location permission dialog is not shown
- AND `Location access is off for Sunshine.` is shown
- AND the location button is idle

#### Scenario: A refusal from an earlier session shows the access-off notice at the first tap
@ios
- GIVEN the app's location access is refused for good
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN the location permission dialog is not shown
- AND `Location access is off for Sunshine.` is shown

### Requirement: IOS-4 Location on iOS – approximate and one-time access
Access with "Precise Location" switched off MUST count as approximate access (LOC-9). Access allowed once MUST last for the current session only; the next session asks again at the first tap of the location button.

#### Scenario: Access with Precise Location off counts as approximate access
@ios
- GIVEN the app's location access is approximate
- AND the app is launched
- WHEN the user taps `#location-button`
- AND the device reports the position 46.6863° N, 7.8632° E with an accuracy of 1 km
- AND the user taps `#location-button`
- THEN the map centre is 46.6863° N, 7.8632° E
- AND the accuracy circle has a radius of 1 km
- AND `Approximate location only. Allow precise location for your exact position.` is shown

#### Scenario: Access allowed once lasts for the current session only
@ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the user allows access once in the location permission dialog
- AND the device reports the position 46.6870° N, 7.8640° E
- THEN the position dot is fresh at 46.6870° N, 7.8640° E
- WHEN the app is closed
- AND the app is launched
- THEN the location permission dialog is not shown
- WHEN the user taps `#location-button`
- THEN the location permission dialog is shown

### Requirement: IOS-4 Location on iOS – Settings
`Settings` in every location notice, `Location is switched off.` included, MUST open the app's page in the Settings app (LOC-10).

#### Scenario: Settings in the switched-off notice opens the app's page
@ios
- GIVEN the app's location access is precise
- AND location is switched off on the device
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN `Location is switched off.` is shown
- WHEN the user taps `#location-notice-action`
- THEN the system settings are opened at the app's page

#### Scenario: Settings in the access-off notice opens the app's page
@ios
- GIVEN the app's location access is refused for good
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN `Location access is off for Sunshine.` is shown
- WHEN the user taps `#location-notice-action`
- THEN the system settings are opened at the app's page

#### Scenario: Settings in the approximate-location notice opens the app's page
@ios
- GIVEN the app's location access is approximate
- AND the app is launched
- WHEN the user taps `#location-button`
- AND the device reports the position 46.8182° N, 8.2275° E
- AND the user taps `#location-button`
- THEN `Approximate location only. Allow precise location for your exact position.` is shown
- WHEN the user taps `#location-notice-action`
- THEN the system settings are opened at the app's page

### Requirement: IOS-5 Region downloads in the background
Region downloads MUST use the platform's background transfer and processing facilities: they continue while the platform lets them, and otherwise resume by themselves the next time the app runs, without fetching stored tiles again (OFF-16).

#### Scenario: A download resumes the next time the app runs without fetching stored tiles again
@ios
- GIVEN every request to `tiles.mapterhorn.com` fails with a network error
- AND the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- WHEN 5 min pass
- THEN the device has stored the map tile `6/33/22`
- WHEN the app's process ends
- AND every request to `tiles.mapterhorn.com` is answered normally again
- AND the app is launched
- AND 10 min pass
- THEN the device has stored the elevation tile `10/534/361`
- AND exactly 1 request for the map tile `6/33/22` has been sent

### Requirement: IOS-5 Region downloads in the background – no notification
There is no download notification (OFF-14); a download's progress MUST be shown only on the Offline page (OFF-15).

#### Scenario: A download asks for no notification permission and shows its progress on the Offline page
@ios
- GIVEN every request to `tiles.mapterhorn.com` is not answered
- AND every request to `tile.opentopomap.org` is not answered
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN the notification permission dialog is not shown
- AND `#region-1-status` shows `Downloading 0 %`

### Requirement: IOS-6 Low storage
The storage MUST count as low (OFF-16) while the free space is below 500 MiB, and from the moment a tile cannot be written for lack of space until the free space is found to be 500 MiB or more.

#### Scenario: With 499 MiB free a download waits for storage
@ios
- GIVEN the device has 499 MiB of free storage
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN `#region-1-status` shows `Incomplete (<p> %) · waiting for storage` where:
  | placeholder | value            |
  | p           | any whole number |

#### Scenario: With 500 MiB free a download runs
@ios
- GIVEN the device has 500 MiB of free storage
- AND every request to `tiles.mapterhorn.com` is not answered
- AND every request to `tile.opentopomap.org` is not answered
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN `#region-1-status` shows `Downloading 0 %`

#### Scenario: A tile that cannot be written keeps the storage low until enough space is found
@ios
- GIVEN the app is launched showing Interlaken at map zoom 17
- AND the device's storage is full
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN `#region-1-status` shows `Incomplete (<p> %) · waiting for storage` where:
  | placeholder | value            |
  | p           | any whole number |
- WHEN the device's storage is sufficient
- AND the app goes to the background
- AND the app returns to the foreground
- THEN `#region-1-status` shows `Downloading <p> %` where:
  | placeholder | value            |
  | p           | any whole number |

### Requirement: IOS-7 Background computation
The background day of the overlay (SHADE-12) MUST compute while the platform lets the app run in the background; after a suspension it MUST resume at the return without computing the computed steps again.

#### Scenario: The day of the overlay resumes when the app returns
@ios
- GIVEN the current time is 2025-12-21 02:00
- AND the horizon at Interlaken is complete at 0° in every direction
- AND every elevation tile of zoom 10 to 11 is answered after 10 s
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows shade around the crosshair
- WHEN the app goes to the background
- AND 10 min pass
- AND the app returns to the foreground
- AND 10 min pass
- THEN `#tape-progress` shows `100 %`

#### Scenario: The resumed day computes no step twice
@ios
- GIVEN the current time is 2025-12-21 02:00
- AND the horizon at Interlaken is complete at 0° in every direction
- AND every elevation tile of zoom 10 to 11 is answered after 10 s
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- AND the app goes to the background
- AND 10 min pass
- AND the app returns to the foreground
- AND 10 min pass
- THEN `#tape-progress` shows `100 %`
- AND no Sun & shade step has been computed twice

### Requirement: IOS-8 Back navigation
On every page (Settings, Custom resolution, Offline, Search) the platform back (UI-2) MUST be the page's back arrow and the swipe from the left edge; the map screen has no back.

#### Scenario: The swipe from the left edge leaves the Settings page
@ios
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user goes back
- THEN `#map-screen` is shown
- AND `#settings-page` is not shown

#### Scenario: The back arrow leaves the Settings page
@ios
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-back`
- THEN `#map-screen` is shown
- AND `#settings-page` is not shown

#### Scenario: The swipe from the left edge leaves the Offline page for the Settings page
@ios
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user goes back
- THEN `#settings-page` is shown
- AND `#offline-page` is not shown

#### Scenario: The swipe from the left edge leaves the Custom resolution page for the Settings page
@ios
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user chooses `Custom` for `Shade resolution`
- AND the user taps `#setting-custom-resolution`
- AND the user goes back
- THEN `#settings-page` is shown
- AND `#custom-resolution-page` is not shown

#### Scenario: The swipe from the left edge leaves the Search page
@ios
- GIVEN the app is launched
- WHEN the user taps `#coordinates-label`
- AND the user goes back
- THEN `#map-screen` is shown
- AND `#search-page` is not shown

#### Scenario: The map screen has no back
@ios
- GIVEN the app is launched
- WHEN the user goes back
- THEN `#map-screen` is shown
- AND the app is in the foreground

### Requirement: IOS-8 Back navigation – dialogs
Dialogs and sheets MUST close with `Cancel` and, where the platform allows, a tap outside.

#### Scenario: Cancel closes the date dialog without a change
@ios
- GIVEN the app is launched
- WHEN the user taps `#date-button`
- AND the user picks 2025-12-24 in the date dialog
- AND the user taps `#date-dialog-cancel`
- THEN no dialog is shown
- AND `#date-button` shows `Sunday 21 Dec`

#### Scenario: Cancel closes a choice dialog without a change
@ios
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#setting-coordinates`
- AND the user taps `#choice-dialog-cancel`
- THEN no dialog is shown
- AND `#setting-coordinates` shows `Coordinates Decimal`

#### Scenario: A tap outside the clock dialog changes nothing
@ios
- GIVEN the app is launched
- WHEN the user taps `#selected-time`
- AND the user picks 16:45 in the clock dialog
- AND the user taps outside the dialog
- THEN `#selected-time` shows `12:00`

### Requirement: IOS-9 State restoration
When the platform ended the app in the background, its relaunch MUST restore the state of UI-7. A start after the user closed the app from the app switcher is a launch (UI-8).

#### Scenario: A relaunch after the platform ended the app restores the Search page and the map
@ios
- GIVEN the stored settings are:
  | setting        | value         |
  | Start at       | Alps overview |
  | First-run hint | dismissed     |
- AND the app is launched
- AND the user pans the map to Interlaken
- AND the user selects the time 15:00
- AND the user taps `#coordinates-label`
- WHEN the app goes to the background
- AND the platform ends the app in the background
- AND 1 h passes
- AND the app returns to the foreground
- THEN `#search-page` is shown
- AND `#search-field` has the keyboard focus
- AND the on-screen keyboard is shown
- WHEN the user taps `#search-back`
- THEN the map centre is Interlaken
- AND `#selected-time` shows `15:00`
- AND `#attribution` is not shown

#### Scenario: A start after closing the app from the app switcher is a launch
@ios
- GIVEN the stored settings are:
  | setting        | value         |
  | Start at       | Alps overview |
  | First-run hint | dismissed     |
- AND the app is launched
- AND the user pans the map to Interlaken
- AND the user selects the time 15:00
- AND the user taps `#settings-button`
- WHEN the app is closed
- AND the app is launched
- THEN `#map-screen` is shown
- AND `#settings-page` is not shown
- AND the map centre is the Alps overview
- AND the map zoom is 10
- AND `#selected-time` shows `12:00`
- AND `#attribution` is shown

### Requirement: IOS-11 Storage on iOS
Kept data (STORE-1) MUST be kept in app storage that the platform does not purge, not in the caches directory.

#### Scenario: Clearing the app's cache keeps the settings, saved places and tiles
@ios
- GIVEN every search is answered with these places:
  | osm       | lat        | lon       | key     | value | name  |
  | N31664302 | 46.5776321 | 8.0054694 | natural | peak  | Eiger |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user searches for `eiger`
- AND the user taps `#search-result-1`
- AND the user taps `#settings-button`
- AND the user chooses `Degrees, minutes, seconds` for `Coordinates`
- AND the app is closed
- WHEN the app's cache is cleared
- AND the app is launched
- THEN the app has saved exactly 1 place titled `Eiger`
- AND the app has saved an answer to `eiger`
- AND the device has stored the elevation tile `12/2137/1445`
- WHEN the user taps `#settings-button`
- THEN `#setting-coordinates` shows `Coordinates Degrees, minutes, seconds`

### Requirement: IOS-12 Screen and text
The safe area (UI-10) MUST follow the platform's safe-area layout.

#### Scenario: Floating elements stay inside the safe area in portrait
@ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN every floating element lies inside the safe area, at least 8 pt from its edges
- AND `#map` is 402 × 874 pt

#### Scenario: Floating elements stay inside the safe area in landscape
@ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the device is rotated to landscape
- THEN every floating element lies inside the safe area, at least 8 pt from its edges
- AND `#map` is 874 × 402 pt

### Requirement: IOS-12 Screen and text – text size
The platform's text size setting (UI-47) MUST be Dynamic Type (default: Large); every Dynamic Type size is in scope.

#### Scenario: At the default Dynamic Type size the collapsed panel fits without scrolling
@ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN the compact layout is shown
- AND the content of `#sun-panel` does not scroll

#### Scenario: At the largest Dynamic Type size Now moves to a second line
@ios
- GIVEN the text size is 310 %
- AND the app is launched
- THEN `#now-button` lies below `#date-button`

### Requirement: IOS-13 Controls and text entry
The platform conventions of UI-38 MUST be those of Apple's Human Interface Guidelines.

#### Scenario: Manual check: controls, dialogs and feedback follow the Human Interface Guidelines
@ios
- GIVEN the app on an iPhone set to English, with each screen, dialog and notice of the app reachable
- WHEN the product owner opens every screen, dialog and notice, and presses, focuses and operates every control
- THEN controls, pickers, dialogs, top bars, transient notices, pressed and focus feedback and accessibility actions follow Apple's Human Interface Guidelines, and native dialogs keep the platform's fonts and symbols

### Requirement: IOS-13 Controls and text entry – date and clock dialogs
The date dialog MAY be the platform's calendar date picker, and the clock dialog a time picker in a sheet with `OK` and `Cancel`, keeping the platform's fonts and symbols (UI-38); the clock MUST be 24-hour, whatever the device's 12/24-hour setting (TIME-7).

#### Scenario: The clock dialog is 24-hour on a device set to a 12-hour clock
@ios
- GIVEN the device's 12-hour clock is on
- AND the current time is 2025-12-21 15:30
- AND the app is launched
- WHEN the user taps `#selected-time`
- THEN the clock dialog is open at 15:30
- AND `#time-dialog-ok` is shown
- AND `#time-dialog-cancel` is shown
- WHEN the user picks 16:45 in the clock dialog
- AND the user taps `#time-dialog-ok`
- THEN no dialog is shown
- AND `#selected-time` shows `16:45`

### Requirement: IOS-13 Controls and text entry – time tape for VoiceOver
The time tape MUST be an adjustable element for VoiceOver: swiping up acts as `Later`, swiping down as `Earlier`, and both are also offered as named actions (TIME-12).

#### Scenario: The time tape is adjustable with Later and Earlier
@ios
- GIVEN the app is launched
- THEN `#time-tape` is announced as an adjustable control
- AND the accessible name of `#time-tape` is `Timeline`
- AND the accessible value of `#time-tape` is `12:00`
- AND `#time-tape` offers the accessibility actions `Earlier` and `Later`
- WHEN the user performs the accessibility action `Later` on `#time-tape`
- THEN the accessible value of `#time-tape` is `12:05`
- AND `#selected-time` shows `12:05`
- WHEN the user performs the accessibility action `Earlier` on `#time-tape`
- AND the user performs the accessibility action `Earlier` on `#time-tape`
- THEN `#selected-time` shows `11:55`
