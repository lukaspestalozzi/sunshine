# The self-test of the element checks (STEPS 6.10 but 100, 102 and 225) and of the accessibility checks
# (6.15), design D6.7: for each step at least one scenario that passes and one that must fail. The
# commands of the stub are in Sources/SunshineAgent/Stub/StubApp.swift and StubGestures.swift. What
# the date and clock dialogs stand at is the state `picker` of the stub's dialogs.
Feature: elements and accessibility

@ios
Scenario: Step 101 sees an element that is all in view
Given the app is launched
Then `#now-button` is fully visible
And `#stub-heading` is fully visible

@ios
@expect-fail: #now-button is not fully visible: #choice-dialog lies over it
Scenario: Step 101 fails for an element under a dialog
Given the app is launched
And the stub does `dialog A question`
Then `#now-button` is fully visible

@ios
@expect-fail: #badge is not fully visible: it reaches out of the window
Scenario: Step 101 fails for an element that reaches out of the window
Given the app is launched
And the stub does `text badge Night`
And the stub does `frame badge 380 100 60 30`
Then `#badge` is fully visible

@ios
@expect-fail: #badge is not fully visible: #card lies over it
Scenario: Step 101 fails for an element that another one covers in part
Given the app is launched
And the stub does `text badge Night`
And the stub does `frame badge 300 100 60 30`
And the stub does `text card A notice`
And the stub does `frame card 340 120 60 60`
Then `#badge` is fully visible

@ios
Scenario: Step 103 matches a text with placeholders
Given the app is launched
And the stub does `text stub-log Sunshine 10:09–14:51 · 281 min, 2.5 km at −3.5°`
Then `#stub-log` shows `Sunshine <from>–<to> · <m> min, <d> km at <a>°` where:
| placeholder | value            | tolerance |
| from        | 10:12            | ±3 min    |
| to          | any time         |           |
| m           | 280              | ±1        |
| d           | 2.45             | ±3 %      |
| a           | at most -3.5     |           |
And `#stub-log` shows `Sunshine <times> · <m> min, <rest>` where:
| placeholder | value            |
| m           | any whole number |
And `#stub-log` shows `Sunshine 10:09–<to> · <length>, <d> km at <a>°` where:
| placeholder | value        |
| to          | 14:51        |
| length      | any duration |
| d           | at least 2.5 |
| a           | any number   |

@ios
@expect-fail: found `Sunshine 10:09`, where <from> is `10:09`
Scenario: Step 103 fails outside a time's tolerance
Given the app is launched
And the stub does `text stub-log Sunshine 10:09`
Then `#stub-log` shows `Sunshine <from>` where:
| placeholder | value | tolerance |
| from        | 10:13 | ±3 min    |

@ios
@expect-fail: found `15 min`, where <m> is `15`
Scenario: Step 103 fails above a bound
Given the app is launched
And the stub does `text stub-log 15 min`
Then `#stub-log` shows `<m> min` where:
| placeholder | value      |
| m           | at most 14 |

@ios
@expect-fail: found `2.5 km`
Scenario: Step 103 fails for a number that is not whole
Given the app is launched
And the stub does `text stub-log 2.5 km`
Then `#stub-log` shows `<d> km` where:
| placeholder | value            |
| d           | any whole number |

@ios
@expect-fail: found `Sunshine 10:09 …`
Scenario: Step 103 fails when the rest of the text differs
Given the app is launched
And the stub does `text stub-log Sunshine 10:09 …`
Then `#stub-log` shows `Sunshine <from>` where:
| placeholder | value    |
| from        | any time |

@ios
Scenario: Step 104 compares the lines of an element in order
Given the app is launched
Then `#stub-choices` shows the lines:
| line   |
| Low    |
| <next> |
| High   |

@ios
@expect-fail: found the lines `Low`, `Normal`, `High`
Scenario: Step 104 fails for a line that is not listed
Given the app is launched
Then `#stub-choices` shows the lines:
| line   |
| Low    |
| Normal |

@ios
Scenario: Step 106 sees what is enabled and what is not
Given the app is launched
Then `#now-button` is enabled
When the stub does `disable now-button`
Then `#now-button` is disabled

@ios
@expect-fail: #now-button is enabled
Scenario: Step 106 fails for an enabled button
Given the app is launched
Then `#now-button` is disabled

