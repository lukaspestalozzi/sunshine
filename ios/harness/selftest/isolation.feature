# The pairs of D6.5 point 3: the first scenario of a pair leaves state of one kind behind, the second
# fails when it sees any. They run in this order; `--seed` shuffles them. They are all in this file, which
# is never divided: of a pair whose parts run on two simulators, the second proves nothing.
Feature: isolation

@ios
Scenario: A setting is stored
Given the app is launched
When the stub does `setting shown left behind`
Then `#stub-start` shows `launched`

@ios
Scenario: The next scenario has no setting
Given the app is launched
Then `#stub-setting` shows `no setting`

@ios
Scenario: The last view is another place
Given the app is launched showing Rjukan at map zoom 12
Then `#coordinates-text` shows `59.8787° N, 8.5942° E`

@ios
Scenario: The next scenario begins at the default view
Given the app is launched
Then `#coordinates-text` shows `46.8182° N, 8.2275° E`

@ios
Scenario: A tile is stored
Given the app is launched
When the stub does `tile map 12/2137/1445`
Then `#stub-log` shows `stored 1`

@ios
Scenario: The next scenario has no tile but its own
Given the app is launched
When the stub does `tile map 12/2137/1446`
Then `#stub-log` shows `stored 1`

@ios
Scenario: A request is in progress and a timer waits
Given the app is launched
When the stub does `timer 5000 from the scenario before`
And the stub does `request https://photon.komoot.io/api/?q=eig`
Then `#stub-log` is not shown

@ios
Scenario: The next scenario hears no timer and no answer
Given the app is launched
When 1 min passes
Then `#stub-log` is not shown
And `#stub-setting` shows `no setting`

@ios
Scenario: A dialog is open and access is asked for
Given the app is launched
When the stub does `dialog Left open`
And the stub does `question`
Then `#choice-dialog` is shown

@ios
Scenario: The next scenario shows no dialog
Given the app is launched
Then `#choice-dialog` is not shown
And `#now-button` is shown

@ios
Scenario: Step 26 grants access, and leaves it granted
Given the app's location access is precise
And the app is launched
When the stub does `positions`
And the device reports the position Interlaken
Then `#stub-log` shows `at 46.6863° N, 7.8632° E`

@ios
Scenario: The next scenario has no access, no position and no request
Given the app is launched
Then the app is not receiving position updates
When the stub does `positions`
Then `#stub-log` is not shown
When the device reports the position Interlaken
Then `#stub-log` is not shown
When the stub does `question`
Then the location permission dialog is shown

@ios
Scenario: Isolation: the text size is changed
Given the app is launched
When the text size is 310 %
Then UIKit gives the app `text size AccessibilityXXXL`

@ios
Scenario: Isolation: the next scenario has the text size 100 %
Given the app is launched
Then UIKit gives the app `text size L`

@ios
Scenario: The app leaves its graph alive
Given the app is launched
When the stub does `leak graph`
Then `#now-button` is shown

@ios
Scenario: The app leaves a timer and a request
Given the app is launched
When the stub does `leak timer`
And the stub does `leak request`
And the stub does `timer 3000 from the scenario before`
Then `#stub-log` is not shown

@ios
Scenario: The next scenario runs in a new process
Given the app is launched
When 10 s pass
Then `#stub-log` is not shown

@ios
Scenario: The app leaves a job that never ends
Given the app is launched
When the stub does `leak job`
Then `#now-button` is shown

@ios
Scenario: The next scenario has the threads for itself
Given the app is launched
When the stub does `job 10`
Then `#stub-log` shows `job done`
