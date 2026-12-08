# ios Specification

## Purpose

What differs on iOS: versions, identity, location, background work, storage, navigation and controls (spec/SPEC.md section 7).

## Requirements

### Requirement: IOS-1 Supported versions
The iOS app MUST run on iOS 18 and every newer version, on iPhone and iPad, in portrait and landscape. Split View and Slide Over windows SHALL be windows for UI-13.

#### Scenario: A Split View window too narrow for the wide layout uses the compact layout
- **PLATFORMS** @ios
- **GIVEN** the window is 820 × 1180 pt
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** "overlay-toggle" spans x 452 to 812 pt within 0.5 pt
- **WHEN** the window is resized to 320 × 1180 pt
- **THEN** "overlay-toggle" spans x 8 to 312 pt within 0.5 pt
- **AND** the map centre is 46.6863, 7.8632 within 0.0001°

#### Scenario: Manual check: the app runs on iOS 18 on an iPhone in both orientations
- **PLATFORMS** @ios
- **GIVEN** an iPhone with iOS 18 and the device build of the CI artifact
- **WHEN** the person installs the build, launches Sunshine, pans and zooms the map, selects `Sun & shade`, taps the location button and allows location, searches `46.6863, 7.8632`, and rotates the iPhone to landscape and back
- **THEN** every step works without a crash, the position dot appears, and the layout follows each rotation

#### Scenario: Manual check: the app runs on an iPad in Split View and Slide Over
- **PLATFORMS** @ios
- **GIVEN** an iPad with the newest released iOS version and the device build of the CI artifact
- **WHEN** the person launches Sunshine full screen in landscape, then puts it in Split View beside another app at one third and at half of the screen, then in Slide Over
- **THEN** full screen shows the wide layout, the one-third Split View window and the Slide Over window show the compact layout, and the camera and the selected time stay the same through every change

### Requirement: IOS-2 Identity and distribution
The app MUST be an iOS app named `Sunshine`. Its bundle identifier MUST be `com.sunshine.app` where that identifier is free. Its version string SHALL be the `<version name>` of the About section (ABOUT-2) and the `<version>` of the User-Agent (NET-1).

#### Scenario: The version appears in the About section and in the User-Agent
- **PLATFORMS** @ios
- **GIVEN** the app's version name is "0.1.0"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **WHEN** the user taps "settings-button"
- **THEN** the text of "about-version" is "Sunshine 0.1.0"
- **AND** every request to "tile.opentopomap.org" carried the header "User-Agent: Sunshine/0.1.0 (iOS; com.sunshine.app)"
- **AND** every request to "tiles.mapterhorn.com" carried the header "User-Agent: Sunshine/0.1.0 (iOS; com.sunshine.app)"

#### Scenario: Manual check: name and bundle identifier of the build
- **PLATFORMS** @ios
- **GIVEN** the device build of the CI artifact installed on the reference iPhone
- **WHEN** the person looks at the home screen and opens the build's `Info.plist`
- **THEN** the home screen shows the app as `Sunshine`, and `CFBundleIdentifier` is `com.sunshine.app`, or, where that identifier is taken, the identifier the generation report names

### Requirement: IOS-4 Location on iOS: access and purpose text
The app MUST ask only for access while the app is in use, never for "always" (LOC-4). It MUST provide the purpose text that the platform shows in its location dialog: `Sunshine shows where you are on the map and can move the map there.`

#### Scenario: Manual check: the location dialog shows the purpose text and offers no Always access
- **PLATFORMS** @ios
- **GIVEN** the reference iPhone with Sunshine freshly installed
- **WHEN** the person taps the location button, reads the dialog, allows access while using the app, and later opens Settings, Privacy & Security, Location Services, Sunshine
- **THEN** the dialog shows `Sunshine shows where you are on the map and can move the map there.`, and the app's location settings offer `Never`, `Ask Next Time Or When I Share` and `While Using the App`, but not `Always`

### Requirement: IOS-4 Location on iOS: refusal and approximate access
The platform shows its dialog only once: after a refusal, every tap of the location button MUST show `Location access is off for Sunshine.` (LOC-5). Access with "Precise Location" switched off SHALL count as approximate access (LOC-9).

#### Scenario: After a refusal every tap shows the notice without a dialog
- **PLATFORMS** @ios
- **GIVEN** the location dialog will be answered with "refused for good"
- **AND** the app is launched
- **WHEN** the user taps "location-button"
- **THEN** the text of "location-notice" is "Location access is off for Sunshine."
- **WHEN** the user taps "location-button"
- **THEN** the text of "location-notice" is "Location access is off for Sunshine."
- **AND** the location dialog was shown 1 times