@ios
Scenario: Step 107 sees which option is selected
Given the app is launched
Then `#choice-option-normal` is selected
And `#choice-option-low` is not selected

@ios
@expect-fail: #choice-option-high is not selected
Scenario: Step 107 fails for another option
Given the app is launched
Then `#choice-option-high` is selected

@ios
@expect-fail: #choice-option-normal is selected
Scenario: Step 107 fails for the selected option
Given the app is launched
Then `#choice-option-normal` is not selected

@ios
Scenario: Step 108 reads a switch
Given the app is launched
Then `#stub-switch` is off
When the stub does `on stub-switch`
Then `#stub-switch` is on

@ios
@expect-fail: #stub-switch is off
Scenario: Step 108 fails for a switch that is off
Given the app is launched
Then `#stub-switch` is on

@ios
@expect-fail: #now-button is no switch
Scenario: Step 108 fails for a button
Given the app is launched
Then `#now-button` is off

@ios
Scenario: Step 109 sees the focus
Given the app is launched
When the user taps `#search-field`
Then `#search-field` has the keyboard focus

@ios
@expect-fail: #search-field has not the keyboard focus; nothing has it
Scenario: Step 109 fails without the focus
Given the app is launched
Then `#search-field` has the keyboard focus

@ios
Scenario: Step 110 compares the results with the parts that the table names
Given the app is launched
And the stub does `text search-result-1 Eiger, a peak`
And the stub does `text search-result-1-title Eiger`
And the stub does `text search-result-1-distance 16 km`
And the stub does `text search-result-2 Eigerstrasse`
And the stub does `text search-result-2-title Eigerstrasse`
And the stub does `text search-result-2-line Bern`
Then the search results are:
| title        | distance |
| Eiger        | 16 km    |
| Eigerstrasse |          |
And the search results are:
| line |
|      |
| Bern |

@ios
@expect-fail: found 2 entries: Eiger; Eigerstrasse
Scenario: Step 110 fails for a result that is not listed
Given the app is launched
And the stub does `text search-result-1 1`
And the stub does `text search-result-1-title Eiger`
And the stub does `text search-result-2 2`
And the stub does `text search-result-2-title Eigerstrasse`
Then the search results are:
| title |
| Eiger |

@ios
@expect-fail: found 1 entries: Eiger | 16 km
Scenario: Step 110 fails for another distance
Given the app is launched
And the stub does `text search-result-1 1`
And the stub does `text search-result-1-title Eiger`
And the stub does `text search-result-1-distance 16 km`
Then the search results are:
| title | distance |
| Eiger | 17 km    |

@ios
@expect-fail: #search-result-1-distance is not on the screen
Scenario: Step 110 names the part of a result that is missing
Given the app is launched
And the stub does `text search-result-1 1`
And the stub does `text search-result-1-title Eiger`
Then the search results are:
| title | distance |
| Eiger | 17 km    |

@ios
Scenario: Step 264 compares the recent entries
Given the app is launched
And the stub does `text search-recent-heading Recent`
And the stub does `text search-recent-1 1`
And the stub does `text search-recent-1-title Eiger`
And the stub does `text search-recent-1-line Bern, Switzerland`
Then the recent entries are:
| title | line              |
| Eiger | Bern, Switzerland |

@ios
@expect-fail: found 0 entries: none
Scenario: Step 264 fails without the entry
Given the app is launched
And the stub does `text search-result-1 1`
And the stub does `text search-result-1-title Eiger`
Then the recent entries are:
| title |
| Eiger |

@ios
Scenario: Step 111 sees the address that was opened, as the URL standard writes it
Given the app is launched
When the stub does `open HTTPS://OpenTopoMap.org`
Then the address `https://opentopomap.org/` is opened outside the app
And the address `https://opentopomap.org:443` is opened outside the app

@ios
@expect-fail: the app opened https://opentopomap.org/about
Scenario: Step 111 fails for another address
Given the app is launched
When the stub does `open https://opentopomap.org/about`
Then the address `https://opentopomap.org/` is opened outside the app

@ios
@expect-fail: no address was opened outside the app
Scenario: Step 111 fails without an address
Given the app is launched
Then the address `https://opentopomap.org/` is opened outside the app

@ios
@expect-fail: before it opened the address it showed ["map-screen"]
Scenario: Step 111 fails when the app has left its screen with the address
Given the app is launched
When the stub does `open https://opentopomap.org/`
And the stub does `page settings-page`
Then the address `https://opentopomap.org/` is opened outside the app

