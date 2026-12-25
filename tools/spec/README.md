# tools/spec: the checks and the generator of the scenarios

Zero-dependency Node 22 ES modules that read `openspec/STEPS.md`, `spec/SPEC.md`, the cases and
the capability specs `openspec/specs/<capability>/spec.md`. They are what the product owner trusts
instead of reading the step syntax of every scenario.

**Every file in this folder is trust-critical (QA-8):** the commands, `lib/`, and the tests with
their fixtures. They are "every check" and "whatever produces the runnable scenarios", and belong
in `docs/trust-critical-files.md` as `tools/spec/**`.

## Commands

Run from anywhere; every command takes `--root <repository>` (default: the repository that holds
this folder).

| Command | What it does | Exit codes |
| --- | --- | --- |
| `node tools/spec/vocabulary.mjs [--json]` | Reads `openspec/STEPS.md` and says what it holds. `--json` prints the whole vocabulary: every step (number, pattern, section, platforms, clock, data table, timing, emulator, device tag), the types, enumerations, test ids and readable states. A platform checks its step definitions against it for completeness. | 0 read; 2 STEPS.md cannot be read |
| `node tools/spec/lint.mjs [files…]` | The format and content check for writers. Default: every `openspec/specs/*/spec.md`. One line per finding: `file:line: [code] requirement "…", scenario "…": reason`. | 0 no finding; 1 findings; 2 cannot run |
| `node tools/spec/rule-check.mjs` | The rule check of QA-1 (below). | 0; 1 findings; 2 |
| `node tools/spec/generate.mjs --platform <android\|ios\|web> --out <dir>` | The generator of STEPS.md 2.7: writes the runnable copies. | 0 written; 1 lint findings, nothing written; 2 |
| `node tools/spec/scenario-check.mjs --platform <p> --dir <dir>` | The scenario check of QA-1: fails when a copy in `<dir>` is missing, extra or different from what the generator writes now, and on every lint finding. | 0; 1; 2 |
| `node tools/spec/manual-checks.mjs [--check]` | Writes `docs/manual-checks.md` (QA-7); `--check` fails when the file is missing or differs from the specs. | 0; 1 differs, or lint findings; 2 |
| `node tools/spec/list.mjs [--platform <p>] [--rule <ID>] [--kind <behaviour\|case\|manual>] [--capability <c>] [--name <scenario>]` | Prints a JSON array of every scenario: capability, name, requirement, rule id, kind, platforms, the tags of its copy, its feature file, its case, its steps with their step numbers, and `journey`: whether it is a journey (STEPS.md 2.3), which runs on the device. For the report check and the runners (DX-2). | 0; 1 lint findings, nothing listed; 2 |
| `node --test tools/spec/test/` | The tests of these tools (about 10 s). | 0 pass |

Exit code 2 always means that the command itself could not run (a wrong argument, or a
`STEPS.md` or `SPEC.md` that cannot be read as what it is): never a verdict on the specs.

## The vocabulary (`lib/steps-doc.mjs`, `lib/pattern.mjs`, `lib/types.mjs`)

- Section 6 is read row by row. A row whose number, pattern, S cell or On cell cannot be read, a
  number used twice or retired, the same pattern twice, a parameter that section 3 does not define,
  a table step whose columns cannot be read: each fails the load, and all problems are listed.
- The notation of 3.1 (`{type}`, `a/b`, `( … )`, a final `:`) is implemented in `lib/pattern.mjs`.
  A step text matches a pattern only as a whole, and every reading is tried.
- The types of 3.2, the points of 3.5 and the requests of 3.6 are written by hand in
  `lib/types.mjs`. The enumerations of 3.3 are read from the document (their values in backticks,
  and a remark `(iOS)`, `(web)`, `(apps)` or `(…; not on iOS)` as the platforms of a value), except
  `{count}`, `{insets}`, `{work}`, `{computation}` and `{region-state}`. The named positions (3.7),
  the works (6.16), the test ids (10.2), the emulator steps (4.8) and the tile
  sets (`spec/testdata/SETS.md`) are read from the documents. At every load the document is compared
  with what is written by hand; a difference fails the load and says where.
