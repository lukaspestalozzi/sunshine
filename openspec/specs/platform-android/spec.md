# platform-android Specification

## Purpose

What differs on Android, section 6.1 of spec/SPEC.md (ANDROID-1 to ANDROID-3): the devices and windows the app runs on, its identity and delivery, the platform permissions it uses, and how it behaves on the platform.

## Requirements

### Requirement: ANDROID-1 Devices and identity
The app MUST run on Android 10 (API level 29) and newer, on phones and tablets, in portrait and landscape, split screen and free windows included, also without Google Play services.

#### Scenario: The app runs on a phone in portrait and in landscape
@android
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN the compact layout is shown
- AND no text on the screen is truncated or cut off
- WHEN the device is rotated to landscape
- THEN the wide layout is shown
- AND no text on the screen is truncated or cut off
- AND every floating element lies inside the safe area, at least 0 pt from its edges
- WHEN the device is rotated to portrait
- THEN the compact layout is shown

#### Scenario: The app starts on a phone in landscape
@android
- GIVEN the window is 850 × 400 pt
- AND the app is launched
- THEN the wide layout is shown
- AND no text on the screen is truncated or cut off

#### Scenario: The app runs on a tablet in portrait and in landscape
@android
- GIVEN the window is 800 × 1280 pt
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#map-screen` is shown
- AND `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND `#sun-panel` is shown
- AND no text on the screen is truncated or cut off
- AND every floating element lies inside the safe area, at least 0 pt from its edges
- AND no floating element lies within 0 pt of the crosshair's box
- WHEN the device is rotated to landscape
- THEN the wide layout is shown
- AND no text on the screen is truncated or cut off
- AND every floating element lies inside the safe area, at least 0 pt from its edges

#### Scenario: Journey: Every screen in split screen
@android
- GIVEN the device is offline
- AND the stored settings are:
  | setting          | value     |
  | First-run hint   | dismissed |
  | Shade resolution | Custom    |
  | Timings          | on        |
  | Tiles            | on        |
  | Day state        | on        |
  | Agreement check  | on        |
- AND the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- AND the app is shown in split screen with about half of the screen
- THEN `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND `#offline-notice` is fully visible
- AND `#sun-panel` is shown
- AND no text on the screen is truncated or cut off
- WHEN the app is shown in split screen with about one-third of the screen
- THEN the wide layout is shown
- AND `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND `#offline-notice` is fully visible
- AND `#sun-panel` is shown
- AND the floating elements are at least 0 pt apart and do not overlap
- AND no text on the screen is truncated or cut off
- WHEN the user taps `#date-button`
- THEN `#date-dialog-ok` is fully visible
- AND `#date-dialog-cancel` is fully visible
- WHEN the user taps `#date-dialog-cancel`
- AND the user taps `#selected-time`
- THEN `#time-dialog-ok` is fully visible
- AND `#time-dialog-cancel` is fully visible
- WHEN the user taps `#time-dialog-cancel`
- AND the user taps `#settings-button`
- THEN `#settings-title` is fully visible
- AND no text on the screen is truncated or cut off
- WHEN the user taps `#setting-coordinates`
- THEN `#choice-dialog-cancel` is fully visible
- WHEN the user taps `#choice-dialog-cancel`
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` is fully visible
- AND no text on the screen is truncated or cut off
- WHEN the user taps `#region-1-delete`
- THEN `#delete-dialog-confirm` is fully visible
- AND `#delete-dialog-cancel` is fully visible
- WHEN the user taps `#delete-dialog-cancel`
- AND the user taps `#offline-back`
- AND the user taps `#setting-custom-resolution`
- THEN `#custom-resolution-title` is fully visible
- AND no text on the screen is truncated or cut off
- WHEN the user taps `#custom-resolution-back`
- AND the user taps `#settings-back`
- AND the user taps `#coordinates-label`
- THEN the on-screen keyboard is shown
- AND `#search-field` is fully visible
- AND no text on the screen is truncated or cut off

