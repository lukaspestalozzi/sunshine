# platform-ios Specification

## Purpose

What differs on iOS, section 6.2 of spec/SPEC.md (APPLE-1 to APPLE-3): the devices and windows the app runs on, its identity, how it asks for and uses location access, and how it behaves on the platform.

## Requirements

### Requirement: APPLE-1 Devices and identity
The app MUST run on iOS 26 and newer, on iPhone and iPad, in portrait and landscape, in every window size that the iPad's multitasking gives.

#### Scenario: The installed app declares iOS 26 as its lowest version
@ios
- GIVEN the app is launched
- THEN the installed app runs on `iOS 26` and newer

#### Scenario: The app runs on an iPhone in portrait and in landscape
@ios
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN the compact layout is shown
- AND `#coordinates-text` shows `46.6863° N, 7.8632° E`
- AND `#details-altitude` shows `Altitude 500 m`
- AND the state badge is sun
- WHEN the device is rotated to landscape
- THEN the wide layout is shown
- AND every floating element lies inside the safe area, at least 0 pt from its edges
- AND no floating element lies within 0 pt of the crosshair's box
- WHEN the device is rotated to portrait
- THEN the compact layout is shown
- AND every floating element lies inside the safe area, at least 0 pt from its edges

#### Scenario: The app runs on the smallest iPhone
@ios
- GIVEN the window is 375 × 667 pt
- AND the app is launched showing Interlaken at map zoom 12
- THEN the compact layout is shown
- AND `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND `#sun-panel` is shown
- AND every floating element lies inside the safe area, at least 0 pt from its edges
- AND no floating element lies within 0 pt of the crosshair's box
- WHEN the device is rotated to landscape
- THEN the wide layout is shown
- AND `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND every floating element lies inside the safe area, at least 0 pt from its edges

#### Scenario: The app runs on the largest iPhone
@ios
- GIVEN the window is 440 × 956 pt
- AND the app is launched showing Interlaken at map zoom 12
- THEN the compact layout is shown
- AND `#coordinates-text` shows `46.6863° N, 7.8632° E`
- AND every floating element lies inside the safe area, at least 0 pt from its edges
- WHEN the device is rotated to landscape
- THEN the wide layout is shown
- AND every floating element lies inside the safe area, at least 0 pt from its edges

#### Scenario: The app runs on an iPad in portrait and in landscape
@ios
- GIVEN the window is 820 × 1180 pt
- AND the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#map-screen` is shown
- AND `#coordinates-text` shows `46.6863° N, 7.8632° E`
- AND `#details-altitude` shows `Altitude 500 m`
- AND `#overlay-toggle` is fully visible
- AND every floating element lies inside the safe area, at least 0 pt from its edges
- AND no floating element lies within 0 pt of the crosshair's box
- WHEN the device is rotated to landscape
- THEN the wide layout is shown
- AND every floating element lies inside the safe area, at least 0 pt from its edges
- AND no floating element lies within 0 pt of the crosshair's box

#### Scenario: The app runs in half the width of an iPad in portrait
@ios
- GIVEN the window is 820 × 1180 pt
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the app's iPad window is about 410 × 1180 pt
- THEN the compact layout is shown
- AND `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND every floating element lies inside the safe area, at least 0 pt from its edges
- AND no floating element lies within 0 pt of the crosshair's box
- WHEN the app's iPad window is about 820 × 1180 pt
- THEN `#map-screen` is 738 pt wide or more
- AND `#coordinates-label` is fully visible
- AND every floating element lies inside the safe area, at least 0 pt from its edges

#### Scenario: The app runs in half the width of an iPad in landscape
@ios
- GIVEN the window is 820 × 1180 pt
- AND the app is launched showing Interlaken at map zoom 12
- AND the device is rotated to landscape
- WHEN the app's iPad window is about 590 × 820 pt
- THEN `#map-screen` is 649 pt wide or less
- AND `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND `#sun-panel` is shown
- AND every floating element lies inside the safe area, at least 0 pt from its edges
- AND no floating element lies within 0 pt of the crosshair's box

