# Notes: j05-packing-a-region

Requirement `REG-5 Downloading – journey` (Apps) with two scenarios, one per platform. The journey must tap `Download visible area`. On Android 13 and later that opens the notification dialog, which only the Android-only step 30 answers, so one `@android @ios` scenario is not possible. `offline-regions` splits "The button is enabled again when the page is opened again on iOS / on Android" for the same reason. The scenarios differ only in that step and their names.

## Where the values come from

| Block | Source |
| --- | --- |
| Altitude 500 m online and offline | offline-regions: "Kept tiles serve the same view offline after the app was closed" |
| Information line at map zoom 12 (5.25 × 11.3 km, 1937 map tiles, 7 min) | offline-regions: "The line gives the ground size of a larger area and the minutes of its larger tile count". The elevation count is `any whole number`, as there. |
| Background with the screen off | offline-regions: "A region downloads in the background and with the screen off" (Android) and "On iOS a region downloads in the background …" |
| `Waiting` and `Downloading <p> %` | offline-regions: "The second region waits until the first is complete" |
| Pinches to map zoom 17 | offline-regions: "Offline inside a complete region no map tile is blank …" (same clamp, the other way) |
| Choosing typed coordinates, zoom kept at 17, also offline | place-search: "Chosen coordinates get the current zoom, kept within 13 to 17", "An entry chosen at map zoom 17 keeps zoom 17", "Coordinates are recognised offline" |
| Status with date and size | offline-regions: "The second region waits until the first is complete" |
| Offline inside: no Fog pixel; overlay in sun | offline-regions: "Offline inside a complete region no map tile is blank …", "… the overlay of the whole day is computed" |
| Outside: Fog at 100 pt left; altitude and 12:00 step unknown | common-states: "Blank map tiles are loaded within 5 s …" (before the return) and "A place without elevation data reads unknown in the panel and on the tape" |
| Deletion, its question; clearing leaves the other region | offline-regions: "Deleting asks first …", "Tiles of a deleted region that another region uses stay …" |

## Values without a source scenario (6)

1. `every map tile is answered with files of 10 KiB`: chosen so that the storage figures can grow. The default tiles are too small to show whole MiB.
2. `Map tiles` at most 2 MiB before the download: a view holds some tens of tiles of 10 KiB, under 0.5 MiB.
3. At least 18 MiB after it, for the region and for the storage line: 1937 × 10 KiB = 18.9 MiB.
4. `Map tiles: 0 MiB` at the end: the region of Lauterbrunnen at map zoom 17 has 25 map tiles by tile arithmetic, 0.24 MiB.
5. At least 1 map tile request between 60 s and 121 s. 1937 map tiles at 5 per second take at least 387 s. If the app fetches all elevation tiles first, they are about 265 (`T-INT-O` in SETS.md) and end at about 53 s. S is 121 s after the two steps of 1 min.
6. 9 min (nine steps of 1 min) for the rest of both regions. S is 125 s when the second region is added and 665 s at the check. If one limit of 5 per second covers both servers, the first region takes about 440 s and the second about 50 s more.

`46.7000° N, 7.8750° E` is a place never visited online. It lies inside the first region (46.6362–46.7363° N, 7.8289–7.8975° E by SETS.md), as does the whole view there at map zoom 14. Rattenberg (`47.4399, 11.8941`) lies outside every map tile of both regions, also at tile zoom 6, so no coarser tile can stand in.

## Left out or changed

- The second region is at map zoom 17, not 12: a second area of 1937 tiles would add over 6 min of S and show nothing new.
- "The same horizon as online" is checked by the headline noted online at Interlaken. The terrain is a plain, so this is a weak proof. Real terrain is not possible: the journey rests at places outside every pinned set.
- Growth and fall are checked for the map tiles only. The elevation tiles of the first region are mostly fetched for the first view already, so their figure hardly grows.
- The app is not closed before it goes offline, to keep one launch. Values at Interlaken may come from memory; those at 46.7000° N, 7.8750° E need the region's map tiles.

## Risks

- Real time: about 2200 tiles are fetched and stored. The long advances are split into steps of `1 min passes`, each at most about 300 requests per server, because STEPS 5.5 guarantees only 60 s of real time for a step. S and all values are the same as with longer steps. If a step still meets the limit, the cheap variant downloads the first region at map zoom 17 too, after reading the line at zoom 12; then values 1 to 6 need new numbers.
- The length is above the aim of 45 steps: the path has seven parts, and each visit to a page costs two to four taps.

## To watch at the first run

- The real time of each `1 min passes` while the first region downloads, against the step limit of each platform.

## Steps by 4.8

- Emulator only: 30 (Android).
- Device steps: 55, 56, 57 (life and screen); 135, 145, 146 (pixels).
