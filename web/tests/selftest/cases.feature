# The self-test of the steps of a case scenario (openspec/STEPS.md 6.17: steps 199 to 201). A case
# runs as the case runner runs it. The case selftest-wrong-height lies in tests/selftest/cases/: it
# expects a wrong height, so that step 201 is shown to fail; only the self-test can name it.
Feature: cases

@web
Scenario: A case runs and its result is as expected
Given the case `ref-25`
When the case runs
Then the result of the case is as expected

@web @fails-at-3
Scenario: A case whose result is not as expected fails the check
Given the case `selftest-wrong-height`
When the case runs
Then the result of the case is as expected

@web @fails-at-1
Scenario: A case that does not exist fails its step
Given the case `ref-0`

@web @fails-at-1
Scenario: A case runs only once it is named
When the case runs

@web @fails-at-2
Scenario: A result is there only once the case has run
Given the case `ref-25`
Then the result of the case is as expected
