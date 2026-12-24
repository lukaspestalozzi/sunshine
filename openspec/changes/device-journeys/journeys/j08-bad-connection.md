## ADDED Requirements

### Requirement: STATE-2 Offline notice – journey
Apps: on a device without working internet the map screen MUST show `You are offline. Map tiles may be missing.`, which MUST block nothing. Within 5 s of the network's return the notice MUST disappear and the visible tiles that failed MUST be requested again, without user action. A failing or pausing server, full storage and an interrupted download MUST show as text in place, never as an error dialog.

#### Scenario: Journey: A bad connection
@android @ios
- GIVEN the device is offline
- AND the device's storage is low
- AND the device has stored the offline region of Rjukan at map zoom 17, incomplete at 40 %
- AND the app is launched
- THEN `#offline-notice` shows `You are offline. Map tiles may be missing.`
- AND the pixel at 100 pt left of the crosshair is #E1E6EB
- AND `#sunshine-headline` shows `Sunshine unknown`
- AND the sun line is dotted
- AND the hatching around 24 pt right of the time tape's needle is #66717D on #E1E6EB
- WHEN the user taps `#details-toggle`
- THEN `#details-altitude` shows `Altitude unknown`
- WHEN the device goes online
- AND 5 s pass
- THEN `#offline-notice` is not shown
- AND the pixel at 100 pt left of the crosshair is #FFFFFF
- AND `#details-altitude` shows `Altitude 500 m`
- WHEN 5 s pass
- THEN `#sunshine-headline` shows `Sunshine <from>–<to>` where:
  | placeholder | value    |
  | from        | any time |
  | to          | any time |
- WHEN the device is connected to a network without internet access
- AND the user pans the map to 47.0000° N, 8.2275° E
- THEN `#offline-notice` shows `You are offline. Map tiles may be missing.`
- WHEN the device goes online
- AND 5 s pass
- THEN `#offline-notice` is not shown
- WHEN every elevation tile is answered with HTTP 500
- AND the user pans the map to Interlaken
- THEN `#details-altitude` shows `Altitude unknown`
- AND `#sunshine-headline` shows `Sunshine unknown`
- AND no dialog is shown
- WHEN every elevation tile is answered normally again
- AND the next request to `tiles.mapterhorn.com` is answered with HTTP 429 and the header `Retry-After: 30`
- AND the user pans the map to Lauterbrunnen
- AND the user pans the map to Grindelwald
- AND the clock reaches 47.9 s
- THEN `#details-altitude` shows `Altitude …`
- AND no requests to `tiles.mapterhorn.com` have been sent between 19 s and 47.9 s
- WHEN the clock reaches 51 s
- THEN `#details-altitude` shows `Altitude 500 m`
- WHEN the device's storage is full
- AND the user pans the map to Bristen
- THEN `#details-altitude` shows `Altitude 500 m`
- AND the pixel at 100 pt left of the crosshair is #FFFFFF
- AND the device has not stored the elevation tile `12/2146/1444`
- AND no dialog is shown
- WHEN the device's storage is low
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `Incomplete (40 %) · waiting for storage`
- WHEN the device's storage is sufficient
- AND 30 s pass
- THEN `#region-1-status` shows `Downloading <p> %` where:
  | placeholder | value       |
  | p           | at least 41 |
- WHEN the device goes offline
- THEN `#region-1-status` shows `Incomplete (<p> %) · waiting for network` where:
  | placeholder | value       |
  | p           | at least 41 |
- WHEN the device goes online
- AND 5 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |
