# The self-test of the element checks that need a step or a part of the world of another package of
# wave 3: step 221 (package 10) notes the text that step 222 compares, and step 118 asks the location
# part (package 07) whether the browser's location prompt is open. They pass once those packages are
# merged; before, they fail at the missing step or part.
Feature: elements-joined

@web @stage-elements-text
Scenario: An element shows the text noted before
Given the app is launched
When the text of `#details-day-length` is noted as `day`
Then `#details-day-length` shows the text noted as `day`

@web @stage-elements-text @fails-at-3
Scenario: Another element than the noted one shows another text
Given the app is launched
When the text of `#details-day-length` is noted as `day`
Then `#sunshine-headline` shows the text noted as `day`

@web @stage-elements-closed
Scenario: No dialog is shown when every dialog is closed
Given the app is launched
Then no dialog is shown
