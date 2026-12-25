# Notes: j07-android-download

Existing requirement `REG-5 Downloading – notification on Android`, text copied.

## Where the values come from

| Block | Source |
| --- | --- |
| Dialog at the download, 0 %, ongoing and silent | offline-regions: "Android asks for the permission to notify when a download starts and shows the notification" |
| Data-sync job, channel `Offline downloads` | platform-android: "A running download is a data-sync foreground job …" |
| Button enabled again | offline-regions: "The button is enabled again when the page is opened again on Android" |
| Notification at 99 % 3 min after the launch, while one tile fails; 6 min to the end; notification gone | offline-regions: "The notification follows the progress and goes when the region is complete" |
| Restart without opening the app: stored tiles and request counts | offline-regions: "A download goes on by itself after the device restarted"; platform-android: "The platform resumes a region download after the device restarts" |
| `Downloading 99 %` after the launch | offline-regions: "A region that lacks one tile reads 99 %, not 100 %" |
| Launch after the restart, shown by the overlay `Off` and the selected time | platform-android: "A start after a device restart is a launch" |
| Custom resolution 8 pt, 30 min (little overlay work) | map-screen: "The overlay of the new area is computed once a drag has come to rest" |
| Last view Lauterbrunnen after the restart | map-screen: "The last view is kept across a restart of the device" |
| Stored tile, saved place and answer | storage: the two "… are still there after a device restart" |
| Region 2 complete on 2025-12-20 | storage: "Kept tiles and regions are still there after a device restart" (there Interlaken; here Rjukan, which shares no tile with Interlaken) |
| `Swiss grid LV95` and the region's name `2'632'479, 1'170'652` | offline-regions: "A complete region shows its name in the current format …" |
| Power loss: not stored, 2 requests, altitude, stored | storage: "An elevation tile whose writing a power loss interrupted is not stored and is fetched again" |

## Values without a source scenario (5)

1. At least 20 map tile requests between 14 s and 193 s. The region at map zoom 14 has 191 map tiles by REG-4's tile arithmetic (the same arithmetic gives the 1937 and 19 of the existing scenarios). At most about 65 can start by 13 s, when the device restarts, so over 100 remain. Retries of the failing tile alone (NETW-8) stay well below 20.
2. `#selected-time` `12:03`: S is 193 s at the launch (launch 1 s, search 1 s, result 1 s, 10 s, 3 min). A return would show 12:00.
3. The elevation tile `12/2146/1444` holds Bristen (computed; it is in `T-BRI`, and j08 uses it too). Neither Interlaken's region, nor the horizon or the overlay at Lauterbrunnen, nor Rjukan's region needs it. Grindelwald's tile `12/2139/1446`, used before, begins only about 140 m beyond what the overlay at Lauterbrunnen needs, so the overlay could have stored it early.
4. The map tile `13/4274/2891` is stored, with exactly 1 request, which stands for "stored tiles are not fetched again". The source scenario counts `17/68398/46268`, which here is the failing tile. The view at map zoom 14 should draw finer tiles; if the app asks for coarser stand-in tiles (VIEW-6), region and view share the one request or the stored tile.
5. Exactly 1 request for the elevation tile `14/8549/5785`. The source counts `14/8549/5783`, which here the view at Interlaken needs too while the answers are held. `14/8549/5785` is in the region by REG-4 and TERR-4 (rows 5781 to 5785 at zoom 14), but neither the horizon at Interlaken (up to row 5784) nor the overlay at Lauterbrunnen (from row 5787) needs it.

S: launch 1 s, search 2 s, result 3 s, 13 s at the restart, 193 s, launch 194 s, 374 s, 734 s, search 735 s, result 736 s, launch 737 s.

## Left out or changed

- **The approved path says that after the boot, without opening the app, "its notification returns". This was replaced.** After the boot the app is in the background, where Android 12 and later refuse the start of a data-sync foreground job (STEPS, step 213). ANDROID-3 then lets the download go on "as ordinary background work without the notification", so no rule promises the notification there, and no existing scenario checks it. Before the app is opened the journey checks what the approved restart scenario checks: stored tiles and request counts. The region's status is read right after the launch, and the notification 3 min later, as long after a launch as in its source.
- The approved restart scenario starts from a region stored at 0 % at map zoom 17 and counts `17/68398/46268`. Here the button adds the region at map zoom 14, and that tile fails on purpose, so other tiles of the region are checked.
- The restart comes 12 s after the download starts, at about 15 to 30 % and not "at about half" as the path says. More requests are then left to prove that the download went on.
- The power loss comes after the region is complete, so the platform owes the app no background work at that moment. A restart without the platform's shutdown may otherwise lose the resumption of the download.
- "Without the permission to notify the region downloads anyway" needs a refusal, which one run cannot hold beside the allowed permission. `Journey: A download on Android 13` (j10) carries it.
- The progress at half is not read: step 181 needs an exact text and the number at the restart is not known. The notification is read at 0 % and, after the launch that follows the restart, at 99 %.
- The power loss strikes a browsed tile, not a tile of the region, because the time of a region tile's write is not known and the platform would resume before a check could see it missing. It is armed for a move of the map, not for a launch; step 219 allows any step that makes the app store the tile, but the existing scenario uses a launch. If the harness cannot take it, close the app, arm, and launch showing Bristen.
- The download area is at map zoom 14, not 17: at 17 it would be complete before the restart.

## To watch at the first run

- The notification at 99 % after the launch. The source starts the download with the app in front; here the platform started it after the boot, perhaps without the foreground job. REG-5 and ANDROID-3 want the notification while a region downloads, but when the running work becomes a foreground job again depends on the app and the platform.
- The stored map tile and Rjukan's complete region stand beside `every map tile is not answered`: steps 37 and 257 store what the server would answer at the launch. For a region an existing scenario combines the two; for step 37 none does.

## Steps by 4.8

- Emulator only: 30, 60, 181, 219, 182, 244, 245.
- Other device steps: 31, 55.
- Real time: two device restarts.

## Added after the review of the carried checks

- `#download-info` shows `Added to the list below.` after the dialog's answer, and the line of sizes after the page is opened again: both from `The button is enabled again when the page is opened again on Android` (offline-regions), which this journey replaces. The source is at map zoom 17 and the journey at 14; the line's values are placeholders in both.

## After the first run on the emulator

- The driver could not take the servers' rules across a restart of the device, so the journey stopped at step 60. The checkpoint (`Carry.kt`, `Rules.carry`) now holds the rules of a status, a hold and step 14 for tiles; any other rule still ends the scenario with a message that names it.
- The second run found a fault of the app. Android 15 and newer refuse a data-sync foreground job in a work that the boot started. WorkManager only logs that and posts the notification as an ordinary one, so it stayed at 71 % while the region reached 99 %. ANDROID-3 asks for no notification then. `DownloadWorker` now takes it back at the next progress, and starts the foreground job when the app is opened.
