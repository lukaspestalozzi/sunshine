# What strict validation checks in OpenSpec 2.4.1

`openspec/STEPS.md` 2.8 records what `openspec validate --all --strict --no-interactive` checked
in OpenSpec 2.3.0 and asks a generation that pins another version to repeat the experiment and
report what differs (GEN-16). This generation pins 2.4.1 (`package.json`, `pnpm-lock.yaml`).

## How it was run

On 2026-12-14, with `@fission-ai/openspec@2.4.1` and Node 22, in throwaway projects outside the
repository. Each project held `openspec/config.yaml` (`schema: spec-driven`) and one capability
file `openspec/specs/cap/spec.md` in the shape of STEPS.md 2.1, changed in one point per project;
a few projects held instead one change with an `## ADDED Requirements` delta. Each project was
validated with `openspec validate --all --strict --no-interactive`, and the exit code and
the messages were read. Under `--strict` every warning fails the run (exit 1).

## Results

| Probe | Result in 2.4.1 |
| --- | --- |
| `## Purpose` with 50 characters | passes |
| `## Purpose` with 49 characters | fails: "Purpose section is too brief (less than 50 characters)" |
| How the purpose is counted | the section's text, trimmed at both ends; line breaks inside it count, blank lines included (44 + 2 line breaks + 4 = 50 passes; 44 + 1 + 4 = 49 fails); leading or trailing spaces do not count; `°` counts one |
| Requirement text of 500 characters | passes |
| Requirement text of 501, 1000, 1001, 2000 or 2001 characters | fails: "Requirement text is very long (>500 characters)" |
| How the text is counted | as STEPS.md 2.2 says: lines trimmed, blank lines left out, joined by one line break each (two lines of 250 and 249 after trimming, with a blank line and spaces between, pass; 250 and 250 fail); `°`, `…` and `–` count one each. New: a character outside the Basic Multilingual Plane, such as an emoji, counts two (UTF-16 code units): 498 characters ending in one pass, 500 ending in one fail |
| `SHALL` or `MUST` in capitals in the text; `MUST NOT` | pass; also inside backticks and before a colon (`MUST:`) |
| Only `SHOULD`; lowercase `shall`; `MUST` or `SHALL` inside a longer word (`MUSTARD`, `SHALLOW`, `MUSTn`) | fail: "should contain SHALL or MUST" |
| `MUST` only in the requirement heading | fails, with its own message: "should contain SHALL or MUST in the requirement body, not only in the header" |
| Two requirements with the same name in a file | fails, as an ERROR (not a warning): "duplicates the requirement declared on line n" |
| Requirement without a scenario, or with a scenario heading and no body | fails: "Requirement must have at least one scenario" |
| Two scenarios with the same name | passes (not checked) |
| `- GIVEN`, `- WHEN`, `- THEN`, `- AND` in capitals | pass |
| `GIVEN` and `THEN`, or `WHEN` and `THEN` | pass (a trigger is `GIVEN` or `WHEN`) |
| No `THEN` | fails: "missing a THEN step" |
| Only `THEN` | fails: "missing a WHEN/GIVEN step" |
| `- Given`, `- When`, `- Then` | fail: "missing a WHEN/GIVEN step and a THEN step" |
| Steps in a fenced code block (in capitals) | fail, as above |
| New: steps in capitals without the leading `- ` | pass |
| New: bold keywords, `- **GIVEN** …` | pass |
| Tag line `@android @ios @web` under the scenario heading; no tag line; a malformed tag line (`@foo bar baz`) | all pass (not checked) |
| Data table lines below a step, with `\|` in a cell; also with a separator row `\| --- \|` | pass (not checked) |
| A level-5 heading inside a scenario | passes (not checked; STEPS.md 2.1 forbids it) |
| In a change: an `## ADDED Requirements` delta | the same checks: a text over 500 characters, no `SHALL`/`MUST`, and `- Given` steps fail with the same messages, prefixed with the delta's file and `ADDED "<name>"` |
| A change with no delta | fails, as an ERROR: "Change must have at least one delta", unless its `.openspec.yaml` says `skip_specs: true` |
| A project with no specs and no changes | passes: "No items found to validate." |

## Where 2.4.1 differs from STEPS.md 2.8

Nothing that STEPS.md 2.8 says passes fails in 2.4.1, and nothing it says fails passes. The
format of STEPS.md 2.1 to 2.6 therefore passes strict validation in 2.4.1 as in 2.3.0. Points
that 2.8 does not state, found here:

1. A character outside the Basic Multilingual Plane counts two towards the 500 characters.
2. A duplicate requirement name is an error, so it fails also without `--strict`.
3. The purpose is counted with its line breaks, blank lines included, unlike the requirement text.
4. Steps in capitals are recognised without the leading `- ` and with bold keywords. The scenario
   check (STEPS.md 2.7) still has to reject both, since STEPS.md 2.3 requires `- ` and a plain keyword.
5. A `SHALL` or `MUST` only in the heading fails, with its own message.