### Requirement: APPLE-1 Devices and identity – identity
The app MUST be named `Sunshine`; its bundle identifier is `com.sunshine.app` where that is free, else the one the product owner names. Signing, channel and version 1.0.0 are decided as on Android.

#### Scenario: The installed app has the name and the bundle identifier of the spec
@ios
- GIVEN the app is launched
- THEN the installed app's name is `Sunshine`
- AND the installed app's bundle identifier is `com.sunshine.app`

### Requirement: APPLE-2 Location
The app MUST ask only for access while in use. The purpose text is `Sunshine shows where you are on the map and can move the map there.`

#### Scenario: A tap on the location button asks for access while in use with the purpose text
@ios
- GIVEN the app is launched
- THEN the location permission dialog is not shown
- WHEN the user taps `#location-button`
- THEN the location permission dialog is shown with the text `Sunshine shows where you are on the map and can move the map there.`
- AND the app has not asked for location access in the background
- WHEN the user allows precise access in the location permission dialog
- THEN the location button is waiting
- AND the app has not asked for location access in the background

### Requirement: APPLE-2 Location – approximate access
Access with Precise Location off MUST be approximate access.

#### Scenario: Access allowed with Precise Location off shows the approximate notice
@ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN the location permission dialog offers precise and approximate access
- WHEN the user allows approximate access in the location permission dialog
- THEN `#location-notice` shows `Approximate location only. Allow precise location for your exact position.`
- WHEN the device reports the position 46.6900° N, 7.8700° E with an accuracy of 2 km
- THEN the position dot is fresh at 46.6900° N, 7.8700° E
- AND the accuracy circle has a radius of 2 km

#### Scenario: Precise Location switched off in the Settings app is approximate access
@ios
- GIVEN the app's location access is approximate
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- THEN the location permission dialog is not shown
- AND `#location-notice` shows `Approximate location only. Allow precise location for your exact position.`

### Requirement: APPLE-2 Location – access allowed once
Access allowed once MUST last for the session.

#### Scenario: Access allowed once holds while the session lasts
@ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#location-button`
- AND the user allows access once in the location permission dialog
- THEN the location button is waiting
- AND the app is receiving position updates
- WHEN the device reports the position 46.6900° N, 7.8700° E
- THEN the position dot is fresh at 46.6900° N, 7.8700° E
- AND the location button is ready
- WHEN the app goes to the background
- AND the app returns to the foreground
- AND the device reports the position 46.6900° N, 7.8700° E
- THEN the position dot is fresh at 46.6900° N, 7.8700° E
- AND the location permission dialog is not shown

#### Scenario: After the session a tap asks for access again
@ios
- GIVEN the app's location access is precise for this session only
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the device reports the position 46.6900° N, 7.8700° E
- THEN the position dot is fresh at 46.6900° N, 7.8700° E
- WHEN the app is closed
- AND the app's location access is not decided
- AND the app is launched
- THEN `#position-dot` is not shown
- AND the app is not receiving position updates
- AND the location permission dialog is not shown
- WHEN the user taps `#location-button`
- THEN the location permission dialog is shown with the text `Sunshine shows where you are on the map and can move the map there.`

### Requirement: APPLE-2 Location – Settings action
`Settings` in a location notice MUST open the app's page in the Settings app.

#### Scenario: Settings in the notice of refused access opens the app's page
@ios
- GIVEN the app's location access is refused for good
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN `#location-notice` is shown
- AND `#location-notice-action` shows `Settings`
- WHEN the user taps `#location-notice-action`
- THEN the system settings are opened at the app's page

#### Scenario: Settings in the notice of switched-off location opens the app's page
@ios
- GIVEN location is switched off on the device
- AND the app's location access is precise
- AND the app is launched
- WHEN the user taps `#location-button`
- THEN `#location-notice` is shown
- AND `#location-notice-action` shows `Settings`
- WHEN the user taps `#location-notice-action`
- THEN the system settings are opened at the app's page

