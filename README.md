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
| `spec/DECISIONS.md` | The decisions behind the specification. For reference only; a generation does not read it. |
| `spec/testdata/` | The elevation tiles that the tests read (Appendix B.11), with their `ATTRIBUTION.md`. |

The first Android app, built change by change before the specification existed, stays in git's
history under the tag `v1-final`.

## Spec-first workflow

The implementations are built spec-first with [OpenSpec](https://github.com/Fission-AI/OpenSpec);
`CLAUDE.md` describes the workflow for agents.

| Path | What |
|------|------|
| `openspec/specs/` | The requirements and scenarios of every rule of the specification. |
| `openspec/changes/` | Changes; finished ones under `archive/`. |
| `openspec/config.yaml` | Project context and rules. |
| `docs/roadmap.md` | The steps of a generation and their status. |
| `docs/` | User manual, implementation overview, trust-critical files, manual checks, generation reports. |

## Data sources

- Map: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, SRTM | Map style:
  © [OpenTopoMap](https://opentopomap.org) (CC-BY-SA).
- Elevation: © [Mapterhorn and its sources](https://mapterhorn.com/attribution/).
- Search: [Photon](https://photon.komoot.io/) by komoot, on © OpenStreetMap contributors' data.
- Icons: Material Symbols (Apache License 2.0).

Appendix A of the specification gives the exact attribution texts.

## Licence

Sunshine is licensed under the Apache License, Version 2.0 (SPDX: `Apache-2.0`). See
[`LICENSE`](LICENSE) for the full text and [`NOTICE`](NOTICE). Commits up to `dafd57d` were
published under the GNU General Public License, version 3 or later.

The map and elevation data and the icons keep their own licences (see "Data sources").
