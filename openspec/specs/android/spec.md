# android Specification

## Purpose

What differs on Android: versions, identity, permissions, location, background work, storage and dialogs (spec/SPEC.md section 6).

## Requirements

### Requirement: AND-1 Supported versions
The Android app MUST run on Android 10 (API level 29) and every newer version, on phones and tablets, in portrait and landscape, also on devices without Google Play services.

#### Scenario: Manual check: the app runs on Android 10 without Google Play services
- **PLATFORMS** @android
- **GIVEN** an Android 10 (API level 29) emulator image without Google Play services, as a phone, and the APK of the CI build
- **WHEN** the person installs the APK, launches Sunshine, pans and zooms the map, selects `Sun & shade`, taps the location button and allows location while the emulator sends a position, searches `46.6863, 7.8632`, and rotates the device to landscape and back
- **THEN** every step works without a crash or an error dialog, the position dot appears at the sent position, and the layout follows each rotation

#### Scenario: Manual check: the app runs on the newest Android version on a tablet
- **PLATFORMS** @android
- **GIVEN** an emulator or tablet with the newest released Android version and the APK of the CI build
- **WHEN** the person installs the APK, launches Sunshine in portrait, selects `Sun & shade`, opens Settings and the Offline page, and rotates the tablet to landscape and back on each screen
- **THEN** every screen works in both orientations without a crash, and the map screen uses the wide layout in landscape

### Requirement: AND-2 Identity and distribution
The app's application id MUST be `com.sunshine.app` and its name on the launcher `Sunshine`. Its version name SHALL be the `<version name>` of the About section (ABOUT-2) and the `<versionName>` of the User-Agent (NET-1). The app is distributed as an installable APK; until the first public release the builds of the continuous integration are the deliverable.

#### Scenario: The version name appears in the About section and in the User-Agent
- **PLATFORMS** @android
- **GIVEN** the app's version name is "0.1.0"
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** the app settles
- **WHEN** the user taps "settings-button"
- **THEN** the text of "about-version" is "Sunshine 0.1.0"
- **AND** every request to "tile.opentopomap.org" carried the header "User-Agent: Sunshine/0.1.0 (Android; com.sunshine.app)"
- **AND** every request to "tiles.mapterhorn.com" carried the header "User-Agent: Sunshine/0.1.0 (Android; com.sunshine.app)"

#### Scenario: Manual check: application id and launcher name of the CI build
- **PLATFORMS** @android
- **GIVEN** the APK of the CI build installed on the Android reference phone
- **WHEN** the person runs `adb shell pm list packages com.sunshine` and looks at the launcher
- **THEN** the list holds `package:com.sunshine.app`, and the launcher shows the app under the name `Sunshine`

### Requirement: AND-4 Permissions: the permissions used
The app MUST use only these platform permissions: internet access and the network state; precise and approximate location, while the app is in use only, never background location; posting notifications (Android 13 and later), for the download notification; a foreground job of the data-sync kind, for region downloads. It MUST NOT ask for any other permission, such as storage access.

#### Scenario: Manual check: the installed app holds only the permissions of AND-4
- **PLATFORMS** @android
- **GIVEN** the APK of the CI build installed on the Android reference phone
- **WHEN** the person runs `adb shell dumpsys package com.sunshine.app` and reads its requested permissions
- **THEN** the requested permissions are only `android.permission.INTERNET`, `android.permission.ACCESS_NETWORK_STATE`, `android.permission.ACCESS_FINE_LOCATION`, `android.permission.ACCESS_COARSE_LOCATION`, `android.permission.POST_NOTIFICATIONS`, `android.permission.FOREGROUND_SERVICE` and `android.permission.FOREGROUND_SERVICE_DATA_SYNC`; there is no `ACCESS_BACKGROUND_LOCATION` and no storage permission

### Requirement: AND-4 Permissions: when the app asks
The app SHALL ask for location and notifications only as LOC-4, LOC-6 and OFF-14 specify: never at launch, location at a tap of the location button or when `My location` is selected for `Start at`, notifications when the user starts a download.

#### Scenario: No permission dialog at launch
- **PLATFORMS** @android
- **GIVEN** the app is launched
- **WHEN** the app settles
- **THEN** the location dialog was not shown
- **AND** the notification dialog was not shown

#### Scenario: The location dialog is shown at the first tap of the location button
- **PLATFORMS** @android
- **GIVEN** the location dialog will be answered with "precise"
- **AND** the app is launched
- **WHEN** the user taps "location-button"
- **THEN** the location dialog was shown
- **AND** the notification dialog was not shown