### Requirement: APPLE-3 Platform behaviour
Region downloads MUST run while the app is in front and, in the background, for as long as the platform allows, as a continued-processing task whose system progress may show. Where the platform stops them, the region reads `Paused · open Sunshine to continue` (REG-6), and they resume when the app is next opened, without fetching stored tiles again. The app shows no download notification of its own.

#### Scenario: A region download goes on in the background while the platform allows
@ios
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, incomplete at 40 %
- AND the app is launched showing Interlaken at map zoom 17
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- WHEN the app goes to the background
- AND 10 min pass
- AND the app returns to the foreground
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |

#### Scenario: A download that the platform stopped reads Paused and resumes when the app returns
@ios
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, incomplete at 40 %
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the app goes to the background
- AND the platform stops the app's region download in the background
- THEN the offline region 1 has the status `Paused · open Sunshine to continue`
- WHEN 10 min pass
- THEN the offline region 1 has the status `Paused · open Sunshine to continue`
- WHEN the app returns to the foreground
- AND 10 min pass
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |

#### Scenario: A download that the platform stopped resumes at the next launch
@ios
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, incomplete at 40 %
- AND the app is launched showing Interlaken at map zoom 17
- WHEN the app goes to the background
- AND the platform stops the app's region download in the background
- THEN the offline region 1 has the status `Paused · open Sunshine to continue`
- WHEN the app is closed
- AND 10 min pass
- THEN no requests to `tile.opentopomap.org` have been sent between 2 s and 601 s
- AND no requests to `tiles.mapterhorn.com` have been sent between 2 s and 601 s
- WHEN the app is launched
- AND 10 min pass
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |

#### Scenario: A resumed download does not fetch a stored tile again
@ios
- GIVEN the app is launched showing Interlaken at map zoom 17
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- WHEN the app goes to the background
- AND 10 s pass
- AND the platform stops the app's region download in the background
- AND the app returns to the foreground
- AND 10 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |
- AND exactly 1 request for the elevation tile `12/2137/1445` has been sent
- AND exactly 1 request for the map tile `6/33/22` has been sent
- AND exactly 1 request for the elevation tile `10/534/357` has been sent

#### Scenario: A download shows no notification of the app and asks for no permission to notify
@ios
- GIVEN the app is launched showing Interlaken at map zoom 17
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#download-button`
- THEN `#region-1-status` shows `Downloading <p> %` where:
  | placeholder | value            |
  | p           | any whole number |
- AND the notification permission dialog is not shown
- AND no progress notification is shown
- WHEN the app goes to the background
- AND 5 s pass
- THEN no progress notification is shown

### Requirement: APPLE-3 Platform behaviour – low storage
Storage MUST count as low below 500 MiB free, counted with the space the system would purge for important use, and from a failed write for lack of space until 500 MiB are free again.

#### Scenario: Storage is low below 500 MiB free
@ios
- GIVEN the device has 499 MiB of free storage
- AND the device has stored the offline region of Interlaken at map zoom 17, incomplete at 40 %
- AND the app is launched showing Interlaken at map zoom 17
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- WHEN 1 min passes
- THEN `#region-1-status` shows `Incomplete (<p> %) · waiting for storage` where:
  | placeholder | value            |
  | p           | any whole number |
- WHEN the device has 510 MiB of free storage
- AND 10 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |

#### Scenario: A failed write for lack of space makes storage low until 500 MiB are free again
@ios
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, incomplete at 40 %
- AND the app is launched showing Interlaken at map zoom 17
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- WHEN the device's storage is full
- AND 1 min passes
- THEN `#region-1-status` shows `Incomplete (<p> %) · waiting for storage` where:
  | placeholder | value            |
  | p           | any whole number |
