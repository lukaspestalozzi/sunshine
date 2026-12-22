# Package 16: core-search-stores

Wave 3. Read `00-common.md` first; then design D4.1 (search, regions), D4.2 (settings, places,
regions), D5.1 (`Storage`); the rules below, in full, with their scenarios.

## Goal

The pure parts of search and regions pass their cases, and the three small stores exist: settings,
places and answers, regions' records.

## Files you own

- `ios/Sources/SunshineCore/CoordsParse.swift`, `Search.swift`, `Recent.swift`, `Regions.swift`
- `ios/Sources/SunshineData/Settings.swift`, `SettingsFormat.swift`, `Places.swift`,
  `Regions.swift`
- `ios/Tests/SunshineCoreTests/{CoordsParse,Search,Regions}Tests.swift`,
  `ios/Tests/SunshineDataTests/{Settings,Places,Regions}Tests.swift`

## What to build

1. FIND-6 and the pure parts of FIND-2 to FIND-8, NETW-7, EARTH-6: parsing typed coordinates, the
   Photon query and answer, merging and capping, distance texts, matching saved places, the zoom
   for a place, recent entries.
2. REG-3, REG-4: the plan of a region and its estimate.
3. `Settings` over the two key-value stores (CFG-1, STATE-4): typed keys, each value falling back
   alone, the whole unreadable; `SettingsFormat` for step 33. `Places` (FIND-5, FIND-8) and
   `Regions` records on `SQLiteDatabase`, with their limits and their transactions.

## Rules and cases

Rules: EARTH-6 (1 scenarios), FIND-6 (15 scenarios), NETW-7 (6 scenarios), REG-4 (5 scenarios).

Case kinds: `coordinate-search` (2). The cases are the folders of `spec/cases/` whose `case.toml`
has that `kind`.

## Checks on Linux (beside the common ones)

- `run.mjs cases`: your kind passes.
- `run.mjs unit --module SunshineCore --filter Search`, `--module SunshineData`.

## What only macOS CI shows

Nothing.

## Out of scope

The pages (23, 25, 32). Tiles (17).
