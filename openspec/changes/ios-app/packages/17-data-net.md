# Package 17: data-net

Wave 3. Read `00-common.md` first; then design D4.2, D5.1, D5.4; overview decisions on retries and
caching; the rules below, in full, with their scenarios.

## Goal

Every request of the app goes through one scheduler that keeps the network rules; tiles are kept
intact; elevation and map tiles reach their users.

## Files you own

- `ios/Sources/SunshineData/Scheduler.swift`, `Connectivity.swift`, `TileStore.swift`,
  `ElevationStore.swift`, `MapTiles.swift`, `Photon.swift`
- `ios/Tests/SunshineDataTests/{Scheduler,Connectivity,TileStore,ElevationStore,MapTiles,Photon}Tests.swift`

## What to build

1. `Scheduler`: NETW-1, NETW-2 (the User-Agent for iOS as the spec writes it), NETW-4's limits per
   server, NETW-6's timeouts on the app's clock, NETW-8's retries, NETW-9's pause; classes and
   cancellation; dropped requests.
2. `TileStore`: one transaction per tile and its claims (KEEP-2), stored 404s, freshness and
   revalidation (NETW-5), sizes, the browsed tiles' limit and removal order (REG-7 as far as
   storage goes), `checkpoint` before each commit.
3. `ElevationStore`: memory, store, network; one request per tile; TERR-2's fall-back; the
   `TerrainReader` whose `heights` blocks inside `Tasks.waiting`; needs and their cancellation
   (NETW-3). `MapTiles`: visible tiles only, stand-ins, retries. `Photon`: one request in
   progress.

## Rules and cases

Rules: NETW-1 (2 scenarios), NETW-2 (2 scenarios), NETW-3 (8 scenarios), NETW-4 (6 scenarios),
NETW-5 (12 scenarios), NETW-6 (16 scenarios), NETW-8 (8 scenarios), NETW-9 (7 scenarios), SRC-1 (6
scenarios), TERR-2 (7 scenarios), REG-1 (6 scenarios), KEEP-2 (3 scenarios), PRIN-4 (4 scenarios),
PRIVACY-2 (3 scenarios).

## Checks on Linux (beside the common ones)

- `run.mjs unit --module SunshineData`.
- After package 06 is merged (or at the gate): `run.mjs scenarios --capability network-etiquette`:
  counts and reasons.

## What only macOS CI shows

Nothing: the real HTTP engine is package 19's.

## Out of scope

Settings, places, regions' records (16). The region download (31).