#### Scenario: Journey: The map screen in split screen in landscape
@android
- GIVEN the device is offline
- AND the stored settings are:
  | setting         | value     |
  | First-run hint  | dismissed |
  | Timings         | on        |
  | Tiles           | on        |
  | Day state       | on        |
  | Agreement check | on        |
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- AND the device is rotated to landscape
- AND the app is shown in split screen with about half of the screen
- THEN `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND `#offline-notice` is fully visible
- AND `#sun-panel` is shown
- AND no text on the screen is truncated or cut off
- AND every floating element lies inside the safe area, at least 0 pt from its edges

#### Scenario: Journey: Every screen in a free window on a tablet
@android
- GIVEN the device is offline
- AND the window is 1280 × 800 pt
- AND the stored settings are:
  | setting          | value     |
  | First-run hint   | dismissed |
  | Shade resolution | Custom    |
  | Timings          | on        |
  | Tiles            | on        |
  | Day state        | on        |
  | Agreement check  | on        |
- AND the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the text of `#debug-box` is set in `Atkinson Hyperlegible Mono`
- WHEN the app is shown in a free window of 600 × 500 pt
- THEN the wide layout is shown
- AND `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND `#offline-notice` is fully visible
- AND the floating elements are at least 0 pt apart and do not overlap
- AND no text on the screen is truncated or cut off
- AND every floating element lies inside the safe area, at least 0 pt from its edges
- WHEN the user taps `#date-button`
- THEN `#date-dialog-ok` is fully visible
- AND `#date-dialog-cancel` is fully visible
- WHEN the user taps `#date-dialog-cancel`
- AND the user taps `#selected-time`
- THEN `#time-dialog-ok` is fully visible
- AND `#time-dialog-cancel` is fully visible
- WHEN the user taps `#time-dialog-cancel`
- AND the app is shown in a free window of 360 × 640 pt
- THEN the compact layout is shown
- AND `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND `#offline-notice` is fully visible
- AND no floating element lies within 0 pt of the crosshair's box
- AND the floating elements are at least 0 pt apart and do not overlap
- AND no text on the screen is truncated or cut off
- AND every floating element lies inside the safe area, at least 0 pt from its edges
- AND the text of `#sunshine-headline` is set in `Atkinson Hyperlegible Next` at least 12 pt
- AND every icon on the screen is a `Material Symbols Rounded` symbol
- WHEN the user taps `#settings-button`
- THEN `#settings-title` is fully visible
- AND no text on the screen is truncated or cut off
- AND every icon on the screen is a `Material Symbols Rounded` symbol
- WHEN the user taps `#setting-coordinates`
- THEN `#choice-dialog-cancel` is fully visible
- WHEN the user taps `#choice-dialog-cancel`
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` is fully visible
- AND no text on the screen is truncated or cut off
- WHEN the user taps `#region-1-delete`
- THEN `#delete-dialog-confirm` is fully visible
- AND `#delete-dialog-cancel` is fully visible
- WHEN the user taps `#delete-dialog-cancel`
- AND the user taps `#offline-back`
- AND the user taps `#setting-custom-resolution`
- THEN `#custom-resolution-title` is fully visible
- AND no text on the screen is truncated or cut off
- WHEN the user taps `#custom-resolution-back`
- AND the user taps `#settings-back`
- AND the user taps `#coordinates-label`
- THEN the on-screen keyboard is shown
- AND `#search-field` is fully visible
- AND no text on the screen is truncated or cut off

#### Scenario: Journey: A day on Android 10
@android
- GIVEN the device runs Android 10
- AND the terrain is the pinned tile set `T-INT`
- AND the stored settings are:
  | setting          | value     |
  | Details          | expanded  |
  | First-run hint   | dismissed |
  | Shade resolution | Custom    |
  | Sun & shade cell | 8 pt      |
  | Sun & shade step | 30 min    |
- AND every search is answered with these places:
  | osm | lat     | lon    | key   | value | name   |
  | N1  | 59.8787 | 8.5942 | place | town  | Rjukan |