- "No step text matches two patterns" (3.1) is tested at every load: sample texts of each pattern,
  with each alternative, each optional part and several values of each parameter, must match their
  own pattern, in one reading, and no other. This finds overlaps; it is not a proof. The lint also
  reports a step of a scenario that matches two patterns (`step-ambiguous`).
- A run that adds a step (STEPS.md 7.5) with the existing types needs no change here; a table step
  must say `Column(s) …` with its columns in backticks. A step with a type of its own, with a
  `{tolerance}`, or a new device tag fails the load until these tools are taught to read it.

### Readings where section 3 leaves room

| Type | Reading |
| --- | --- |
| `{text}`, `{label}` | One or more characters other than a backtick, in backticks. |
| `{target}` | As `{text}`; one that starts with `#` must be a listed test id, `<n>` a number from 1 without leading zeros, `<option>` lower-case letters, digits and single hyphens. |
| `{n}`, `{zoom}` | Digits, optionally `.` and digits, optionally `-` or `−` in front. No range is checked. |
| `{position}` | Unsigned degrees, latitude up to 90, longitude up to 180, written exactly `<lat>° N, <lon>° E`; or a name of 3.7. |
| `{duration}` | Unsigned; `day` and `days` both with any number. |
| `{time}`, `{clock}` | Two-digit hour 00 to 23; `24:00` is refused. Offset `UTC`, `UTC+h` or `UTC+h:mm`, h from 0 to 14 without a leading zero, with an ASCII `-`. |
| `{date}` | A date of the calendar. |
| `{zone}` | An id that this Node's ICU knows, in its own letter case. |
| `{key}` | `z/x/y`, z up to 24, x and y below 2^z. |
| `{zooms}` | Whole numbers; `a to b` needs a < b. |
| `{colour}` | `#` and six upper-case hexadecimal digits, as the spec writes colours. |
| `{tolerance}` | Unsigned, only the five forms of 3.2, and only the form that fits the step's value (`TOLERANCE_KINDS` in `lib/steps-doc.mjs`). |
| `{text-list}`, `{target-list}` | One item or more. |
| `{count}`, `{region-state}` | Whole numbers; `incomplete at` 0 to 99. |
| `{insets}` | Each side at most once, in any order. |

Constraints from a step's own row (`STEP_CONSTRAINTS`): step 17 a whole number of KiB; step 44
positive numbers, insets only on the web; step 86 one of the keys it names; step 211 a whole
number from 10; step 216 `Chromium`, `Firefox` or `WebKit`; steps 211, 212 and 216 before the
first launch.

## The lint

Fails on everything that STEPS.md section 2 forbids: the shape of the file (title, purpose of 50
characters, headings, blank lines, tabs, trailing white space, code blocks, HTML, `Background`,
`Scenario Outline`, `Examples`); requirement headings, duplicate names, text without `SHALL` or
`MUST`, text over 500 characters counted as 2.2 says, lists, bold labels and tables in the text;
scenario headings, duplicate names in a file, the tag line, the keywords and their order, anything
in a scenario that is no step or data table line; the shape of data tables and their columns; a
step that does not match exactly one pattern, or whose parameters are not written as their types
say; an unknown test id; a step or an enumeration value on a platform where it is not available; a
tag outside the requirement's scope, as far as the scope follows from the id (REG, SITE, ANDROID,
APPLE) or from a text that starts with `Apps:`, `Web:`, `Android:` or `iOS:`; a case scenario that
is not exactly the three steps of 2.5 or names no existing case; two device tags of one kind; a journey (2.3) for
the website, in a requirement with the website in its scope or with a step of 6.16, and another
Android scenario with a step that needs the emulator (4.8).

A manual check (2.6) keeps the whole format; its steps need not match a pattern and are exempt
from the platforms of the steps they match. A delta spec of an OpenSpec change (`## ADDED
Requirements`, `## MODIFIED Requirements`) is linted when its file is given; `## REMOVED` and
`## RENAMED` sections are not read.

