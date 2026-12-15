# The self-test of the base steps (1, 3, 4, 51 to 54, 79, 100, 102) and of the harness itself
# (openspec/STEPS.md sections 4.7 and 5). Written by hand, in the generator's format; it runs
# against the stub page, staged by the scripts of stage/ (tests/harness/selftest.ts).
Feature: base

@web @stage-base-load
Scenario: A launch starts the app at the scenario's start
Given the app is launched
Then `#map-screen` is shown
And `#selected-time` shows `2025-12-21T11:00:00.000Z`
And `#sun-state` shows `load 1 of this tab`
And `#details-time-zone` shows `Europe/Zurich`
And `#debug-box` shows `400 × 850 pt, 1 px per pt, en-US, touch, online`

@web @stage-base-broken @fails-at-1
Scenario: A launch that fails fails its step
Given the app is launched

@web @stage-base-load
Scenario: The current time is set before the launch
Given the current time is 2025-06-21 08:30
And the app is launched
Then `#selected-time` shows `2025-06-21T06:30:00.000Z`

@web @fails-at-2
Scenario: The current time cannot be set after a launch
Given the app is launched
And the current time is 2025-06-21 08:30

@web @fails-at-2
Scenario: The current time cannot be set after the clock has moved
Given 5 s pass
And the current time is 2025-06-21 08:30

@web @stage-base-clock
Scenario: Time passes by the durations of the steps and by the settle second
Given the app is launched
When 3 s pass
And 900 ms pass
Then `#sun-state` shows `waiting`
When 100 ms pass
Then `#sun-state` shows `5 s at 2025-12-21T11:00:05.000Z`
And `#sunshine-headline` shows `waiting`

@web @stage-base-load
Scenario: Time that passes before the launch moves the clock
Given 10 s pass
And the app is launched
Then `#selected-time` shows `2025-12-21T11:00:10.000Z`

@web @stage-base-clock
Scenario: The clock reaches an elapsed time
Given the app is launched
When the clock reaches 10 s
Then `#sunshine-headline` shows `10 s at 2025-12-21T11:00:10.000Z`

@web @stage-base-clock
Scenario: The clock reaches a date and time
Given the app is launched
When the clock reaches 2025-12-21 12:00:05
Then `#sun-state` shows `5 s at 2025-12-21T11:00:05.000Z`
And `#sunshine-headline` shows `waiting`

@web @stage-base-search
Scenario: The clock reaches a time after a request that is still to be sent
Given the app is launched
When the clock reaches 0.5 s after the first request for the search `eig`
Then `#search-notice` shows `0.4 s after the search`
And `#search-none-found` shows `waiting`

@web @fails-at-2
Scenario: The clock does not reach an instant that is past
Given the app is launched
When the clock reaches 0.5 s

@web @fails-at-2
Scenario: The clock does not reach a time after a request that is never sent
Given the app is launched
When the clock reaches 1 s after the first request for the search `never`

@web @stage-base-last-view
Scenario: A launch showing a place stores the last view first
Given the app is launched showing Interlaken at map zoom 12
Then `#coordinates-text` shows `the last view is stored`

@web @fails-at-1
Scenario: A launch showing a place that has no name in the vocabulary fails
Given the app is launched showing Atlantis at map zoom 12

@web @stage-base-load
Scenario: A reload is a launch in the same tab
Given the app is launched
When 5 s pass
And the user reloads the page
Then `#selected-time` shows `2025-12-21T11:00:06.000Z`
And `#sun-state` shows `load 2 of this tab`
And `#details-time-zone` shows `Europe/Zurich`

@web @fails-at-1
Scenario: A reload needs a running app
Given the user reloads the page

@web @stage-base-load
Scenario: A launch after a close starts in a new tab
Given the app is launched
When the app is closed
And the app is launched
Then `#sun-state` shows `load 1 of this tab`
And `#selected-time` shows `2025-12-21T11:00:01.000Z`

@web @fails-at-3
Scenario: A closed app shows nothing
Given the app is launched
When the app is closed
Then `#map-screen` is shown

@web
Scenario: Closing an app that is not running does nothing
Given the app is closed
And the app is launched
Then `#map-screen` is shown

@web @stage-base-taps
Scenario: A tap reaches an element by its test id
Given the app is launched
Then `#sun-state` shows `no tap yet`
When the user taps `#now-button`
Then `#sun-state` shows `Now tapped, scrolled not at all`

@web @stage-base-taps
Scenario: A tap reaches an element by its text
Given the app is launched
When the user taps `Now`
Then `#sun-state` shows `Now tapped, scrolled not at all`

@web @stage-base-taps
Scenario: A tap reaches a text inside a target
Given the app is launched
When the user taps `Open` in `#details`
Then `#sun-state` shows `Open of the details tapped`
When the user taps `Open` in `#sun-panel`
Then `#sun-state` shows `Open of the sun panel tapped`

@web @stage-base-taps @fails-at-2
Scenario: A tap on a text that two elements show fails
Given the app is launched
When the user taps `Open`

@web @stage-base-taps
Scenario: A tap on a line with a link taps the link
Given the app is launched
When the user taps `#about-licence`
Then `#sun-state` shows `the link tapped`

@web @stage-base-taps
Scenario: A tap scrolls to an element that cannot be tapped where it is
Given the app is launched
When the user taps `#about-version`
Then `#sun-state` shows `Version tapped, scrolled down`

@web @stage-base-taps
Scenario: A tap on the location button is followed by the settle second
Given the app is launched
When the user taps `#location-button`
Then `#sun-state` shows `one second after location-button`