- WHEN the device has 510 MiB of free storage
- AND 10 min pass
- THEN `#region-1-status` shows `2025-12-21 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |

### Requirement: APPLE-3 Platform behaviour – the overlay's day
The overlay's day MUST compute while the platform allows, and resume on return without computing finished steps again.

#### Scenario: A finished day is not computed again on return
@ios
- GIVEN the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- WHEN the app goes to the background
- AND 1 min passes
- AND the app returns to the foreground
- AND 5 s pass
- THEN no strip step is not computed
- AND no Sun & shade computation has started between 2 s and 66 s
- AND no Sun & shade step has been computed twice

#### Scenario: A day that could not finish before the app was left is finished on return
@ios
- GIVEN every elevation tile is not answered
- AND the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 12
- AND the user taps `#overlay-option-sun-shade`
- WHEN the app goes to the background
- AND every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- AND the app returns to the foreground
- THEN no strip step is not computed
- AND no Sun & shade step has been computed twice

### Requirement: APPLE-3 Platform behaviour – back
Back MUST be each page's back arrow and the swipe from the left edge.

#### Scenario: Each page's back arrow goes back
@ios
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user taps `#offline-back`
- THEN `#settings-page` is shown
- AND `#offline-page` is not shown
- WHEN the user taps `#setting-custom-resolution`
- AND the user taps `#custom-resolution-back`
- THEN `#settings-page` is shown
- AND `#custom-resolution-page` is not shown
- WHEN the user taps `#settings-back`
- THEN `#map-screen` is shown
- AND `#settings-page` is not shown
- WHEN the user taps `#coordinates-label`
- AND the user taps `#search-back`
- THEN `#map-screen` is shown
- AND `#search-page` is not shown

#### Scenario: The swipe from the left edge goes back on each page
@ios
- GIVEN the stored settings are:
  | setting          | value  |
  | Shade resolution | Custom |
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- AND the user goes back
- THEN `#settings-page` is shown
- AND `#offline-page` is not shown
- WHEN the user taps `#setting-custom-resolution`
- AND the user goes back
- THEN `#settings-page` is shown
- AND `#custom-resolution-page` is not shown
- WHEN the user goes back
- THEN `#map-screen` is shown
- AND `#settings-page` is not shown
- WHEN the user taps `#coordinates-label`
- AND the user goes back
- THEN `#map-screen` is shown
- AND `#search-page` is not shown

### Requirement: APPLE-3 Platform behaviour – launch or return
A relaunch after the system ended the app MUST restore its state through the platform's scene restoration (VIEW-4); a start after the user closed the app is a launch.

#### Scenario: A relaunch after the system ended the app restores its state
@ios
- GIVEN the app is launched showing Interlaken at map zoom 10
- AND the user taps `#overlay-option-sun-shade`
- WHEN the platform ends the app in the background
- AND 5 min pass
- AND the app returns to the foreground
- THEN `#overlay-option-sun-shade` is selected
- AND `#selected-time` shows `12:00`
- AND the map centre is Interlaken
- AND the map zoom is 10

#### Scenario: A start after the user closed the app is a launch
@ios
- GIVEN the app is launched showing Interlaken at map zoom 10
- AND the user taps `#overlay-option-sun-shade`
- WHEN the app is closed
- AND 5 min pass
- AND the app is launched
- THEN `#overlay-option-off` is selected
- AND `#selected-time` shows `12:05`

### Requirement: APPLE-3 Platform behaviour – storage
Data MUST live in storage the system does not purge.

#### Scenario: A purge of the caches removes no tile, saved place, answer or setting
@ios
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

#### Scenario: A purge of the caches keeps an offline region
@ios
- GIVEN the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
- WHEN the app's cache is cleared
- AND the app is launched
- AND the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#region-1-status` shows `2025-12-20 · <size> MiB` where:
  | placeholder | value            |
  | size        | any whole number |
- AND the device has stored the elevation tile `12/2137/1445`

### Requirement: APPLE-3 Platform behaviour – Dynamic Type
Every Dynamic Type size MUST be supported.

#### Scenario: The map screen holds at the largest Dynamic Type size
@ios
- GIVEN the text size is 310 %
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#map-screen` is shown
- AND `#coordinates-text` shows `46.6863° N, 7.8632° E`
- AND `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND `#sun-panel` is shown
- AND every floating element lies inside the safe area, at least 0 pt from its edges
- AND no floating element lies within 0 pt of the crosshair's box