- AND the app is launched showing Interlaken at map zoom 17
- THEN `#map-screen` is shown
- AND `#coordinates-text` shows `46.6863° N, 7.8632° E`
- AND `#details-altitude` shows `Altitude 568 m` with each number ±1
- AND `#sunshine-headline` shows `Sunshine 10:09–14:51, 15:11–15:52` with each time ±5 min
- AND the state badge is sun
- AND the installed app runs on `Android 10` and newer
- AND the installed app's application id is `com.sunshine.app`
- AND the installed app's name is `Sunshine`
- AND the app uses only the platform permissions:
  | permission                                       |
  | android.permission.INTERNET                      |
  | android.permission.ACCESS_NETWORK_STATE          |
  | android.permission.ACCESS_FINE_LOCATION          |
  | android.permission.ACCESS_COARSE_LOCATION        |
  | android.permission.POST_NOTIFICATIONS            |
  | android.permission.FOREGROUND_SERVICE            |
  | android.permission.FOREGROUND_SERVICE_DATA_SYNC  |
  | android.permission.RECEIVE_BOOT_COMPLETED        |
  | android.permission.WAKE_LOCK                     |
- WHEN the user taps `#location-button`
- THEN the location permission dialog is shown
- AND the location permission dialog offers precise and approximate access
- AND the app has not asked for location access in the background
- WHEN the user allows precise access in the location permission dialog
- AND the device reports the position Interlaken
- THEN the location button is ready
- AND the position dot is fresh at Interlaken
- WHEN the terrain is a plain at 500 m
- AND the user pans the map to 46.6870° N, 7.8640° E
- AND the user taps `#location-button`
- THEN the map centre is Interlaken
- WHEN the user searches for `rjukan`
- AND the user taps `#search-result-1`
- THEN the map centre is Rjukan
- AND the map zoom is 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN the notification permission dialog is not shown
- AND the app runs a foreground job of the data-sync kind
- AND the progress notification is ongoing and silent
- WHEN the user taps `#offline-back`
- AND the user taps `#settings-back`
- AND the user taps `#overlay-option-sun-shade`
- THEN `#overlay-option-sun-shade` is selected
- WHEN the user goes back
- THEN the app is not in the foreground
- WHEN 5 min pass
- AND the app is launched
- THEN `#overlay-option-off` is selected
- AND `#selected-time` shows `12:05`
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |

### Requirement: ANDROID-1 Devices and identity – identity and delivery
The app's application id MUST be `com.sunshine.app` and its name `Sunshine`. It MUST be delivered as an APK built by CI: until signing is decided, a debug-signed build of the release build type, with the version `0.<generation>.0`. Signing, icon, channel and version 1.0.0 are decided by the product owner before a public release.

#### Scenario: The version has the form 0.generation.0
@android
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#about-version` shows `Sunshine 0.<generation>.0` where:
  | placeholder | value            |
  | generation  | any whole number |

### Requirement: ANDROID-2 Permissions
Of the platform's permissions, the app MUST use only: internet and network state; precise and approximate location while in use; notifications (Android 13 and later), for the download notification; a foreground job of the data-sync kind; and boot completed with a wake lock, for downloads. A permission that the app defines for itself, as AndroidX adds one, does not count.

#### Scenario: Location access is asked for precise and approximate use and never for the background
@android
- GIVEN the app is launched
- WHEN the user taps `#location-button`
- THEN the location permission dialog is shown
- AND the location permission dialog offers precise and approximate access
- AND the app has not asked for location access in the background
- WHEN the user allows precise access in the location permission dialog
- THEN the app has not asked for location access in the background

### Requirement: ANDROID-2 Permissions – asking
The app MUST ask for location and notifications only as POS-2 and REG-5 say.

#### Scenario: A launch asks for no permission
@android
- GIVEN the app is launched
- THEN the location permission dialog is not shown
- AND the notification permission dialog is not shown

#### Scenario: Journey: A download on Android 12
@android
- GIVEN the device runs Android 12
- AND the terrain is the pinned tile set `T-INT`
- AND the stored settings are:
  | setting        | value     |
  | Details        | expanded  |
  | First-run hint | dismissed |
- AND every search is answered with these places:
  | osm | lat     | lon    | key   | value | name   |
  | N1  | 59.8787 | 8.5942 | place | town  | Rjukan |
