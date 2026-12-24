# The test report

Every run of a platform's tests writes a report of every scenario and case with its result, and
the report check compares it with what the platform must run (QA-3). This document defines the
report's format, how the partial reports of parallel jobs are merged, what the report check does,
and what each platform's generation does to produce and check its report.

The code that decides is `tools/checks/lib/report.mjs` (the format) and
`tools/checks/report-check.mjs` (the check); `tools/checks/README.md` describes the commands.

## 1 Reading a report

A report is one JSON file. Its `scenarios` and `cases` each hold one entry per test:

```sh
# the verdict, with every failed test and why it failed
node tools/checks/report-check.mjs --platform web --report <file>
# the failed scenarios with their failing step
jq '.scenarios[] | select(.result == "failed") | {capability, name, failedStep}' <file>
# the failed cases with each value that differs
jq '.cases[] | select(.result == "failed")' <file>
# the slowest scenarios
jq -r '.scenarios | sort_by(-.durationMs)[:10][] | "\(.durationMs) ms  \(.capability): \(.name)"' <file>
```

On CI, the job that checks a platform's report writes the verdict to its summary and keeps the
report, with the screenshots and traces of failed scenarios, as an artifact (DX-5).

## 2 The format

```json
{
  "format": 1,
  "platform": "web",
  "commit": "3489736c98b89ff74747edd2993c725577c22713",
  "parts": ["cases", "shard-1", "shard-2", "timing"],
  "scenarios": [
    { "capability": "map-screen", "name": "A double tap zooms in by one level about the tapped point",
      "result": "passed", "durationMs": 812 },
    { "capability": "selected-location", "name": "The altitude is shown in whole metres",
      "result": "failed", "durationMs": 1930,
      "failedStep": { "index": 3, "text": "`#altitude` shows `Altitude 568 m`",
                      "message": "found `Altitude 567 m`" },
      "artifacts": ["artifacts/selected-location-altitude/trace.zip"] },
    { "capability": "sun-and-sunshine", "name": "Interlaken has two sun periods on 21 December",
      "result": "failed", "durationMs": 95,
      "failedStep": { "index": 3, "text": "the result of the case is as expected",
                      "message": "periods differs" } }
  ],
  "cases": [
    { "name": "ref-1", "result": "passed", "durationMs": 2 },
    { "name": "ref-60", "result": "failed", "durationMs": 95,
      "values": [ { "field": "periods", "expected": [["10:09", "14:51"], ["15:11", "15:52"]],
                    "actual": [["10:16", "14:51"], ["15:11", "15:52"]],
                    "tolerance": { "boundary_minutes": 5, "sliver_minutes": 5 } } ] }
  ]
}
```

| Field | Type | Meaning |
| --- | --- | --- |
| `format` | `1` | The version of this format. |
| `platform` | `"android"`, `"ios"` or `"web"` | The platform that was tested. |
| `commit` | 40 (or 64) lower-case hexadecimal digits | The commit that was tested: `git rev-parse HEAD` where the tests ran. |
| `parts` | array of names, at least one | The runs whose results the file holds (section 4). A name is lower-case letters, digits, `.`, `_` and `-`. |
| `scenarios` | array | One entry for each scenario that ran. |
| `cases` | array | One entry for each case that ran. |

A scenario:

| Field | Type | Meaning |
| --- | --- | --- |
| `capability` | string | The scenario's capability: its folder in `openspec/specs/`. |
| `name` | string | The scenario's name, exactly as written. Capability and name identify a scenario (`openspec/STEPS.md` 2.3). |
| `result` | a result (section 3) | |
| `durationMs` | number, 0 or more | How long the scenario ran, in milliseconds. CI balances its shards with it (DX-4). |
| `failedStep` | object; required when `failed`, allowed when `retried`, else forbidden | The failing step (DX-5): `index`, its position among the scenario's steps, from 1; `text`, the step's text exactly as written, without its keyword; `message`, why it failed. A failure of the checks of every scenario (`openspec/STEPS.md` 4.7) names the step during which it was found, or the last step. |
| `message` | string, optional | Anything else worth reading, such as why a scenario was skipped. |
| `artifacts` | array of paths, optional | The screenshot and the trace kept for a failed scenario of the user interface (DX-5), as paths in the CI artifact that holds the report. |

A case:

| Field | Type | Meaning |
| --- | --- | --- |
| `name` | string | The case's folder in `spec/cases/` or `spec/extra-cases/`. |
| `result` | a result (section 3) | |
| `durationMs` | number, 0 or more, optional | |
| `values` | array; allowed only when `failed` or `retried` | Each value that failed (DX-5, `spec/cases/README.md` 2.8): `field`, its name in `[expected]`, with an index where a list's element failed (`periods[0][0]`); `expected`; `actual`, `null` when it could not be computed; `tolerance`, as the case gives it for the field, `0` or `"exact"` when it gives none. All three are required and may be any JSON value. |
| `message` | string, optional | Why the case failed without a comparison: an unknown kind, a malformed case, a tile outside its sets, a request to the network. |

A failed case has `values` with at least one entry, or a `message`, or both.

A case runs once, in the case runner. The report lists it among the `cases`, and each case
scenario that names it among the `scenarios`, with the same result (`openspec/STEPS.md` 2.5); a
failed case scenario names its third step, `the result of the case is as expected`, as the failing
one. Manual checks (QA-7) are never in a report.

The reader refuses a report with an unknown field anywhere, an unknown result, a missing required
field, or an entry that it holds twice. A new field needs a change of
`tools/checks/lib/report.mjs`, which is trust-critical.

## 3 Results

Only `passed` and `failed` are results of a test that ran as written. The other four exist so
that a writer has a word for what its test framework did; the report check fails on each (QA-3).

| `result` | Means | What frameworks call it |
| --- | --- | --- |
| `passed` | Every step ran, once, and passed. | |
| `failed` | The test ran and failed. | A failed assertion, an error, a time limit, an undefined or ambiguous step, an app that ended (`openspec/STEPS.md` 4.7), a case of an unknown kind. |
| `skipped` | The test was selected and did not run, or not to its end. | skip, ignore, disabled, an assumption that did not hold, a step that was skipped although no earlier step failed. |
| `pending` | The test is marked as not written yet. | pending, todo, fixme. |
| `expected-to-fail` | The test is marked as expected to fail, whatever it then did. | xfail, expected failure, `test.fail`, known issue. |
| `retried` | The test ran more than once in this run, whatever its last attempt gave. | retry, rerun, flaky. |

The report writer maps every outcome that its framework can give to one of the six. An outcome it
does not know is written as the framework's own word, which the reader refuses, so that nothing
is turned into `passed` by default. A scenario that is not selected at all (another platform's, a
manual check) is not written.

## 4 Parts and their merge

The scenarios run in parallel shards, the timing scenarios in their own serial job (DX-4,
BUDGET-2), and the cases in the fast job of every push (DX-3). Each such run writes a partial
report: a file in the format above that names itself in `parts` (for example `["shard-2"]`) and
holds only what it ran.

```sh
node tools/checks/merge-reports.mjs --out <report.json> <part.json> [<part.json> …]
```

- Every part must be a report in the format, of the same `platform` and `commit`.
- A part's name must be in one file only: the same part given twice does not merge.
- An entry that two parts hold with the same result is kept once, as the part whose name sorts
  first holds it. With different results the merge fails: a failure is not replaced by a second,
  green run.
- The merged report names all its parts and holds the scenarios sorted by capability and name
  and the cases by name, so the same parts give the same file in any order.
- Exit codes: 0 merged and written; 1 the parts do not merge (each reason on a line), nothing is
  written; 2 a wrong argument.

The merge only joins. Whether the result is complete is the report check's verdict: a shard that
wrote no part leaves its scenarios missing.

## 5 The report check

```sh
node tools/checks/report-check.mjs --platform <android|ios|web> --report <file>
     [--in-process <file>] [--only cases] [--commit <id>] [--summary <file>]
