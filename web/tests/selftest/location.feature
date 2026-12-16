# The self-test of the location steps (25 to 29, 31, 32, 203, 205, 206) and of the stand-ins for
# `navigator.geolocation` and `navigator.permissions` (openspec/STEPS.md 4.4, D5.5). Written by
# hand, in the generator's format; it runs against the stub page, staged by
# stage/location-app.js, which uses location through the real platform as an app would.
Feature: location

@web @stage-location-app
Scenario: A request while access is not decided opens the prompt, and allowing it starts the positions
Given the app is launched
Then the location permission dialog is not shown
And the notification permission dialog is not shown
And `#sun-state` shows `permission prompt`
And the app is not receiving position updates
When the user taps `#location-button`
Then the location permission dialog is shown
And the app is receiving position updates
When the user allows precise access in the location permission dialog
Then the location permission dialog is not shown
And `#sun-state` shows `permission granted`
And the app is receiving position updates
And the app's request for positions asks for the platform's highest accuracy
When the device reports the position Interlaken
Then `#location-notice` shows `fix 46.6863 7.8632 ±10 m heading null at 2025-12-21T11:00:02.000Z`
And the app has taken exactly 1 position

@web @stage-location-app
Scenario: Positions reach a running watch with their accuracy, and the app's taken positions are counted by time
Given the app's location access is precise
And the app is launched
When the user taps `#location-button`
Then the location permission dialog is not shown
And the app is receiving position updates
When the device reports the position 46.5000° N, 7.5000° E with an accuracy of 300 m
Then `#location-notice` shows `fix 46.5 7.5 ±300 m heading null at 2025-12-21T11:00:02.000Z`
When 3 s pass
And the device reports the position Grindelwald with an accuracy of 3 km
Then `#location-notice` shows `fix 46.6242 8.0414 ±3000 m heading null at 2025-12-21T11:00:05.000Z`
And the app has taken exactly 2 positions
And the app has taken exactly 1 position between 2 s and 4 s
And the app has taken exactly 1 position between 5 s and 5 s
And the app has taken no positions between 2025-12-21 12:00:06 and 2025-12-21 12:00:10
And the app has taken at least 2 positions between 2025-12-21 12:00:00 and 2025-12-21 12:00:05

@web @stage-location-app @fails-at-5
Scenario: A wrong count of taken positions fails
Given the app's location access is precise
And the app is launched
When the user taps `#location-button`
And the device reports the position Interlaken
Then the app has taken no positions

@web @stage-location-app @fails-at-5
Scenario: A taken position outside the range is not counted
Given the app's location access is precise
And the app is launched
When the user taps `#location-button`
And the device reports the position Interlaken
Then the app has taken exactly 1 position between 3 s and 4 s

@web @stage-location-app @fails-at-4
Scenario: A position without an accuracy exists for the apps only
Given the app's location access is precise
And the app is launched
When the user taps `#location-button`
And the device reports the position Interlaken without an accuracy

@web @stage-location-app
Scenario: A second tap stops the watch
Given the app's location access is approximate
And the app is launched
When the user taps `#location-button`
Then the app is receiving position updates
When the user taps `#location-button`
Then the app is not receiving position updates
When the device reports the position Interlaken
Then `#location-notice` shows `stopped`
And the app has taken no positions

@web @stage-location-app @fails-at-4
Scenario: A receiving app is not taken for one that is not
Given the app's location access is precise
And the app is launched showing Interlaken at map zoom 12
And the user taps `#location-button`
Then the app is not receiving position updates

@web @stage-location-app @fails-at-2
Scenario: An app without a request is not taken for a receiving one
Given the app is launched
Then the app is receiving position updates

@web @stage-location-app @fails-at-4
Scenario: A request without high accuracy does not ask for the highest accuracy
Given the app's location access is precise
And the app is launched
When the user taps `#now-button`
Then the app's request for positions asks for the platform's highest accuracy

@web @stage-location-app @fails-at-2
Scenario: Without a request the app asks for no accuracy
Given the app is launched
Then the app's request for positions asks for the platform's highest accuracy

@web @stage-location-app @fails-at-2
Scenario: The prompt is not taken for shown before the app asks
Given the app is launched
Then the location permission dialog is shown

@web @stage-location-app @fails-at-3
Scenario: An open prompt is not taken for closed
Given the app is launched
When the user taps `#location-button`
Then the location permission dialog is not shown

@web @stage-location-app @fails-at-3
Scenario: The website never shows a notification dialog
Given the app is launched
When the user taps `#location-button`
Then the notification permission dialog is shown

@web @stage-location-app @fails-at-3
Scenario: The browser's prompt has no text of the website
Given the app is launched
When the user taps `#location-button`
Then the location permission dialog is shown with the text `Sunshine shows your position on the map.`

@web @stage-location-app @fails-at-2
Scenario: An answer needs an open prompt
Given the app is launched
When the user allows precise access in the location permission dialog

@web @stage-location-app @fails-at-3
Scenario: Allowing access once exists on iOS only
Given the app is launched
When the user taps `#location-button`
And the user allows access once in the location permission dialog

@web @fails-at-1
Scenario: Precise access for this session only exists on iOS only
Given the app's location access is precise for this session only

@web @stage-location-app
Scenario: A refusal for good answers with PERMISSION_DENIED and is remembered over a reload
Given the app is launched
When the user taps `#location-button`
And the user refuses for good in the location permission dialog
Then `#location-notice` shows `error 1`
And `#sun-state` shows `permission denied`
And the location permission dialog is not shown
And the app is not receiving position updates
When the user reloads the page
Then `#sun-state` shows `permission denied`
When the user taps `#location-button`
Then the location permission dialog is not shown
And `#location-notice` shows `error 1`
And the app is not receiving position updates

