## ADDED Requirements

### Requirement: PRIVACY-3 Local data – backups
Apps: saved places, tiles and regions MUST be excluded from the platform's backups and device transfers; settings MUST follow the platform's backup.

#### Scenario: Journey: What the device's backup holds
@android @ios
- GIVEN every search is answered with these places:
  | osm       | lat      | lon     | name  |
  | N31664302 | 46.57763 | 8.00547 | Eiger |
- AND the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- AND the app is launched showing Lauterbrunnen at map zoom 12
- WHEN the user searches for `eiger`
- AND the user taps `#search-back`
- AND the user taps `#settings-button`
- AND the user chooses `Swiss grid LV95` for `Coordinates`
- THEN the app has saved exactly 1 place titled `Eiger`
- AND the device has stored the map tile `13/4275/2894`
- AND the saved places are not part of the device's backup
- AND the stored tiles are not part of the device's backup
- AND the offline regions are not part of the device's backup
- AND the settings are part of the device's backup