```

It compares the report with the platform's scenarios in `openspec/specs/` (every scenario tagged
with the platform, as `node tools/spec/list.mjs --platform <p>` lists them, without the manual
checks) and with its cases (every folder of `spec/cases/` and `spec/extra-cases/` whose
`platforms` field names the platform or is absent).

| Exit code | Verdict | When |
| --- | --- | --- |
| 0 | complete | Every scenario and case is in the report once, each `passed`, and nothing else is. |
| 3 | complete, but red | As 0, but at least one test `failed`. Each is printed with its failing step, or with each value's expected and actual value and tolerance. The code follows the spec and a red test stays red (QA-2). |
| 1 | incomplete | A finding below. Each is printed with its entry; failed tests are printed too. |
| 2 | could not run | A wrong argument; specs with lint findings; a case whose `platforms` cannot be read or whose name is in both case folders; no commit to compare with. |

The findings of exit code 1, as printed in brackets:

| Finding | Meaning |
| --- | --- |
| `invalid` | The report is missing, is not JSON or is not in the format (section 2). |
| `platform`, `commit` | The report is of another platform, or of another commit than the one checked: `--commit`, by default `HEAD` of the repository. |
| `missing-scenario`, `missing-case` | A scenario or case of the platform is not in the report. |
| `extra-scenario`, `extra-case` | The report holds an entry that is no scenario or case of the platform: unknown, a manual check, or another platform's. |
| `skipped-…`, `pending-…`, `expected-to-fail-…`, `retried-…` (`-scenario` or `-case`) | The entry did not run as written (section 3). |
| `case-result` | A case scenario's result differs from its case's. |
| `case-scenario` | A case scenario names a case that is no case of the platform. |
| `failed-step` | `failedStep` names a step that the scenario does not have at that position. |
| `runs-differ` | With `--in-process`: the two reports hold the scenario with different results. |

`--only cases` checks the report of the case runner alone: every case of the platform, and of the
scenarios exactly the case scenarios. `--summary <file>` appends the verdict as Markdown to the
file. The check has no option that accepts a finding.

`--in-process <file>` checks the two runs of a pull request on an app (DX-4, `openspec/STEPS.md`
4.8). `--report` is then the report of the run on the device, and `<file>` the report of the run
without one (Android: the JVM's merged parts).

- A scenario must be in the device's report. Only a scenario that is no device scenario, no
  timing scenario and no case scenario may be in the in-process report alone. A device scenario
  that only the in-process report holds is `missing-scenario`: the in-process result does not
  count for it. Which scenarios are device scenarios says `device` in the listing of
  `node tools/spec/list.mjs`.
- A scenario in both reports has one result, else it is `runs-differ`. The in-process report may
  hold device scenarios; they are compared and are not extra.
- Every other finding applies to the entries of both reports; those of the in-process report are
  marked `(in-process)`. A case counts from `--report` alone.
- A failed test of either report makes the verdict red. The verdict says how many scenarios'
  results come from each report.

Without `--in-process`, on a platform that has device scenarios, the check also names the failed
scenarios that are no device scenarios on their own, in its output and in the summary: no pull
request ran them on the device, so they show what the device steps miss. The exit code is the
same.

## 6 What each platform's generation does

1. **Write the report from the platform's own test code.** The scenario runner and the case
   runner write the parts; nothing shared writes them. The code that does is trust-critical: list
   its paths under "Report writer" in `docs/trust-critical-files.md`. It takes the capability from
   the feature file's `Feature:` line and the name from the `Scenario:` line of the runnable
   copies (`tools/spec/generate.mjs`), the commit from `git rev-parse HEAD`, and maps the
   framework's outcomes as section 3 says. The test configuration sets no retries.
2. **The fast job, on every push (DX-3, DX-4).** The case runner writes the part `cases`, with
   the cases and their case scenarios, and the job runs
   `node tools/checks/report-check.mjs --platform <p> --report <cases.json> --only cases`.
3. **The full jobs, for pull requests and `main` (DX-4).** Each shard writes `shard-<n>`, the
   serial timing job writes `timing`, and each uploads its part as an artifact also when its
   tests fail. A shard leaves the case scenarios out (tag `@case`) and the timing scenarios
   (tag `@timing`) to their jobs. A last job per platform, which runs also when a job before it
   failed, downloads the parts, merges them and checks the merged report:

   ```yaml
   report-web:
     name: Web test report (QA-3)
     if: ${{ !cancelled() && (github.event_name == 'pull_request' || (github.event_name == 'push' && github.ref == 'refs/heads/main')) }}
     needs: [web-cases, web-scenarios, web-timing]
     runs-on: ubuntu-latest
     timeout-minutes: 5
     steps:
       # checkout and .github/actions/setup-tools, as in every job; then the parts:
       - uses: actions/download-artifact@<sha> # <tag>
         with: { pattern: web-report-part-*, path: parts, merge-multiple: true }
       - name: Merge the parts
         run: node tools/checks/merge-reports.mjs --out web-test-report.json parts/*.json
       - name: The report is complete (QA-3)
         id: report
         run: |
           code=0
           node tools/checks/report-check.mjs --platform web --report web-test-report.json \
             --summary "$GITHUB_STEP_SUMMARY" || code=$?
           echo "code=$code" >> "$GITHUB_OUTPUT"
           [ "$code" -eq 0 ] || [ "$code" -eq 3 ]
       - name: Every test passed (QA-2)
         run: test "${{ steps.report.outputs.code }}" -eq 0
       # upload web-test-report.json as an artifact, with `if: always()`
   ```

   An incomplete report fails the step "The report is complete"; a complete report with failed
   tests passes it and fails "Every test passed". The jobs of one workflow run check out the same
   commit, so the parts and the check agree on `commit`.
4. **The local check (GEN-9).** The platform's steps in `scripts/verify-local.sh` run the same
   commands in the same order: the tests that write the parts, the merge, the report check. An
   exit code other than 0 fails the step.
5. **Android.** Which run counts says `openspec/STEPS.md` 4.8 (change `test-tiers`). On `main`
   the emulator runs every scenario, and its merged report is the platform's: the job
   `report-android` checks it as point 3 says. In a pull request the emulator runs the device
   scenarios, the timing scenarios and the cases, and the JVM run gives the result of every other
   scenario: `report-android` merges the emulator's parts and the cases into the device's report
   and the JVM's parts into the in-process report, and runs the report check with `--in-process`.
   The JVM run leaves the `@emulator` scenarios out, so its report alone is never complete; its
   own job checks it with `android/scripts/verify-jvm-report.mjs`. Every scenario on the emulator
   runs from the driver, outside the app's process (change `emulator-driver`). A failed test
   fails its job, and the report check's two steps follow: "The report is complete", then "Every
   test passed". No list excuses a failed test.
6. **Runs of one scenario or one case (DX-2)** write a report like any other run; it is not
   complete and is not checked.

7. **iOS.** The driver `sunshine-test` (`ios/Sources/SunshineHarness/Report/`) writes the parts to
   `ios/reports/` after every scenario, so an end of the driver loses one scenario at most.

   | Part | Written by | Checked by |
   | --- | --- | --- |
   | `cases` | `node ios/scripts/run.mjs cases`, on Linux | `report-check.mjs --only cases` |
   | `shard-<n>` | `node ios/scripts/run.mjs sim scenarios --shard <n>/<count>`, on the simulator | after the merge, `report-check.mjs`: this report is the platform's (QA-3) |
   | `process-<n>`, `devices-<window>`, `restarts`, `timing` | `node ios/scripts/run.mjs sim process`, `sim devices`, `sim restarts`, `sim timing` | with the shards: they are parts of the same report |
   | `ios27` | `sim scenarios --runtime 27`, the scenarios of `ios/harness/ios27.txt` on the newest iOS | `node ios/scripts/verify-ios27-report.mjs <part>`; not merged, because the report holds a scenario once |
   | `cases-simulator` | `sim cases` | `report-check.mjs --only cases`, by the command itself; not merged |
   | `model`, `model-shard-<n>` | `node ios/scripts/run.mjs scenarios`, on Linux without a simulator | `node ios/scripts/verify-model-report.mjs <parts>`; never merged into the platform's report |
   | `targeted`, `targeted-…` | a run of one rule, scenario or capability, or of what failed | not checked (point 6) |
   | `selftest` | `node ios/scripts/run.mjs selftest` on the model; `sim selftest` on the simulator, on CI in two parts (`--shard <n>/2`) | by itself: it fails unless every scenario of `ios/harness/selftest/` ends as its tag says; an expected failure is written as `passed`; not merged |

   - A scenario that the device cannot run is `skipped` with the message `not run: <reason>`, and so
     never counts as passed. On the model the reason names the step and its row in
     `ios/harness/steps/*.json`, which says what the step needs of the simulator (design D6.6 of the
     change `ios-app`). `verify-model-report.mjs` fails when a scenario is missing, ran although a
     step of it needs the simulator, or was not run without such a reason; its exit codes are those of
     section 5.
   - The job `report-ios` merges `cases`, the shards, `process`, `devices`, `restarts` and `timing` into
     `ios-test-report.json` and checks it, and checks `ios27` on its own. It fails while
     `ios/harness/ci.json` has a job switched off, and names the job (`ios/scripts/ci-plan.mjs --all`).
   - The simulator has iOS 26.5 on a `macos-26-intel` runner with Xcode 26.6 (`ios/.xcode-version`,
     `ios/harness/simulators.json`). The timing scenarios measure real time on that Mac; each takes
     the median of 5 runs (spike S6). They do not show that a budget holds on an iPhone. The part
     `ios27` alone comes from iOS 27, on an `xcode-27` runner.
   - Some steps are simulated because the simulator cannot perform them (GEN-19): the network, the
     time zone, positions, approximate access, low storage, the background download, closing the app
     and others. A scenario that uses one passes or fails like any other, so its result does not show
     the simulation. The full list, with what the harness reads in the app instead of on the screen and
     what stays unproved, is design D6.6 of the change `ios-app`; `ios/README.md`, "What the simulator
     cannot show", has it shorter.
   - The `message` of every scenario that ran holds the device and the seed of the order:
     `--seed <n>` repeats the order.
   - What a scenario left behind in the app's process, such as a timer or a request, is a line of
     `<part>.notes.txt` beside the report. It fails no scenario: the next one runs in a new process.
   - The files under `ios/reports/` are not committed. `node ios/scripts/weights.mjs <reports>`
     writes the durations to `ios/harness/weights.json`, by which the shards are balanced;
     `node ios/scripts/shards.mjs --count <n> --program <sunshine-test>` proves that every scenario
     is in exactly one shard.

The harness proof that a scenario missing from a report fails the check (GEN-13 point 2) is the
test "harness proof (GEN-13 point 2): a scenario missing from a report fails the report check" in
`tools/checks/test/harness-proof.test.mjs`.