- AND the app is launched showing Interlaken at map zoom 17
- THEN `#sunshine-headline` shows `Sunshine 10:09–14:51, 15:11–15:52` with each time ±5 min
- WHEN the user taps `#location-button`
- THEN the location permission dialog offers precise and approximate access
- WHEN the user allows precise access in the location permission dialog
- AND the device reports the position Interlaken
- THEN the position dot is fresh at Interlaken
- WHEN the terrain is a plain at 500 m
- AND the user pans the map to 46.6870° N, 7.8640° E
- AND the user searches for `rjukan`
- AND every map tile is not answered
- AND every elevation tile is not answered
- AND the user taps `#search-result-1`
- THEN the map centre is Rjukan
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN the notification permission dialog is not shown
- AND a progress notification shows the title `Downloading offline map` and the progress `0 %`
- WHEN every map tile is answered normally again
- AND every elevation tile is answered normally again
- AND the held requests to `tile.opentopomap.org` are answered
- AND the held requests to `tiles.mapterhorn.com` are answered
- AND 5 min pass
- THEN no progress notification is shown
- AND `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |

#### Scenario: Journey: A download on Android 13
@android
- GIVEN the device runs Android 13
- AND the terrain is the pinned tile set `T-INT`
- AND the stored settings are:
  | setting        | value     |
  | Details        | expanded  |
  | First-run hint | dismissed |
- AND every search is answered with these places:
  | osm | lat     | lon    | key   | value | name   |
  | N1  | 59.8787 | 8.5942 | place | town  | Rjukan |
- AND the app is launched showing Interlaken at map zoom 17
- THEN the notification permission dialog is not shown
- AND the location permission dialog is not shown
- AND `#sunshine-headline` shows `Sunshine 10:09–14:51, 15:11–15:52` with each time ±5 min
- WHEN the user taps `#location-button`
- THEN the location permission dialog is shown
- AND the notification permission dialog is not shown
- WHEN the user allows precise access in the location permission dialog
- AND the device reports the position Interlaken
- THEN the position dot is fresh at Interlaken
- WHEN the terrain is a plain at 500 m
- AND the user pans the map to 46.6870° N, 7.8640° E
- AND the user searches for `rjukan`
- AND every map tile is not answered
- AND every elevation tile is not answered
- AND the user taps `#search-result-1`
- THEN the map centre is Rjukan
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN the notification permission dialog is not shown
- WHEN the user taps `#download-button`
- THEN the notification permission dialog is shown
- AND the location permission dialog is not shown
- WHEN the user refuses notifications in the permission dialog
- THEN no progress notification is shown
- WHEN the app is closed
- AND the app is launched
- THEN the notification permission dialog is not shown
- AND the location permission dialog is not shown
- WHEN 1 min passes
- THEN the offline region 1 has the status `Downloading 0 %`
- WHEN every map tile is answered normally again
- AND every elevation tile is answered normally again
- AND the held requests to `tile.opentopomap.org` are answered
- AND the held requests to `tiles.mapterhorn.com` are answered
- AND 5 min pass
- THEN no progress notification is shown
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |

### Requirement: ANDROID-3 Platform behaviour
Positions MUST come from the platform's own location service, not from Google Play services.

#### Scenario: Journey: A phone without Google Play services
@android
- GIVEN the device has no Google Play services
- AND the terrain is the pinned tile set `T-INT`
- AND the stored settings are:
  | setting        | value     |
  | Details        | expanded  |
  | First-run hint | dismissed |
- AND every search is answered with these places:
  | osm | lat     | lon    | key   | value | name   |
  | N1  | 59.8787 | 8.5942 | place | town  | Rjukan |
- AND the app is launched showing Interlaken at map zoom 17
- THEN `#map-screen` is shown
- AND `#coordinates-text` shows `46.6863° N, 7.8632° E`
- AND `#details-altitude` shows `Altitude 568 m` with each number ±1
- AND `#sunshine-headline` shows `Sunshine 10:09–14:51, 15:11–15:52` with each time ±5 min
- AND the state badge is sun
- WHEN the user taps `#location-button`
- THEN the location permission dialog is shown
- WHEN the user allows precise access in the location permission dialog
- THEN the app is receiving position updates
- AND the app's request for positions asks for the platform's highest accuracy
- WHEN the device reports the position 46.6900° N, 7.8700° E
- THEN the location button is ready
- WHEN the terrain is a plain at 500 m
- AND the user pans the map to 46.6870° N, 7.8640° E
- AND the user taps `#location-button`
- THEN the map centre is 46.6900° N, 7.8700° E
- AND the position dot is fresh at 46.6900° N, 7.8700° E
- WHEN the user searches for `rjukan`
- AND the user taps `#search-result-1`
- THEN the map centre is Rjukan
- WHEN the platform refuses the app's data-sync foreground jobs
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- THEN no progress notification is shown
- AND `#region-1-status` shows `Downloading <p> %` where:
  | placeholder | value            |
  | p           | any whole number |
