# Tasks

Recorded after the work: every task is done, with the verification as it was run in the run.

## 1. Vocabulary

- [x] 1.1 Write `openspec/STEPS.md` 1.0 and the scenario format (merge 7330545). Verified: read by
  the 13 writers; no writer wrote a step of its own.

## 2. Requirements and scenarios

- [x] 2.1 13 writers, one per section, write the requirements and scenarios of their rules.
  Verified: `openspec validate --all --strict` passes; at the end of 2b 31 files, 695 requirements,
  1845 scenarios (progress record, step 2b).
- [x] 2.2 7 checkers fix the defects they find. Verified: about 200 defects fixed (counts per
  checker in the findings log); `openspec validate --all --strict` passes after each merge.
- [x] 2.3 Completion agent adds the steps the writers needed (STEPS.md 1.1: steps 202–250, 79
  scenarios); a final checker reviews them. Verified: 16 further defects fixed; the scenario
  check and the rule check pass.

## 3. Final state

- [x] 3.1 Freeze the scenarios (b01fd42). Verified at that commit: 701 requirements, 1936
  scenarios (1889 automated: android 1650, ios 1589, web 1544; 47 manual checks; 239 case
  scenarios); all checks pass (progress record, "Scenarios final").
- [x] 3.2 Log the findings of the writers and checkers. Verified: `docs/generation/web-findings.md`
  has a section per writer and checker, each item marked C, G or D.
- [x] 3.3 Update `docs/roadmap.md` (row 1). Verified: done in this record.
