# The self-test of the steps of STEPS 6.4, 6.5 and 6.14 (design D6.7): 25 to 43, 177 to 183, 203 to 206,
# 248, 256 to 260 and 263. The stub's `question` asks for access, `positions` asks for positions and
# writes each to `#stub-log`; `read`, `free`, `clear` and `use` are the commands of
# `SunshineAgent/Handlers/LocationStorageStub.swift`.
Feature: location-storage

@ios
Scenario: Step 25 stops the positions
Given the app's location access is precise
And location is switched off on the device
And the app is launched
When the stub does `positions`
And the device reports the position Interlaken
Then `#stub-log` is not shown
When location is switched on on the device
And the device reports the position Interlaken
Then `#stub-log` shows `at 46.6863° N, 7.8632° E`

@ios
@expect-fail: #stub-log is not on the screen
Scenario: Step 25 is seen when a position must come
Given the app's location access is precise
And the app is launched
When location is switched off on the device
And the stub does `positions`
And the device reports the position Interlaken
Then `#stub-log` shows `at 46.6863° N, 7.8632° E`

# The isolation pair of a granted permission (design D6.5 point 3): these two run in this order.
@ios
Scenario: Step 26 grants access, and leaves it granted
Given the app's location access is precise
And the app is launched
When the stub does `positions`
And the device reports the position Interlaken
Then `#stub-log` shows `at 46.6863° N, 7.8632° E`

@ios
Scenario: The next scenario has no access, no position and no request
Given the app is launched
Then the app is not receiving position updates
When the stub does `positions`
Then `#stub-log` is not shown
When the device reports the position Interlaken
Then `#stub-log` is not shown
When the stub does `question`
Then the location permission dialog is shown

@ios
@expect-fail: #stub-log is not on the screen
Scenario: Step 26 is seen when refused access gives no position
Given the app's location access is refused for good
And the app is launched
When the stub does `positions`
And the device reports the position Interlaken
Then `#stub-log` shows `at 46.6863° N, 7.8632° E`

@ios
@expect-fail: no access of iOS: refused
Scenario: Step 26 knows only the accesses of iOS
Given the app's location access is refused
And the app is launched
Then `#now-button` is shown

@ios
Scenario: Step 27 reports positions only while the app asks for them
Given the app's location access is approximate
And the app is launched
When the device reports the position Grindelwald
Then `#stub-log` is not shown
When the stub does `positions`
Then `#stub-log` shows `at 46.6242° N, 8.0414° E`
When the device reports the position 46.5000° S, 7.8700° W with an accuracy of 2 km
Then `#stub-log` shows `at 46.5000° S, 7.8700° W`

@ios
@expect-fail: found `at 46.6242° N, 8.0414° E`
Scenario: Step 27 is seen when the position is another
Given the app's location access is precise
And the app is launched
When the stub does `positions`
And the device reports the position Grindelwald
Then `#stub-log` shows `at 46.6863° N, 7.8632° E`

@ios
Scenario: Step 28 gives the last known position to the first request
Given the app's location access is precise
And the device's last known position is Interlaken, received 1 h ago
And the app is launched
When the stub does `positions`
Then `#stub-log` shows `at 46.6863° N, 7.8632° E`

@ios
@expect-fail: before the launch
Scenario: Step 28 is refused once the app runs
Given the app is launched
And the device's last known position is Interlaken, received 1 h ago
Then `#now-button` is shown

@ios
Scenario: Step 29 allows access once, until the app asks no more
Given the app is launched
When the stub does `question`
Then the location permission dialog is shown
When the user allows access once in the location permission dialog
Then the location permission dialog is not shown
When the stub does `positions`
And the device reports the position Interlaken
Then `#stub-log` shows `at 46.6863° N, 7.8632° E`

@ios
@expect-fail: #stub-log is not on the screen
Scenario: Step 29 refuses for good
Given the app is launched
When the stub does `question`
And the user refuses for good in the location permission dialog
And the stub does `positions`
And the device reports the position Interlaken
Then `#stub-log` shows `at 46.6863° N, 7.8632° E`

