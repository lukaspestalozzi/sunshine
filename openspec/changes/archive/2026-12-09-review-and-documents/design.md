## Context

Steps 4 to 7 built the website. 9.6 asks for a review by a reader without the generation's
context before the pull request.

## Decisions

- **The reviewer gets the spec, STEPS.md and the code, not the progress files or the gaps log**, so
  that the review is not anchored on the generation's own view.
- **Each finding is fixed or recorded** in `docs/generation/web-gaps-log.md`, and the report lists
  every finding with its status.
- **Scenario fixes that would change an expected value are not made**; they are recorded for the
  product owner (TEST-7).

## Risks

- A fix late in the generation can break scenarios that passed: the five runs of 9.6 come after
  the last fix.
