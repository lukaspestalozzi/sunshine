# Package 32: closing the overlay and performance

Wave 6. Read `00-common.md` first; design D5, D6.3, D9, D10, risks R4 and R5; SPEC OVL-1 to
OVL-9 and BUDGET-1 to BUDGET-7, in full.

## Goal

Every scenario of `sun-and-shade-overlay` and `performance` passes (92 behaviour scenarios, 25 of them
in the timing job), or is reported as a conflict with the spec; the timing job gives the same
verdict in every run.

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

## More for this package

- `pnpm --dir web test:timing` three times: the same verdict for every scenario. A verdict
  that changes is a defect of the measurement (D6.3) or a budget too near: say which, with the
  numbers; never widen a bound.
- Report, as information for the manual checks, what this machine measures for each budget of
  BUDGET-4 that CI does not check, read from the debug box's `Timings`.
- Overlay scenarios are the slowest of the suite: report the ten slowest with their durations,
  and what the app's work in them is.

## Rules

OVL-1 to OVL-9, BUDGET-1 to BUDGET-7, CFG-4 (the lines the budgets are read from).

## Checks (beside the common ones)

- `pnpm --dir web test:scenarios --capability sun-and-shade-overlay` (in the background) and
  `pnpm --dir web test:timing`: passed and failed, each remaining failure with its reason.

## Out of scope

The other capabilities, unless a fix of yours needs their module.
