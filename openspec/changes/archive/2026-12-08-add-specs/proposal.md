# Proposal

## Why

Step 2 of section 9.3 of `spec/SPEC.md` (`add-specs`): before any code is written, the requirements
and scenarios of every rule of sections 1–8 and Appendix A are written from the spec alone, for all
three platforms (TEST-3), together with the one vocabulary of steps that the three platforms
implement (TEST-1). The scenarios and the cases of `spec/cases/` then decide whether an
implementation is correct (PROJ-2), so they must exist, and be approved, before the code they
judge.

## What Changes

- `openspec/STEPS.md`: the step vocabulary. Its first section repeats the form of
  `docs/generation/scenario-form.md` (the normative copy); its second section defines the
  simulated world every scenario starts in (defaults, the clock, addressing elements, values); the
  sections `## Steps: …` hold the parameterised steps, including the three case steps of TEST-4.
- One delta spec per capability below, each with `## ADDED Requirements`: every rule id of
  sections 1–8 and Appendix A gets at least one requirement whose name starts with it, and every
  requirement at least one scenario (a behaviour scenario, a case scenario of TEST-4 or a manual
  check of TEST-8), tagged with its platforms.
- No code, no test harness and no change to `spec/`.

## Capabilities

### New Capabilities

- `product`: the product principle of section 1 (PROD-6).
- `domain`: the terms, quantities and conventions of section 2 (DOM-1 to DOM-35).
- `data-sources`: the fixed data sources and attributions of Appendix A (DATA-1 to DATA-3 and its
  table).
- `privacy`: what leaves the device and what stays on it (PRIV-1 to PRIV-3).
- `map`: the base map, start view, coordinates, missing tiles, offline notice and first-run hint
  (MAP).
- `time-selection`: date and time chips, the date and clock dialogs, the time tape and its strip
  (TIME).
- `sun-position`: the sun's position, events, day length, panel, details and sun line (SUN).
- `elevation`: elevation tiles, decoding, zooms, altitude and its fetching (ELEV).
- `terrain-horizon`: the horizon profile, its bounds and when it is computed (HOR).
- `point-sunshine`: the sunshine state, sun periods, their accuracy and the headline (PSUN).
- `sun-shade-overlay`: the `Sun & shade` overlay, its day, kept days and the shade resolution
  (SHADE).
- `offline-regions`: kept tiles, region downloads, the Offline page and storage use, apps only
  (OFF).
- `network`: identification, servers, request limits, timeouts, caching and retries (NET).
- `storage`: persistent storage, limits, units and storage conditions (STORE).
- `my-location`: the location button, access, notices and the position dot (LOC).
- `place-search`: the search page, Photon requests, results, saved places and typed coordinates
  (SRCH).
- `settings`: the Settings page, its entries and stored settings (SET).
- `about`: the attribution on the map, the About section and the licence (ABOUT).
- `debug-info`: the debug switches and the debug box (DEBUG).
- `user-interface`: screens, layouts, style, common states, accessibility and test ids (UI).
- `performance`: the budgets of section 5.3 (PERF).
- `android`: the Android platform rules (AND).
- `ios`: the iOS platform rules (IOS).
- `web`: the website's platform rules (WEB).

### Modified Capabilities

None: `openspec/specs/` holds no capability yet.

## Impact

- New files only: `openspec/STEPS.md` and `openspec/changes/add-specs/` (this proposal,
  `tasks.md` and the delta specs). On archive the specs become `openspec/specs/<capability>/`.
- Step 3 (`add-test-harness`) builds on them: the feature generator turns the scenarios into
  feature files, the rule check checks TEST-2, and each platform's step definitions bind the
  expressions of `openspec/STEPS.md` as written. The expression of the first case step contains
  backticks, so `openspec/STEPS.md` writes it in a code span of two backticks; the parsers of the
  harness must read that form (see the form section of `openspec/STEPS.md`).
- `openspec/STEPS.md` and the specs are trust-critical files (PROJ-3) and are approved by the
  product owner's merge (PROJ-2).

## Non-goals

- No implementation, no step definitions, no feature files and no checks: they come in step 3
  and later steps.
- No change to `spec/SPEC.md`, `spec/testdata/` or `spec/cases/` (PROJ-6); no new case in
  `spec/extra-cases/`.
- No requirement for the rules of sections 0 and 9: their own checks and the product owner's
  review cover them (TEST-2).
- No `design.md`: the change writes specifications only and makes no technical decision.
- No behaviour beyond what `spec/SPEC.md` states; where the spec is unclear, the reading taken is
  reported in the pull request (PROJ-6), not added as a new rule.

