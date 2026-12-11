# Sunshine

Sunshine shows where and when the sun actually shines, with mountains and valleys taken into
account. It is built for hikers planning trips in the Alps.

Most sun apps give the astronomical sunrise, which assumes a flat horizon. In a valley the sun
may appear hours later. Sunshine traces the real terrain horizon from elevation data and tells you
when the sun clears it.

## What is here

This repository holds the product specification. AI agents generate three implementations from
it without supervision: a static website first, then an Android app and an iOS app.

| Path | What |
|------|------|
| `spec/SPEC.md` | The specification, the single source of truth. Section 9 describes how a generation runs. |
| `spec/cases/` | The approved test cases of the calculations, with their expected values (TEST-4). |
| `spec/testdata/` | The elevation tiles that the tests read (Appendix B.11), with their `ATTRIBUTION.md`, and the tables of B.9 and B.11. |
| `.claude/settings.json` | Lets the agents of a generation use every tool without asking (9.10). |

The first Android app, built change by change before the specification existed, stays in git's
history under the tag `v1-final`.

## Spec-first workflow

The implementations are developed spec-first with [OpenSpec](https://github.com/Fission-AI/OpenSpec):
no code is written without a change. `CLAUDE.md` describes the workflow step by step for the agents.

| Path | What |
|------|------|
| `openspec/specs/` | The requirements and scenarios of every rule of the specification. |
| `openspec/changes/` | Changes in progress; finished ones are under `archive/`, with their proposal, design decisions and tasks. |
| `openspec/config.yaml` | Project context and the rules every proposal, spec, design and task list is written under. |
| `docs/roadmap.md` | The planned changes of the current generation and their status. |
| `docs/README.md` | The index of the documents: how to build, open and test the website, the implementation overview, the manual checks and the trust-critical files. |
| `scripts/verify-local.sh` | Runs every check of CI locally (`.github/workflows/ci.yml`). |

## Data sources

- Map: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, SRTM | Map style:
  © [OpenTopoMap](https://opentopomap.org) (CC-BY-SA).
- Elevation: © [Mapterhorn and its sources](https://mapterhorn.com/attribution/).
- Search: [Photon](https://photon.komoot.io/) by komoot, on © OpenStreetMap contributors' data.
- Icons: Material Symbols (Apache License 2.0).

Appendix A of the specification gives the exact attribution texts.

## Licence

Sunshine is licensed under the Apache License, Version 2.0 (SPDX: `Apache-2.0`). See
[`LICENSE`](LICENSE) for the full text and [`NOTICE`](NOTICE). Commits before the one titled
"chore(license): relicense under Apache-2.0" were published under the GNU General Public
License, version 3 or later.

The map and elevation data and the icons keep their own licences (see "Data sources").