### Requirement: AND-5 Location on Android
Positions MUST come from the platform's own location service, with its satellite and network providers, not from a service that needs Google Play services (LOC-15). On Android 12 and later the platform's dialog SHALL offer the choice between precise and approximate location (LOC-4). After a rotation the dot MAY show grey until the next position arrives (LOC-12).

#### Scenario: A position from the platform's location service is drawn as the dot
- **PLATFORMS** @android
- **GIVEN** location access is "precise"
- **AND** the app is launched
- **WHEN** the device reports the position 46.6863, 7.8632 with an accuracy of 20 m
- **THEN** the position dot is at 46.6863, 7.8632 within 0.0001°
- **AND** the position dot is "fresh"

#### Scenario: Manual check: positions without Google Play services and the precise or approximate choice
- **PLATFORMS** @android
- **GIVEN** an Android 12 or newer device without Google Play services, with location switched on and Sunshine installed and never asked for location
- **WHEN** the person taps the location button, reads the platform's dialog, chooses approximate location, waits outdoors for a position, then allows precise location in the app's system settings and returns to the app
- **THEN** the dialog offers precise and approximate location; with approximate access a dot with a large accuracy circle appears; with precise access the dot moves to the device's position with a small circle; no prompt to install or update Google Play services appears

### Requirement: AND-6 Online on Android
The device MUST count as online (DOM-29) while its default network has validated internet access, and "the network returns" SHALL be when it gains it.

#### Scenario: A network without internet access counts as offline
- **PLATFORMS** @android
- **GIVEN** the device is connected to a network without internet access
- **WHEN** the app is launched
- **THEN** the text of "offline-notice" is "You are offline. Map tiles may be missing."

#### Scenario: Validated internet access is the network returning
- **PLATFORMS** @android
- **GIVEN** the device is connected to a network without internet access
- **AND** the app is launched
- **AND** "offline-notice" is shown
- **WHEN** the device is online
- **THEN** "offline-notice" disappears within 5 s

### Requirement: AND-7 Region downloads in the background: background work
Region downloads (OFF-14, OFF-16) MUST run as background work that the platform keeps: it continues while the app is in the background or the screen is off, and the platform resumes it without the app being opened after the network returns, after the storage is no longer low, after the app's process ended and after a device restart.

#### Scenario: A download goes on while the app is in the background
- **PLATFORMS** @android
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the notification dialog will be answered with "allowed"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 11
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **AND** the user taps "download-button"
- **WHEN** the app goes to the background
- **THEN** the download notification shows the title "Downloading offline map" and the progress "0 %"

#### Scenario: Manual check: a download resumes after the process ended and after a restart
- **PLATFORMS** @android
- **GIVEN** the Android reference phone with Sunshine downloading a region at map zoom 11 around Lauterbrunnen, its notification showing about 10 %
- **WHEN** the person switches on airplane mode, removes Sunshine from the recent apps, restarts the phone, waits 2 minutes without opening Sunshine, then switches off airplane mode and waits 2 minutes, still without opening Sunshine
- **THEN** after the network returns the download notification appears again by itself and its percentage rises; opening the Offline page later shows the region `Downloading <p> %` with p above the earlier value, not restarted from 0 %

#### Scenario: Manual check: a download resumes after low storage ends
- **PLATFORMS** @android
- **GIVEN** the Android reference phone with Sunshine downloading a region at map zoom 11 around Lauterbrunnen
- **WHEN** the person fills the storage with a large file until the system reports low storage, sends Sunshine to the background, waits 1 minute, deletes the file and waits 2 minutes without opening Sunshine
- **THEN** while the storage is low the download pauses, and after the file is deleted the download notification shows a rising percentage again without the app being opened

### Requirement: AND-7 Region downloads in the background: foreground job and notification
While a download runs, it MUST be a foreground job of the data-sync kind, with its notification (OFF-14) ongoing in the notification channel `Offline downloads`. Where the platform refuses to start the foreground job from the background (Android 12 and later) or ends or refuses it because of Android 15's limit of 6 hours a day, the download MUST continue as ordinary background work, without the notification. On Android 13 and later the notification permission is asked as OFF-14 specifies.

#### Scenario: Starting a download asks for the notification permission
- **PLATFORMS** @android
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the notification dialog will be answered with "allowed"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 11
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **WHEN** the user taps "download-button"
- **THEN** the notification dialog was shown
- **AND** the download notification shows the title "Downloading offline map" and the progress "0 %"