- WHEN 10 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |
- AND no progress notification is shown

### Requirement: ANDROID-3 Platform behaviour – online
The device MUST be online while its default network has validated internet access.

#### Scenario: A network without validated internet access is offline
@android
- GIVEN the app is launched
- THEN `#offline-notice` is not shown
- WHEN the device is connected to a network without internet access
- THEN `#offline-notice` shows `You are offline. Map tiles may be missing.`
- WHEN the device goes online
- AND 5 s pass
- THEN `#offline-notice` is not shown

#### Scenario: A launch on a network without validated internet access shows the offline notice
@android
- GIVEN the device is connected to a network without internet access
- AND the app is launched
- THEN `#offline-notice` shows `You are offline. Map tiles may be missing.`

### Requirement: ANDROID-3 Platform behaviour – region downloads
Region downloads MUST run as background work that the platform resumes after the network returns, storage recovers, the process ends or the device restarts; while one runs it is a data-sync foreground job with its notification in the channel `Offline downloads`, and where the platform refuses that job it continues as ordinary background work without the notification.

#### Scenario: The platform resumes a region download after the process ends
@android
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, incomplete at 40 %
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the app's process ends
- AND 10 min pass
- AND the app is launched
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |

#### Scenario: The platform resumes a region download after the network returns
@android
- GIVEN the device is offline
- AND the device has stored the offline region of Interlaken at map zoom 17, incomplete at 40 %
- AND the app is launched showing Interlaken at map zoom 17
- THEN the offline region 1 has the status `Incomplete (40 %) · waiting for network`
- WHEN the app's process ends
- AND the device goes online
- AND 10 min pass
- AND the app is launched
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |

#### Scenario: The platform resumes a region download after storage recovers
@android
- GIVEN the device's storage is low
- AND the device has stored the offline region of Interlaken at map zoom 17, incomplete at 40 %
- AND the app is launched showing Rjukan at map zoom 10
- WHEN 1 min passes
- THEN the offline region 1 has the status `Incomplete (40 %) · waiting for storage`
- WHEN the app's process ends
- AND the device's storage is sufficient
- AND 10 min pass
- AND the app is launched
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |

### Requirement: ANDROID-3 Platform behaviour – the overlay's day in the background
The overlay's day MUST keep computing while the process runs in the background.

#### Scenario: The overlay's day is computed while the app is in the background
@android
- GIVEN every elevation tile is not answered
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- WHEN the app goes to the background
- AND 5 s pass
- AND every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- AND 5 s pass
- THEN at least 1 Sun & shade computation has started between 6 s and 11 s
- WHEN 1 s passes
- AND the app returns to the foreground
- AND 1 s passes
- THEN no strip step is not computed
- AND no Sun & shade computation has started between 12 s and 13 s

### Requirement: ANDROID-3 Platform behaviour – back
Back MUST be the system back; on the map it closes the map screen, so that the next start is a launch on every Android version.

#### Scenario: The system back goes up one level from a page
@android
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#offline-page` is shown
- WHEN the user goes back
- THEN `#settings-page` is shown
- AND `#offline-page` is not shown
- WHEN the user goes back
- THEN `#map-screen` is shown
- AND `#settings-page` is not shown
- AND the app is in the foreground

#### Scenario: Back on the map closes the map screen and the next start is a launch
@android
- GIVEN the app is launched showing Interlaken at map zoom 10
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user goes back
- THEN the app is not in the foreground
- WHEN 5 min pass
- AND the app is launched
- THEN `#overlay-option-off` is selected
- AND `#selected-time` shows `12:05`

### Requirement: ANDROID-3 Platform behaviour – launch or return
A start for which the platform holds the app's saved state MUST restore it and is no launch (VIEW-4); every other start is a launch: after Back on the map, after the user removed the app from the recent apps, after a force stop or a device restart.