@web @stage-base-taps
Scenario: A tap on a search result is followed by the settle second
Given the app is launched
When the user taps `#search-result-1`
Then `#sun-state` shows `one second after search-result-1`

@web @stage-base-taps
Scenario: A tap on a part of a search result is followed by the settle second
Given the app is launched
When the user taps `Eiger` in `#search-result-1`
Then `#sun-state` shows `one second after search-result-1`

@web @stage-base-taps
Scenario: A tap on another element is followed by no settle second
Given the app is launched
When the user taps `#settings-button`
Then `#sun-state` shows `settings-button tapped`
When 1 s passes
Then `#sun-state` shows `one second after settings-button`

@web @stage-base-taps @fails-at-2
Scenario: A tap on an element that is not there fails
Given the app is launched
When the user taps `#first-run-hint`

@web @stage-base-taps @fails-at-2
Scenario: A tap on a hidden element fails
Given the app is launched
When the user taps `#date-button`

@web @stage-base-taps @fails-at-2
Scenario: A tap on a covered element fails
Given the app is launched
When the user taps `#details-toggle`

@web @fails-at-1
Scenario: A tap needs a running app
When the user taps `#now-button`

@web @stage-base-text
Scenario: An element with a box is shown, a hidden one and one that is not there are not
Given the app is launched
Then `#details-altitude` is shown
And `Altitude 568 m` is shown
And `#details-sunset` is not shown
And `Sunset 16:40` is not shown
And `#details-civil-dusk` is not shown
And `#details-civil-dawn` is not shown

@web @stage-base-text @fails-at-2
Scenario: A hidden element is not shown
Given the app is launched
Then `#details-sunset` is shown

@web @stage-base-text @fails-at-2
Scenario: An element that is not there is not shown
Given the app is launched
Then `#details-civil-dawn` is shown

@web @stage-base-text @fails-at-2
Scenario: An element with a box is not "not shown"
Given the app is launched
Then `#details-altitude` is not shown

@web @stage-base-text @fails-at-2
Scenario: A text that two elements show is no target
Given the app is launched
Then `Twice` is shown

@web @stage-base-text
Scenario: An element shows its visible text
Given the app is launched
Then `#details-altitude` shows `Altitude 568 m`
And `#details-day-length` shows `Day length 8 h 25 min`
And `#details` shows `Sunrise 08:12`
And `#about-licence` shows `<origin>`

@web @stage-base-text
Scenario: A text is compared within its tolerance
Given the app is launched
Then `#details-sunrise` shows `Sunrise 08:10` with each time ±2 min
And `#details-altitude` shows `Altitude 570 m` with each number ±2

@web @stage-base-text @fails-at-2
Scenario: Another text is not the element's text
Given the app is launched
Then `#details-altitude` shows `Altitude 569 m`

@web @stage-base-text @fails-at-2
Scenario: A time outside the tolerance is not the element's text
Given the app is launched
Then `#details-sunrise` shows `Sunrise 08:09` with each time ±2 min

@web @stage-base-text @fails-at-2
Scenario: A hidden element shows no text
Given the app is launched
Then `#details-sunset` shows `Sunset 16:40`

@web @stage-base-text @fails-at-2
Scenario: An element that is not there shows no text
Given the app is launched
Then `#details-civil-dawn` shows `Civil dawn 07:38`

@web @stage-base-held
Scenario: A held answer arrives when the server lets it go
Given the app is launched
Then `#search-notice` shows `waiting`
When 30 s pass
Then `#search-notice` shows `waiting`
When the user taps `#search-clear`
Then `#search-notice` shows `answered 200`

@web @stage-base-cancel
Scenario: A request that the app cancels gets no answer, and the next one to the same address gets its own
Given the app is launched
Then `#search-notice` shows `the first ended: aborted`
And `#search-none-found` shows `the second was answered 200`
And `#search-attribution` shows `the held one is in progress`
When the user taps `#search-clear`
Then `#search-attribution` shows `the held one ended: aborted`
When 30 s pass
Then `#search-attribution` shows `the held one ended: aborted`

@web @stage-base-order
Scenario: Answers and timers that are due at one instant happen in the order in which they were scheduled
Given the app is launched
When 3 s pass
And 900 ms pass
Then `#search-results` shows `nothing yet`
When 100 ms pass
Then `#search-results` shows `a t1 c t2 b`

@web @stage-base-faults
Scenario: A request fails at once while the device is offline
Given the app is launched
Then `#offline-notice` shows `online`
When the user taps `#search-back`
Then `#offline-notice` shows `the request failed`

@web @stage-base-faults @fails-at-2
Scenario: A request to another host fails the scenario
Given the app is launched
When the user taps `#settings-button`

@web @stage-base-faults @fails-at-2
Scenario: An error that nothing catches fails the scenario
Given the app is launched
When the user taps `#now-button`

@web @stage-base-faults @fails-at-2
Scenario: A rejection that nothing handles fails the scenario
Given the app is launched
When the user taps `#coordinates-label`

@web @stage-base-faults @fails-at-2
Scenario: An error that a worker does not catch fails the scenario
Given the app is launched
When the user taps `#attribution-button`

@web @stage-base-faults @step-limit-2s @fails-at-2
Scenario: An app that is never idle fails at the real-time limit of its step
Given the app is launched
When the user taps `#date-button`

@web @stage-base-faults @fails-at-3
Scenario: A runaway timer fails the advance
Given the app is launched
When the user taps `#details-toggle`
And 200 s pass

@web @fails-at-1
Scenario: A text that is no step of the vocabulary fails the scenario
Given this is no step of the vocabulary

@web @report-probe @fails-at-2
Scenario: A failing step is named in the report part
Given the app is launched
Then `#map-screen` shows `what it does not show`
