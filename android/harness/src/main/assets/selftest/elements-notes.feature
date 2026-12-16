Feature: selftest-elements-notes

  # Step 222 (package 11) against the stub. It reads the texts that step 221 notes, which package
  # 10 defines: until that package is merged these scenarios fail at step 2 with its `NotYet`.

  @android @stage-elements
  Scenario: Step 222 compares a text with the text noted earlier
    Given the app is launched
    When the text of `#sun-state` is noted as `state`
    Then `#sun-state` shows the text noted as `state`

  # fails with: `#now-button` shows `Now`, expected the text noted as `state`: `Sun for 2 h 15 min until 16:42`
  @android @stage-elements @fails-at-3
  Scenario: Step 222 fails on another text
    Given the app is launched
    When the text of `#sun-state` is noted as `state`
    Then `#now-button` shows the text noted as `state`
