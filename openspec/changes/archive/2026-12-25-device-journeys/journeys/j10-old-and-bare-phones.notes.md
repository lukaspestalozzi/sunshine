# Notes: j10-old-and-bare-phones

Four scenarios in three existing requirements of platform-android, texts copied.

## Where the values come from

| Block | Source |
| --- | --- |
| Map screen, coordinates, `Sun` | platform-android: "The app runs on Android 10", "The app runs on a device without Google Play services" |
| Altitude 568 m ±1 on `T-INT` | terrain: "The app shows the altitude of Interlaken from the pinned tiles". It replaces the 500 m of the plain. |
| Two sun periods ±5 min | time-and-sun-information: "The headline gives Interlaken's two sun periods of 21 December" |
| Android 10's location dialog | platform-android: "On Android 10 the request for location names precise and approximate access" |
| Android 13's location dialog without the notification dialog | platform-android: "A tap on the location button asks for location and not for notifications" |
| Fresh dot, ready button, tap centres | my-location: "A tap goes on as a tap with access …"; platform-android: "Positions arrive on a device without Google Play services" |
| Search and choice, zoom kept at 17 | place-search: "Choosing an entry closes the page …", "An entry chosen at map zoom 17 keeps zoom 17" |
| Android 12: no question, 0 % | platform-android: "On Android 12 a download shows its notification without asking" |
| Android 13: asked only at the download; refused, it downloads anyway | platform-android: "On Android 13 the permission to notify is asked only when a download starts"; offline-regions: "Without the permission to notify the region downloads anyway" |
| Android 13: a launch with an unfinished download asks nothing | platform-android: "A launch that goes on with an unfinished download asks for no permission" |
| Android 10: Back on the map, then a launch at 12:05 | platform-android: "Back on the map makes the next start a launch on Android 10". S is 307 s here. |
| Complete after 5 min | offline-regions: "Without the permission to notify the region downloads anyway" (Interlaken; here Rjukan at the same map zoom, 20 map tiles) |
| Android 10: lowest version, id, name, permissions | platform-android: "The installed app declares Android 10 as its lowest version", "The installed app has the application id and the name of the spec", "The installed app requests only the permissions of the spec" (steps 263, 183, 184; the table copied) |
| Android 10: `Custom` with 8 pt and 30 min | network-etiquette: "The website starts at most 400 elevation tile requests in any 10 s …" uses the same values; here they keep the day of `Sun & shade` small |
| No Play services: the refused foreground job, no notification, 10 min | platform-android: "A download goes on without the notification where the platform refuses the foreground job" (Interlaken; here Rjukan at the same map zoom) |

## Values without a source scenario (6)

1. The badge `Sun` at 12:00 on real terrain (Android 10, no Play services): 12:00 lies inside the period 10:09–14:51.
2. The altitude and the periods at map zoom 17; the sources use zoom 12. Neither depends on the map zoom (INFO-1, INFO-2).
3. 0 % at Rjukan after a browsed view at Interlaken (Android 12 and 13): the two places share no tile from tile zoom 6 on for the map and from 10 on for elevation (SETS.md), and all tiles are held before the map moves there.
4. `Downloading 0 %` 1 min after the close and the launch on Android 13. All tiles are still held, so none is stored; the minute gives the platform time to run the job again if it had ended it.
5. On Android 10, that a data-sync job and its notification run at 0 s after the tap; the source for this is on the newest version. The region needs several seconds at 5 requests per second, so it is still running.
6. On Android 10, `Sun & shade` at map zoom 17 on the plain at Rjukan: one small day, only started and never checked.

The search answer `Rjukan` is made up in the form of place-search's tables, with STEPS 3.7's coordinates.

## Left out or changed

- Order: the search comes before the download, and the chosen place is the area downloaded. So the download starts at a place without a stored tile, and one search serves both. The pan comes after the sun periods and the position.
- The terrain changes to a plain before the pan, because real terrain allows no rest outside its set (STEPS 7.6).
- Android 10: the progress text is not checked; the job and the ongoing, silent notification are. `Sun & shade` is selected before Back, so `Off` and `12:05` (S is 307 s) both show the launch.
- No Play services: the image is Android 37.0 without Google (`openspec/changes/android-app/design.md`, the table of profiles), the version of the default image, so the notification dialog opens and is answered with allow. That fits the set-up of the refused foreground job, so no fifth journey is needed. Without the refusal nothing is downloaded on this image in a journey.
- No Play services: the dot is checked after the tap that centres the map on it. Before, at map zoom 17, it lies far outside the window.
- "A launch asks for no permission" (newest version) stays as it is.

## Not carried
- "A launch that goes on with an unfinished download asks for no permission" with the permission still undecided: here it has been refused before the launch. A stored unfinished region at the first launch would download on `T-INT`, which lacks its elevation tiles, and would hold back the download at Rjukan.

## To watch at the first run
- Android 13: `Downloading 0 %` 1 min after the launch depends on when the platform runs the job again.
- Android 10: selecting `Sun & shade` while the region downloads. The step waits for the small day; check its real time against the limit of STEPS 5.5.
- Android 10: steps 183, 184 and 263 have run only on the newest image. There the permissions of Android 13 and later must also be read from the installed app.

## Steps by 4.8

- Emulator only: 211 (Android 10, 12, 13), 212 and 213 (no Play services), 30, 181 to 184, 244, 245, 263.
- Other device steps: 27, 29, 31, 256 (location and dialogs), 54, 81.