#### Scenario: The Settings page holds at the largest Dynamic Type size
@ios
- GIVEN the text size is 310 %
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-back` is fully visible
- WHEN the user scrolls `#settings-page` until `#about-version` is in view
- THEN `#about-version` is fully visible
- AND `#about-version` shows `Sunshine <version>`

#### Scenario: The map screen holds at the smallest Dynamic Type size
@ios
- GIVEN the text size is 80 %
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#map-screen` is shown
- AND `#coordinates-label` is fully visible
- AND `#overlay-toggle` is fully visible
- AND `#sun-panel` is shown
- AND every floating element lies inside the safe area, at least 0 pt from its edges

#### Scenario: Manual check: every Dynamic Type size shows all text whole
@ios
- GIVEN the app on an iPhone
- WHEN the user sets each Dynamic Type size in turn, from the smallest to the largest accessibility size, and goes through the map screen, every page and every dialog
- THEN at every size the text follows the size, wraps or scrolls, and no text is cut off or truncated

### Requirement: APPLE-3 Platform behaviour – controls and pickers
Controls MUST follow Apple's Human Interface Guidelines; the clock is 24-hour. The date and clock pickers (INFO-4) are sheets with `Cancel` and `OK`.

#### Scenario: The date picker has Cancel and OK
@ios
- GIVEN the app is launched
- WHEN the user taps `#date-button`
- THEN the date dialog is open at 2025-12-21
- AND `#date-dialog-cancel` shows `Cancel`
- AND `#date-dialog-ok` shows `OK`
- WHEN the user picks 2025-12-24 in the date dialog
- AND the user taps `#date-dialog-cancel`
- THEN no dialog is shown
- AND `#date-button` shows `Sunday 21 Dec`
- WHEN the user taps `#date-button`
- AND the user picks 2025-12-24 in the date dialog
- AND the user taps `#date-dialog-ok`
- THEN `#date-button` shows `Wednesday 24 Dec`

#### Scenario: The clock picker has Cancel and OK and is 24-hour on a device set to the 12-hour clock
@ios
- GIVEN the device's 12-hour clock is on
- AND the current time is 2025-12-21 15:30
- AND the app is launched
- WHEN the user taps `#selected-time`
- THEN the clock dialog is open at 15:30
- AND `#time-dialog-cancel` shows `Cancel`
- AND `#time-dialog-ok` shows `OK`
- WHEN the user picks 21:45 in the clock dialog
- AND the user taps `#time-dialog-cancel`
- THEN no dialog is shown
- AND `#selected-time` shows `15:30`
- WHEN the user taps `#selected-time`
- AND the user picks 21:45 in the clock dialog
- AND the user taps `#time-dialog-ok`
- THEN `#selected-time` shows `21:45`

#### Scenario: Manual check: the controls follow Apple's Human Interface Guidelines
@ios
- GIVEN the app on an iPhone and on an iPad
- WHEN the user goes through the map screen, every page, every dialog, the date and clock pickers and a location notice
- THEN every button, switch, slider, toggle, list entry, dialog, sheet and notice looks and behaves as Apple's Human Interface Guidelines describe the matching control

### Requirement: APPLE-3 Platform behaviour – VoiceOver on the time tape
With VoiceOver, swiping up on the time tape MUST act as `Later` and swiping down as `Earlier`; both are also named actions.

#### Scenario: The time tape is adjustable with VoiceOver and names its actions
@ios
- GIVEN the device's screen reader is on
- AND the app is launched
- THEN `#time-tape` is announced as an adjustable control
- AND `#time-tape` offers the accessibility actions `Earlier` and `Later`
- WHEN the user performs the accessibility action `Later` on `#time-tape`
- THEN `#selected-time` shows `12:05`
- AND the accessible value of `#time-tape` is `12:05`
- WHEN the user performs the accessibility action `Earlier` on `#time-tape`
- AND the user performs the accessibility action `Earlier` on `#time-tape`
- THEN `#selected-time` shows `11:55`
- AND the accessible value of `#time-tape` is `11:55`
