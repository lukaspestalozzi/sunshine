# The self-test of the element checks (openspec/STEPS.md 6.10: steps 101, 103 to 112, 114 to 118, 120 to
# 123, 222, 224, 225 and 264). Written by hand, in the generator's format; it runs against the stub page,
# staged by the scripts stage/elements-*.js. The scenarios that need a step or a part of the world of
# another package of the same wave are in elements-joined.feature.
Feature: elements

@web @stage-elements-visible
Scenario: Elements inside the window and not covered are fully visible
Given the app is launched
Then `#coordinates-label` is fully visible
And `#now-button` is fully visible
And `#attribution-button` is fully visible
And `#details-sunrise` is fully visible

@web @stage-elements-visible @fails-at-2
Scenario: An element under an opaque element is not fully visible
Given the app is launched
Then `#settings-button` is fully visible

@web @stage-elements-visible @fails-at-2
Scenario: An element under a coloured layer that lets taps through is not fully visible
Given the app is launched
Then `#location-button` is fully visible

@web @stage-elements-visible @fails-at-2
Scenario: An element below the window is not fully visible
Given the app is launched
Then `#about-version` is fully visible

@web @stage-elements-visible @fails-at-2
Scenario: An element outside the visible part of its scrolling element is not fully visible
Given the app is launched
Then `#details-altitude` is fully visible

@web @stage-elements-visible @fails-at-2
Scenario: A hidden element is not fully visible
Given the app is launched
Then `#date-button` is fully visible

@web @stage-elements-text
Scenario: A text matches a pattern with placeholders
Given the app is launched
Then `#sunshine-headline` shows `Sunshine <a>–<b>, <c>–<d>` where:
| placeholder | value | tolerance |
| a | any time | |
| b | 14:50 | ±1 min |
| c | 15:11 | |
| d | any time | |
And `#details-day-length` shows `Day length <h> h <m> min` where:
| placeholder | value |
| h | at least 8 |
| m | any whole number |
And `#details-elevation` shows `Elevation <e>°` where:
| placeholder | value | tolerance |
| e | -12 | ±5 % |
And `#sunshine-headline` shows `Sunshine <rest>` where:
| placeholder | value |
| rest | any text |
And `#details-day-length` shows `Day length <d>` where:
| placeholder | value |
| d | any duration |
And `#sunshine-headline` shows `Sunshine <a>, <b>` where:
| placeholder | value |
| b | 15:11–15:52 |

@web @stage-elements-text @fails-at-2
Scenario: A time outside its tolerance does not match
Given the app is launched
Then `#sunshine-headline` shows `Sunshine <a>–<b>, <c>–<d>` where:
| placeholder | value | tolerance |
| b | 14:53 | ±1 min |

@web @stage-elements-text @fails-at-2
Scenario: A number outside its bound does not match
Given the app is launched
Then `#details-day-length` shows `Day length <h> h <m> min` where:
| placeholder | value |
| h | at least 9 |

@web @stage-elements-text @fails-at-2
Scenario: A text that is not there does not match
Given the app is launched
Then `#details-day-length` shows `Day length <h> h` where:
| placeholder | value |
| h | any whole number |

@web @stage-elements-text
Scenario: An element shows its lines
Given the app is launched
Then `#debug-box` shows the lines:
| line |
| Horizon tiles: network <n>, storage 0, memory 3, unavailable 1 |
| Overlay tiles: memory 12 |
| Memory used: 12 MiB |
| of 512 MiB |

@web @stage-elements-text @fails-at-2
Scenario: Lines that the element does not show fail
Given the app is launched
Then `#debug-box` shows the lines:
| line |
| Horizon tiles: network <n>, storage 0, memory 3, unavailable 1 |
| Overlay tiles: memory 12 |
| Memory used: 12 MiB of 512 MiB |

@web @stage-elements-text
Scenario: A text wraps into the rows in which it is drawn
Given the app is launched
Then `#first-run-hint-text` wraps into the lines:
| line |
| Sunrise 08:12 |
| Sunset 16:40 |
And `#first-run-hint-text` wraps into the lines with each time ±2 min:
| line |
| Sunrise 08:10 |
| Sunset 16:42 |

@web @stage-elements-text @fails-at-2
Scenario: A text that is drawn in other rows fails
Given the app is launched
Then `#first-run-hint-text` wraps into the lines:
| line |
| Sunrise 08:12 Sunset 16:40 |

@web @stage-elements-text @fails-at-2
Scenario: A wrapped row outside its tolerance fails
Given the app is launched
Then `#first-run-hint-text` wraps into the lines with each time ±2 min:
| line |
| Sunrise 08:15 |
| Sunset 16:40 |

@web @stage-elements-text @fails-at-2
Scenario: A text that nothing noted is no text to compare with
Given the app is launched
Then `#details-day-length` shows the text noted as `day`

@web @stage-elements-states
Scenario: Enabled, disabled, selected, on, off and the focus
Given the app is launched
Then `#now-button` is enabled
And `#clear-saved-button` is disabled
And `#date-button` is disabled
And `#overlay-option-sun-shade` is selected
And `#overlay-option-off` is not selected
And `#debug-switch-tiles` is on
And `#debug-switch-timings` is off
And `#search-field` has the keyboard focus

