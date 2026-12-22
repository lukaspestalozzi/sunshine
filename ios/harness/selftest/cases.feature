Feature: selftest-cases

@ios @QA-4
Scenario: Step 199, 200 and 201 pass for a case whose result is as expected
Given the case `ref-25`
When the case runs
Then the result of the case is as expected

@ios @QA-4 @expect-fail: there is no case `ref-0`
Scenario: Step 199 fails for a case that does not exist
Given the case `ref-0`

@ios @QA-4 @expect-fail: no step named a case
Scenario: Step 200 fails when no step named a case
When the case runs

@ios @QA-4 @expect-fail: heights_m[0]: expected 567, found 568
Scenario: Step 201 fails for a case whose result is not as expected
Given the case `selftest-wrong-height`
When the case runs
Then the result of the case is as expected
