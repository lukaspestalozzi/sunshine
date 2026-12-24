# Where the checks of the 30 removed scenarios went

Design D4 removes the 30 Android scenarios that only the emulator could run. This file names, for
each one, its checks (its THEN steps, 97 in all) and the lines of the journey that carry them. A
check counts as carried when the same step proves the same thing, also at another place. Files:
j07 = `j07-android-download.md`, j09w = `j09-android-windows.md`, j10 = `j10-old-and-bare-phones.md`,
j11 = `j11-backup.md`.

All 97 checks are carried, two of them in a weaker form (rows 3 and 16).

| # | Removed scenario | Checks | Carried by |
| --- | --- | --- | --- |
| 1 | map-screen: The last view is kept across a restart of the device | 2 | j07 66, 67 |
| 2 | offline-regions: The button is enabled again when the page is opened again on Android | 3 | j07 32, 35, 36 |
| 3 | offline-regions: A download goes on by itself after the device restarted | 5 | j07 58 to 61, 92. Weaker: the single request is read for the elevation tile `14/8549/5785`, because the journey's first view needs `14/8549/5783` |
| 4 | offline-regions: Android asks for the permission to notify when a download starts and shows the notification | 4 | j07 27, 30, 31; j10 133 |
| 5 | offline-regions: The notification follows the progress and goes when the region is complete | 3 | j07 72, 75, 92 |
| 6 | offline-regions: Without the permission to notify the region downloads anyway | 3 | j10 156, 168, 171 |
| 7 | platform-android: The installed app declares Android 10 as its lowest version | 1 | j10 26 |
| 8 | platform-android: The app runs on Android 10 | 4 | j10 21 to 24 |
| 9 | platform-android: The app runs in split screen on a phone in portrait | 9 | j09w 21 to 33 without 23, 26, 30 and 32 |
| 10 | platform-android: The app runs in split screen on a phone in landscape | 5 | j09w 80 to 85 without 82 |
| 11 | platform-android: The app runs in free windows on a tablet | 6 | j09w 104, 109, 110, 120, 126, 127 |
| 12 | platform-android: The app runs on a device without Google Play services | 4 | j10 190 to 193 |
| 13 | platform-android: The installed app has the application id and the name of the spec | 2 | j10 27, 28 |
| 14 | platform-android: The installed app requests only the permissions of the spec | 1 | j10 29 |
| 15 | platform-android: On Android 10 the request for location names precise and approximate access | 3 | j10 41 to 43 |
| 16 | platform-android: A launch that goes on with an unfinished download asks for no permission | 2 | j10 159, 160. Weaker: the permission is refused by then, not undecided |
| 17 | platform-android: A tap on the location button asks for location and not for notifications | 2 | j10 137, 138 |
| 18 | platform-android: On Android 13 the permission to notify is asked only when a download starts | 3 | j10 151, 153, 154 |
| 19 | platform-android: On Android 12 a download shows its notification without asking | 2 | j10 109, 110 |
| 20 | platform-android: Positions arrive on a device without Google Play services | 5 | j10 198, 199, 201, 205, 206 |
| 21 | platform-android: The platform resumes a region download after the device restarts | 1 | j07 92, with 57 to 59 before the app is opened |
| 22 | platform-android: A running download is a data-sync foreground job with its notification in the channel Offline downloads | 2 | j07 29, 30 |
| 23 | platform-android: A download goes on without the notification where the platform refuses the foreground job | 4 | j10 215, 216, 220, 223 |
| 24 | platform-android: Back on the map makes the next start a launch on Android 10 | 3 | j10 67, 70, 71 |
| 25 | platform-android: A start after a device restart is a launch | 2 | j07 64, 65 |
| 26 | privacy: Saved places are left out of the device's backup and the settings are in it | 3 | j11 17, 19, 22 |
| 27 | privacy: Tiles and regions are left out of the device's backup | 3 | j11 18, 20, 21 |
| 28 | storage: Kept tiles and regions are still there after a device restart | 3 | j07 68, 88, 92 |
| 29 | storage: Saved places, answers and settings are still there after a device restart | 3 | j07 69, 70, 86 |
| 30 | storage: An elevation tile whose writing a power loss interrupted is not stored and is fetched again | 4 | j07 80, 82 to 84 |

Rows 1, 28, 29 and 30 were also iPhone scenarios. j07 runs on Android only, so on the iPhone no
journey carries them yet; design D9 takes that up. j11 carries rows 26 and 27 on both apps.
