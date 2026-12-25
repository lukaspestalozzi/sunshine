## ADDED Requirements

### Requirement: REG-5 Downloading – notification on Android
Android: the app MUST show a silent, ongoing notification `Downloading offline map`, with the text `<p> %` and a progress bar, while a region downloads; it MUST ask for the permission to notify when a download starts, and without it MUST download anyway.

#### Scenario: Journey: A download that outlives a restart and a power loss
@android
- GIVEN the stored settings are:
  | setting          | value           |
  | Coordinates      | Swiss grid LV95 |
  | Shade resolution | Custom          |
  | Sun & shade cell | 8 pt            |
  | Sun & shade step | 30 min          |
  | Details          | expanded        |
  | First-run hint   | dismissed       |
- AND the app has saved the answer to `eiger` for the rounded crosshair 46.8, 8.2, received 1 day ago, with these places:
  | osm       | lat      | lon     | name  |
  | N31664302 | 46.57763 | 8.00547 | Eiger |
- AND the device has stored the map tile `13/4291/2384`, received 1 day ago
- AND the device has stored the offline region of Rjukan at map zoom 17, complete, downloaded 1 day ago
- AND every map tile is not answered
- AND every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 14
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN the notification permission dialog is shown
- WHEN the user allows notifications in the permission dialog
- THEN the app runs a foreground job of the data-sync kind
- AND a progress notification shows the title `Downloading offline map` and the progress `0 %` in the channel `Offline downloads`
- AND the progress notification is ongoing and silent
- AND `#download-info` shows `Added to the list below.`
- WHEN the user taps `#offline-back`
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` is enabled
- AND `#download-info` shows `<w> × <h> km, <m> map tiles and <d> elevation tiles, about <t> min` where:
  | placeholder | value            |
  | w           | any number       |
  | h           | any number       |
  | m           | any whole number |
  | d           | any whole number |
  | t           | any whole number |
- WHEN every map tile is answered normally again
- AND every elevation tile is answered normally again
- AND the map tile `17/68398/46268` is answered with HTTP 500
- AND the held requests to `tile.opentopomap.org` are answered
- AND the held requests to `tiles.mapterhorn.com` are answered
- AND the user taps `#offline-back`
- AND the user taps `#settings-back`
- AND the user searches for `46.5935, 7.9091`
- AND the user taps `#search-result-1`
- AND the user taps `#overlay-option-sun-shade`
- AND the app goes to the background
- AND 10 s pass
- AND the device restarts
- AND 3 min pass
- THEN at least 20 map tile requests have been sent between 14 s and 193 s
- AND the device has stored the map tile `13/4274/2891`
- AND the device has stored the elevation tile `10/534/357`
- AND exactly 1 request for the map tile `13/4274/2891` has been sent
- AND exactly 1 request for the elevation tile `14/8549/5785` has been sent
- WHEN the app is launched
- THEN the offline region 1 has the status `Downloading 99 %`
- AND `#overlay-option-off` is selected
- AND `#selected-time` shows `12:03`
- AND the map centre is Lauterbrunnen
- AND the map zoom is 14
- AND the device has stored the map tile `13/4291/2384`
- AND the app has saved exactly 1 place titled `Eiger`
- AND the app has saved an answer to `eiger`
- WHEN 3 min pass
- THEN a progress notification shows the title `Downloading offline map` and the progress `99 %` in the channel `Offline downloads`
- WHEN the map tile `17/68398/46268` is answered normally again
- AND 6 min pass
- THEN no progress notification is shown
- AND exactly 1 request for the map tile `13/4274/2891` has been sent
- WHEN the device loses power while the app stores the elevation tile `12/2146/1444`
- AND the user searches for `46.7694, 8.6918`
- AND the user taps `#search-result-1`
- THEN the device has not stored the elevation tile `12/2146/1444`
- WHEN the app is launched showing Bristen at map zoom 14
- THEN exactly 2 requests for the elevation tile `12/2146/1444` have been sent
- AND `#details-altitude` shows `Altitude 500 m`
- AND the device has stored the elevation tile `12/2146/1444`
- WHEN the user taps `#settings-button`
- THEN `#setting-coordinates` shows `Coordinates Swiss grid LV95`
- WHEN the user taps `#settings-offline-maps`
- THEN `#region-1-name` shows `2'632'479, 1'170'652`
- AND `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |
- AND `#region-2-status` shows `2025-12-20 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |
