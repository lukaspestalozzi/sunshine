## 1. Probe

- [x] 1.1 `emulator-probe-lifecycle.sh`; ran on API 37 and 31 in a temporary job (run 50473317180); findings in the design.

## 2. Phases

- [x] 2.1 The checkpoint: what D3 lists, written and read as JSON with the parcelled bundle; a part that cannot be carried fails by name.
- [x] 2.2 `ScenarioOnDevice` and `ScenarioRun`: the status `phase`, the resume from `sunshine.resume`, the rest of an interrupted step.
- [x] 2.3 `emulator-run.mjs`: the host's part (D5), the check for a start outside the harness, the phases joined into one entry; its tests.

## 3. Real ends

- [x] 3.1 Step 26: a held location permission withdrawn after the launch ends the process (D4).
- [x] 3.2 Step 54 with a grant once held ends the phase; the host waits for the platform.
- [x] 3.3 Step 209: the update APK (D6) and the phase.

## 4. Known limits and STEPS.md

- [ ] 4.1 `android/known-limits.json`: the four entries removed; with the list empty, the gate removed (file, `known-limits.mjs`, CI, verify script, CLAUDE.md).
- [ ] 4.2 STEPS.md 1.6: the bullet of 4.8 and the changelog row (D7).

## 5. Verification

- [ ] 5.1 Targeted CI runs: my-location, the scenarios with step 209; the self-tests of steps 29 and 209 in a temporary job.
- [ ] 5.2 CI on the draft pull request passes.