Readings of section 2: a `GIVEN` after a `WHEN` or `THEN` fails; the last scenario of a file may be
followed by no or one blank line; a requirement text may hold single blank lines; a backslash in a
cell that does not write `\|` fails, because Gherkin would read it as an escape in the copy.

### What the lint does not check

Checkers must still judge these:

- whether a requirement's text says what its rule says, and whether a scenario tests it; expected
  values, tolerances taken from the rule, and whether the steps make sense in their order;
- the scope of a requirement whose rule, sentence or parenthesis is marked "(apps)", "(web)" or
  names one platform, unless its id or the start of its text says so; whether a `Web:` part leaves
  `@android @ios` on what it replaces; whether a scenario with fewer tags than its scope has a
  step that justifies it;
- sentence case of scenario names; the wording of manual checks, and that a manual check stands
  for no missing step;
- the content of data table cells (the parts of step 21, the settings of step 33, `<placeholders>`
  of step 103) and whether a table has the rows it needs;
- open texts: any `{text}`, a visible-text `{target}`, the placeholders `<version>`, `<origin>`;
  whether a test id exists on the scenario's platforms (its On column) or on the current screen;
- numbers that must be whole or in a range where only the step's prose says so (steps 66, 73, 154,
  174, 175, 258, 260), and `is/are`, `has/have`, `request/requests` agreeing with their subject;
- what a step's meaning asks of its place: "before the launch", "while the app is closed", a held
  drag before step 71; that a time occurs exactly once on its date; that a named tile lies in the
  scenario's tile sets;
- steps that an engine other than Chromium supports (step 216), and emulator steps that the
  Android definitions name beyond the list of 4.8.

## The rule check

Fails when: a rule of sections 1 to 6 of `spec/SPEC.md`, apart from 4.2, has no requirement whose
name starts with its id; a requirement's name starts with an id that the spec does not have, or
with one of section 0, 4.2 or 7; a requirement's title is not the rule's title, optionally followed
by ` – <aspect>`; no requirement of a rule carries the plain title, or two requirements share a
name; a requirement has no scenario; a scenario names no platform; a requirement whose scope
follows mechanically has no scenario or manual check for one of its platforms; a case of
`spec/cases/` or `spec/extra-cases/` proves a rule (its `rules` field) for which no requirement
has a case scenario that names it, or is named by no case scenario at all; the specs have lint
findings. Rules are read from the pattern `**ID Title.**` at the start of a line.

It does not check that a requirement of a rule without a readable scope covers every platform,
nor that each example of a rule is the basis of a scenario.

## The generator

`<out>/<capability>.feature` for every capability that has at least one scenario tagged for the
platform; a capability without one gets no file. Other `*.feature` files in `<out>` are deleted;
other files are left alone. The file is written without indentation:

```gherkin
# Generated by tools/spec/generate.mjs from openspec/specs/<capability>/spec.md for <platform>. Do not edit.
Feature: <capability>

@android @ios @web @VIEW-6 @window-820x1180
Scenario: <Name, exactly as written>
Given <step text, exactly as written>
| a data table line | without its indentation |
When …
```

- Scenarios stand in the order of the spec file, one blank line before each; manual checks are
  left out; no `Rule:` grouping.
- The tag line: the scenario's platform tags as written, then `@<ID>`, `@case`, `@timing`,
  `@journey`, `@android-<n>`, `@no-play-services`, `@browser-<engine>`, `@window-<w>x<h>` (step 44 before the
  first step 51 or 52, or in a scenario without a launch), `@emulator`. The device tags are written
  in every platform's copy; a runner ignores those that mean nothing to it (2.7).
- The output depends only on the spec files and `STEPS.md`.

The scenario check compares the `*.feature` files directly in `<dir>` byte for byte; it does not
look into subfolders, and it does not check that a platform's runner runs the files.

## Tests

`node --test tools/spec/test/` (Node 22 loads the folder through `test/index.js`, which imports
every `*.test.mjs`). `test/fixtures/valid/` is a small correct capability; each failure class is
that fixture with one change, named in the test. The complete examples of STEPS.md section 8 and
of 2.5 are read from STEPS.md itself and must pass the lint.
