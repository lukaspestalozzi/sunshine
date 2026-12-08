# Step proposals: location-search-settings

Steps that the capabilities `my-location`, `place-search`, `settings`, `about` and `debug-info`
need and that `openspec/STEPS.md` lacks. A later merge moves them into `openspec/STEPS.md`.

## Steps: text fields and links

- `the placeholder of {string} is {string}` — The text field is empty and shows exactly this
  placeholder text (SRCH-3).
- `the text field {string} is empty` — The text field holds no text; a placeholder it shows does
  not count as text.
- `the user taps the link {string} in {string}` — Taps the link whose visible text is this text
  inside the element (links inside attribution lines have no test ids, UI-49).
- `the text of {string} does not contain {string}` — The element's visible text does not contain
  this text.

## Steps: order on a page

- `{string} lies above {string}` — The first element's visible bounds end at or above the top of
  the second element's visible bounds, both measured in the coordinates of the content they
  scroll with, also when one of them is scrolled out of view.

## Steps: storage faults and browser features

- `the saved places cannot be removed` — From now on, every attempt of the app to remove saved
  places or saved answers from its storage (web: the browser's storage for the site) fails, and
  the stored places and answers stay as they are (SRCH-29).
- `the browser offers no screen wake lock` — Web: before launch, the browser offers no Screen
  Wake Lock API to the page (SET-7).

## Steps: debug box

- `line {int} of {string} matches the pattern {string}` — The element's line of this number, as
  `line {int} of {string} is {string}` counts it (for the debug box: its value line), equals this
  text in which `<n>` stands for a whole number of ASCII digits, `<d>` for a number (an optional `-`,
  digits, an optional dot and decimals) and `<t>` for a duration as DEBUG-3 writes it (`<n> ms`
  with n below 10000, or `<s> s` with one decimal and s at least 10.0); every other character
  matches itself.
- `the number in line {int} of {string} is {float} within {float}` — The first number in the
  element's line of this number (as the previous step counts it) lies within the tolerance of
  this value.
- `the agreement check is complete` — Waits as `the app settles` does, and also until no
  agreement check (DEBUG-7) is running or due within 1 s on the simulated clock. It fails after
  600 s of real time.