@web @stage-location-app
Scenario: A refusal that is not for good is asked again
Given the app is launched
When the user taps `#location-button`
And the user refuses in the location permission dialog
Then `#location-notice` shows `error 1`
And `#sun-state` shows `permission prompt`
And the location permission dialog is not shown
When the user taps `#location-button`
And the user taps `#location-button`
Then the location permission dialog is shown

@web @stage-location-app
Scenario: A prompt closed without deciding answers with PERMISSION_DENIED and asks again
Given the app is launched
When the user taps `#location-button`
And the user closes the prompt without deciding in the location permission dialog
Then `#location-notice` shows `error 1`
And `#sun-state` shows `permission prompt`
And the app is not receiving position updates
When the user taps `#now-button`
And the user taps `#now-button`
Then the location permission dialog is shown

@web @stage-location-app
Scenario: Access allowed in a dialog is remembered over a reload, and approximate access is access
Given the app is launched
When the user taps `#date-button`
And the user allows approximate access in the location permission dialog
Then `#sun-state` shows `permission granted`
When the user reloads the page
Then `#sun-state` shows `permission granted`
When the user taps `#location-button`
Then the location permission dialog is not shown
And the app is receiving position updates

@web @stage-location-app
Scenario: A refused access before the launch is asked again
Given the app's location access is refused
And the app is launched
Then `#sun-state` shows `permission prompt`
When the user taps `#location-button`
Then the location permission dialog is shown

@web @stage-location-app
Scenario: An access refused for good before the launch asks nothing
Given the app's location access is refused for good
And the app is launched
Then `#sun-state` shows `permission denied`
When the user taps `#location-button`
Then the location permission dialog is not shown
And `#location-notice` shows `error 1`

@web @stage-location-app
Scenario: An access withdrawn while the app runs ends the watch, and one granted starts the waiting request
Given the app's location access is precise
And the app is launched
When the user taps `#location-button`
And the app's location access is not decided
Then `#sun-state` shows `permission prompt`
And `#location-notice` shows `error 1`
And the app is not receiving position updates
When the user taps `#location-button`
And the user taps `#location-button`
Then the location permission dialog is shown
When the app's location access is precise
Then the location permission dialog is not shown
And `#sun-state` shows `permission granted`
When the device reports the position Mürren
Then `#location-notice` shows `fix 46.559 7.892 ±10 m heading null at 2025-12-21T11:00:04.000Z`

@web @stage-location-app
Scenario: Location switched off gives POSITION_UNAVAILABLE, and the watch gets positions once it is on
Given the app's location access is precise
And location is switched off on the device
And the app is launched
When the user taps `#location-button`
Then `#location-notice` shows `error 2`
And the app is receiving position updates
When the device reports the position Interlaken
Then `#location-notice` shows `error 2`
When location is switched on on the device
And the device reports the position Grindelwald
Then `#location-notice` shows `fix 46.6242 8.0414 ±10 m heading null at 2025-12-21T11:00:02.000Z`
When location is switched off on the device
Then `#location-notice` shows `error 2`
And the app is receiving position updates

@web @stage-location-app
Scenario: A position without a watch becomes the last known one, which a request with a maximum age gets
Given the app's location access is precise
And the app is launched
When the device reports the position Interlaken
Then `#location-notice` shows `nothing yet`
When 10 s pass
And the user taps `#date-button`
Then `#location-notice` shows `once fix 46.6863 7.8632 ±10 m heading null at 2025-12-21T11:00:01.000Z`
When the user taps `#location-button`
Then `#location-notice` shows `once fix 46.6863 7.8632 ±10 m heading null at 2025-12-21T11:00:01.000Z`
And the app has taken no positions

@web @stage-location-app
Scenario: The last known position from before the launch reaches only a request whose maximum age allows it
Given the app's location access is precise
And the device's last known position is Lauterbrunnen, received 5 s ago
And the app is launched
When the user taps `#location-button`
Then `#location-notice` shows `nothing yet`
When the user taps `#date-button`
Then `#location-notice` shows `once fix 46.5935 7.9091 ±10 m heading null at 2025-12-21T10:59:55.000Z`

@web @stage-location-app
Scenario: A last known position older than the maximum age is not given
Given the app's location access is precise
And the device's last known position is Lauterbrunnen, received 2 h ago
And the app is launched
When the user taps `#date-button`
Then `#location-notice` shows `nothing yet`
When the device reports the position Interlaken
Then `#location-notice` shows `once fix 46.6863 7.8632 ±10 m heading null at 2025-12-21T11:00:01.000Z`

@web @stage-location-app
Scenario: The heading reaches the compass events and the positions
Given the app's location access is precise
And the app is launched
Then `#details-altitude` shows `no heading`
When the device reports the heading 90°
Then `#details-altitude` shows `deviceorientationabsolute alpha 270 absolute true`
And `#details-azimuth` shows `deviceorientation alpha 270 absolute true`
When the user taps `#location-button`
And the device reports the position Interlaken
Then `#location-notice` shows `fix 46.6863 7.8632 ±10 m heading 90 at 2025-12-21T11:00:02.000Z`

@web @stage-location-app
Scenario: A heading reported before the launch reaches the listeners that the page adds
Given the device reports the heading 0°
And the app is launched
Then `#details-altitude` shows `deviceorientationabsolute alpha 0 absolute true`
And `#details-azimuth` shows `deviceorientation alpha 0 absolute true`
