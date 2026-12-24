## ADDED Requirements

### Requirement: ANDROID-1 Devices and identity
The app MUST run on Android 10 (API level 29) and newer, on phones and tablets, in portrait and landscape, split screen and free windows included, also without Google Play services.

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

### Requirement: ANDROID-2 Permissions – asking
The app MUST ask for location and notifications only as POS-2 and REG-5 say.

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
