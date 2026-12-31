---
type: initiative
title: "Sunshine"
parent: none
okrs: [OKR-1, OKR-2, OKR-3, OKR-4]
sources:
  - _bmad-output/initiative-sunshine/prd-sunshine/prd-sunshine.md
  - spec/SPEC.md
companions:
  - _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md
  - _bmad-output/initiative-sunshine/ux-system-sunshine/DESIGN.md
  - _bmad-output/initiative-sunshine/ux-system-sunshine/ux-system-sunshine.md
risk: high
---

# Sunshine

## Description

Sunshine shows where and when the sun shines in the mountains, on a website, on Android and on iPhone. The [plan](prd-sunshine/prd-sunshine.md) says why and in which order, the [spec](../../spec/SPEC.md) what it does, the [design](ux-system-sunshine/DESIGN.md) how it looks, and the [architecture](arch-spine-sunshine/arch-spine-sunshine.md) how it is built. This ticket only ties the epics together.

## Outcome

Sunshine gives Q what a ski tour needs, and Q finds BMad worth going on with.

## OKRs

The [plan](prd-sunshine/prd-sunshine.md#okrs) holds OKR-1 to OKR-4. Q alone judges them, without numbers.

## Capabilities

| ID | Capability | Epic | OKRs moved |
| --- | --- | --- | --- |
| CAP-1 | Browse the map and read the height at a point | E01 | OKR-4 |
| CAP-2 | Adjust Sunshine, and see what it does inside | E02 | OKR-4 |
| CAP-3 | Know when the sun shines at a point | E03 | OKR-1, OKR-2, OKR-4 |
| CAP-4 | See sun and shade over the whole map view | E04 | OKR-1, OKR-3, OKR-4 |
| CAP-5 | Find a place by name or coordinates | E05 | OKR-1, OKR-4 |
| CAP-6 | See and centre on one's own position | E06 | OKR-2, OKR-4 |
| CAP-7 | Use an area without a connection (apps) | E07 | OKR-4 |
| CAP-8 | Read the slope at a point, and how directly the sun hits it | E08 | OKR-1, OKR-4 |
| CAP-9 | Plan on the Swiss winter map with ski routes and steep slopes | E09 | OKR-1, OKR-4 |
| CAP-10 | Save places and compare their sun | E10 | OKR-1, OKR-4 |
| CAP-11 | Use Sunshine in the dark | E11 | OKR-4 |

## Invariants

INV-1 to INV-8 of the [plan](prd-sunshine/prd-sunshine.md#invariants), approved by Q, bind every epic.

## Done when

- Q has tried each of the eleven epics on Android and in the browser, and has decided after each one to go on (OKR-4).
- Every approved case passes on all three platforms (INV-2).
- A person with an iPhone has tried the iPhone app.

## Boundaries

- Non-goal: everything under "Never" in the [plan](prd-sunshine/prd-sunshine.md#scope-and-non-goals).

## References

- prd — _bmad-output/initiative-sunshine/prd-sunshine/prd-sunshine.md, section Epic map
- architecture — _bmad-output/initiative-sunshine/arch-spine-sunshine/arch-spine-sunshine.md

## Notes

- Decision: 2026-12-26 — An epic gets its ticket when it is its turn. Until then the plan's epic map describes it.
- Decision: 2026-12-26 — The plan is still marked as a draft, because its sections "Problem and users" and "Journeys" are open. Q approved its OKRs, invariants and epic map on 25 December 2026, and the tickets use only those.
