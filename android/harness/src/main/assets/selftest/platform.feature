Feature: selftest-platform

  # The steps that need the emulator (STEPS.md 4.8, package 32, harness/steps/Platform.kt) against
  # the stub (design D6.2, GEN-13), each passing and failing. Every scenario is @emulator: the JVM
  # run has none of these steps and leaves them out; the emulator's self-test runs them on the
  # default profile (Android 17 with Google Play services, 400 × 850 pt). The stub
  # (stages/platform.json, harness/stub/StubPlatform.kt) asks for the notification permission,
  # shows notifications with a progress bar, runs a foreground job of the data-sync kind, stores a
  # setting and a tile; stages/device.json records the activity's lifecycle callbacks in
  # `#details-altitude` (package 08).

  # --- 30: the notification dialog ---

  @android @emulator @stage-platform
  Scenario: Step 30 allows notifications in the platform's dialog
    Given the app is launched
    When the user taps `#date-button`
    And the user allows notifications in the permission dialog
    Then `#sunshine-headline` shows `log granted:notifications`
    And the notification permission dialog is not shown

  @android @emulator @stage-platform
  Scenario: Step 30 refuses notifications in the platform's dialog
    Given the app is launched
    When the user taps `#date-button`
    And the user refuses notifications in the permission dialog
    Then `#sunshine-headline` shows `log denied`

  # fails with: the notification permission dialog is not shown, so the user cannot answer it
  @android @emulator @stage-platform @fails-at-2
  Scenario: Step 30 fails when the platform shows no dialog
    Given the app is launched
    When the user allows notifications in the permission dialog

  # --- 181, 182, 244: the progress notification ---

  @android @emulator @stage-platform
  Scenario: Steps 181, 244 and 182 read the notification that the platform shows, then none
    Given the app is launched
    When the user taps `#date-button`
    And the user allows notifications in the permission dialog
    And the user taps `#settings-button`
    Then a progress notification shows the title `Downloading offline map` and the progress `40 %` in the channel `Offline downloads`
    And a progress notification shows the title `Downloading offline map` and the progress `40 %`
    And the progress notification is ongoing and silent
    When the user taps `#location-button`
    Then no progress notification is shown

  @android @emulator @stage-platform
  Scenario: Step 182 holds when the user refused notifications: the platform shows none
    Given the app is launched
    When the user taps `#date-button`
    And the user refuses notifications in the permission dialog
    And the user taps `#settings-button`
    Then no progress notification is shown

  # fails with: no progress notification is shown, expected one with the title `Downloading offline map`
  @android @emulator @stage-platform @fails-at-2
  Scenario: Step 181 fails when no notification is shown
    Given the app is launched
    Then a progress notification shows the title `Downloading offline map` and the progress `0 %`

  # fails with: the progress notification shows the title `Downloading offline map`, expected `Downloading offline maps`
  @android @emulator @stage-platform @fails-at-5
  Scenario: Step 181 fails for another title
    Given the app is launched
    When the user taps `#date-button`
    And the user allows notifications in the permission dialog
    And the user taps `#settings-button`
    Then a progress notification shows the title `Downloading offline maps` and the progress `40 %`

  # fails with: the progress notification shows the progress `40 %`, expected `41 %`
  @android @emulator @stage-platform @fails-at-5
  Scenario: Step 181 fails for another progress text
    Given the app is launched
    When the user taps `#date-button`
    And the user allows notifications in the permission dialog
    And the user taps `#settings-button`
    Then a progress notification shows the title `Downloading offline map` and the progress `41 %`

  # fails with: the progress notification's bar stands at 30.0 %, expected the share of `40 %`
  @android @emulator @stage-platform @fails-at-5
  Scenario: Step 181 fails when the bar is not at the text's share
    Given the app is launched
    When the user taps `#date-button`
    And the user allows notifications in the permission dialog
    And the user taps `#sun-line`
    Then a progress notification shows the title `Downloading offline map` and the progress `40 %`

  # fails with: the progress notification is in the channel `Offline downloads`, expected `Downloads`
  @android @emulator @stage-platform @fails-at-5
  Scenario: Step 181 fails for another channel
    Given the app is launched
    When the user taps `#date-button`
    And the user allows notifications in the permission dialog
    And the user taps `#settings-button`
    Then a progress notification shows the title `Downloading offline map` and the progress `40 %` in the channel `Downloads`

  # fails with: a progress notification is shown (title `Downloading offline map`, text `40 %`
  @android @emulator @stage-platform @fails-at-5
  Scenario: Step 182 fails while a progress notification is shown
    Given the app is launched
    When the user taps `#date-button`
    And the user allows notifications in the permission dialog
    And the user taps `#settings-button`
    Then no progress notification is shown

  # fails with: the progress notification is not ongoing and silent: it is not ongoing (the user can swipe it away); its channel `Alerts` has the sound
  @android @emulator @stage-platform @fails-at-5
  Scenario: Step 244 fails for a notification that the user can swipe away, in a channel with sound
    Given the app is launched
    When the user taps `#date-button`
    And the user allows notifications in the permission dialog
    And the user taps `#details-toggle`
    Then the progress notification is ongoing and silent

  # fails with: no progress notification is shown, expected an ongoing and silent one
  @android @emulator @stage-platform @fails-at-2
  Scenario: Step 244 fails when no notification is shown
    Given the app is launched
    Then the progress notification is ongoing and silent

  # --- 245, 213: the foreground job ---

  @android @emulator @stage-platform
  Scenario: Step 245 reads the foreground job of the data-sync kind; its notification is in its channel
    Given the app is launched
    When the user taps `#date-button`
    And the user allows notifications in the permission dialog
    And the user taps `#now-button`
    Then the app runs a foreground job of the data-sync kind
    And a progress notification shows the title `Downloading offline map` and the progress `0 %` in the channel `Offline downloads`
    And `#sunshine-headline` shows `log granted:notifications foreground:set`

  # fails with: the app runs no foreground job, expected one of the data-sync kind (`dataSync`)
  @android @emulator @stage-platform @fails-at-2
  Scenario: Step 245 fails when the app runs no foreground job
    Given the app is launched
    Then the app runs a foreground job of the data-sync kind

  @android @emulator @stage-platform
  Scenario: Step 213 refuses the app's foreground job: no notification of it is shown
    Given the app is launched
    And the platform refuses the app's data-sync foreground jobs
    When the user taps `#date-button`
    And the user allows notifications in the permission dialog
    And the user taps `#now-button`
    Then no progress notification is shown

  # fails with: the app runs no foreground job, expected one of the data-sync kind (`dataSync`)
  @android @emulator @stage-platform @fails-at-6
  Scenario: Step 213 refuses the app's foreground job: no foreground job runs
    Given the app is launched
    And the platform refuses the app's data-sync foreground jobs
    When the user taps `#date-button`
    And the user allows notifications in the permission dialog
    And the user taps `#now-button`
    Then the app runs a foreground job of the data-sync kind

  # --- 183, 184, 263: the installed app ---

  @android @emulator @stage-platform
  Scenario: Step 183 reads the installed app's application id and name
    Then the installed app's application id is `com.sunshine.app`
    And the installed app's name is `Sunshine`

  # fails with: the installed app's name is `Sunshine`, expected `Sunrise`
  @android @emulator @stage-platform @fails-at-1
  Scenario: Step 183 fails for another name
    Then the installed app's name is `Sunrise`

  # fails with: the bundle identifier is the iOS app's (APPLE-1)
  @android @emulator @stage-platform @fails-at-1
  Scenario: Step 183 fails for the bundle identifier, which the Android app has not
    Then the installed app's bundle identifier is `com.sunshine.app`

  @android @emulator @stage-platform
  Scenario: Step 184 reads the permissions that the installed app requests
    Then the app uses only the platform permissions:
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

  # fails with: the installed app requests android.permission.WAKE_LOCK, which the table does not name
  @android @emulator @stage-platform @fails-at-1
  Scenario: Step 184 fails for a permission that the app requests and the table does not name
    Then the app uses only the platform permissions:
      | permission                                      |
      | android.permission.INTERNET                     |
      | android.permission.ACCESS_NETWORK_STATE         |
      | android.permission.ACCESS_FINE_LOCATION         |
      | android.permission.ACCESS_COARSE_LOCATION       |
      | android.permission.POST_NOTIFICATIONS           |
      | android.permission.FOREGROUND_SERVICE           |
      | android.permission.FOREGROUND_SERVICE_DATA_SYNC |
      | android.permission.RECEIVE_BOOT_COMPLETED       |

  # fails with: it does not request android.permission.CAMERA, which the table names
  @android @emulator @stage-platform @fails-at-1
  Scenario: Step 184 fails for a permission that the table names and the app does not request
    Then the app uses only the platform permissions:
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
      | android.permission.CAMERA                       |

  @android @emulator @stage-platform
  Scenario: Step 263 reads the lowest version of Android that the installed app declares
    Then the installed app runs on `Android 10` and newer

  # fails with: the installed app runs on Android 10 (API level 29) and newer, expected Android 12 (API level 31)
  @android @emulator @stage-platform @fails-at-1
  Scenario: Step 263 fails for another version
    Then the installed app runs on `Android 12` and newer

  # fails with: `iOS 26` is no version of Android
  @android @emulator @stage-platform @fails-at-1
  Scenario: Step 263 fails for a version of iOS
    Then the installed app runs on `iOS 26` and newer

  # --- 259: the device's backup ---

  @android @emulator @stage-platform
  Scenario: Step 259 reads the backup rules: the settings are part of the backup, the stored tiles are not
    Given the app is launched
    When the user taps `#overlay-toggle`
    And the user taps `#crosshair`
    Then `#sunshine-headline` shows `log stored wrote`
    And the settings are part of the device's backup
    And the stored tiles are not part of the device's backup

  # fails with: the settings are part of the device's backup, expected not: a backup takes shared_prefs/settings.xml
  @android @emulator @stage-platform @fails-at-3
  Scenario: Step 259 fails when the backup takes a file that holds the data
    Given the app is launched
    When the user taps `#overlay-toggle`
    Then the settings are not part of the device's backup

  # fails with: the stored tiles are not part of the device's backup, expected them to be: neither a backup nor a transfer takes no_backup/tiles/
  @android @emulator @stage-platform @fails-at-3
  Scenario: Step 259 fails when the backup takes none of the files that hold the data
    Given the app is launched
    When the user taps `#crosshair`
    Then the stored tiles are part of the device's backup

  # fails with: no file of the app holds the saved places now
  @android @emulator @stage-platform @fails-at-2
  Scenario: Step 259 fails when the app holds no such data
    Given the app is launched
    Then the saved places are not part of the device's backup

  # --- 211, 212: the device ---

  @android @emulator @stage-platform
  Scenario: Step 211 reads the device's major version of Android
    Given the device runs Android 17

  # fails with: expected Android 13
  @android @emulator @stage-platform @fails-at-1
  Scenario: Step 211 fails for another version
    Given the device runs Android 13

  # fails with: Android 9 is no whole major version from 10 on (ANDROID-1)
  @android @emulator @stage-platform @fails-at-1
  Scenario: Step 211 fails for a version before Android 10
    Given the device runs Android 9

  # fails with: the device has Google Play services (com.google.android.gms), expected a system image without them
  @android @emulator @stage-platform @fails-at-1
  Scenario: Step 212 fails on the default profile, whose system image has Google Play services
    Given the device has no Google Play services

  # --- 60, 219: the restart and the loss of power ---

  @android @emulator @stage-device
  Scenario: Step 60 restarts the device: the next start is a launch without state
    Given the app is launched
    When the device restarts
    And the app is launched
    Then `#details-altitude` shows `life started resumed created started resumed`

  @android @emulator @stage-device
  Scenario: Step 60 lets the platform go on with the app's background work after the restart
    Given the device is offline
    And the app is launched
    When the user taps `#location-button`
    And the device restarts
    And the device goes online
    And the app is launched
    Then `#details-altitude` shows `life started resumed ran:net created started resumed`

  # fails with: the app is not running, so it cannot go to the background
  @android @emulator @stage-device @fails-at-3
  Scenario: Step 60 leaves the app not running
    Given the app is launched
    When the device restarts
    And the app goes to the background

  @android @emulator @stage-device
  Scenario: Step 219 loses power during the app's write of the tile: the app ends, the tile is not stored
    Given the device loses power while the app stores the map tile `13/4274/2891`
    And the app is launched
    When the user taps `#crosshair`
    And the app is launched
    Then `#details-altitude` shows `life started resumed created started resumed`
    And `#sunshine-headline` shows `log failed`
    And the device has not stored the map tile `13/4274/2891`

  # fails with: an end is already armed for the map tile 13/4274/2891
  @android @emulator @stage-device @fails-at-2
  Scenario: Step 219 fails when the loss of power is armed twice
    Given the device loses power while the app stores the map tile `13/4274/2891`
    And the device loses power while the app stores the map tile `13/4274/2891`

  # --- 252, 253: split screen and free windows ---

  @android @emulator @stage-device
  Scenario: Step 252 shows the app in split screen with about half and one-third of the screen
    Given the app is launched
    When the app is shown in split screen with about half of the screen
    Then `#sunshine-headline` is shown
    When the app is shown in split screen with about one-third of the screen
    Then `#sunshine-headline` is shown

  # fails with: the app has no activity to show in split screen: launch it first
  @android @emulator @stage-device @fails-at-1
  Scenario: Step 252 fails before the launch
    Given the app is shown in split screen with about half of the screen

  @android @emulator @stage-device
  Scenario: Step 253 shows the app in free windows on a tablet
    Given the window is 1280 × 800 pt
    And the app is launched
    When the app is shown in a free window of 600 × 500 pt
    Then `#sunshine-headline` is shown
    When the app is shown in a free window of 360 × 640 pt
    Then `#sunshine-headline` is shown

  # fails with: a window's size on Android is a whole number of dp above 0, not 600.5 pt
  @android @emulator @stage-device @fails-at-2
  Scenario: Step 253 fails for a size that is no whole number of dp
    Given the app is launched
    When the app is shown in a free window of 600.5 × 500 pt
