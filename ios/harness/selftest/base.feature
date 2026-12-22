# The self-test of the base steps (design D6.7): for each at least one scenario that passes and one
# that must fail, with a part of the message that it must fail with. `the stub does …` sends a
# command to the stub; Sources/SunshineAgent/Stub/StubApp.swift lists them.
Feature: base

@ios
Scenario: Step 1 sets S and the start
Given the current time is 2026-03-01 08:00
And the app is launched
Then `#coordinates-text` shows `46.8182° N, 8.2275° E`
When the stub does `timer 500 half a second`
And the clock reaches 2026-03-01 08:00:01
Then `#stub-log` is not shown
When the clock reaches 1.5 s
Then `#stub-log` shows `half a second`

@ios
@expect-fail: the current time is set before the launch only
Scenario: Step 1 fails after the launch
Given the app is launched
And the current time is 2026-03-01 08:00

@ios
Scenario: Step 3 fires a timer at its instant and not before
Given the app is launched
When the stub does `timer 2000 the timer`
And 1999 ms pass
Then `#stub-log` is not shown
When 1 ms passes
Then `#stub-log` shows `the timer`

@ios
@expect-fail: found `the timer`
Scenario: Step 3 is seen when a timer fires too early
Given the app is launched
And the stub does `text stub-log nothing`
When the stub does `timer 1000 the timer`
And 1 s passes
Then `#stub-log` shows `nothing`

@ios
@expect-fail: the timer that runs away
Scenario: Step 3 fails for a timer that never ends
Given the app is launched
When the stub does `run-away`
And 1 s passes

@ios
Scenario: Step 3 passes when a motion has ended with the settle second
Given the app is launched
When the stub does `motion 300`
And 299 ms pass
And 1 ms passes
Then `#stub-log` is shown

@ios
Scenario: Step 4 reaches an elapsed time
Given the app is launched
When the stub does `timer 4000 the timer`
And the clock reaches 4.9 s
Then `#stub-log` is not shown
When the clock reaches 5 s
Then `#stub-log` shows `the timer`

@ios
@expect-fail: the clock is past that
Scenario: Step 4 fails when S is past the instant
Given the app is launched
When 10 s pass
And the clock reaches 5 s

@ios
Scenario: Step 4 waits for a request
Given the app is launched
When the stub does `request https://photon.komoot.io/api/?q=eig`
And the clock reaches 2 s after the first request for the search `eig`
Then `#stub-answer` shows `200, 42 bytes`

@ios
@expect-fail: the request was not sent within 1 h
Scenario: Step 4 fails without the request
Given the app is launched
When the clock reaches 1 s after the first request for the search `eig`

@ios
Scenario: Step 51 launches the app at its default view
Given the app is launched
Then `#stub-start` shows `launched`
And `#coordinates-text` shows `46.8182° N, 8.2275° E`

@ios
@expect-fail: the app runs in the foreground already
Scenario: Step 51 fails while the app is shown
Given the app is launched
And the app is launched

@ios
Scenario: Step 52 launches the app at a view
Given the app is launched showing Interlaken at map zoom 12
Then `#coordinates-text` shows `46.6863° N, 7.8632° E`

@ios
@expect-fail: found `46.6863° N, 7.8632° E`
Scenario: Step 52 is seen at another view
Given the app is launched showing Interlaken at map zoom 12
Then `#coordinates-text` shows `46.8182° N, 8.2275° E`

@ios
Scenario: Step 54 ends the app and what the system holds of it
Given the app is launched
And the stub does `local kept yes`
When the app is closed
And the app is launched
Then `#stub-start` shows `launched`

@ios
@expect-fail: the app is not running
Scenario: Step 54 fails without the app
Given the app is closed

@ios
Scenario: Step 79 taps a button once
Given the app is launched
When the user taps `#now-button`
Then `#stub-log` shows `tapped 1`
When the user taps `Now`
Then `#stub-log` shows `tapped 2`

@ios
Scenario: Step 79 taps a link in a line
Given the app is launched
When the user taps `CC-BY` in `#stub-line`
Then `#stub-line` is shown

