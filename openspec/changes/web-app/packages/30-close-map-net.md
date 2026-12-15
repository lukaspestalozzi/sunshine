# Package 30: closing the map, coordinates, network and states

Wave 6. Read `00-common.md` first; design D5, D9; the rules behind your capabilities, in full.

## Goal

Every scenario of `map-screen`, `earth-and-coordinates`, `selected-location`,
`network-etiquette`, `data-sources` and `common-states` passes (229 behaviour scenarios), or is reported
as a conflict with the spec.

## How a closing package works

- You start from the names of your capabilities' failed scenarios in your task message. Run
  them again by `pnpm --dir web test:scenarios --name "<scenario>"`; run a capability with
  `--capability <name>` in the background (some take 10 min or more) and poll.
- For each failure decide, with evidence, where the fault lies: the app; a step definition or
  the harness (it contradicts its row in `openspec/STEPS.md`); or the spec (the scenario cannot
  pass in any implementation of the rule). Fix the app or the definition. A conflict with the
  spec stays red and is reported with the scenario, the rule and the evidence (QA-2). Never
  change a scenario, an expected value or a tolerance, and never make a definition read less
  than its row says.
- You may change any file under `web/src/` and `web/tests/` that a fix needs. Four other
  closing packages work at the same time: keep each fix small and in the module at fault, one
  commit per fix with the scenario's name in its body, and do not reformat or move code. Your
  branch is merged after a rebase; say which commits touch files outside the modules of your
  capabilities.
- A fix in a module gets a unit test where the fault can be shown without a browser.

## Rules

VIEW-6 to VIEW-13, EARTH-1 to EARTH-6, SRC-1, SRC-2, NETW-1 to NETW-9, STATE-1 to STATE-4.

## Checks (beside the common ones)

- `pnpm --dir web test:scenarios --capability <name>` for each of the six: give passed and
  failed per capability, and each remaining failure with its reason.

## Out of scope

The other capabilities (31 to 34), unless a fix of yours needs their module.
