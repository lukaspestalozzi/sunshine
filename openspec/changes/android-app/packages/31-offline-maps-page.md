# Package 31: the Offline maps page and storage

Wave 5. Read `00-common.md` first; design D4.9, D9 gap 6; the rules below, in full, with their
scenarios; the website's decisions of your area in `docs/implementation-overview.md` (GEN-3).

## Goal

The `Offline maps` page adds, lists and removes regions and shows what is stored; storage
settings clear what KEEP names.

## Files you own

- `android/applib/src/main/kotlin/sunshine/app/state/RegionsState.kt`
- `android/applib/src/main/kotlin/sunshine/app/ui/pages/OfflineMaps.kt`, `Storage.kt`
- unit tests under `android/applib/src/test/` for each

## What to build

1. REG-2, REG-3: the page, `Download visible area` with the estimate and its conditions (zoom,
   size, storage), the confirmation.
2. REG-6: the list with each status text, progress, the actions, removal with its failure (step
   41); statuses readable while the list is off screen (step 260).
3. KEEP-3, KEEP-4, REG-7: sizes of browsed and region tiles, clearing browsed tiles, low storage
   texts; what a cleared cache and cleared data leave.

## Rules

REG-2, REG-3, REG-6, REG-7, KEEP-1, KEEP-3, KEEP-4.

## Checks (beside the common ones)

- `node android/scripts/run.mjs scenarios --capability offline-regions` and `--capability
  storage` in the background: passed and failed with reasons.

## Out of scope

The downloader (30): build against `RegionDownloader`'s members in D4 and your brief's partner;
report what you miss.
