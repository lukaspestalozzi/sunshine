# android Specification

## Purpose

What the Android app does beyond the common sections, from section 6 of `spec/SPEC.md` (AND-1 to AND-14): supported versions, identity, permissions, location, connectivity, region downloads and the overlay's day in the background, back navigation, window changes and recreation, storage, text size and platform conventions.

## Requirements

### Requirement: AND-1 Supported versions
The app MUST run on Android 10 (API level 29) and every newer version, on phones and tablets, in portrait and landscape, also on devices without Google Play services.

#### Scenario: The app runs in portrait and in landscape
@android
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN `#map-screen` is shown
- WHEN the device is rotated to landscape
- THEN `#map-screen` is shown
- AND `#sun-panel` is shown
- AND the map centre is Interlaken
- AND the map zoom is 12

#### Scenario: The app runs in a tablet's window
@android
- GIVEN the window is 800 × 1280 pt
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#map-screen` is shown
- AND the wide layout is shown
- WHEN the device is rotated to landscape
- THEN the wide layout is shown
- AND the map centre is Interlaken

#### Scenario: The app runs on Android 10
@android
- GIVEN the device runs Android 10
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#map-screen` is shown
- AND the map centre is Interlaken
- AND `#sunshine-headline` shows `Sunshine <start>–<end>` where:
  | placeholder | value    |
  | start       | any time |
  | end         | any time |
- WHEN the device is rotated to landscape
- THEN `#map-screen` is shown
- AND the map centre is Interlaken

### Requirement: AND-2 Identity and distribution
The app's application id MUST be `com.sunshine.app` and its name on the launcher `Sunshine`. Its version name MUST be the `<version name>` of the About section (ABOUT-2) and the `<versionName>` of the User-Agent (NET-1). The app is distributed as an installable APK. Release signing, the launcher icon, the distribution channel and version 1.0.0 are decided by the product owner before the first public release; until then the builds of the continuous integration are the deliverable.

#### Scenario: The installed app is com.sunshine.app named Sunshine
@android
- GIVEN the app is launched
- THEN the installed app's application id is `com.sunshine.app`
- AND the installed app's name is `Sunshine`

#### Scenario: The version name is shown in About and sent in the User-Agent
@android
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user searches for `eiger`
- AND the user taps `#search-back`
- AND the user taps `#settings-button`
- THEN `#about-version` shows `Sunshine <version>`
- AND at least 1 map tile request has been sent
- AND at least 1 elevation tile request has been sent
- AND exactly 1 request to `photon.komoot.io` has been sent
- AND every request to `tile.opentopomap.org` carried the header `User-Agent: Sunshine/<version> (Android; com.sunshine.app)`
- AND every request to `tiles.mapterhorn.com` carried the header `User-Agent: Sunshine/<version> (Android; com.sunshine.app)`
- AND every request to `photon.komoot.io` carried the header `User-Agent: Sunshine/<version> (Android; com.sunshine.app)`

### Requirement: AND-4 Permissions
The app MUST use only these platform permissions: internet access and the network state; precise and approximate location, while the app is in use only, never background location; posting notifications (Android 13 and later), for the download notification; a foreground job of the data-sync kind, for region downloads; receiving the device's start and keeping the processor awake (boot completed, wake lock), for the background work of AND-7.

#### Scenario: The app uses only the permissions of AND-4
@android
- GIVEN the app is launched
- THEN the app uses only the platform permissions:
  | permission                                      |
  | android.permission.INTERNET                     |
  | android.permission.ACCESS_NETWORK_STATE         |
  | android.permission.ACCESS_FINE_LOCATION         |
  | android.permission.ACCESS_COARSE_LOCATION       |
  | android.permission.POST_NOTIFICATIONS           |
  | android.permission.FOREGROUND_SERVICE           |
  | android.permission.FOREGROUND_SERVICE_DATA_SYNC |
  | android.permission.RECEIVE_BOOT_COMPLETED       |
  | android.permission.WAKE_LOCK                    |

### Requirement: AND-4 Permissions – asking
The app MUST NOT ask for any other permission, such as storage access. It MUST ask for location and notifications only as LOC-4, LOC-6 and OFF-14 specify.

#### Scenario: No permission is asked at launch
@android
- GIVEN the app is launched
- THEN the location permission dialog is not shown
- AND the notification permission dialog is not shown
- AND no dialog is shown

#### Scenario: Location access is asked at the first tap of the location button
@android
- GIVEN the app is launched
- WHEN the user taps `#location-button`
- THEN the location permission dialog is shown
- AND the notification permission dialog is not shown