@web @stage-elements-states @fails-at-2
Scenario: A disabled element is not enabled
Given the app is launched
Then `#clear-saved-button` is enabled

@web @stage-elements-states @fails-at-2
Scenario: An element disabled around it is not enabled
Given the app is launched
Then `#date-button` is enabled

@web @stage-elements-states @fails-at-2
Scenario: An enabled element is not disabled
Given the app is launched
Then `#now-button` is disabled

@web @stage-elements-states @fails-at-2
Scenario: A segment that is not checked is not selected
Given the app is launched
Then `#overlay-option-off` is selected

@web @stage-elements-states @fails-at-2
Scenario: A checked segment is selected
Given the app is launched
Then `#overlay-option-sun-shade` is not selected

@web @stage-elements-states @fails-at-2
Scenario: A switch that is on is not off
Given the app is launched
Then `#debug-switch-tiles` is off

@web @stage-elements-states @fails-at-2
Scenario: A button is no switch
Given the app is launched
Then `#now-button` is on

@web @stage-elements-states @fails-at-2
Scenario: An element without the focus does not have it
Given the app is launched
Then `#now-button` has the keyboard focus

@web @stage-elements-states
Scenario: An element is the HTML element that the user operates
Given the app is launched
Then `#now-button` is the HTML element `button`
And `#search-field` is the HTML element `input`
And `#date-dialog` is the HTML element `dialog`
And `#about-licence` is the HTML element `a`
And `#location-notice` is the HTML element `button`
And `#details` is the HTML element `div`

@web @stage-elements-states @fails-at-2
Scenario: Another HTML element fails
Given the app is launched
Then `#map` is the HTML element `button`

@web @stage-elements-results
Scenario: The search results are the rows of the table
Given the app is launched
Then the search results are:
| title | line | distance |
| Eiger | Peak · Bern, Switzerland | 16 km |
| Eigerplatz | | 40 km |
And the search results are:
| title |
| Eiger |
| Eigerplatz |

@web @stage-elements-results @fails-at-2
Scenario: Fewer rows than results fail
Given the app is launched
Then the search results are:
| title |
| Eiger |

@web @stage-elements-results @fails-at-2
Scenario: Results in another order fail
Given the app is launched
Then the search results are:
| title |
| Eigerplatz |
| Eiger |

@web @stage-elements-results @fails-at-2
Scenario: A line that the result does not have fails
Given the app is launched
Then the search results are:
| title | line |
| Eiger | Peak · Bern, Switzerland |
| Eigerplatz | Square |

@web @stage-elements-recent
Scenario: The recent entries are the rows of the table
Given the app is launched
Then the recent entries are:
| title | line | distance |
| Eiger | peak · Grindelwald, Bern, CH | 16 km |
| jungfrau joch | search | |
And the recent entries are:
| title |
| Eiger |
| jungfrau joch |

@web @stage-elements-recent @fails-at-2
Scenario: Fewer rows than recent entries fail
Given the app is launched
Then the recent entries are:
| title |
| Eiger |

@web @stage-elements-recent @fails-at-2
Scenario: Recent entries in another order fail
Given the app is launched
Then the recent entries are:
| title |
| jungfrau joch |
| Eiger |

@web @stage-elements-recent @fails-at-2
Scenario: A distance that the recent entry does not have fails
Given the app is launched
Then the recent entries are:
| title | distance |
| Eiger | 16 km |
| jungfrau joch | 3 km |

@web @stage-elements-links
Scenario: Links and a button open their addresses in new tabs
Given the app is launched
Then no address has been opened outside the app
When the user taps `OpenStreetMap` in `#attribution-map`
Then the address `https://www.openstreetmap.org/copyright` is opened outside the app
When the user taps `OpenTopoMap` in `#attribution-map`
Then the address `https://opentopomap.org/` is opened outside the app
When the user taps `#about-licence`
Then the address `<origin>/licence.txt` is opened outside the app
When the user taps `#now-button`
Then the address `https://photon.komoot.io` is opened outside the app
And `#map-screen` is shown
And the browser's address is the same as at the launch

@web @stage-elements-links @fails-at-3
Scenario: An address that was opened fails the check for none
Given the app is launched
When the user taps `OpenTopoMap` in `#attribution-map`
Then no address has been opened outside the app

@web @stage-elements-links @fails-at-3
Scenario: Another address than the one opened fails
Given the app is launched
When the user taps `OpenTopoMap` in `#attribution-map`
Then the address `https://opentopomap.org/about` is opened outside the app

@web @stage-elements-links @fails-at-4
Scenario: An address counts once for the check that follows its opening
Given the app is launched
When the user taps `OpenTopoMap` in `#attribution-map`
Then the address `https://opentopomap.org` is opened outside the app
And the address `https://opentopomap.org` is opened outside the app