## Rules for the authors

Every author of this change's specs follows these rules, so that the specs read as one.

1. **Form.** Follow the form section of `openspec/STEPS.md` exactly. Each delta spec is
   `specs/<capability>/spec.md` with one section `## ADDED Requirements`.
2. **Every rule id.** Every rule id of your sections gets at least one requirement whose name is
   `<ID> <Title>` with the rule's own title, or `<ID> <Title>: <part>` when a long rule becomes
   several requirements. Requirement names are unique across the change.
3. **Requirement text.** At most 500 characters, containing MUST or SHALL. Quote or paraphrase the
   rule faithfully; never add behaviour the spec does not state. Keep the rule's own ids in
   brackets, such as (SHADE-12), where they help.
4. **Scenarios.** Every requirement has at least one scenario. Every example of a rule is the
   basis of at least one scenario, with its exact values and tolerances: a value without a
   tolerance matches exactly, a text in backticks exactly (DOM-35). Scenarios state concrete
   inputs and expected outputs; never "works correctly".
5. **Calculations and cases.** A requirement about a calculation names the cases of
   `spec/cases/` that prove it: its text says "Proven by the cases ref-…" (or "Proven by the case
   ref-…"), and it has exactly one case scenario per named case, named
   `Case <name> proves <ID>` (add a suffix when one requirement id has several such
   requirements), with exactly these three steps:
   `- **GIVEN** the case \`<name>\``, `- **WHEN** the case runs`,
   `- **THEN** the result of the case is as expected`. Include the cases whose `rules` list your
   rule ids. Across the change every case folder appears in at least one case scenario; the
   `domain` capability already covers 68 of the 95 cases. Still to be covered by the other
   capabilities: `ref-17`, `ref-18`, `ref-19`, `ref-20` (SUN-4, SUN-5), `ref-46` (HOR-2),
   `ref-53`, `ref-54-shade`, `ref-54-sun`, `ref-55-shade`, `ref-55-sun`, `ref-56`,
   `ref-58-overlay`, `ref-59-overlay`, `ref-65` (SHADE), `ref-63`, `ref-67` to `ref-71`, `ref-81`,
   `ref-82` (PSUN-6, PSUN-8), `ref-73-lv95` (MAP-10), `ref-74`, `ref-75`, `ref-78` and `ref-79`
   (SRCH-22, SRCH-24).
6. **Platform tags.** The tags follow the rule's scope: all three (`@android @ios @web`) by
   default; "(apps only)" gives `@android @ios`; a "Web:" sentence gives a scenario tagged `@web`
   for the web behaviour, and the app scenario of the same requirement is then tagged
   `@android @ios`; AND-* is `@android`, IOS-* `@ios`, WEB-* `@web`.
7. **Manual checks.** Whatever an automated UI or unit test cannot check hermetically on a
   platform (the device budgets of PERF marked "Check: device", real screen readers, real
   permission dialogs of an operating system, battery, a real device restart, a release build on
   a real host) is a scenario named `Manual check: …` for that platform, with concrete steps a
   person can follow on the reference device and the exact expected result. Budgets marked
   "Check: CI" are automated scenarios.
8. **Steps.** Every step text of an automated scenario matches exactly one expression of
   `openspec/STEPS.md`. Read its second section first: the simulated world every scenario starts
   in (app freshly installed, online, `Europe/Zurich`, `2025-12-21 12:00 UTC+1`, a 400 × 850 pt
   window without insets, white map tiles, flat elevation tiles at 500.0 m, an empty Photon
   answer), the clock (it moves only through steps), and how elements (test ids of UI-49), times,
   positions and tolerances are written. Arrange only what matters for the scenario, but arrange
   it explicitly whenever the default is part of what the scenario proves. A scenario that serves a
   pinned tile set of B.11 must launch inside it (`the stored last view is …` before
   `the app is launched`): launching at the Alps overview and then moving would request tiles
   outside the set, which fails the scenario (B.11). `the app is launched` needs the app not to be
   running: write `the user closes the app` before a second launch.
9. **Missing steps.** A step that `openspec/STEPS.md` lacks is added there, in the fitting
   `## Steps: …` section, as a general parameterised expression with a one-line, platform-neutral
   meaning that says exactly what to simulate or check; it must not match the same text as any
   other expression and must be implementable hermetically on all three platforms.
10. **Gaps.** Where the spec is unclear, take the reading that best fits the rest of the spec,
    write the scenario for that reading and report the gap and the reading for the pull request
    (PROJ-6).
11. **Check.** `openspec validate add-specs --strict --no-interactive` exits 0.