#### Scenario: Location access is asked when My location is chosen for Start at
@android
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user chooses `My location` for `Start at`
- THEN the location permission dialog is shown
- AND the notification permission dialog is not shown

#### Scenario: The notification permission is asked when a download starts
@android
- GIVEN the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN the notification permission dialog is not shown
- WHEN the user taps `#download-button`
- THEN the notification permission dialog is shown
- AND the location permission dialog is not shown

### Requirement: AND-5 Location on Android
Positions MUST come from the platform's own location service, with its satellite and network providers, not from a service that needs Google Play services (LOC-15). On Android 12 and later the platform's dialog offers the choice between precise and approximate location (LOC-4). After a rotation the dot MAY show grey until the next position arrives (LOC-12).

#### Scenario: A position from the platform's location service arrives without a network
@android
- GIVEN the device is offline
- AND the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the device reports the position 46.6870° N, 7.8640° E
- THEN the position dot is fresh at 46.6870° N, 7.8640° E
- AND the location button is ready

#### Scenario: Approximate location chosen in the dialog counts as approximate access
@android
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the user allows approximate access in the location permission dialog
- AND the device reports the position 46.6870° N, 7.8640° E with an accuracy of 2 km
- THEN the position dot is fresh at 46.6870° N, 7.8640° E
- AND the accuracy circle has a radius of 2 km
- WHEN the user taps `#location-button`
- THEN the map centre is 46.6870° N, 7.8640° E
- AND `Approximate location only. Allow precise location for your exact position.` is shown

#### Scenario: After a rotation the next position shows the dot fresh
@android
- GIVEN the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#location-button`
- AND the device reports the position 46.6870° N, 7.8640° E
- WHEN the device is rotated to landscape
- AND the device reports the position 46.6875° N, 7.8645° E
- THEN the position dot is fresh at 46.6875° N, 7.8645° E
- AND the location button is ready

#### Scenario: A position arrives without Google Play services and without a network
@android
- GIVEN the device has no Google Play services
- AND the device is offline
- AND the app's location access is precise
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the device reports the position 46.6870° N, 7.8640° E
- THEN the position dot is fresh at 46.6870° N, 7.8640° E
- AND the location button is ready

### Requirement: AND-6 Online on Android
The device MUST count as online (DOM-29) while its default network has validated internet access, and "the network returns" when it gains it.

#### Scenario: A network without internet access counts as offline
@android
- GIVEN the device is connected to a network without internet access
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#offline-notice` shows `You are offline. Map tiles may be missing.`

#### Scenario: Gaining internet access is the network returning
@android
- GIVEN the device is connected to a network without internet access
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude unknown`
- WHEN the device goes online
- AND 5 s pass
- THEN `#offline-notice` is not shown
- AND `#details-altitude` shows `Altitude 500 m`

#### Scenario: Mobile data with internet access counts as online
@android
- GIVEN the device is online through mobile data
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#offline-notice` is not shown
- AND `#details-altitude` shows `Altitude 500 m`

### Requirement: AND-7 Region downloads in the background
Region downloads (OFF-14, OFF-16) MUST run as background work that the platform keeps: it continues while the app is in the background or the screen is off, and the platform resumes it without the app being opened after the network returns, after the storage is no longer low, after the app's process ended and after a device restart.

#### Scenario: A region download continues while the app is in the background
@android
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- WHEN the app goes to the background
- AND 2 min pass
- THEN at least 1 elevation tile request has been sent between 2 s and 121 s
- AND the app is not in the foreground

#### Scenario: A region download continues while the screen is off
@android
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- WHEN the screen turns off
- AND 2 min pass
- THEN at least 1 elevation tile request has been sent between 2 s and 121 s

#### Scenario: A region download resumes by itself when the network returns
@android
- GIVEN the device is offline
- AND the app is launched showing Interlaken at map zoom 17
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- THEN `#region-1-status` shows `Incomplete (0 %) · waiting for network`
- WHEN the app goes to the background
- AND the device goes online
- AND 10 min pass
- THEN at least 10 elevation tile requests have been sent between 2 s and 601 s
- AND the app is not in the foreground

#### Scenario: A region download resumes by itself when the storage is no longer low
@android
- GIVEN the device's storage is low
- AND the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- THEN `#region-1-status` shows `Incomplete (<p> %) · waiting for storage` where:
  | placeholder | value            |
  | p           | any whole number |
- WHEN the app goes to the background
- AND the device's storage is sufficient
- AND 10 min pass
- THEN at least 1 elevation tile request has been sent between 2 s and 601 s
- AND the app is not in the foreground