@ios
@expect-fail: the location permission dialog is not open
Scenario: Step 29 needs an open dialog
Given the app is launched
When the user allows precise access in the location permission dialog
Then `#now-button` is shown

@ios
Scenario: Step 31 finds no dialog before the question
Given the app is launched
Then the location permission dialog is not shown
And the notification permission dialog is not shown
When the stub does `question`
Then the location permission dialog is shown
And the notification permission dialog is not shown

@ios
@expect-fail: the location permission dialog is not shown
Scenario: Step 31 is seen when no question is open
Given the app is launched
Then the location permission dialog is shown

@ios
@expect-fail: the location permission dialog is shown
Scenario: Step 31 is seen when a question is open
Given the app is launched
When the stub does `question`
Then the location permission dialog is not shown

# On the simulator only: the model has no system dialog.
@ios
Scenario: Step 31 reads the purpose text of the system's dialog
Given the app is launched
When the stub does `question`
Then the location permission dialog is shown with the text `Sunshine shows where you are on the map and can move the map there.`

@ios
@expect-fail: the location permission dialog has the text
Scenario: Step 31 is seen when the purpose text is another
Given the app is launched
When the stub does `question`
Then the location permission dialog is shown with the text `Sunshine sells your position.`

@ios
Scenario: Step 32 sees a request for positions
Given the app is launched
Then the app is not receiving position updates
When the stub does `positions`
Then the app is receiving position updates

@ios
@expect-fail: the app is not receiving positions
Scenario: Step 32 is seen when nothing asks
Given the app is launched
Then the app is receiving position updates

@ios
Scenario: Step 203 gives no heading to the app
Given the app's location access is precise
And the app is launched
When the stub does `positions`
And the device reports the heading 90°
Then `#stub-log` is not shown

@ios
@expect-fail: #stub-log is not on the screen
Scenario: Step 203 is seen when a heading must come
Given the app's location access is precise
And the app is launched
When the stub does `positions`
And the device reports the heading 90°
Then `#stub-log` shows `heading 90°`

# On the simulator only: the installed bundle.
@ios
Scenario: Step 204 finds no key for the background
Given the app is launched
Then the app has not asked for location access in the background

@ios
@expect-fail: the app declares no use of the location in the background
Scenario: Step 204 is seen when the background must be asked for
Given the app is launched
Then the app has asked for location access in the background

@ios
Scenario: Step 205 sees the highest accuracy
Given the app is launched
When the stub does `positions`
Then the app's request for positions asks for the platform's highest accuracy

@ios
@expect-fail: the app has no running request for positions
Scenario: Step 205 needs a request
Given the app is launched
Then the app's request for positions asks for the platform's highest accuracy

@ios
Scenario: Step 206 counts positions in a range with both its ends
Given the app's location access is precise
And the app is launched
Then the app has taken no positions
When the stub does `positions`
And the device reports the position Interlaken
And 1 s passes
And the device reports the position Grindelwald
Then the app has taken exactly 2 positions
And the app has taken exactly 2 positions between 1 s and 2 s
And the app has taken exactly 1 position between 1.001 s and 60 s

@ios
@expect-fail: found 1, not exactly 2
Scenario: Step 206 is seen when a position is missing
Given the app's location access is precise
And the app is launched
When the stub does `positions`
And the device reports the position Interlaken
Then the app has taken exactly 2 positions

# On the simulator only: the system's dialog and the installed bundle.
@ios
Scenario: Step 256 finds the choice of the accuracy
Given the app is launched
When the stub does `question`
Then the location permission dialog offers precise and approximate access

@ios
@expect-fail: the location permission dialog is not shown
Scenario: Step 256 needs an open dialog
Given the app is launched
Then the location permission dialog offers precise and approximate access

@ios
Scenario: Step 33 stores what the stub calls a setting
Given the stored settings are:
| setting | value       |
| shown   | from before |
And the app is launched
Then `#stub-setting` shows `from before`

