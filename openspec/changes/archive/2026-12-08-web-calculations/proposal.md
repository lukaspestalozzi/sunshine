## Why

Step 4 of spec/SPEC.md 9.3 (`web-calculations`): the calculations come first, as the approved
cases check them without a map, a screen or a device.

## What Changes

- `web/src/core/`: geometry and tiles, time zones, days and steps, the sun, Terrarium decoding and
  bilinear elevation, the horizon profile with its bounds, sunshine state and sun periods,
  coordinate formats, LV95, coordinate search text, distances, text formats.
- `web/src/platform/` and `web/src/engine/`: the elevation tile service (requests, WebP decoding,
  the ELEV-4 fallback, a shared cache) and the horizon worker.
- `web/tests/cases/harness.html` and `harness-entry.ts`: bind the case kinds to these modules.
- Unit and property tests of the modules.

Delivers (requirement ids): DOM-1–DOM-27, SUN-1, SUN-4, SUN-5, SUN-8 (formats), ELEV-1–ELEV-6,
HOR-1–HOR-9, PSUN-2–PSUN-8, MAP-10, SRCH-15, SRCH-22–SRCH-25.

## Capabilities

### New Capabilities

None: step 2 (`add-specs`) wrote every requirement; this change sets `skip_specs: true`.

### Modified Capabilities

None.

## Non-goals

- The overlay (step 6), the map and the panel (step 5), location, search requests and settings
  (step 7).

## Impact

`web/src/`, `web/tests/cases/`. Every case of every kind except `overlay` passes.