#### Scenario: A region download resumes by itself after the app's process ended
@android
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- WHEN the app's process ends
- AND 10 min pass
- THEN at least 1 elevation tile request has been sent between 2 s and 601 s
- AND the app is not in the foreground

#### Scenario: A region download resumes by itself after a device restart
@android
- GIVEN the horizon at Interlaken is complete at 0° in every direction
- AND the app is launched showing Interlaken at map zoom 17
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- WHEN the device restarts
- AND 10 min pass
- THEN at least 1 elevation tile request has been sent between 2 s and 601 s
- AND the app is not in the foreground

### Requirement: AND-7 Region downloads in the background – foreground job
While it runs, a region download MUST be a foreground job of the data-sync kind, with its notification (OFF-14) ongoing in the notification channel `Offline downloads`.

#### Scenario: A running download shows its notification in the channel Offline downloads
@android
- GIVEN the device is offline
- AND every request to `tiles.mapterhorn.com` is not answered
- AND every request to `tile.opentopomap.org` is not answered
- AND the app is launched showing Interlaken at map zoom 17
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- WHEN the device goes online
- AND 2 s pass
- THEN `#region-1-status` shows `Downloading 0 %`
- AND a progress notification shows the title `Downloading offline map` and the progress `0 %` in the channel `Offline downloads`

#### Scenario: A running download is a foreground job of the data-sync kind with an ongoing notification
@android
- GIVEN the device is offline
- AND every request to `tiles.mapterhorn.com` is not answered
- AND every request to `tile.opentopomap.org` is not answered
- AND the app is launched showing Interlaken at map zoom 17
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- WHEN the device goes online
- AND 2 s pass
- THEN `#region-1-status` shows `Downloading 0 %`
- AND the app runs a foreground job of the data-sync kind
- AND the progress notification is ongoing and silent

### Requirement: AND-7 Region downloads in the background – refused foreground job
Where the platform refuses to start the foreground job from the background (Android 12 and later, e.g. when the network returns while the app is not shown), or ends or refuses it because of Android 15's limit of 6 hours of data-sync foreground jobs per day, the download MUST continue as ordinary background work, without the notification.

#### Scenario: A download that the network resumes while the app is not shown completes
@android
- GIVEN the device is offline
- AND the app is launched showing Interlaken at map zoom 17
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND the app goes to the background
- WHEN the device goes online
- AND 10 min pass
- THEN the app is not in the foreground
- WHEN the app returns to the foreground
- THEN `#region-1-status` shows `<date> · <size> MiB` where:
  | placeholder | value            |
  | date        | 2025-12-21       |
  | size        | any whole number |

#### Scenario: A download whose foreground job the platform refuses completes without a notification
@android
- GIVEN the device is offline
- AND every map tile is not answered
- AND the app is launched showing Interlaken at map zoom 17
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND the app goes to the background
- WHEN the platform refuses the app's data-sync foreground jobs
- AND the device goes online
- AND 10 min pass
- THEN no progress notification is shown
- AND at least 1 elevation tile request has been sent between 1 s and 601 s
- WHEN every map tile is answered normally again
- AND 10 min pass
- AND the app returns to the foreground
- THEN `#region-1-status` shows `<date> · <size> MiB` where:
  | placeholder | value            |
  | date        | 2025-12-21       |
  | size        | any whole number |

### Requirement: AND-7 Region downloads in the background – notification permission
On Android 13 and later the notification permission MUST be asked as OFF-14 specifies.

#### Scenario: A refused notification permission leaves the download running without a notification
@android
- GIVEN the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN the notification permission dialog is shown
- WHEN the user refuses notifications in the permission dialog
- AND 10 s pass
- THEN no progress notification is shown
- AND `#region-1-status` shows `Downloading <p> %` where:
  | placeholder | value            |
  | p           | any whole number |

### Requirement: AND-8 Background computation
The background day of the overlay MUST keep computing while the app's process runs in the background (SHADE-12).

#### Scenario: The day of the overlay keeps computing while the app is in the background
@android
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
- THEN at least 1 elevation tile request of zoom 10 to 11 has been sent between 2 s and 601 s
- WHEN the app returns to the foreground
- THEN `#tape-progress` shows `100 %`

### Requirement: AND-9 Back navigation
The platform back (UI-2) MUST be the system back gesture or button.

#### Scenario: Back on the Settings page returns to the map screen
@android
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user goes back
- THEN `#map-screen` is shown
- AND `#settings-page` is not shown

#### Scenario: Back on the Offline page returns to the Settings page
@android
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user goes back
- THEN `#settings-page` is shown
- AND `#offline-page` is not shown

