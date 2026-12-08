# The form of requirements, scenarios and steps

The feature generator, the rule check and the report check (TEST-1, TEST-2, TEST-7) read
`openspec/specs/*/spec.md` and `openspec/STEPS.md` by the form below. `openspec/STEPS.md` repeats
this form in its first section; that copy is the normative one once it exists.

## Specs

- One capability per folder: `openspec/specs/<capability>/spec.md`, in OpenSpec's format:
  `# <capability> Specification`, `## Purpose`, `## Requirements`.
- A requirement is a level-3 heading `### Requirement: <ID> <Title>`, where `<ID>` is a rule id
  of sections 1–8 or Appendix A of `spec/SPEC.md` (e.g. `HOR-6`) and `<Title>` is the rule's
  title, optionally followed by `: <part>` when a long rule is split into several requirements
  (e.g. `### Requirement: UI-14 Compact layout: top column`). Requirement names are unique.
- The requirement's text follows the heading: at most 500 characters, containing MUST or SHALL
  (OpenSpec's strict validation).
- A scenario is a level-4 heading `#### Scenario: <name>` under its requirement, followed only by
  bullet lines. Scenario names are unique within a capability.
- The first bullet is the platforms: `- **PLATFORMS** @android @ios @web` (one, two or all
  three tags, in this order).
- Then the steps, one per bullet: `- **GIVEN** <text>`, `- **WHEN** <text>`, `- **THEN** <text>`,
  `- **AND** <text>`, `- **BUT** <text>`. The first step is GIVEN, WHEN or THEN.
- Every step text of an automated scenario matches exactly one step of `openspec/STEPS.md`.
- A scenario whose name starts with `Manual check:` is a manual check (TEST-8). Its steps are
  free text for a person; they need not match `openspec/STEPS.md`. It is not generated into a
  feature file and is listed in `docs/manual-checks.md`.

## Steps (`openspec/STEPS.md`)

- Each step is a bullet line of the form ``- `<expression>` — <meaning>`` inside a section whose
  heading starts with `## Steps`. `<expression>` is a Cucumber Expression without the keyword,
  e.g. ``- `the device's time zone is {string}` — …``.
- Parameter types: `{string}` (text in double quotes), `{int}`, `{float}`, `{word}` (a run of
  non-space characters). No other parameter types, no optional text, no alternatives, so that
  every platform's step library can bind the expressions as written.
- The literal text of an expression avoids the characters `(`, `)`, `/`, `{`, `}` and `\`, which
  Cucumber Expressions treat as special; such characters belong inside `{string}` values.
- No two expressions can match the same step text.