@ios
Scenario: Step 33 stores a setting of the app in the app's own format
Given the stored settings are:
| setting        | value     |
| Keep screen on | on        |
| Details        | expanded  |
And the app is launched
When the stub does `read settings keep-screen-on`
Then `#stub-log` shows `true`
When the stub does `read local details-expanded`
Then `#stub-log` shows `true`

@ios
@expect-fail: found `no setting`
Scenario: Step 33 is seen when another setting is stored
Given the stored settings are:
| setting | value       |
| hidden  | from before |
And the app is launched
Then `#stub-setting` shows `from before`

@ios
Scenario: Step 34 makes every stored value unreadable
Given the stored settings cannot be read as a whole
And the app is launched
When the stub does `read settings coordinates`
Then `#stub-log` shows `unreadable`
When the stub does `read local last-view`
Then `#stub-log` shows `unreadable`

@ios
@expect-fail: found `unreadable`
Scenario: Step 34 is seen when nothing may be stored
Given the stored settings cannot be read as a whole
And the app is launched
When the stub does `read settings start-at`
Then `#stub-log` shows `nothing`

@ios
Scenario: Step 35 dismisses the hint
Given the first-run hint has been dismissed
And the app is launched
When the stub does `read local hint-dismissed`
Then `#stub-log` shows `true`

@ios
@expect-fail: found `nothing`
Scenario: Step 35 is seen when the hint has not been dismissed
Given the app is launched
When the stub does `read local hint-dismissed`
Then `#stub-log` shows `true`

@ios
@expect-fail: before a launch
Scenario: Step 35 is refused once the app runs
Given the app is launched
And the first-run hint has been dismissed
Then `#now-button` is shown

@ios
Scenario: Steps 36, 179 and 180 find a saved answer with its places
Given the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
| osm       | lat      | lon     | name         |
| N31664302 | 46.57763 | 8.00547 | Eiger        |
| N1        | 46.7     | 7.9     | Eigerstrasse |
And the app is launched
Then the app has saved exactly 2 places
And the app has saved exactly 1 place titled `Eiger`
And the app has saved an answer to `eiger`
And the app has not saved an answer to `eigers`

@ios
@expect-fail: found 1, not exactly 0
Scenario: Steps 36 and 179 are seen when no place may be saved
Given the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
| osm       | lat      | lon     | name  |
| N31664302 | 46.57763 | 8.00547 | Eiger |
And the app is launched
Then the app has saved no places

@ios
@expect-fail: an answer is not saved
Scenario: Step 180 is seen when no answer is saved
Given the app is launched
Then the app has saved an answer to `eiger`

@ios
Scenario: Steps 37 and 177 store a tile and a 404
Given the device has stored the map tile `12/2137/1445`, received 1 h ago
And the device has stored the elevation tile `12/2137/1445` as not published, received 6 days ago
And the app is launched
Then the device has stored the map tile `12/2137/1445`
And the device has not stored the map tile `12/2137/1445` as not published
And the device has not stored the map tile `12/2137/1446`
And the device has stored the elevation tile `12/2137/1445` as not published
And the device has not stored the elevation tile `12/2137/1445`

@ios
Scenario: Step 37 stores what the server would answer at the launch
Given the device has stored the map tile `13/4274/2891`, received 1 h ago with the header `ETag: "v1"`
And every map tile is answered with files of 64 KiB
And the app is launched
When the stub does `use map 13/4274/2891`
Then `#stub-log` shows `65536 bytes`

@ios
Scenario: Step 37 stores the plain tile of a server that fails now
Given the device has stored the map tile `13/4274/2891`, received 30 days ago
And every map tile is answered with HTTP 500
And the app is launched
When the stub does `use map 13/4274/2891`
Then `#stub-log` shows `2955 bytes`

@ios
@expect-fail: it is not stored
Scenario: Step 177 is seen when another tile is stored
Given the device has stored the map tile `12/2137/1445`, received 1 h ago
And the app is launched
Then the device has stored the map tile `12/2137/1446`

@ios
@expect-fail: it is stored as not published
Scenario: Step 37 is seen when a tile must have a file
Given the device has stored the map tile `12/2137/1445` as not published, received 1 h ago
And the app is launched
Then the device has stored the map tile `12/2137/1445`