@ios
Scenario: Step 112 passes while no address was opened
Given the app is launched
When the user taps `#now-button`
Then no address has been opened outside the app

@ios
@expect-fail: the app opened https://example.org/
Scenario: Step 112 fails after a link was opened
Given the app is launched
When the stub does `open https://example.org/`
Then no address has been opened outside the app

@ios
Scenario: Step 113 sees that the app's page was opened
Given the app is launched
When the stub does `settings`
Then the system settings are opened at the app's page

@ios
@expect-fail: the app has not opened its page in the settings
Scenario: Step 113 fails when nothing was opened
Given the app is launched
Then the system settings are opened at the app's page

@ios
@expect-fail: iOS opens only the app's own page
Scenario: Step 113 fails for the location settings
Given the app is launched
When the stub does `settings`
Then the system settings are opened at the location settings

@ios
Scenario: Step 114 reads a choice dialog
Given the app is launched
And the stub does `remove stub-choices`
And the stub does `entry setting-quality Quality`
When the user taps `#setting-quality`
And the stub does `select choice-option-high`
And the stub does `unselect choice-option-low`
Then the choice dialog `Quality` lists the options `Low` and `High`, with `High` marked

@ios
@expect-fail: marked is no option
Scenario: Step 114 fails without a mark
Given the app is launched
And the stub does `remove stub-choices`
And the stub does `entry setting-quality Quality`
When the user taps `#setting-quality`
Then the choice dialog `Quality` lists the options `Low` and `High`, with `Low` marked

@ios
@expect-fail: the dialog lists `Low`, `High`
Scenario: Step 114 fails for options in another order
Given the app is launched
And the stub does `remove stub-choices`
And the stub does `entry setting-quality Quality`
When the user taps `#setting-quality`
Then the choice dialog `Quality` lists the options `High` and `Low`, with `Low` marked

@ios
@expect-fail: the dialog's title is `Quality`
Scenario: Step 114 fails for another title
Given the app is launched
And the stub does `remove stub-choices`
And the stub does `entry setting-quality Quality`
When the user taps `#setting-quality`
Then the choice dialog `Size` lists the options `Low` and `High`, with `Low` marked

@ios
@expect-fail: #choice-dialog is not on the screen
Scenario: Step 114 fails without a dialog
Given the app is launched
Then the choice dialog `Quality` lists the options `Low` and `High`, with `Low` marked

@ios
Scenario: Steps 115 and 117 read the date dialog
Given the app is launched
And the stub does `controls`
When the user taps `#date-button`
And the stub does `state date-dialog picker 2025-12-21 2000-01-01 2100-12-31`
Then the date dialog is open at 2025-12-21
And the date dialog offers the dates from 2000-01-01 to 2100-12-31
And the date dialog offers the dates from 2010-01-01 to 2020-12-31

@ios
@expect-fail: the date dialog is open at 2025-12-21
Scenario: Step 115 fails for another date
Given the app is launched
And the stub does `controls`
When the user taps `#date-button`
And the stub does `state date-dialog picker 2025-12-21 2000-01-01 2100-12-31`
Then the date dialog is open at 2025-12-22

@ios
@expect-fail: #date-dialog is not open
Scenario: Step 115 fails without the dialog
Given the app is launched
Then the date dialog is open at 2025-12-21

@ios
@expect-fail: the date dialog offers 2001-01-01 to 2100-12-31
Scenario: Step 117 fails for a smaller range
Given the app is launched
And the stub does `controls`
When the user taps `#date-button`
And the stub does `state date-dialog picker 2025-12-21 2001-01-01 2100-12-31`
Then the date dialog offers the dates from 2000-01-01 to 2100-12-31

@ios
Scenario: Step 116 reads the clock dialog
Given the app is launched
And the stub does `controls`
When the user taps `#selected-time`
And the stub does `state time-dialog picker 15:30`
Then the clock dialog is open at 15:30

@ios
@expect-fail: the clock dialog is open at 15:30
Scenario: Step 116 fails for another time
Given the app is launched
And the stub does `controls`
When the user taps `#selected-time`
And the stub does `state time-dialog picker 15:30`
Then the clock dialog is open at 03:30

