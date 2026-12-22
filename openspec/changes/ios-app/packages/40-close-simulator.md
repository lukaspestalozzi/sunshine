# Package 40: close-simulator

Wave 6. Read `00-common.md` first; then design D6.5, D6.8, D7 (all), D9 (G7, G16); the rules
below, in full, with their scenarios.

## Goal

The simulator jobs are even, reliable and complete: shards by measured weights, the process shard,
the devices, iOS 26, the gallery, the rerun rule, `report-ios` green when the scenarios are.

## Files you own

- `.github/workflows/ci.yml` (the iOS jobs), `scripts/verify-local.sh` (the iOS steps)
- `ios/harness/weights.json`, `simulators.json`, `ios27.txt`, `gallery.json`
- `ios/scripts/simulator.mjs`, `shards.mjs`, `weights.mjs`, `ci-rerun.mjs`, `app.mjs` and their
  tests
- `ios/Sources/SunshineHarness/Devices/Simulator/**`, `ios/Hands/**`,
  `ios/Apple/Sources/SunshineAgentApple/**` where a job's fault leads there

## What to build

1. Weights from the last full run; no shard over 20 min; the levers of D7.1 in order, each with
   its measured effect. Every leak or restart that the reports' notes name: find the cause or
   report it.
2. `ios27.txt` final (about 60 scenarios, every capability, all of `platform-ios` that the runtime
   can run); `gallery.json` final with the recording; windows without a device listed as open
   (G7).
3. The real numbers of every job into `ios/README.md`'s table (package 41 owns the file: give it
   the table in your delivery).

## Rules and cases

No rule of the product is yours alone; the rules of section 7 of the spec that your work serves are named in the design sections above.

## Checks on Linux (beside the common ones)

- `node --test ios/scripts/`; a YAML parse of the workflow; `./scripts/verify-local.sh --quick`.
- The last pull-request run: each iOS job's minutes, and the wall time from push to `report-ios`.

## What only macOS CI shows

All of it; you work from CI's runs that the orchestrator starts.

## Out of scope

Scenario failures that are the app's (34 to 39).