@ios
Scenario: Step 38 fills the storage and empties it
Given the device's storage is full
And the device has stored the map tile `12/2137/1445`, received 1 h ago
And the app is launched
When the stub does `tile map 12/2137/1445`
Then `#stub-log` shows `not stored: full`
And the device has stored the map tile `12/2137/1445`
When the device's storage is low
And the stub does `free`
Then `#stub-log` shows `499 MiB free`
When the stub does `tile map 12/2137/1445`
Then `#stub-log` shows `stored 1`
When the device's storage is sufficient
And the stub does `free`
Then `#stub-log` shows `65536 MiB free`

@ios
@expect-fail: found `not stored: full`
Scenario: Step 38 is seen when a tile must be stored
Given the app is launched
When the device's storage is full
And the stub does `tile map 12/2137/1445`
Then `#stub-log` shows `stored 1`

@ios
Scenario: Step 39 states the free storage
Given the device has 510 MiB of free storage
And the app is launched
When the stub does `free`
Then `#stub-log` shows `510 MiB free`

@ios
@expect-fail: found `499 MiB free`
Scenario: Step 39 is seen when the free storage is another
Given the app is launched
When the device has 499 MiB of free storage
And the stub does `free`
Then `#stub-log` shows `500 MiB free`

@ios
Scenario: Step 41 fails one removal of what it names
Given removing the saved places fails
And removing some browsed tiles fails
And the app is launched
When the stub does `clear places`
Then `#stub-log` shows `not cleared`
When the stub does `clear places`
Then `#stub-log` shows `cleared`
When the stub does `clear tiles`
Then `#stub-log` shows `not cleared`

@ios
@expect-fail: found `not cleared`
Scenario: Step 41 is seen when the removal must work
Given the app is launched
When removing some browsed tiles fails
And the stub does `clear tiles`
Then `#stub-log` shows `cleared`

# On the simulator only: the app is removed and installed again.
@ios
Scenario: Step 42 is a fresh install
Given the app's location access is precise
And the app is launched
When the stub does `setting shown left behind`
And the app is closed
And the user clears the app's data
And the app is launched
Then `#stub-setting` shows `no setting`
When the stub does `question`
Then the location permission dialog is shown

@ios
@expect-fail: found `no setting`
Scenario: Step 42 is seen when a setting must stay
Given the app is launched
When the stub does `setting shown left behind`
And the app is closed
And the user clears the app's data
And the app is launched
Then `#stub-setting` shows `left behind`

@ios
Scenario: Step 43 leaves the settings and the tiles
Given the stored settings are:
| setting | value       |
| shown   | from before |
And the device has stored the map tile `12/2137/1445`, received 1 h ago
When the app's cache is cleared
And the app is launched
Then `#stub-setting` shows `from before`
And the device has stored the map tile `12/2137/1445`

@ios
@expect-fail: found `from before`
Scenario: Step 43 is seen when it must clear a setting
Given the stored settings are:
| setting | value       |
| shown   | from before |
When the app's cache is cleared
And the app is launched
Then `#stub-setting` shows `no setting`

@ios
Scenario: Step 178 adds up the files of a kind
Given the map tile `13/4274/2891` is answered with files of 1024 KiB
And the map tile `13/4275/2891` is answered with files of 512 KiB
And the device has stored the map tile `13/4274/2891`, received 1 h ago
And the device has stored the map tile `13/4275/2891`, received 1 h ago
And the app is launched
Then the stored map tiles take 1.5 MiB
And the stored map tiles take 1.6 MiB (±10 %)
And the stored elevation tiles take 0 MiB

@ios
@expect-fail: they take 1.0 MiB
Scenario: Step 178 is seen when the size is another
Given the map tile `13/4274/2891` is answered with files of 1024 KiB
And the device has stored the map tile `13/4274/2891`, received 1 h ago
And the app is launched
Then the stored map tiles take 2 MiB (±10 %)