@ios
Scenario: Step 79 scrolls to an element that is out of the window
Given the app is launched
And the stub does `text far-1 1`
And the stub does `text far-2 2`
And the stub does `text far-3 3`
And the stub does `text far-4 4`
And the stub does `text far-5 5`
And the stub does `text far-6 6`
And the stub does `text far-7 7`
And the stub does `link far-8 Far away`
And the stub does `text far-8 Far away`
When the user taps `Far away` in `#far-8`
And the stub does `text far-1 still here`
Then `#far-1` shows `still here`

@ios
Scenario: Step 79 closes a dialog by its button
Given the app is launched
And the stub does `dialog A question`
Then `#choice-dialog` shows `A question OK`
When the user taps `OK`
Then `#choice-dialog` is not shown

@ios
Scenario: Step 79 reaches a dialog over a page that scrolls
Given the app is launched
And the stub does `text far-1 1`
And the stub does `text far-2 2`
And the stub does `text far-3 3`
And the stub does `text far-4 4`
And the stub does `text far-5 5`
And the stub does `text far-6 6`
And the stub does `dialog A question`
When the user taps `#dialog-ok`
Then `#choice-dialog` is not shown

@ios
@expect-fail: is on the screen, but no part of it can be tapped
Scenario: Step 79 fails for a button under a dialog
Given the app is launched
And the stub does `dialog A question`
When the user taps `Now`

@ios
Scenario: Step 79 gives a disabled button nothing
Given the app is launched
And the stub does `disable now-button`
When the user taps `#now-button`
Then `#stub-log` is not shown

@ios
@expect-fail: #nowhere is not on the screen
Scenario: Step 79 fails without its element
Given the app is launched
When the user taps `#nowhere`

@ios
@expect-fail: is there 2 times
Scenario: Step 79 fails for a text that is there twice
Given the app is launched
And the stub does `text one Twice`
And the stub does `text two Twice`
When the user taps `Twice`

@ios
Scenario: Step 100 sees what is shown and what is hidden
Given the app is launched
Then `#now-button` is shown
And `Now` is shown
And `#nowhere` is not shown
When the stub does `hide now-button`
Then `#now-button` is not shown

@ios
@expect-fail: #now-button is shown
Scenario: Step 100 fails for an element that is shown
Given the app is launched
Then `#now-button` is not shown

@ios
@expect-fail: #now-button is not shown
Scenario: Step 100 fails for an element that is hidden
Given the app is launched
And the stub does `hide now-button`
Then `#now-button` is shown

@ios
Scenario: Step 102 compares the text of an element and what it holds
Given the app is launched
And the stub does `text stub-log Sunshine 10:09–14:51,  15:11–15:52`
Then `#stub-log` shows `Sunshine 10:09–14:51, 15:11–15:52`
And `#stub-log` shows `Sunshine 10:12–14:51, 15:11–15:49` with each time ±3 min
And `#stub-choices` shows `Low Normal High`

@ios
@expect-fail: found `Sunshine 10:09`
Scenario: Step 102 fails outside its tolerance
Given the app is launched
And the stub does `text stub-log Sunshine 10:09`
Then `#stub-log` shows `Sunshine 10:13` with each time ±3 min

@ios
@expect-fail: found `2.5 km`
Scenario: Step 102 fails when the rest of the text differs
Given the app is launched
And the stub does `text stub-log 2.5 km`
Then `#stub-log` shows `2.5 m` with each number ±1

@ios
@expect-fail: found `tapped 1`
Scenario: Step 102 fails for a wrong text
Given the app is launched
When the user taps `#now-button`
Then `#stub-log` shows `tapped 2`

@ios
@expect-fail: the app sent a request to another host: https://example.org/
Scenario: Every scenario fails for a request to another host
Given the app is launched
When the stub does `request https://example.org/`

@ios
Scenario: The three servers answer by their defaults
Given the app is launched
When the stub does `request https://tile.opentopomap.org/12/2137/1445.png`
Then `#stub-answer` shows `200, 3000 bytes` with each number ±1000
When the stub does `request https://tiles.mapterhorn.com/12/2137/1445.webp`
Then `#stub-answer` shows `200, 40 bytes` with each number ±40
