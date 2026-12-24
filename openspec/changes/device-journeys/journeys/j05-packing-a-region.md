## ADDED Requirements

### Requirement: REG-5 Downloading – journey
Apps: on a device regions MUST download one at a time, in the order added, in the background and with the screen off, on iOS for as long as the platform allows, and leaving the page MUST NOT stop a download.
Offline, inside a complete region, the app MUST work as it does online (REG-4).

#### Scenario: Journey: Packing a region for a day without a connection on Android
@android
- GIVEN the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | Details          | expanded  |
  | First-run hint   | dismissed |
- AND every map tile is answered with files of 10 KiB
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`
- AND the text of `#sunshine-headline` is noted as `online`
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#download-info` shows `<w> × <h> km, <m> map tiles and <d> elevation tiles, about <t> min` where:
  | placeholder | value            | tolerance |
  | w           | 5.25             | ±0.5      |
  | h           | 11.3             | ±0.5      |
  | m           | 1937             | ±2 %      |
  | d           | any whole number |           |
  | t           | 7                |           |
- AND `#storage-map` shows `Map tiles: <n> MiB` where:
  | placeholder | value     |
  | n           | at most 2 |
- WHEN the user taps `#download-button`
- AND the user allows notifications in the permission dialog
- AND the user taps `#offline-back`
- AND the user taps `#settings-back`
- AND the app goes to the background
- AND the screen turns off
- AND 1 min passes
- AND 1 min passes
- THEN at least 1 map tile request has been sent between 60 s and 121 s
- WHEN the screen turns on
- AND the app returns to the foreground
- AND the user pinches the map to zoom in by 3 levels
- AND the user pinches the map to zoom in by 3 levels
- AND the user searches for `46.5935, 7.9091`
- AND the user taps `#search-result-1`
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN `#region-1-name` shows `46.5935° N, 7.9091° E`
- AND `#region-1-status` shows `Waiting`
- AND `#region-2-status` shows `Downloading <p> %` where:
  | placeholder | value            |
  | p           | any whole number |
- WHEN 1 min passes
- AND 1 min passes
- AND 1 min passes
- AND 1 min passes
- AND 1 min passes
- AND 1 min passes
- AND 1 min passes
- AND 1 min passes
- AND 1 min passes
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |
- AND `#region-2-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value       |
  | size        | at least 18 |
- AND `#storage-map` shows `Map tiles: <n> MiB` where:
  | placeholder | value       |
  | n           | at least 18 |
- WHEN the device goes offline
- AND the user taps `#offline-back`
- AND the user taps `#settings-back`
- AND the user searches for `46.7000, 7.8750`
- AND the user taps `#search-result-1`
- THEN the map shows no pixel of the colour #E1E6EB
- AND `#details-altitude` shows `Altitude 500 m`
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows sun in the whole visible area
- WHEN the user taps `#overlay-option-off`
- AND the user pinches the map to zoom out by 3 levels
- THEN the map shows no pixel of the colour #E1E6EB
- WHEN the user searches for `46.6863, 7.8632`
- AND the user taps `#search-result-1`
- THEN `#sunshine-headline` shows the text noted as `online`
- WHEN the user searches for `47.4399, 11.8941`
- AND the user taps `#search-result-1`
- THEN the pixel at 100 pt left of the crosshair is #E1E6EB
- AND `#details-altitude` shows `Altitude unknown`
- AND the strip step at 12:00 is unknown
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#region-2-delete`
- THEN `#delete-dialog-text` shows `Delete the offline region 46.6863° N, 7.8632° E?`
- WHEN the user taps `Delete` in `#delete-dialog`
- AND the user taps `#offline-back`
- AND the user taps `#clear-browsed-button`
- THEN `#clear-browsed-message` shows `Browsed tiles cleared`
- WHEN the user taps `#settings-offline-maps`
- THEN `#storage-map` shows `Map tiles: 0 MiB`
- AND the device has stored the map tile `17/68415/46317`

#### Scenario: Journey: Packing a region for a day without a connection on iOS
@ios
- GIVEN the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | Details          | expanded  |
  | First-run hint   | dismissed |
- AND every map tile is answered with files of 10 KiB
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#details-altitude` shows `Altitude 500 m`
- AND the text of `#sunshine-headline` is noted as `online`
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#download-info` shows `<w> × <h> km, <m> map tiles and <d> elevation tiles, about <t> min` where:
  | placeholder | value            | tolerance |
  | w           | 5.25             | ±0.5      |
  | h           | 11.3             | ±0.5      |
  | m           | 1937             | ±2 %      |
  | d           | any whole number |           |
  | t           | 7                |           |
- AND `#storage-map` shows `Map tiles: <n> MiB` where:
  | placeholder | value     |
  | n           | at most 2 |
- WHEN the user taps `#download-button`
- AND the user taps `#offline-back`
- AND the user taps `#settings-back`
- AND the app goes to the background
- AND the screen turns off
- AND 1 min passes
- AND 1 min passes
- THEN at least 1 map tile request has been sent between 60 s and 121 s
- WHEN the screen turns on
- AND the app returns to the foreground
- AND the user pinches the map to zoom in by 3 levels
- AND the user pinches the map to zoom in by 3 levels
- AND the user searches for `46.5935, 7.9091`
- AND the user taps `#search-result-1`
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN `#region-1-name` shows `46.5935° N, 7.9091° E`
- AND `#region-1-status` shows `Waiting`
- AND `#region-2-status` shows `Downloading <p> %` where:
  | placeholder | value            |
  | p           | any whole number |
- WHEN 1 min passes
- AND 1 min passes
- AND 1 min passes
- AND 1 min passes
- AND 1 min passes
- AND 1 min passes
- AND 1 min passes
- AND 1 min passes
- AND 1 min passes
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |
- AND `#region-2-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value       |
  | size        | at least 18 |
- AND `#storage-map` shows `Map tiles: <n> MiB` where:
  | placeholder | value       |
  | n           | at least 18 |
- WHEN the device goes offline
- AND the user taps `#offline-back`
- AND the user taps `#settings-back`
- AND the user searches for `46.7000, 7.8750`
- AND the user taps `#search-result-1`
- THEN the map shows no pixel of the colour #E1E6EB
- AND `#details-altitude` shows `Altitude 500 m`
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows sun in the whole visible area
- WHEN the user taps `#overlay-option-off`
- AND the user pinches the map to zoom out by 1 level
- AND the user pinches the map to zoom out by 1 level
- AND the user pinches the map to zoom out by 1 level
- THEN the map shows no pixel of the colour #E1E6EB
- WHEN the user searches for `46.6863, 7.8632`
- AND the user taps `#search-result-1`
- THEN `#sunshine-headline` shows the text noted as `online`
- WHEN the user searches for `47.4399, 11.8941`
- AND the user taps `#search-result-1`
- THEN the pixel at 100 pt left of the crosshair is #E1E6EB
- AND `#details-altitude` shows `Altitude unknown`
- AND the strip step at 12:00 is unknown
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#region-2-delete`
- THEN `#delete-dialog-text` shows `Delete the offline region 46.6863° N, 7.8632° E?`
- WHEN the user taps `Delete` in `#delete-dialog`
- AND the user taps `#offline-back`
- AND the user taps `#clear-browsed-button`
- THEN `#clear-browsed-message` shows `Browsed tiles cleared`
- WHEN the user taps `#settings-offline-maps`
- THEN `#storage-map` shows `Map tiles: 0 MiB`
- AND the device has stored the map tile `17/68415/46317`