#### Scenario: Precise Location switched off counts as approximate access
- **PLATFORMS** @ios
- **GIVEN** location access is "approximate"
- **AND** the app is launched
- **AND** the device reports the position 46.6863, 7.8632 with an accuracy of 1500 m
- **WHEN** the user taps "location-button"
- **THEN** the text of "location-notice" is "Approximate location only. Allow precise location for your exact position."
- **AND** the accuracy circle has a radius of 1500 m within 10 %

### Requirement: IOS-4 Location on iOS: access allowed once
Access allowed once SHALL last for the current session only; the next session MUST ask again at the first tap of the location button.

#### Scenario: Access allowed once is asked again in the next session
- **PLATFORMS** @ios
- **GIVEN** the location dialog will be answered with "allowed once"
- **AND** the app is launched
- **AND** the user taps "location-button"
- **AND** the user closes the app
- **AND** the location dialog will be answered with "allowed once"
- **AND** the app is launched
- **WHEN** the user taps "location-button"
- **THEN** the location dialog was shown 2 times

### Requirement: IOS-4 Location on iOS: Settings in the notices
`Settings` in every location notice, `Location is switched off.` included, MUST open the app's page in the Settings app (LOC-10).

#### Scenario: Settings in the switched-off notice opens the app's page
- **PLATFORMS** @ios
- **GIVEN** location access is "precise"
- **AND** location is switched off on the device
- **AND** the app is launched
- **WHEN** the user taps "location-button"
- **THEN** the text of "location-notice" is "Location is switched off."
- **WHEN** the user taps "location-notice-action"
- **THEN** the app's page in the system settings was opened

#### Scenario: Settings in the access-off notice opens the app's page
- **PLATFORMS** @ios
- **GIVEN** location access is "refused for good"
- **AND** the app is launched
- **WHEN** the user taps "location-button"
- **AND** the user taps "location-notice-action"
- **THEN** the app's page in the system settings was opened

### Requirement: IOS-5 Region downloads in the background
Region downloads MUST use the platform's background transfer and processing facilities: they continue while the platform lets them, and otherwise resume by themselves the next time the app runs, without fetching stored tiles again (OFF-16). There is no download notification (OFF-14); a download's progress MUST be shown only on the Offline page (OFF-15).

#### Scenario: A download shows its progress only on the Offline page and asks for no notification
- **PLATFORMS** @ios
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the stored last view is 46.5935, 7.9091 at zoom 11
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **WHEN** the user taps "download-button"
- **THEN** the text of "region-1-status" becomes "Downloading 0 %" within 1 s
- **AND** the notification dialog was not shown
- **AND** no download notification is shown
- **WHEN** the app goes to the background
- **THEN** no download notification is shown

#### Scenario: Manual check: a download continues in the background and resumes at the next run
- **PLATFORMS** @ios
- **GIVEN** the reference iPhone with Sunshine downloading a region at map zoom 11 around Lauterbrunnen, the Offline page showing about 10 %
- **WHEN** the person goes to the home screen for 10 minutes with the screen off, opens Sunshine's Offline page, notes the percentage, then closes Sunshine from the app switcher, waits 10 minutes and opens Sunshine and its Offline page again while a proxy logs the tile requests
- **THEN** the percentage rose while the app was in the background as far as the platform allowed, the download resumes by itself at the next run without user action, and the proxy shows no second request for a tile that was already stored

### Requirement: IOS-6 Low storage
The storage MUST count as low (OFF-16) when a tile cannot be written for lack of space, or while the free space is below 500 MiB.

#### Scenario: Free space below 500 MiB pauses the download
- **PLATFORMS** @ios
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the device's storage is low
- **AND** the stored last view is 46.5935, 7.9091 at zoom 11
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **WHEN** the user taps "download-button"
- **THEN** the text of "region-1-status" becomes "Incomplete (0 %) · waiting for storage" within 1 s

#### Scenario: A tile that cannot be written makes the storage count as low
- **PLATFORMS** @ios
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the device's storage is full
- **AND** the stored last view is 46.5935, 7.9091 at zoom 11
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **WHEN** the user taps "download-button"
- **THEN** the text of "region-1-status" becomes "Incomplete (0 %) · waiting for storage" within 5 s

#### Scenario: The download resumes when the storage is no longer low
- **PLATFORMS** @ios
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the device's storage is low
- **AND** the stored last view is 46.5935, 7.9091 at zoom 11
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **AND** the user taps "download-button"
- **AND** the text of "region-1-status" becomes "Incomplete (0 %) · waiting for storage" within 1 s
- **WHEN** the device's storage is no longer low
- **THEN** the text of "region-1-status" becomes "Downloading 0 %" within 5 s

