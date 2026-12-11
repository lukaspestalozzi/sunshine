# Spec Delta

## MODIFIED Requirements

### Requirement: TIME-8 Time tape steps
The time of day MUST be chosen on a time tape: a horizontal scale of the selected day that moves under a fixed needle at its horizontal centre; the selected time is the time under the needle, except during a drag (TIME-10) and after the day's last step (TIME-11). The tape MUST cover the selected day (DOM-17) in the day's steps (DOM-19, REF-22) of size s: while `Sun & shade` is selected, at any zoom, the `Sun & shade` step of the shade resolution (SHADE-15); while `Off` is selected, 5 min.

#### Scenario: With Off the tape has 5-minute steps over the selected day
@android @ios @web
- GIVEN the app is launched
- THEN the strip has 288 steps of 5 min
- AND the time under the needle is 12:00
- WHEN the user selects the date 2025-03-30
- THEN the strip has 276 steps of 5 min
- WHEN the user selects the date 2025-10-26
- THEN the strip has 300 steps of 5 min

#### Scenario: With Sun & shade the tape has the step of the shade resolution, also below zoom 11
@android @ios @web
- GIVEN the stored settings are:
  | setting          | value |
  | Shade resolution | Fast  |
- AND the app is launched showing Interlaken at map zoom 10
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the strip has 144 steps of 10 min
- WHEN the user selects the date 2025-10-26
- THEN the strip has 150 steps of 10 min
- WHEN the user taps `#overlay-option-off`
- THEN the strip has 300 steps of 5 min

#### Scenario: Day window and its steps on an ordinary winter day
@android @ios @web
- GIVEN the case `ref-22-winter`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Day window and its steps on the day the clocks go forward
@android @ios @web
- GIVEN the case `ref-22-spring-forward`
- WHEN the case runs
- THEN the result of the case is as expected

#### Scenario: Day window and its steps on the day the clocks go back
@android @ios @web
- GIVEN the case `ref-22-fall-back`
- WHEN the case runs
- THEN the result of the case is as expected