@ios
Scenario: Step 182 finds no notification
Given the app is launched
Then no progress notification is shown

# Nothing in the stub can show a notification: that step 182 can fail is in the unit tests.
@ios
@expect-fail: #stub-log is not on the screen
Scenario: Step 182 leaves a failure to the steps after it
Given the app is launched
Then no progress notification is shown
And `#stub-log` shows `a notification`

# On the simulator only: the installed bundle (183, 263) and its container (259).
@ios
Scenario: Steps 183 and 263 read the installed app
Given the app is launched
Then the installed app's bundle identifier is `com.sunshine.app`
And the installed app's name is `Sunshine`
And the installed app runs on `iOS 26` and newer

@ios
@expect-fail: it is `Sunshine`
Scenario: Step 183 is seen when the name is another
Given the app is launched
Then the installed app's name is `Moonshine`

@ios
@expect-fail: it runs on iOS 26 and newer
Scenario: Step 263 is seen when the lowest version is another
Given the app is launched
Then the installed app runs on `iOS 27` and newer

@ios
Scenario: Step 248 counts the reads of kept tiles
Given the device has stored the map tile `12/2137/1445`, received 1 h ago
And the app is launched
Then no stored map tiles have been read
When the stub does `use map 12/2137/1445`
And the stub does `use map 12/2137/1446`
Then exactly 1 stored map tile has been read
And exactly 1 stored map tile has been read between 1 s and 1 s
And no stored map tiles have been read between 0 s and 0.999 s
And no stored elevation tiles have been read

@ios
@expect-fail: found 1, not exactly 0
Scenario: Step 248 is seen when no tile may be read
Given the device has stored the map tile `12/2137/1445`, received 1 h ago
And the app is launched
When the stub does `use map 12/2137/1445`
Then no stored map tiles have been read

@ios
Scenario: Step 257 stores a complete region with its tiles
Given the device has stored the offline region of Interlaken at map zoom 17, complete, downloaded 1 day ago
And the app is launched
Then the device has stored the elevation tile `12/2137/1445`
And the device has stored the map tile `17/68398/46268`

@ios
@expect-fail: it is not stored
Scenario: Step 257 stores nothing of a region at 0 %
Given the device has stored the offline region of Interlaken at map zoom 17, incomplete at 0 %
And the app is launched
Then the device has stored the elevation tile `12/2137/1445`

@ios
Scenario: Step 258 stores generated places and answers
Given the app has saved 3 generated places and 2 generated answers, the newest received 1 h ago
And the app is launched
Then the app has saved exactly 3 places
And the app has saved exactly 1 place titled `Generated place 3`
And the app has saved an answer to `generated 2`
And the app has not saved an answer to `generated 3`

@ios
@expect-fail: found 3, not exactly 4
Scenario: Step 258 is seen when the number is another
Given the app has saved 3 generated places and 3 generated answers, the newest received 1 h ago
And the app is launched
Then the app has saved exactly 4 places

# `places.sqlite` and `tiles.sqlite` are written by the agent; the settings by the stub.
@ios
Scenario: Step 259 finds the settings alone in the backup
Given the device has stored the map tile `12/2137/1445`, received 1 h ago
And the app is launched
When the stub does `setting shown kept`
Then the stored tiles are not part of the device's backup
And the offline regions are not part of the device's backup
And the saved places are not part of the device's backup
And the settings are part of the device's backup

@ios
@expect-fail: the backup holds no file with them
Scenario: Step 259 is seen when the tiles must be in the backup
Given the device has stored the map tile `12/2137/1445`, received 1 h ago
And the app is launched
Then the stored tiles are part of the device's backup

@ios
Scenario: Step 260 reads the list on the screen
Given the app is launched
When the stub does `text region-2-status Paused · open Sunshine to continue`
Then the offline region 2 has the status `Paused · open Sunshine to continue`

@ios
@expect-fail: found `Waiting`
Scenario: Step 260 is seen when the status is another
Given the app is launched
When the stub does `text region-1-status Waiting`
Then the offline region 1 has the status `Paused · open Sunshine to continue`