#### Scenario: After a refused notification permission the download runs without a notification
- **PLATFORMS** @android
- **GIVEN** the horizon of every location is a complete 0.0° at every azimuth
- **AND** the notification dialog will be answered with "refused"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 11
- **AND** the app is launched
- **AND** the user taps "settings-button"
- **AND** the user taps "settings-offline-maps"
- **WHEN** the user taps "download-button"
- **THEN** no download notification is shown
- **AND** the text of "region-1-status" becomes "Downloading 0 %" within 1 s

#### Scenario: Manual check: the notification channel and the foreground job
- **PLATFORMS** @android
- **GIVEN** the Android reference phone (Android 13 or later) with Sunshine downloading a region, its notification permission allowed
- **WHEN** the person runs `adb shell dumpsys activity services com.sunshine.app` and opens the app's notification settings
- **THEN** the download runs in a foreground service of type `dataSync`, its notification cannot be swiped away while it runs, and it belongs to a notification channel named `Offline downloads`

#### Scenario: Manual check: a download started from the background continues without the notification
- **PLATFORMS** @android
- **GIVEN** an Android 12 or later device with Sunshine waiting with a region `Incomplete (<p> %) · waiting for network` in airplane mode, and Sunshine in the background
- **WHEN** the person switches off airplane mode while Sunshine is not shown, waits 2 minutes, and then opens the Offline page
- **THEN** no crash occurs, the region's percentage has risen, and where the platform refused the foreground job no download notification was shown meanwhile

#### Scenario: Manual check: the 6-hour limit of Android 15
- **PLATFORMS** @android
- **GIVEN** an Android 15 device with Sunshine and several large regions queued, so that downloads run for more than 6 hours in a day
- **WHEN** the person lets the downloads run past 6 hours of foreground time and then opens the Offline page
- **THEN** after the platform ended the foreground job the notification is gone, and the regions' percentages still rise as ordinary background work

### Requirement: AND-8 Background computation
The background day of the overlay MUST keep computing while the app's process runs in the background (SHADE-12). "Half of the processor cores" SHALL be half the number of processors the runtime reports.

#### Scenario: The Sun & shade day is completed while the app is in the background
- **PLATFORMS** @android
- **GIVEN** the stored setting "Shade resolution" is "Fast"
- **AND** the stored last view is 46.5935, 7.9091 at zoom 12
- **AND** the app is launched
- **AND** the user taps "overlay-option-sun-shade"
- **AND** the app settles
- **WHEN** the app goes to the background
- **AND** the Sun & shade day is complete
- **AND** the app returns to the foreground
- **THEN** the text of "tape-progress" is "100 %"

#### Scenario: Manual check: the background day uses half of the reported processors
- **PLATFORMS** @android
- **GIVEN** the Android reference phone with 8 processors reported, Sunshine at Lauterbrunnen at map zoom 12.0 with `Normal`, and Android Studio's CPU profiler attached
- **WHEN** the person selects `Sun & shade` and records the threads while the day is computed in the background after the overlay of the selected time is shown
- **THEN** at most 4 of the app's threads compute the day at the same time, and at least one does

### Requirement: AND-9 Back navigation
The platform back (UI-2) SHALL be the system back gesture or button.

#### Scenario: System back on the Settings page returns to the map
- **PLATFORMS** @android
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **WHEN** the user goes back
- **THEN** "map-screen" is shown
- **AND** "settings-page" is not shown

#### Scenario: System back on the Search page returns to the map with an empty field
- **PLATFORMS** @android
- **GIVEN** the app is launched
- **AND** the user taps "coordinates-label"
- **AND** the user types "eig" into "search-field"
- **WHEN** the user goes back
- **THEN** "map-screen" is shown
- **WHEN** the user taps "coordinates-label"
- **THEN** "search-clear" is not shown

#### Scenario: Manual check: the back gesture and the back button
- **PLATFORMS** @android
- **GIVEN** the Android reference phone with Sunshine, once with gesture navigation and once with three-button navigation
- **WHEN** the person opens Settings, then `Offline maps`, and goes back twice with the back gesture (or the back button)
- **THEN** the first back shows the Settings page, the second the map screen

### Requirement: AND-10 Rotation and recreation
Window size changes (UI-6) SHALL include split screen and freeform windows. Recreation after the platform ended the app's process in the background MUST follow UI-7.