### Requirement: IOS-7 Background computation
The background day of the overlay (SHADE-12) MUST compute while the platform lets the app run in the background; after a suspension it MUST resume at the return without computing the computed steps again. "Half of the processor cores" SHALL count all cores, performance and efficiency cores alike.

#### Scenario: The Sun & shade day goes on while the platform lets the app run in the background
- **PLATFORMS** @ios
- **GIVEN** the stored setting "Shade resolution" is "Fast"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **WHEN** the app goes to the background
- **AND** the app returns to the foreground
- **AND** the Sun & shade day is complete
- **THEN** the text of "tape-progress" is "100 %"

#### Scenario: Manual check: the day resumes after a suspension without recomputing steps
- **PLATFORMS** @ios
- **GIVEN** the reference iPhone with Sunshine at Lauterbrunnen, map zoom 12.0, `Normal`, the debug switches `Timings` and `Day state` on, and `Sun & shade` selected with the day at about 30 %
- **WHEN** the person locks the iPhone for 10 minutes, so that the platform suspends the app, then unlocks it and returns to Sunshine
- **THEN** at the return the `Day <c>/<n> steps` line shows at least the steps computed before the lock, the progress goes on from there without falling back, and the day completes

#### Scenario: Manual check: the background day uses half of all cores
- **PLATFORMS** @ios
- **GIVEN** the reference iPhone with 6 cores (2 performance and 4 efficiency cores), Sunshine at Lauterbrunnen at map zoom 12.0, and Instruments' Time Profiler recording threads
- **WHEN** the person selects `Sun & shade` and records while the day is computed in the background after the overlay of the selected time is shown
- **THEN** at most 3 of the app's threads compute the day at the same time, and at least one does

### Requirement: IOS-8 Back navigation
On every page (Settings, Custom resolution, Offline, Search) the platform back (UI-2) MUST be the page's back arrow and the swipe from the left edge; the map screen has no back. Dialogs and sheets SHALL close with `Cancel` and, where the platform allows, a tap outside.

#### Scenario: The swipe from the left edge leaves the Offline and Settings pages
- **PLATFORMS** @ios
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **WHEN** the user goes back
- **THEN** "settings-page" is shown
- **WHEN** the user goes back
- **THEN** "map-screen" is shown

#### Scenario: The back arrow leaves the Custom resolution page
- **PLATFORMS** @ios
- **GIVEN** the stored setting "Shade resolution" is "Custom"
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "setting-custom-resolution"
- **WHEN** the user taps "custom-resolution-back"
- **THEN** "settings-page" is shown

#### Scenario: The swipe from the left edge leaves the Search page
- **PLATFORMS** @ios
- **GIVEN** the app is launched
- **AND** the user taps "coordinates-label"
- **WHEN** the user goes back
- **THEN** "map-screen" is shown

#### Scenario: A choice dialog closes with Cancel and with a tap outside
- **PLATFORMS** @ios
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "setting-coordinates"
- **WHEN** the user taps "choice-dialog-cancel"
- **THEN** "choice-dialog" is not shown
- **WHEN** the user taps "setting-coordinates"
- **AND** the user taps outside the dialog
- **THEN** "choice-dialog" is not shown
- **AND** the text of "setting-coordinates" contains "Decimal"

### Requirement: IOS-9 State restoration
When the platform ended the app in the background, its relaunch MUST restore the state of UI-7. A start after the user closed the app from the app switcher SHALL be a launch (UI-8).

#### Scenario: A relaunch after the platform ended the app restores the Settings page
- **PLATFORMS** @ios
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **AND** the app goes to the background
- **AND** the clock advances by 120 s
- **WHEN** the platform ends the app in the background and recreates it
- **THEN** "settings-page" is shown
- **WHEN** the user goes back
- **THEN** the text of "selected-time" is "12:00"

#### Scenario: A start after closing from the app switcher is a launch
- **PLATFORMS** @ios
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user closes the app
- **AND** the clock advances by 120 s
- **WHEN** the app is launched
- **THEN** "map-screen" is shown
- **AND** "settings-page" is not shown
- **AND** the text of "selected-time" is "12:02"

### Requirement: IOS-11 Storage on iOS
Kept data (STORE-1) MUST be kept in app storage that the platform does not purge, not in the caches directory.

