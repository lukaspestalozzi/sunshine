# Design

## Context

The spec is one document; scenarios must run on three platforms and be written by agents that have
seen no implementation (TEST-3). The rules of `openspec/config.yaml` fix the form: requirement
names start with the rule id, text at most 500 characters, scenarios in Gherkin with the steps of
`STEPS.md` only. This change is recorded after the work; the decisions below are those of the run.

## Goals / Non-Goals

**Goals:** a requirement per rule, a scenario per example, a case scenario per case, one step
vocabulary, all checked by agents other than the writers.
**Non-Goals:** any code; any change of `spec/` or of an approved case (PROJ-6).

## Decisions

- **Split by section, 13 writers in parallel.** The run records no alternative that it weighed.
- **Steps first, scenarios second.** `STEPS.md` 1.0 was written by its own agent and merged
  (7330545) before the writers started, so that every writer used one vocabulary. Where a writer
  needed a step that did not exist, it said so and a completion agent added the 49 steps 202–250
  (STEPS.md 1.1) after the checks.
- **Check by a different agent.** 7 checkers read the specs against the spec text, not the
  writers' reasoning, and fixed defects in place: a scenario a correct app would fail, one a wrong
  app would pass, missing coverage, requirement text. A final checker reviewed 1.1 and its 79 added
  scenarios (16 defects).
- **Findings classified C, G, D** (contradiction, everyday gap, delegated detail), PROJ-6 and
  PROJ-14, in `docs/generation/web-findings.md`. Several writer findings were reclassified by the
  checkers (for example NET-2 vs 0.2, AND-9/UI-2, MAP-12/WEB-22: C or G to D).
- **Scenarios frozen at b01fd42.** After it the run changes no scenario and no step of 1.1 and may
  only add its own (9.3 point 2).
- **Known coverage gaps are recorded, not filled:** ELEV-4's bilinear fallback and PSUN-6's
  omission of short periods have no case; IOS-6's second rule and NET-9's stored tile of any age
  have no step.

## Risks / Trade-offs

- A scenario that no correct app can pass stays red and is reported, not changed (PROJ-2); the
  implementers found several later (see `web-map-and-time`, `web-overlay`,
  `web-location-search-settings`).
