# Package 17: network and kept tiles

Wave 3. Read `00-common.md` first; design D4.7, D5.1, D5.5, D9 gap 6; NETW-1 to NETW-9, KEEP-1,
KEEP-2, KEEP-4, REG-1, REG-7, SRC-1, in full.

## Goal

Every request of the app goes through one scheduler that keeps NETW's limits on simulated time;
tiles are kept whole on the device and served from there.

## Files you own

- `android/applib/src/main/kotlin/sunshine/app/platform/OkHttpEngine.kt`,
  `AndroidConnectivity.kt` (bodies)
- `android/applib/src/main/kotlin/sunshine/app/data/Scheduler.kt`, `Connectivity.kt`,
  `TileStore.kt`, `ElevationStore.kt`, `MapTiles.kt`, `Photon.kt`
- `android/applib/src/test/…` for each

## What to build

1. `OkHttpEngine` as D5.5, tested against mockwebserver3. `AndroidConnectivity`: the default
   network's validated capability and meteredness, changes posted to the main thread; unit tests
   over Robolectric's shadow.
2. `Scheduler`: per server the concurrency and rate of NETW-4, the timeouts of NETW-6 as timers
   on `Clock`, retries only as NETW-8 allows with its waits, the pause of NETW-9, the header of
   NETW-2, cancellation that drops an unsent request. Unit tests with a fake `HttpEngine` and
   `SimulatedClock` for every sentence of these rules.
3. `TileStore` by D9 gap 6: whole writes, the index, validators and freshness (NETW-5), "not
   published", claims of regions, sizes (KEEP-4), trimming of browsed tiles (REG-7), recovery
   from a file without a row and a row without a file, and from an index that cannot be opened.
   Unit tests include a write cut after part of the bytes.
4. `ElevationStore` and `MapTiles` as D4.7: memory, store, network; one request a tile (NETW-3);
   revalidation; where each tile came from, for the debug box. The decoded elevation tiles'
   memory is bounded (BUDGET-6). `Photon`: the request of NETW-7 from package 16's function, the
   answer parsed with `org.json`, defects as failures.

## Rules

NETW-1 to NETW-9, KEEP-1, KEEP-2, KEEP-4, REG-1, REG-7, SRC-1, PRIVACY-2.

## Checks (beside the common ones)

- `node android/scripts/run.mjs unit`: give the number of tests per class.
- `node android/scripts/run.mjs scenarios --rule NETW-4` once the step packages are merged, else
  say that it waits for the gate.

## Out of scope

Region downloads (30). The map's drawing (21). Search state (24).
