# Sunshine

Sunshine shows where and when the sun actually shines, with mountains and valleys taken into
account. It is built for hikers planning trips in the Alps.

Most sun apps give the astronomical sunrise, which assumes a flat horizon. In a valley the sun
may appear hours later. Sunshine traces the real terrain horizon from elevation data and tells you
when the sun clears it.

## What is here

AI agents generate three implementations from the specification without supervision: a static website
(`web/`), an Android app (`android/`) and an iPhone and iPad app (`ios/`). The README in each folder says
how to install, build, run and test it, and `docs/implementation-overview.md` how it is made.

A generation starts from these files (GEN-11 of the specification):

| Path | What |
|------|------|
| `spec/SPEC.md` | The specification, draft 0.14, the single source of truth. Section 7 describes how a generation runs; GEN-20 holds the prompt that starts one. |
| `spec/cases/` | The approved test cases of the calculations, with their expected values. `spec/cases/README.md` defines their format (QA-4). |
| `spec/testdata/` | The elevation tiles that the tests read, with their `ATTRIBUTION.md`; `SETS.md` defines the tile sets. |
| `spec/notes.md` | Notes from earlier runs: approaches that worked and what they cost. They bind nothing (GEN-1). |
| `openspec/STEPS.md` | The step vocabulary that every scenario of the three platforms is written in (QA-1). |

Everything else is written by a generation: the requirements and scenarios, the checks, CI, the
documents and the code.

Two earlier implementations stay in git's history, and no generation reads them (GEN-7): the first
Android app, built before the specification existed, under the tag `v1-final`, and the website
generated from draft 0.11, under the tag `v2-final`.

## Data sources

- Map: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, SRTM | Map style:
  © [OpenTopoMap](https://opentopomap.org) (CC-BY-SA).
- Elevation: © [Mapterhorn and its sources](https://mapterhorn.com/attribution/).
- Search: [Photon](https://photon.komoot.io/) by komoot, on © OpenStreetMap contributors' data.
- Icons: Material Symbols (Apache License 2.0).

SRC-2 of the specification gives the exact attribution texts.

## Licence

Sunshine is licensed under the Apache License, Version 2.0 (SPDX: `Apache-2.0`). See
[`LICENSE`](LICENSE) for the full text and [`NOTICE`](NOTICE). Commits before the one titled
"chore(license): relicense under Apache-2.0" were published under the GNU General Public
License, version 3 or later.

The map and elevation data and the icons keep their own licences (see "Data sources").

## Spec-first workflow

Sunshine is developed spec-first with [OpenSpec](https://github.com/Fission-AI/OpenSpec): no code
is written without a change. [`CLAUDE.md`](CLAUDE.md) describes the workflow step by step, and
[`docs/README.md`](docs/README.md) indexes every document.

| Path | What |
|------|------|
| `openspec/specs/` | The requirements and scenarios, one spec per capability. |
| `openspec/changes/` | Changes in progress; finished ones are under `archive/`, with their proposal, design decisions and tasks. |
| `openspec/config.yaml` | Project context and rules: product, hard constraints, stack, modules, quality bar and glossary. |
| `docs/roadmap.md` | The planned work and its status. |
| `scripts/verify-local.sh` | Every check that CI runs, run locally (`--quick` for the quick one). |