#### Scenario: A start with the saved state restores the app and is no launch
@android
- GIVEN the app is launched showing Interlaken at map zoom 10
- AND the user taps `#overlay-option-sun-shade`
- WHEN the platform ends the app in the background
- AND 5 min pass
- AND the app returns to the foreground
- THEN `#overlay-option-sun-shade` is selected
- AND `#selected-time` shows `12:00`
- AND the map centre is Interlaken
- AND the map zoom is 10

#### Scenario: A start after the app was removed from the recent apps is a launch
@android
- GIVEN the app is launched showing Interlaken at map zoom 10
- AND the user taps `#overlay-option-sun-shade`
- WHEN the app is closed
- AND 5 min pass
- AND the app is launched
- THEN `#overlay-option-off` is selected
- AND `#selected-time` shows `12:05`

#### Scenario: A start after a force stop is a launch
@android
- GIVEN the app is launched showing Interlaken at map zoom 10
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user force-stops the app
- AND 5 min pass
- AND the app is launched
- THEN `#overlay-option-off` is selected
- AND `#selected-time` shows `12:05`

### Requirement: ANDROID-3 Platform behaviour – storage
Data MUST live in internal storage, not in the cache directory.

#### Scenario: Clearing the cache removes no tile, saved place, answer or setting
@android
- GIVEN the device has stored the elevation tile `12/2137/1445`, received 1 h ago
- AND the app has saved 3 generated places and 3 generated answers, the newest received 1 h ago
- AND the stored settings are:
  | setting     | value           |
  | Coordinates | Swiss grid LV95 |
- WHEN the app's cache is cleared
- AND the app is launched
- AND the user taps `#settings-button`
- THEN `#setting-coordinates` shows `Coordinates Swiss grid LV95`
- AND the device has stored the elevation tile `12/2137/1445`
- AND the app has saved exactly 3 places
- AND the app has saved an answer to `generated 1`

#### Scenario: Clearing the cache keeps an offline region
@android
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- WHEN the app's cache is cleared
- AND the app is launched
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `2025-12-20 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |
- AND the device has stored the elevation tile `12/2137/1445`

### Requirement: ANDROID-3 Platform behaviour – font scale
Every font scale the system offers MUST be supported.

#### Scenario: The map screen holds at the largest font scale
@android
- GIVEN the text size is 200 %
- AND the app is launched showing Interlaken at map zoom 12
- THEN no text on the screen is truncated or cut off
- AND the text of `#sunshine-headline` is set in `Atkinson Hyperlegible Next` at least 24 pt
- AND `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND `#sun-panel` is shown

#### Scenario: The Settings page holds at the largest font scale
@android
- GIVEN the text size is 200 %
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN no text on the screen is truncated or cut off
- AND the text of `#settings-title` is set in `Atkinson Hyperlegible Next` at least 24 pt
- WHEN the user scrolls `#settings-page` until `#about-version` is in view
- THEN `#about-version` is fully visible
- AND no text on the screen is truncated or cut off

#### Scenario: The map screen holds at the smallest font scale
@android
- GIVEN the text size is 85 %
- AND the app is launched showing Interlaken at map zoom 12
- THEN no text on the screen is truncated or cut off
- AND `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND `#sun-panel` is shown

### Requirement: ANDROID-3 Platform behaviour – controls
Controls MUST follow Material Design; the clock picker is 24-hour whatever the device's setting.

#### Scenario: The clock picker is 24-hour on a device set to the 12-hour clock
@android
- GIVEN the device's 12-hour clock is on
- AND the current time is 2025-12-21 15:30
- AND the app is launched
- WHEN the user taps `#selected-time`
- THEN the clock dialog is open at 15:30
- WHEN the user picks 21:45 in the clock dialog
- AND the user taps `#time-dialog-ok`
- THEN `#selected-time` shows `21:45`

#### Scenario: Manual check: the controls follow Material Design
@android
- GIVEN the app on an Android phone, with a region downloading
- WHEN the user goes through the map screen, every page, every dialog, the date and clock pickers and a location notice
- THEN every button, switch, slider, toggle, list entry, dialog, picker and notice looks and behaves as the matching Material Design component does
