# The self-test of the accessibility checks (openspec/STEPS.md 6.15: steps 185 to 188, 190 and 193).
# Written by hand, in the generator's format; it runs against the stub page, staged by the scripts
# stage/a11y-*.js.
Feature: a11y

@web @stage-a11y-names
Scenario: Accessible names come from labels, content, references and titles
Given the app is launched
Then the accessible name of `#settings-button` is `Settings`
And the accessible name of `#location-button` is `My location`
And the accessible name of `#search-clear` is `Clear`
And the accessible name of `#setting-overlay-opacity` is `Overlay opacity`
And the accessible name of `#attribution-button` is `Map attribution`
And the accessible name of `#details-toggle` is `Show details`
And the accessible name of `#time-tape` is `Timeline`
And the accessible name of `#about-licence` is `Apache-2.0`

@web @stage-a11y-names @fails-at-2
Scenario: Another accessible name fails
Given the app is launched
Then the accessible name of `#details-toggle` is `Details`

@web @stage-a11y-names @fails-at-2
Scenario: An icon hidden from assistive technology gives no name
Given the app is launched
Then the accessible name of `#search-back` is `gear`

@web @stage-a11y-names
Scenario: Accessible values come from the value text, the value and the field
Given the app is launched
Then the accessible value of `#time-tape` is `12:00`
And the accessible value of `#setting-overlay-opacity` is `60`
And the accessible value of `#custom-sun-shade-cell` is `4 pt`
And the accessible value of `#search-field` is `eiger`

@web @stage-a11y-names @fails-at-2
Scenario: Another accessible value fails
Given the app is launched
Then the accessible value of `#time-tape` is `12:05`

@web @stage-a11y-names @fails-at-2
Scenario: A button has no accessible value
Given the app is launched
Then the accessible value of `#now-button` is `Now`

@web @stage-a11y-names
Scenario: Elements are announced by their roles
Given the app is launched
Then `#now-button` is announced as a button
And `#debug-switch-tiles` is announced as a switch
And `#setting-overlay-opacity` is announced as a slider
And `#time-tape` is announced as an adjustable control
And `#about-licence` is announced as a link
And `#settings-title` is announced as a heading
And `#search-field` is announced as a text field
And `#overlay-toggle` is announced as a group of single choices

@web @stage-a11y-names @fails-at-2
Scenario: Another role fails
Given the app is launched
Then `#now-button` is announced as a link

@web @stage-a11y-names @fails-at-2
Scenario: An element without a role is announced as none
Given the app is launched
Then `#details` is announced as a button

@web @stage-a11y-names
Scenario: Accessibility actions are the key commands that the description names
Given the app is launched
Then `#map` offers the accessibility actions `Zoom in` and `Zoom out`
And `#time-tape` offers the accessibility actions `Earlier` and `Later`

@web @stage-a11y-names @fails-at-2
Scenario: An action that the description does not name fails
Given the app is launched
Then `#time-tape` offers the accessibility actions `Earlier`, `Later` and `Now`

@web @stage-a11y-names @fails-at-2
Scenario: An element that cannot take the focus offers no key commands
Given the app is launched
Then `#sun-panel` offers the accessibility actions `Earlier` and `Later`

@web @stage-a11y-live
Scenario: Polite live regions announce their changes
Given the app is launched
Then `#offline-notice` is announced politely when it changes
And `#overlay-notice` is announced politely when it changes

@web @stage-a11y-live @fails-at-2
Scenario: An assertive live region is not polite
Given the app is launched
Then `#location-notice` is announced politely when it changes

@web @stage-a11y-live @fails-at-2
Scenario: An element outside any live region is not announced
Given the app is launched
Then `#sun-state` is announced politely when it changes

@web @stage-a11y-live @fails-at-2
Scenario: A live region that is switched off is not announced
Given the app is launched
Then `#tape-progress` is announced politely when it changes

@web @stage-a11y-live @fails-at-2
Scenario: A live region hidden from assistive technology is not announced
Given the app is launched
Then `#slowed-notice` is announced politely when it changes

@web @stage-a11y-live @fails-at-2
Scenario: A live region that holds the focus moves it
Given the app is launched
Then `#search-notice` is announced politely when it changes

@web
Scenario: Controls are reached with the Tab key
Given the app is launched
Then `#now-button` can be reached with the Tab key
And `#time-tape` can be reached with the Tab key
And `#map` can be reached with the Tab key
And `#search-field` can be reached with the Tab key
And `#about-open-source-licences` can be reached with the Tab key

@web @stage-a11y-hidden @fails-at-2
Scenario: A hidden button cannot be reached with the Tab key
Given the app is launched
Then `#date-button` can be reached with the Tab key

@web @stage-a11y-hidden @fails-at-2
Scenario: A button that Tab skips cannot be reached with the Tab key
Given the app is launched
Then `#now-button` can be reached with the Tab key

@web @fails-at-2
Scenario: An element that takes no focus cannot be reached with the Tab key
Given the app is launched
Then `#details` can be reached with the Tab key

@web @stage-a11y-modal
Scenario: Tab reaches the buttons of an open modal dialog
Given the app is launched
Then `#date-dialog-cancel` can be reached with the Tab key
And `#date-dialog-ok` can be reached with the Tab key

@web @stage-a11y-modal @fails-at-2
Scenario: Tab does not leave an open modal dialog
Given the app is launched
Then `#now-button` can be reached with the Tab key
