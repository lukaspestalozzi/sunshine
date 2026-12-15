# The self-test of the time tape's gestures (openspec/STEPS.md 6.8: steps 74 to 78). Written by
# hand, in the generator's format; it runs against the stub page, staged by stage/gestures-*.js: a
# small tape (stage/gestures-tape.js) of 2025-12-21 in Zurich, 344 pt wide at x 28, its strip's
# middle at y 624, 8 pt for each step of 5 min, the needle at x 200 on 12:00. `#details` shows the
# pointer events that reached `#time-tape`, one gesture each; `#selected-time` the needle's time,
# and `#sunshine-headline` the needle's time at the last release, before the stub snaps to a step.
Feature: tape

@web @stage-gestures-map @stage-gestures-tape @stage-gestures-record
Scenario: A drag to the left is centred on the needle and moves to a later time
Given the app is launched
Then `#selected-time` shows `12:00:00`
When the user drags the time tape 100 pt left
Then `#details` shows `touch: down 250,624; 5 moves of at most 20 pt; up 150,624; S +0 ms`
And `#sunshine-headline` shows `released at 13:02:30`
And `#selected-time` shows `13:05:00`

@web @stage-gestures-map @stage-gestures-tape @stage-gestures-record
Scenario: A drag to the right moves to an earlier time
Given the app is launched
When the user drags the time tape 100 pt right
Then `#details` shows `touch: down 150,624; 5 moves of at most 20 pt; up 250,624; S +0 ms`
And `#sunshine-headline` shows `released at 10:57:30`

@web @stage-gestures-map @stage-gestures-tape @stage-gestures-record
Scenario: A drag nearly as long as the visible strip stays within it
Given the app is launched
When the user drags the time tape 330 pt left
Then `#details` shows `touch: down 365,624; 17 moves of at most 19.41 pt; up 35,624; S +0 ms`

@web @stage-gestures-map @stage-gestures-tape @stage-gestures-record @fails-at-2
Scenario: A drag longer than the window fails
Given the app is launched
When the user drags the time tape 400 pt left

@web @stage-gestures-map @stage-gestures-tape @stage-gestures-record
Scenario: A drag until a time between steps ends with that time under the needle
Given the app is launched
When the user drags the time tape until the needle is at 15:22
Then `#details` shows `touch: down 361.6,624; 17 moves of at most 19.01 pt; up 38.4,624; S +0 ms`
And `#sunshine-headline` shows `released at 15:22:00`
And `#selected-time` shows `15:20:00`

@web @stage-gestures-map @stage-gestures-tape @stage-gestures-record
Scenario: A drag until a time beyond the visible strip takes several drags
Given the app is launched
When the user drags the time tape until the needle is at 20:00
Then `#details` shows `touch: down 370,624; 17 moves of at most 20 pt; up 30,624; S +0 ms | touch: down 370,624; 17 moves of at most 20 pt; up 30,624; S +0 ms | touch: down 240,624; 4 moves of at most 20 pt; up 160,624; S +0 ms`
And `#sunshine-headline` shows `released at 20:00:00`
And `#selected-time` shows `20:00:00`

@web @stage-gestures-map @stage-gestures-tape @stage-gestures-record
Scenario: A drag until a time 8 pt away goes 20 pt and comes back
Given the app is launched
When the user drags the time tape until the needle is at 12:05
Then `#details` shows `touch: down 210,624; 2 moves of at most 20 pt; up 202,624; S +0 ms`
And `#sunshine-headline` shows `released at 12:05:00`

@web @stage-gestures-map @stage-gestures-tape @stage-gestures-record
Scenario: A drag until the time under the needle takes no drag
Given the app is launched
When the user drags the time tape until the needle is at 12:00
Then `#details` shows `nothing`
And `#selected-time` shows `12:00:00`

@web @stage-gestures-map @stage-gestures-tape @stage-gestures-record @fails-at-2
Scenario: The needle cannot be dragged past the day's last step
Given the app is launched
When the user drags the time tape until the needle is at 23:58

@web @stage-gestures-map @stage-gestures-tape @stage-gestures-record
Scenario: A held drag of the tape moves the needle and lifts without a fling
Given the app is launched
When the user starts dragging the time tape
Then `#details` shows `touch: down 200,624; 1 moves of at most 10 pt; held at 190,624; S +0 ms`
When the user moves the finger 100 pt left
Then `#selected-time` shows `13:08:45`
And `#sunshine-headline` shows `not released`
When the user lifts the finger
Then `#details` shows `touch: down 200,624; 6 moves of at most 20 pt; up 90,624; S +0 ms`
And `#sunshine-headline` shows `released at 13:08:45`
And `#selected-time` shows `13:10:00`

@web @stage-gestures-map @stage-gestures-tape @stage-gestures-record
Scenario: A fling of the tape carries 4000 pt/s at the release
Given the app is launched
When the user flings the time tape left
Then `#details` shows `touch: down 250,624; 5 moves of at most 20 pt; up 150,624; S +20 ms; 4000 pt/s at release`
And `#sunshine-headline` shows `released at 13:02:30`
And `#selected-time` shows `13:35:00`

@web @stage-gestures-map @stage-gestures-tape @stage-gestures-record
Scenario: A tap lands where the time is drawn
Given the app is launched
When the user taps the time tape at 12:11
Then `#details` shows `touch: down 217.6,624; 0 moves of at most 0 pt; up 217.6,624; S +0 ms`
And `#selected-time` shows `12:10:00`
When the user taps the time tape at 12:14
Then `#selected-time` shows `12:15:00`

@web @stage-gestures-map @stage-gestures-tape @stage-gestures-record @fails-at-2
Scenario: A tap at a time outside the visible span fails
Given the app is launched
When the user taps the time tape at 02:00

@web @stage-gestures-map @stage-gestures-record @fails-at-2
Scenario: A tap fails on a tape without the readable states of its steps
Given the app is launched
When the user taps the time tape at 12:11

@web @stage-gestures-map @stage-gestures-tape @stage-gestures-tape-slop @stage-gestures-record
Scenario: A drag that ends short of the time is corrected while the finger is down
Given the app is launched
When the user drags the time tape until the needle is at 15:22
Then `#details` shows `touch: down 361.6,624; 18 moves of at most 19.01 pt; up 30.4,624; S +0 ms`
And `#sunshine-headline` shows `released at 15:22:00`

@web @stage-gestures-map @stage-gestures-tape @stage-gestures-tape-still @stage-gestures-record @fails-at-2
Scenario: A drag fails when the needle does not reach the time
Given the app is launched
When the user drags the time tape until the needle is at 15:22