#### Scenario: A freeform window resized to a narrow one switches to the compact layout and keeps the camera
- **PLATFORMS** @android
- **GIVEN** the window is 820 × 1180 pt
- **AND** the stored last view is 46.6863, 7.8632 at zoom 12
- **AND** the app is launched
- **AND** "overlay-toggle" spans x 452 to 812 pt within 0.5 pt
- **WHEN** the window is resized to 360 × 1180 pt
- **THEN** "overlay-toggle" spans x 8 to 352 pt within 0.5 pt
- **AND** the map centre is 46.6863, 7.8632 within 0.0001°
- **AND** the map zoom is 12 within 0.01

#### Scenario: Recreation after the process ended shows the Settings page with the time kept
- **PLATFORMS** @android
- **GIVEN** the app is launched
- **AND** the user taps "settings-button"
- **AND** the app goes to the background
- **AND** the clock advances by 120 s
- **WHEN** the platform ends the app in the background and recreates it
- **THEN** "settings-page" is shown
- **WHEN** the user goes back
- **THEN** the text of "selected-time" is "12:00"

### Requirement: AND-12 Storage on Android
Kept data (STORE-1) MUST be kept in the app's own internal storage, not in its cache directory and not in shared storage.

#### Scenario: Manual check: kept data lies in internal storage and survives a cleared cache
- **PLATFORMS** @android
- **GIVEN** the Android reference phone with a debuggable CI build of Sunshine that has browsed Interlaken, searched `eiger`, downloaded one region and changed `Coordinates` to `Swiss grid LV95`
- **WHEN** the person lists `adb shell run-as com.sunshine.app ls -R /data/data/com.sunshine.app`, looks for Sunshine's files under `/sdcard`, then clears the app's cache in the system settings and opens the app in airplane mode
- **THEN** the tiles, regions, saved places and settings lie under `/data/data/com.sunshine.app` outside `cache/` and `code_cache/`, nothing of Sunshine lies in shared storage, and after clearing the cache the region is still complete, the saved place `Eiger` is listed offline and the coordinates are still shown in LV95

### Requirement: AND-13 Screen and text
The platform's text size setting (UI-47) SHALL be the system's font size, with the default font scale 100 %.

#### Scenario: At the default font scale the headline has its default size
- **PLATFORMS** @android
- **GIVEN** the text size is 100 %
- **WHEN** the app is launched
- **THEN** the text of "sunshine-headline" is set in "Atkinson Hyperlegible Next" at 19 pt with weight 600

#### Scenario: Manual check: the system font size enlarges the app's texts
- **PLATFORMS** @android
- **GIVEN** the Android reference phone with Sunshine at Interlaken
- **WHEN** the person sets the system's font size to its largest step and opens the map screen, the Settings page and the Search page
- **THEN** every text is larger than at the default font size, the headline and the chips wrap instead of being cut off, and the buttons stay 48 pt

### Requirement: AND-14 Platform dialogs
The date dialog MAY be the platform's calendar date picker dialog and the clock dialog the platform's time picker dialog, in 24-hour mode whatever the device's 12/24-hour setting (TIME-7). Their test ids (UI-49) MUST be addressable.

#### Scenario: The date dialog and its buttons are addressable
- **PLATFORMS** @android
- **GIVEN** the app is launched
- **WHEN** the user taps "date-button"
- **THEN** "date-dialog" is shown
- **AND** "date-dialog-ok" is shown
- **AND** "date-dialog-cancel" is shown
- **WHEN** the user picks the date "2025-12-25" in the date dialog
- **AND** the user taps "date-dialog-ok"
- **THEN** the text of "date-button" is "Thursday 25 Dec"

#### Scenario: The clock dialog uses 24 hours on a device set to the 12-hour clock
- **PLATFORMS** @android
- **GIVEN** the device uses the 12-hour clock
- **AND** the app is launched
- **WHEN** the user taps "selected-time"
- **THEN** "time-dialog" is shown
- **AND** "time-dialog-ok" is shown
- **AND** "time-dialog-cancel" is shown
- **WHEN** the user sets the clock dialog to "15:30"
- **AND** the user taps "time-dialog-ok"
- **THEN** the text of "selected-time" is "15:30"

#### Scenario: Manual check: the platform's time picker shows 24 hours
- **PLATFORMS** @android
- **GIVEN** the Android reference phone set to the 12-hour clock, with Sunshine
- **WHEN** the person taps the time chip
- **THEN** the clock dialog shows the hours 0 to 23 and no AM/PM choice
