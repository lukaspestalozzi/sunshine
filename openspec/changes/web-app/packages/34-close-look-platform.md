# Package 34: closing look, accessibility, the web platform, navigation and principles

Wave 6. Read `00-common.md` first; design D5.5, D8, D9 (gaps 1, 2, 8, 10, 11); the rules behind
your capabilities, in full.

## Goal

Every scenario of `look-and-accessibility`, `platform-web`, `screens-and-navigation` and
`principles` passes (168 behaviour scenarios), or is reported as a conflict with the spec.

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

- The scenarios "The website works in Firefox" and "The website works in WebKit" cannot run
  here (D9 gap 2). Make sure that nothing in their path is Chromium-only: the route-served
  origin, the seed, the stand-ins and the six steps they use (33, 52, 100, 102, 216, 237); read
  the result of the last CI run of the generation branch if your task message gives it, and
  report what CI must show.
- Accessibility is closed here for every element, whoever owns it: roles, names, values,
  focus order, focus indicator, touch targets, contrast, 200 % text.

## Rules

LOOK-1 to LOOK-6, SITE-1 to SITE-6, VIEW-1 to VIEW-5, PRIN-1 to PRIN-7.

## Checks (beside the common ones)

- `pnpm --dir web test:scenarios --capability <name>` for each of the four: passed and failed,
  each remaining failure with its reason.

## Out of scope

The other capabilities, unless a fix of yours needs their module.