@web @stage-elements-dialogs
Scenario: The dialogs are open at their values
Given the app is launched
Then the choice dialog `Coordinates` lists the options `Decimal`, `Degrees, minutes, seconds` and `Swiss grid LV95`, with `Degrees, minutes, seconds` marked
And the date dialog is open at 2025-12-21
And the date dialog offers the dates from 2000-01-01 to 2100-12-31
And the date dialog offers the dates from 2025-01-01 to 2025-12-31
And the clock dialog is open at 08:05

@web @stage-elements-dialogs @fails-at-2
Scenario: Another marked option fails
Given the app is launched
Then the choice dialog `Coordinates` lists the options `Decimal`, `Degrees, minutes, seconds` and `Swiss grid LV95`, with `Decimal` marked

@web @stage-elements-dialogs @fails-at-2
Scenario: Options in another order fail
Given the app is launched
Then the choice dialog `Coordinates` lists the options `Decimal`, `Swiss grid LV95` and `Degrees, minutes, seconds`, with `Degrees, minutes, seconds` marked

@web @stage-elements-dialogs @fails-at-2
Scenario: Another title fails
Given the app is launched
Then the choice dialog `Start at` lists the options `Decimal`, `Degrees, minutes, seconds` and `Swiss grid LV95`, with `Degrees, minutes, seconds` marked

@web @stage-elements-dialogs @fails-at-2
Scenario: Another date fails
Given the app is launched
Then the date dialog is open at 2025-12-22

@web @stage-elements-dialogs @fails-at-2
Scenario: Dates beyond the dialog's range fail
Given the app is launched
Then the date dialog offers the dates from 2000-01-01 to 2101-01-01

@web @stage-elements-dialogs @fails-at-2
Scenario: Another time fails
Given the app is launched
Then the clock dialog is open at 08:06

@web @stage-elements-dialogs @stage-elements-ampm @fails-at-2
Scenario: A clock dialog that offers AM and PM fails
Given the app is launched
Then the clock dialog is open at 08:05

@web @stage-elements-closed @fails-at-2
Scenario: A closed dialog is not open
Given the app is launched
Then the date dialog is open at 2025-12-21

@web @fails-at-2
Scenario: An open dialog is a dialog shown
Given the app is launched
Then no dialog is shown

@web @stage-elements-controls
Scenario: The screen holds only the controls of the list
Given the app is launched
Then the screen holds no control other than `#map`, `#coordinates-label`, `#settings-button`, `#sun-panel`, `#legend-shade` and `#attribution-map`
And the screen holds no control other than `#map-screen`

@web @stage-elements-controls @fails-at-2
Scenario: An element that reacts to a tap is a control
Given the app is launched
Then the screen holds no control other than `#map`, `#coordinates-label`, `#settings-button`, `#sun-panel` and `#attribution-map`

@web @stage-elements-controls @fails-at-2
Scenario: A link is a control
Given the app is launched
Then the screen holds no control other than `#map`, `#coordinates-label`, `#settings-button`, `#sun-panel` and `#legend-shade`

@web @stage-elements-controls @fails-at-2
Scenario: A button inside an element that listens is still a control
Given the app is launched
Then the screen holds no control other than `#map`, `#coordinates-label`, `#settings-button`, `#legend-shade` and `#attribution-map`

@web
Scenario: The page keeps its address and its robots directive
Given the app is launched
Then the browser's address is the same as at the launch
And the page's robots directive is `noindex, nofollow`
When the user reloads the page
Then the browser's address is the same as at the launch

@web @stage-elements-address @fails-at-2
Scenario: Another address than at the launch fails
Given the app is launched
Then the browser's address is the same as at the launch

@web @fails-at-2
Scenario: Another robots directive fails
Given the app is launched
Then the page's robots directive is `noindex`

@web @stage-elements-robots @fails-at-2
Scenario: Two robots directives fail
Given the app is launched
Then the page's robots directive is `noindex, nofollow`

@web
Scenario: A file of the website has its lines
Given the app is launched
Then the website's file `__harness/blank` has the lines:
| line |
| <!doctype html><html lang="en"><head><meta charset="utf-8"><title>blank</title></head><body></body></html> |

@web @fails-at-2
Scenario: A file that the website does not have fails
Given the app is launched
Then the website's file `robots.txt` has the lines:
| line |
| User-agent: * |
| Disallow: / |

@web @fails-at-2
Scenario: Other lines than the file's fail
Given the app is launched
Then the website's file `__harness/blank` has the lines:
| line |
| <!doctype html> |

@web @stage-elements-text
Scenario: The debug box counts the tiles of each source
Given the app is launched
Then the debug box counts at least 1 network tile for the horizon
And the debug box counts exactly 207 network tiles for the horizon
And the debug box counts exactly 1 unavailable tile for the horizon
And the debug box counts no network tiles for the overlay
And the debug box counts exactly 12 memory tiles for the overlay
And the debug box counts at most 0 storage tiles for the overlay

@web @stage-elements-text @fails-at-2
Scenario: Another count of tiles fails
Given the app is launched
Then the debug box counts no unavailable tiles for the horizon

@web @fails-at-2
Scenario: A debug box that shows no counts counts none
Given the app is launched
Then the debug box counts at least 1 memory tile for the overlay
