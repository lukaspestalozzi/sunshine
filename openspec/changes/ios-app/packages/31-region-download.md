# Package 31: region-download

Wave 5. Read `00-common.md` first; then design D4.3 (`RegionDownloader`), D5.1 (`BackgroundWork`,
`Storage`), D6.6 (255, 61, 219), D8 (I9), D9 (G2); the rules below, in full, with their scenarios.

## Goal

Regions download one at a time, survive every interruption, and go on in the background for as
long as iOS allows.

## Files you own

- `ios/Sources/SunshineEngine/RegionDownloader.swift`,
  `ios/Sources/SunshineState/RegionsState.swift`
- `ios/Tests/SunshineEngineTests/RegionDownloaderTests.swift`,
  `ios/Tests/SunshineStateTests/RegionsStateTests.swift`

## What to build

1. REG-5: the queue, progress, pause and resume by the user, the network's loss and return,
   NETW-4's limits for region tiles, a failed tile's retries (NETW-8), completion and the statuses
   of step 260.
2. KEEP-3: low storage pauses with its text. APPLE-3: the background task begins with the user's
   tap, reports progress, and on `onStop` or refusal the download pauses and resumes at the
   return; after a process end it resumes from what is stored.

## Rules and cases

Rules: REG-5 (13 scenarios), KEEP-3 (2 scenarios), APPLE-3 (21 scenarios).

## Checks on Linux (beside the common ones)

- `node ios/scripts/run.mjs scenarios --rule <ID>` for each of REG-5, KEEP-3, APPLE-3: passed and
  failed on the model, each failure with its reason (the spec, a later package, the simulator).
- `node ios/scripts/run.mjs unit` for the modules you touched; `run.mjs style`.

## What only macOS CI shows

Process ends, the update and the restart on the simulator (`ios-process`, `ios-devices`). The real
continued-processing task is never run in this generation (G2): say so in your delivery.

## Out of scope

The page (32).
