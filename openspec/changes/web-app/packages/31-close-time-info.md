# Package 31: closing time, information, sunshine and terrain

Wave 6. Read `00-common.md` first; design D5, D9; the rules behind your capabilities, in full.

## Goal

Every scenario of `time`, `time-and-sun-information`, `sun-and-sunshine` and `terrain` passes
(227 behaviour scenarios; their 152 case scenarios are the case runner's), or is reported as a
conflict with the spec. GEN-15's fourth point holds in the app: the headline at Interlaken on
21 December 2025 shows the two sun periods of `ref-60`.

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

CLOCK-1 to CLOCK-4, INFO-1 to INFO-11, SKY-1 to SKY-4, LIGHT-1 to LIGHT-3, TERR-1 to TERR-5.

## Checks (beside the common ones)

- `pnpm --dir web test:scenarios --capability <name>` for each of the four, and
  `pnpm --dir web test:cases`: give passed and failed, and each remaining failure with its
  reason.

## Out of scope

The other capabilities, unless a fix of yours needs their module.
