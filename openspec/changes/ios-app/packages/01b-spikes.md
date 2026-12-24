# Package 01b: spikes

Wave 1. Read `00-common.md` first; then design D6.9 (every row), D6.3, D6.6, D7.3;
`docs/generation/ios-preparation.md`; the rules below, in full, with their scenarios.

## Goal

The six spikes S1 to S6 exist as scripts that the orchestrator runs on macOS CI, each printing its
measurements and its decision by the rule of D6.9.

## Files you own

- `ios/spikes/**` (throwaway: deleted by package 41; outside every module of `ios/Package.swift`)
- `.github/workflows/ios-spike.yml`, started by a push to `claude/project-thread-c05k33` that changes
  `ios/spikes/run.txt` and by nothing else (GitHub offers `workflow_dispatch` only for a workflow
  file that is on `main`). `run.txt` holds one line per job, `<spike> <runner>`, such as
  `s1 xcode-27`; a first job on Ubuntu turns it into the matrix, and a line that is no known pair
  fails it. The file you deliver holds every pair that D6.9 names.
- `docs/generation/ios-spikes.md` (the table of decisions, empty, with the rule of each row copied
  from D6.9)

## What to build

1. One folder per spike with its own tiny Xcode project made by XcodeGen (fetched by the address
   and checksum of `ios/tools.json` if package 01 is merged, else pinned in the spike), a `run.sh`
   and, where a host side is needed, a small Swift or Node program. Nothing imports the app's
   modules; S6 carries its own throwaway loop over the pinned tiles and vendored libwebp.
2. Every measurement is one JSON line
   `{"spike":"S1","what":"tap","n":200,"median_ms":…,"p95_ms":…,"lost":0}`; the last line is
   `DECISION S<n>: …` computed by the script from D6.9's rule, never by hand. Raw output is
   uploaded as an artifact.
3. S1 to S5 as their rows say, on the runners their rows name. The workflow has a timeout of 45
   min per job.

## Rules and cases

No rule of the product is yours alone; the rules of section 7 of the spec that your work serves are named in the design sections above.

## Checks on Linux (beside the common ones)

- `bash -n` on every script and `node --check` on every Node file; `actionlint` if installed, else
  a YAML parse of the workflow.
- Each decision rule has a unit test over recorded sample lines (`node --test ios/spikes/`): both
  outcomes of every rule.

## What only macOS CI shows

Everything else. You cannot run a spike: write for the first run to fail readably (every command
echoed, `set -euo pipefail`, artifacts uploaded with `if: always()`). The orchestrator runs them
and sends you the logs if a script is wrong.

## Out of scope

App code. Choosing an outcome: the rule decides.