#### Scenario: Back on the Custom resolution page returns to the Settings page
@android
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user chooses `Custom` for `Shade resolution`
- AND the user taps `#setting-custom-resolution`
- AND the user goes back
- THEN `#settings-page` is shown
- AND `#custom-resolution-page` is not shown

#### Scenario: Back on the Search page returns to the map screen with the keyboard open
@android
- GIVEN the app is launched
- WHEN the user taps `#coordinates-label`
- THEN the on-screen keyboard is shown
- WHEN the user goes back
- THEN `#map-screen` is shown
- AND `#search-page` is not shown

#### Scenario: Back on the map screen leaves the app
@android
- GIVEN the app is launched
- WHEN the user goes back
- THEN the app is not in the foreground

### Requirement: AND-10 Rotation and recreation
Window size changes (UI-6) MUST include split screen and freeform windows.

#### Scenario: A split-screen window keeps the camera and the selected time
@android
- GIVEN the app is launched showing Interlaken at map zoom 12
- AND the user selects the time 15:00
- WHEN the window is 400 × 420 pt
- THEN `#map-screen` is shown
- AND the map centre is Interlaken
- AND the map zoom is 12
- AND `#selected-time` shows `15:00`

#### Scenario: A freeform window chooses the layout again
@android
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the window is 900 × 600 pt
- THEN the wide layout is shown
- AND the map centre is Interlaken
- WHEN the window is 400 × 850 pt
- THEN the compact layout is shown
- AND the map zoom is 12

### Requirement: AND-10 Rotation and recreation – recreation
Recreation after the platform ended the app's process in the background MUST follow UI-7.

#### Scenario: Recreation after the platform ended the app restores its page, camera and time
@android
- GIVEN the stored settings are:
  | setting        | value         |
  | Start at       | Alps overview |
  | First-run hint | dismissed     |
- AND the app is launched
- AND the user pans the map to Interlaken
- AND the user selects the time 15:00
- AND the user taps `#settings-button`
- WHEN the app goes to the background
- AND the platform ends the app in the background
- AND 1 h passes
- AND the app returns to the foreground
- THEN `#settings-page` is shown
- WHEN the user goes back
- THEN the map centre is Interlaken
- AND the map zoom is 10
- AND `#selected-time` shows `15:00`
- AND `#attribution` is not shown

### Requirement: AND-12 Storage on Android
Kept data (STORE-1) MUST be kept in the app's own internal storage, not in its cache directory and not in shared storage.

#### Scenario: Clearing the app's cache keeps the settings, saved places and tiles
@android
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

### Requirement: AND-13 Screen and text
The platform's text size setting (UI-47) MUST be the system's font size (default: font scale 100 %); every font scale the system offers is in scope.

#### Scenario: At font scale 100 % body text has its default size
@android
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN the text of `#about-version` is set in `Atkinson Hyperlegible Next` at least 16 pt

#### Scenario: A larger system font size enlarges the app's texts
@android
- GIVEN the text size is 200 %
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN the text of `#about-version` is set in `Atkinson Hyperlegible Next` at least 24 pt
- AND no text on the screen is truncated or cut off

### Requirement: AND-14 Platform conventions
The platform conventions of UI-38 MUST be those of Material Design.

#### Scenario: Manual check: controls, dialogs and feedback follow Material Design
@android
- GIVEN the app on an Android phone set to English, with each screen, dialog and notice of the app reachable
- WHEN the product owner opens every screen, dialog and notice, and presses, focuses and operates every control
- THEN controls, pickers, dialogs, top bars, transient notices, pressed and focus feedback and accessibility actions follow Material Design, and native dialogs keep the platform's fonts and symbols

### Requirement: AND-14 Platform conventions – date and clock dialogs
The date dialog MAY be the platform's calendar date picker dialog and the clock dialog the platform's time picker dialog, in 24-hour mode whatever the device's 12/24-hour setting (TIME-7); as native dialogs they keep the platform's fonts and symbols (UI-38). Their test ids (UI-49) MUST be addressable.

#### Scenario: The clock dialog is 24-hour on a device set to a 12-hour clock
@android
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

#### Scenario: The date dialog's test ids are addressable
@android
- GIVEN the app is launched
- WHEN the user taps `#date-button`
- THEN the date dialog is open at 2025-12-21
- AND `#date-dialog-ok` is shown
- AND `#date-dialog-cancel` is shown
- WHEN the user picks 2025-12-24 in the date dialog
- AND the user taps `#date-dialog-cancel`
- THEN no dialog is shown
- AND `#date-button` shows `Sunday 21 Dec`