#### Scenario: Manual check: kept data lies outside the caches directory
- **PLATFORMS** @ios
- **GIVEN** the reference iPhone with a development build of Sunshine that has browsed Interlaken, searched `eiger`, downloaded one region and changed `Coordinates` to `Swiss grid LV95`
- **WHEN** the person downloads the app's container in Xcode (Devices and Simulators) and lists its folders, then fills the iPhone's storage until the system purges caches, and opens Sunshine in airplane mode
- **THEN** the tiles, regions, saved places and settings lie under `Library/Application Support` or `Documents`, not under `Library/Caches` or `tmp`; after the purge the region is still complete, the saved place `Eiger` is listed offline and the coordinates are still shown in LV95

### Requirement: IOS-12 Screen and text
The safe area (UI-10) MUST follow the platform's safe-area layout. The platform's text size setting (UI-47) SHALL be Dynamic Type, with the default Large.

#### Scenario: Row 1 starts 8 pt below the top inset of the safe area
- **PLATFORMS** @ios
- **GIVEN** the window is 402 × 874 pt with the insets top 62, bottom 34, left 0 and right 0
- **WHEN** the app is launched
- **THEN** "settings-button" spans y 70 to 118 pt within 0.5 pt
- **AND** "settings-button" lies inside the safe area
- **AND** "location-button" lies inside the safe area

#### Scenario: At the default Dynamic Type size Large the headline has its default size
- **PLATFORMS** @ios
- **GIVEN** the text size is 100 %
- **WHEN** the app is launched
- **THEN** the text of "sunshine-headline" is set in "Atkinson Hyperlegible Next" at 19 pt with weight 600

#### Scenario: Manual check: Dynamic Type enlarges the app's texts
- **PLATFORMS** @ios
- **GIVEN** the reference iPhone with Sunshine at Interlaken
- **WHEN** the person sets Dynamic Type to its largest non-accessibility size in Control Centre and opens the map screen, the Settings page and the Search page
- **THEN** every text is larger than at Large, the headline and the chips wrap instead of being cut off, and the buttons stay 48 pt

### Requirement: IOS-13 Controls and text entry: dialogs
The date dialog MAY be the platform's calendar date picker, and the clock dialog a time picker in a sheet with `OK` and `Cancel`; the clock MUST be 24-hour, whatever the device's 12/24-hour setting (TIME-7).

#### Scenario: The clock dialog uses 24 hours on a device set to the 12-hour clock
- **PLATFORMS** @ios
- **GIVEN** the device uses the 12-hour clock
- **AND** the app is launched
- **WHEN** the user taps "selected-time"
- **AND** the user sets the clock dialog to "15:30"
- **AND** the user taps "time-dialog-ok"
- **THEN** the text of "selected-time" is "15:30"

#### Scenario: Cancel in the clock sheet keeps the selected time
- **PLATFORMS** @ios
- **GIVEN** the app is launched
- **WHEN** the user taps "selected-time"
- **AND** the user sets the clock dialog to "15:30"
- **AND** the user taps "time-dialog-cancel"
- **THEN** "time-dialog" is not shown
- **AND** the text of "selected-time" is "12:00"

#### Scenario: Manual check: the time picker shows 24 hours
- **PLATFORMS** @ios
- **GIVEN** the reference iPhone set to the 12-hour clock, with Sunshine
- **WHEN** the person taps the time chip
- **THEN** the sheet shows the hours 00 to 23 without AM/PM, with the buttons `OK` and `Cancel`

### Requirement: IOS-13 Controls and text entry: time tape for VoiceOver
The time tape MUST be an adjustable element for VoiceOver: swiping up acts as `Later`, swiping down as `Earlier`, and both are also offered as named actions (TIME-12).

#### Scenario: The time tape is adjustable and offers Earlier and Later
- **PLATFORMS** @ios
- **GIVEN** the app is launched
- **THEN** the accessible role of "time-tape" is "adjustable"
- **AND** "time-tape" offers the accessible action "Earlier"
- **AND** "time-tape" offers the accessible action "Later"
- **WHEN** the screen reader performs the action "Later" on "time-tape"
- **THEN** the text of "selected-time" is "12:05"
- **WHEN** the screen reader performs the action "Earlier" on "time-tape"
- **THEN** the text of "selected-time" is "12:00"

#### Scenario: Manual check: swiping up and down on the tape with VoiceOver
- **PLATFORMS** @ios
- **GIVEN** the reference iPhone with VoiceOver on and Sunshine showing 12:00
- **WHEN** the person moves the VoiceOver focus to the time tape and swipes up once with one finger, then down twice
- **THEN** VoiceOver reads `Timeline`, then `12:05` after the swipe up, then `12:00` and `11:55` after the swipes down
