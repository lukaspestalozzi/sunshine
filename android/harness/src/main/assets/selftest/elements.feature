Feature: selftest-elements

  # The element and accessibility checks of package 11 (STEPS.md 6.10 and 6.15) against the stub:
  # each step passing and failing. The stages are stages/elements.json and elements-controls.json;
  # step 222 needs step 221 (package 10) and has its scenarios in elements-notes.feature.

  @android @stage-elements
  Scenario: Step 101 passes on an element that is wholly on the screen
    Given the app is launched
    Then `#now-button` is fully visible
    And `#location-button` is fully visible

  # fails with: `#settings-button` is not fully visible: it is covered by `#location-button`
  @android @stage-elements-layout @fails-at-2
  Scenario: Step 101 fails on an element that a later element covers
    Given the app is launched
    Then `#settings-button` is fully visible

  # fails with: `#search-attribution` is not fully visible: of its bounds
  @android @stage-elements-layout @fails-at-2
  Scenario: Step 101 fails on an element that lies partly outside its scrolling element
    Given the app is launched
    Then `#search-attribution` is fully visible

  # fails with: `#now-button` is not fully visible: it is covered by a window above it
  @android @stage-elements @fails-at-3
  Scenario: Step 101 fails on an element under a dialog
    Given the app is launched
    When the user taps `#date-button`
    Then `#now-button` is fully visible

  @android @stage-elements
  Scenario: Step 103 matches a pattern with its placeholders' values
    Given the app is launched
    Then `#sun-state` shows `Sun for <d> until <t>` where:
      | placeholder | value        | tolerance |
      | d           | any duration |           |
      | t           | 16:40        | ±5 min    |
    And `#sun-state` shows `Sun for <h> h <m> min until <t>` where:
      | placeholder | value      |
      | h           | at least 2 |
      | m           | 15         |
      | t           | any time   |

  # fails with: `#sun-state` shows `Sun for 2 h 15 min until 16:42`, which does not match `Sun for <d> until <t>`
  @android @stage-elements @fails-at-2
  Scenario: Step 103 fails on a value outside its tolerance
    Given the app is launched
    Then `#sun-state` shows `Sun for <d> until <t>` where:
      | placeholder | value        | tolerance |
      | d           | any duration |           |
      | t           | 16:30        | ±5 min    |

  @android @stage-elements
  Scenario: Step 104 reads the separate lines of an element
    Given the app is launched
    Then `#debug-box` shows the lines:
      | line                                                        |
      | Horizon <ms> ms                                             |
      | Overlay tiles network 3, storage 0, memory 5, unavailable 0 |
      | Horizon tiles: <counts>                                     |

  # fails with: `#debug-box` shows the lines `Horizon 12 ms`, `Overlay tiles network 3, storage 0, memory 5, unavailable 0`, `Horizon tiles: network 1, storage 2, memory 0`, expected `Horizon <ms> ms`, `Overlay tiles <counts>`
  @android @stage-elements @fails-at-2
  Scenario: Step 104 fails when a line is missing
    Given the app is launched
    Then `#debug-box` shows the lines:
      | line                   |
      | Horizon <ms> ms        |
      | Overlay tiles <counts> |

  @android @stage-elements
  Scenario: Step 105 reads the lines as the text is drawn
    Given the app is launched
    Then `#details-day-length` wraps into the lines:
      | line             |
      | Day length 8 h   |
      | 46 min of which  |
      | 6 h 2 min in the |
      | sun              |
    And `#details-day-length` wraps into the lines with each number ±1:
      | line             |
      | Day length 9 h   |
      | 45 min of which  |
      | 6 h 3 min in the |
      | sun              |

  # fails with: `#details-day-length` wraps into the lines
  @android @stage-elements @fails-at-2
  Scenario: Step 105 fails on lines that are not drawn so
    Given the app is launched
    Then `#details-day-length` wraps into the lines:
      | line                                               |
      | Day length 8 h 46 min of which 6 h 2 min in the sun |

  @android @stage-elements
  Scenario: Step 106 reads whether a control is enabled
    Given the app is launched
    Then `#settings-button` is enabled
    And `#location-button` is disabled

  # fails with: `#location-button` is disabled, expected enabled
  @android @stage-elements @fails-at-2
  Scenario: Step 106 fails on a disabled control that is expected to be enabled
    Given the app is launched
    Then `#location-button` is enabled

  @android @stage-elements
  Scenario: Step 107 reads toggle segments and the marked option of a choice dialog
    Given the app is launched
    Then `#overlay-option-sun-shade` is selected
    And `#overlay-option-off` is not selected
    When the user taps `#setting-start-at`
    Then `#choice-option-last-position` is selected
    And `#choice-option-current-location` is not selected

  # fails with: `#overlay-option-off` is not selected, expected it to be
  @android @stage-elements @fails-at-2
  Scenario: Step 107 fails on a segment that is not selected
    Given the app is launched
    Then `#overlay-option-off` is selected

  # fails with: `#sun-state` has no selected state
  @android @stage-elements @fails-at-2
  Scenario: Step 107 fails on an element that can be neither selected nor not
    Given the app is launched
    Then `#sun-state` is not selected

  @android @stage-elements
  Scenario: Step 108 reads a switch
    Given the app is launched
    Then `#overlay-toggle` is on

  # fails with: `#overlay-toggle` is on, expected off
  @android @stage-elements @fails-at-2
  Scenario: Step 108 fails on a switch in the other state
    Given the app is launched
    Then `#overlay-toggle` is off

  @android @stage-elements
  Scenario: Step 109 finds the element with the keyboard focus
    Given the app is launched
    Then `#search-field` has the keyboard focus

  # fails with: `#date-button` does not have the keyboard focus; it is on `#search-field`
  @android @stage-elements @fails-at-2
  Scenario: Step 109 fails on an element without the focus and names the one that has it
    Given the app is launched
    Then `#date-button` has the keyboard focus

  @android @stage-elements
  Scenario: Step 110 reads the search results in order
    Given the app is launched
    Then the search results are:
      | title   | line                | distance |
      | Zermatt | Valais, Switzerland | 12 km    |
      | Zinal   | Valais, Switzerland | 25 km    |
    And the search results are:
      | title   |
      | Zermatt |
      | Zinal   |

  # fails with: 2 search results are shown, expected 1: the results shown are `Zermatt`; `Zinal`
  @android @stage-elements @fails-at-2
  Scenario: Step 110 fails on more results than expected
    Given the app is launched
    Then the search results are:
      | title   |
      | Zermatt |

  # fails with: `#search-result-2-title` shows `Zinal`, expected `Zinal Rothorn`
  @android @stage-elements @fails-at-2
  Scenario: Step 110 fails on a result with another title
    Given the app is launched
    Then the search results are:
      | title         | distance |
      | Zermatt       | 12 km    |
      | Zinal Rothorn | 25 km    |

  @android @stage-elements
  Scenario: Step 264 reads the recent entries in order
    Given the app is launched
    Then the recent entries are:
      | title         | line                         |
      | Eiger         | peak · Grindelwald, Bern, CH |
      | jungfrau joch | search                       |
    And the recent entries are:
      | title         |
      | Eiger         |
      | jungfrau joch |

  # fails with: 2 recent entries are shown, expected 1: the recent entries shown are `Eiger`; `jungfrau joch`
  @android @stage-elements @fails-at-2
  Scenario: Step 264 fails on more recent entries than expected
    Given the app is launched
    Then the recent entries are:
      | title |
      | Eiger |

  # fails with: `#search-recent-2-line` shows `search`, expected `peak`
  @android @stage-elements @fails-at-2
  Scenario: Step 264 fails on a recent entry with another second line
    Given the app is launched
    Then the recent entries are:
      | title         | line                         |
      | Eiger         | peak · Grindelwald, Bern, CH |
      | jungfrau joch | peak                         |

  # fails with: `#search-recent-2-distance` is not shown, expected `1.0 km`
  @android @stage-elements @fails-at-2
  Scenario: Step 264 fails on a recent text that is expected with a distance
    Given the app is launched
    Then the recent entries are:
      | title         | distance |
      | Eiger         | 16 km    |
      | jungfrau joch | 1.0 km   |

  @android @stage-elements
  Scenario: Steps 111 and 112 read the addresses opened outside the app
    Given the app is launched
    Then no address has been opened outside the app
    When the user taps `#attribution-button`
    Then the address `https://opentopomap.org/` is opened outside the app
    And the address `HTTPS://OpenTopoMap.org:443` is opened outside the app

  # fails with: the address opened outside the app last is `https://opentopomap.org`, expected `https://opentopomap.org/about`
  @android @stage-elements @fails-at-3
  Scenario: Step 111 fails on another address
    Given the app is launched
    When the user taps `#attribution-button`
    Then the address `https://opentopomap.org/about` is opened outside the app

  # fails with: no address has been opened outside the app, expected `https://opentopomap.org/`
  @android @stage-elements @fails-at-2
  Scenario: Step 111 fails when nothing was opened
    Given the app is launched
    Then the address `https://opentopomap.org/` is opened outside the app

  # fails with: the app has opened `https://opentopomap.org` outside the app, expected none
  @android @stage-elements @fails-at-3
  Scenario: Step 112 fails after an address was opened
    Given the app is launched
    When the user taps `#attribution-button`
    Then no address has been opened outside the app

  @android @stage-elements
  Scenario: Step 113 reads the settings page that the app opened
    Given the app is launched
    When the user taps `#location-notice-action`
    Then the system settings are opened at the location settings
    And no address has been opened outside the app
    When the user taps `#first-run-hint-got-it`
    Then the system settings are opened at the app's page

  # fails with: expected the app's page of the system settings
  @android @stage-elements @fails-at-3
  Scenario: Step 113 fails on another settings page
    Given the app is launched
    When the user taps `#location-notice-action`
    Then the system settings are opened at the app's page

  @android @stage-elements
  Scenario: Step 114 reads a choice dialog
    Given the app is launched
    When the user taps `#setting-start-at`
    Then the choice dialog `Start at` lists the options `Last position` and `Current location`, with `Last position` marked

  # fails with: the choice dialog `Start at` marks `Last position`, expected `Current location` alone
  @android @stage-elements @fails-at-3
  Scenario: Step 114 fails on another marked option
    Given the app is launched
    When the user taps `#setting-start-at`
    Then the choice dialog `Start at` lists the options `Last position` and `Current location`, with `Current location` marked

  # fails with: the choice dialog `Start at` lists the options `Last position`, `Current location`, expected `Current location`, `Last position`
  @android @stage-elements @fails-at-3
  Scenario: Step 114 fails on options in another order
    Given the app is launched
    When the user taps `#setting-start-at`
    Then the choice dialog `Start at` lists the options `Current location` and `Last position`, with `Last position` marked

  # fails with: the choice dialog `Start at` is not open
  @android @stage-elements @fails-at-2
  Scenario: Step 114 fails when no choice dialog is open
    Given the app is launched
    Then the choice dialog `Start at` lists the options `Last position` and `Current location`, with `Last position` marked

  @android @stage-elements
  Scenario: Steps 115 and 117 read the date dialog
    Given the app is launched
    When the user taps `#date-button`
    Then the date dialog is open at 2025-12-21
    And the date dialog offers the dates from 2000-01-01 to 2100-12-31
    And the date dialog offers the dates from 2025-01-01 to 2025-12-31
    And the date dialog is open at 2025-12-21

  # fails with: the date dialog has `Sunday, December 21, 2025` selected, expected 2025-12-22
  @android @stage-elements @fails-at-3
  Scenario: Step 115 fails on another date
    Given the app is launched
    When the user taps `#date-button`
    Then the date dialog is open at 2025-12-22

  # fails with: the date dialog is not open: no element `#date-dialog` on the screen
  @android @stage-elements @fails-at-2
  Scenario: Step 115 fails when the date dialog is not open
    Given the app is launched
    Then the date dialog is open at 2025-12-21

  # fails with: the date dialog offers the months from 2020-01 to 2030-12, expected at least the dates from 2000-01-01 to 2100-12-31
  @android @stage-elements @fails-at-3
  Scenario: Step 117 fails on a shorter range
    Given the app is launched
    When the user taps `#tape-progress`
    Then the date dialog offers the dates from 2000-01-01 to 2100-12-31

  @android @stage-elements
  Scenario: Step 116 reads the clock dialog
    Given the app is launched
    When the user taps `#selected-time`
    Then the clock dialog is open at 15:30

  # fails with: the clock dialog is open at 15:30, expected 15:31
  @android @stage-elements @fails-at-3
  Scenario: Step 116 fails on another time
    Given the app is launched
    When the user taps `#selected-time`
    Then the clock dialog is open at 15:31

  # fails with: the clock dialog offers an AM/PM choice
  @android @stage-elements @fails-at-3
  Scenario: Step 116 fails on a 12-hour clock
    Given the app is launched
    When the user taps `#now-button`
    Then the clock dialog is open at 02:30

  @android @stage-elements
  Scenario: Step 118 passes while no dialog is open
    Given the app is launched
    Then no dialog is shown
    When the user taps `#attribution-button`
    Then no dialog is shown

  # fails with: is shown, expected no dialog
  @android @stage-elements @fails-at-3
  Scenario: Step 118 fails on an open dialog of the app
    Given the app is launched
    When the user taps `#date-button`
    Then no dialog is shown

  @android @stage-elements
  Scenario: Step 119 reads that no keyboard is shown
    Given the app is launched
    Then the on-screen keyboard is not shown

  # fails with: the on-screen keyboard is not shown, expected it to be
  @android @stage-elements @fails-at-2
  Scenario: Step 119 fails when the keyboard is expected but not shown
    Given the app is launched
    Then the on-screen keyboard is shown

  @android @stage-elements-keyboard
  Scenario: Step 119 reads that the keyboard is shown
    Given the app is launched
    Then the on-screen keyboard is shown

  # fails with: the on-screen keyboard is shown, expected it not to be
  @android @stage-elements-keyboard @fails-at-2
  Scenario: Step 119 fails when no keyboard is expected but one is shown
    Given the app is launched
    Then the on-screen keyboard is not shown

  @android @stage-elements-controls
  Scenario: Step 120 lists every control of the screen
    Given the app is launched
    Then the screen holds no control other than `#settings-button`, `#overlay-toggle` and `#about-licence`

  # fails with: the screen holds a control other than `#settings-button` and `#overlay-toggle`: `Licence` in `#about-licence`
  @android @stage-elements-controls @fails-at-2
  Scenario: Step 120 fails on a control that is not listed
    Given the app is launched
    Then the screen holds no control other than `#settings-button` and `#overlay-toggle`

  @android @stage-elements
  Scenario: Step 225 reads the tile counts of the debug box
    Given the app is launched
    Then the debug box counts exactly 3 network tiles for the overlay
    And the debug box counts at least 5 memory tiles for the overlay
    And the debug box counts no unavailable tiles for the overlay
    And the debug box counts exactly 1 network tile for the horizon
    And the debug box counts at most 2 storage tiles for the horizon
    And the debug box counts no unavailable tiles for the horizon

  # fails with: the debug box counts 0 memory tiles for the horizon
  @android @stage-elements @fails-at-2
  Scenario: Step 225 fails on another count
    Given the app is launched
    Then the debug box counts at least 2 memory tiles for the horizon

  # fails with: `#debug-box` is not on the screen
  @android @stage-elements-controls @fails-at-2
  Scenario: Step 225 fails without a debug box
    Given the app is launched
    Then the debug box counts no network tiles for the overlay

  @android @stage-elements
  Scenario: Step 185 reads the accessible name from the description or the text
    Given the app is launched
    Then the accessible name of `#settings-button` is `Settings`
    And the accessible name of `#sun-state` is `Sun for 2 h 15 min until 16:42`

  # fails with: the accessible name of `#settings-button` is `Settings`, expected `Menu`
  @android @stage-elements @fails-at-2
  Scenario: Step 185 fails on another name
    Given the app is launched
    Then the accessible name of `#settings-button` is `Menu`

  @android @stage-elements
  Scenario: Step 186 reads the accessible value
    Given the app is launched
    Then the accessible value of `#time-tape` is `12:00`

  # fails with: the accessible value of `#time-tape` is `12:00`, expected `13:00`
  @android @stage-elements @fails-at-2
  Scenario: Step 186 fails on another value
    Given the app is launched
    Then the accessible value of `#time-tape` is `13:00`

  # fails with: `#sun-state` has no accessible value
  @android @stage-elements @fails-at-2
  Scenario: Step 186 fails on an element without a value
    Given the app is launched
    Then the accessible value of `#sun-state` is `16:42`

  @android @stage-elements
  Scenario: Step 187 reads every role
    Given the app is launched
    Then `#settings-button` is announced as a button
    And `#overlay-toggle` is announced as a switch
    And `#time-tape` is announced as a slider
    And `#time-tape` is announced as an adjustable control
    And `#about-licence` is announced as a link
    And `#sunshine-headline` is announced as a heading
    And `#search-field` is announced as a text field
    And `#overlay-legend` is announced as a group of single choices

  # fails with: `#sunshine-headline` is announced as
  @android @stage-elements @fails-at-2
  Scenario: Step 187 fails on another role
    Given the app is launched
    Then `#sunshine-headline` is announced as a button

  @android @stage-elements
  Scenario: Step 188 reads the accessibility actions
    Given the app is launched
    Then `#time-tape` offers the accessibility actions `Earlier` and `Later`
    And `#time-tape` offers the accessibility actions `Later`

  # fails with: `#time-tape` offers the accessibility actions `Earlier`, `Later`, expected `Zoom in`, `Zoom out`
  @android @stage-elements @fails-at-2
  Scenario: Step 188 fails on actions that are not offered
    Given the app is launched
    Then `#time-tape` offers the accessibility actions `Zoom in` and `Zoom out`

  @android @stage-elements
  Scenario: Step 190 reads a polite live region
    Given the app is launched
    Then `#overlay-notice` is announced politely when it changes

  # fails with: `#offline-notice` is announced assertively when it changes, expected politely
  @android @stage-elements @fails-at-2
  Scenario: Step 190 fails on an assertive live region
    Given the app is launched
    Then `#offline-notice` is announced politely when it changes

  # fails with: `#overlay-legend` is no live region
  @android @stage-elements @fails-at-2
  Scenario: Step 190 fails on an element that is not announced
    Given the app is launched
    Then `#overlay-legend` is announced politely when it changes