@ios
@expect-fail: the clock dialog offers AM and PM
Scenario: Step 116 fails for a 12-hour clock
Given the app is launched
And the stub does `controls`
When the user taps `#selected-time`
And the stub does `state time-dialog picker 15:30`
And the stub does `text time-dialog-ok OK PM`
Then the clock dialog is open at 15:30

@ios
Scenario: Step 118 passes without a dialog
Given the app is launched
Then no dialog is shown

@ios
@expect-fail: #choice-dialog is shown
Scenario: Step 118 fails with a dialog of the app
Given the app is launched
And the stub does `dialog A question`
Then no dialog is shown

@ios
@expect-fail: is shown
Scenario: Step 118 fails with the system's question
Given the app's location access is not decided
And the app is launched
When the stub does `question`
Then no dialog is shown

@ios
Scenario: Step 119 sees the keyboard come with the focus
Given the app is launched
Then the on-screen keyboard is not shown
When the user taps `#search-field`
Then the on-screen keyboard is shown

@ios
@expect-fail: the keyboard is not shown
Scenario: Step 119 fails without the keyboard
Given the app is launched
Then the on-screen keyboard is shown

@ios
Scenario: Step 120 passes when every control is a target or lies in one
Given the app is launched
Then the screen holds no control other than `#map`, `#now-button`, `#location-button`, `#stub-switch`, `#stub-slider`, `#time-tape`, `#stub-line`, `#search-field` and `#stub-choices`

@ios
@expect-fail: the screen also holds the switch #stub-switch
Scenario: Step 120 fails for a switch that is no target
Given the app is launched
Then the screen holds no control other than `#map`, `#now-button`, `#location-button`, `#stub-slider`, `#time-tape`, `#stub-line`, `#search-field` and `#stub-choices`

@ios
@expect-fail: the link `Example`
Scenario: Step 120 fails for a link in a line that is no target
Given the app is launched
Then the screen holds no control other than `#map`, `#now-button`, `#location-button`, `#stub-switch`, `#stub-slider`, `#time-tape`, `#search-field` and `#stub-choices`

@ios
Scenario: Step 222 compares with a noted text
Given the app is launched
And the stub does `text stub-log Sunshine 10:09`
And the text of `#stub-log` is noted as `the periods`
Then `#stub-log` shows the text noted as `the periods`

@ios
@expect-fail: found `Sunshine 10:10`, noted was `Sunshine 10:09`
Scenario: Step 222 fails when the text has changed
Given the app is launched
And the stub does `text stub-log Sunshine 10:09`
And the text of `#stub-log` is noted as `the periods`
When the stub does `text stub-log Sunshine 10:10`
Then `#stub-log` shows the text noted as `the periods`

@ios
Scenario: Step 185 reads the accessible name
Given the app is launched
And the stub does `name location-button My location`
Then the accessible name of `#location-button` is `My location`
And the accessible name of `#now-button` is `Now`

@ios
@expect-fail: the name is `Now`
Scenario: Step 185 fails for another name
Given the app is launched
Then the accessible name of `#now-button` is `now`

@ios
Scenario: Step 186 reads the accessible value
Given the app is launched
And the stub does `value time-tape 12:05`
Then the accessible value of `#time-tape` is `12:05`

@ios
@expect-fail: the value is `12:05`
Scenario: Step 186 fails for another value
Given the app is launched
And the stub does `value time-tape 12:05`
Then the accessible value of `#time-tape` is `12:00`

@ios
Scenario: Step 187 reads every role
Given the app is launched
Then `#now-button` is announced as a button
And `#stub-switch` is announced as a switch
And `#stub-slider` is announced as a slider
And `#time-tape` is announced as an adjustable control
And `CC-BY` is announced as a link
And `#stub-heading` is announced as a heading
And `#search-field` is announced as a text field
And `#stub-choices` is announced as a group of single choices

@ios
@expect-fail: the role is text
Scenario: Step 187 fails for a text
Given the app is launched
Then `#coordinates-text` is announced as a button

@ios
Scenario: Step 188 reads the accessibility actions
Given the app is launched
Then `#time-tape` offers the accessibility actions `Earlier` and `Later`

@ios
@expect-fail: the actions are Earlier, Later
Scenario: Step 188 fails for an action that is not there
Given the app is launched
Then `#time-tape` offers the accessibility actions `Earlier` and `Now`
