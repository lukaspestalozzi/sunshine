# Package 30: downloading offline regions

Wave 5. Read `00-common.md` first; design D4.4, D4.7, D5.1, D5.2, D8 6 and 8, D9 gaps 1, 5 and
6, risk R11; the rules below, in full, with their scenarios; the website's decisions of your
area in `docs/implementation-overview.md` (GEN-3).

## Goal

A region's tiles are downloaded in the background by WorkManager as a data-sync foreground job,
survive the end of the process, and are served to the map and the calculations offline.

## Files you own

- `android/applib/src/main/kotlin/sunshine/app/platform/WorkManagerWork.kt` (body)
- `android/applib/src/main/kotlin/sunshine/app/data/Regions.kt`
- `android/applib/src/main/kotlin/sunshine/app/engine/RegionDownloader.kt`
- `android/applib/src/main/kotlin/sunshine/app/work/DownloadWorker.kt`,
  `DownloadNotification.kt`
- unit tests under `android/applib/src/test/` for each

## What to build

1. `Regions`: the records (`regions.db`: area, zooms, state, counts, bytes, completion date) and
   the tile lists from package 16; claims in `TileStore`.
2. `RegionDownloader`: requests of the kind REGION through the scheduler within NETW-4, tiles
   written whole, progress, pausing and resuming for each cause of REG-5 and REG-6 (offline, low
   storage, the server's pause, the app stopped), a region complete only when every tile is kept
   or "not published", removal releasing claims.
3. `DownloadWorker`: unique work with the constraints "network" and "storage not low",
   `setForeground` with the type `dataSync` and the notification of D8 8, going on without the
   notification where the platform refuses the job or the permission; the work is the same code
   whether the app is in front or the process was started for it: it builds what it needs from
   `AppGraph`.
4. The notification permission asked at the first download (D8 6). Unit tests with WorkManager's
   test mode: resume after a process end; a refused foreground job.

## Rules

REG-1, REG-3 to REG-5, REG-7, KEEP-2, KEEP-3, ANDROID-2, ANDROID-3, NETW-4.

## Checks (beside the common ones)

- `node android/scripts/run.mjs scenarios --rule REG-5`, `--rule REG-4`: passed and failed with
  reasons; the `@emulator` ones wait for CI.

## Out of scope

The page (31).
