# The self-test of the storage steps (33 to 36, 40 to 42, 207, 258, 179, 180) and of the stand-in
# for storage faults (openspec/STEPS.md 4.5, D5.5). Written by hand, in the generator's format; it
# runs against the stub page, staged by stage/storage-app.js, which reads and writes the site's
# storage through the real platform as the app's stores would.
Feature: storage

@web @stage-storage-app
Scenario: Stored settings are entries of the settings' format, read by the app at its launch
Given the stored settings are:
| setting          | value                    |
| Coordinates      | Swiss grid LV95          |
| Details          | expanded                 |
| Last view        | Interlaken at map zoom 12 |
| Sun & shade cell | 3 pt                     |
And the first-run hint has been dismissed
And the app is launched
Then `#coordinates-text` shows `lv95 true true {"lat":46.6863,"lon":7.8632,"zoom":12} 3`
And `#debug-box` shows `read ok, available true`

@web @stage-storage-app
Scenario: A value that is not allowed is stored as written, and an unreadable one as no value
Given the stored settings are:
| setting          | value                                |
| Coordinates      | Mercator                             |
| Details          | collapsed                            |
| First-run hint   | not dismissed                        |
| Last view        | 46.5000° N, 7.5000° E at map zoom 9.5 |
| Sun & shade cell | unreadable                           |
And the app is launched
Then `#coordinates-text` shows `Mercator false false {"lat":46.5,"lon":7.5,"zoom":9.5} {unreadable`

@web @fails-at-1
Scenario: A setting of the apps only is no stored setting of the website
Given the stored settings are:
| setting             | value   |
| Browsed tiles limit | 256 MiB |

@web @fails-at-2
Scenario: Settings are stored before the launch
Given the app is launched
And the stored settings are:
| setting     | value           |
| Coordinates | Swiss grid LV95 |

@web @stage-storage-app
Scenario: Stored settings that cannot be read as a whole read as nothing, and writing still works
Given the stored settings are:
| setting     | value                     |
| Coordinates | Degrees, minutes, seconds |
And the stored settings cannot be read as a whole
And the app is launched
Then `#coordinates-text` shows `- - - - -`
And `#debug-box` shows `UnknownError, available true`
When the user reloads the page
Then `#debug-box` shows `UnknownError, available true`

@web @fails-at-2
Scenario: Stored settings are made unreadable before the launch
Given the app is launched
And the stored settings cannot be read as a whole

@web @stage-storage-app
Scenario: Storage that the browser refuses is neither read nor written
Given the stored settings are:
| setting     | value           |
| Coordinates | Swiss grid LV95 |
And the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
| osm | lat      | lon     | name  |
| N1  | 46.57763 | 8.00547 | Eiger |
And the browser refuses storage for the site
And the app is launched
Then `#coordinates-text` shows `- - - - -`
And `#debug-box` shows `SecurityError, available false`
And `#search-notice` shows `no database`
When the user taps `#clear-saved-button`
Then `#clear-saved-message` shows `no database`
And the app has saved exactly 1 place

@web @stage-storage-app
Scenario: Storage refused while the app runs holds from then on
Given the app is launched
Then `#debug-box` shows `read ok, available true`
When the browser refuses storage for the site
And the user reloads the page
Then `#debug-box` shows `SecurityError, available false`
And `#search-notice` shows `no database`

@web @stage-storage-app
Scenario: A saved answer holds the places that FIND-4 keeps, with their titles, second lines and words
Given the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
| osm | lat      | lon     | key      | value | name    | street       | housenumber | city        | state | countrycode |
| N1  | 46.57763 | 8.00547 | natural  | peak  | Eiger   |              |             | Grindelwald | Bern  | CH          |
| N11 | 46.68377 | 7.84393 | building | yes   |         | Eigerstrasse | 12          | Interlaken  | Bern  | CH          |
| N3  | 46.6     | 7.9     | natural  | peak  | <blank> |              |             |             |       |             |
| N4  | 86.0     | 7.9     | natural  | peak  | North   |              |             |             |       |             |
Then the app has saved exactly 2 places
And the app has saved exactly 1 place titled `Eiger`
And the app has saved exactly 1 place titled `Eigerstrasse 12`
And the app has saved no places titled `North`
And the app has saved an answer to `eiger`
And the app has not saved an answer to `eig`
When the app is launched
Then `#search-notice` shows `places 2 answers 1`
And `#search-result-1-line` shows `Eiger | peak · Grindelwald, Bern, CH | 2025-12-20T11:00:00.000Z | eiger`
And `#search-result-2-line` shows `Eigerstrasse 12 | address · Interlaken, Bern, CH | 2025-12-20T11:00:00.000Z | eigerstrasse 12`

@web @stage-storage-app
Scenario: A map object that two saved answers hold is saved once, and an answer without places is saved
Given the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 2 h ago, with these places:
| osm | lat      | lon     | name  |
| N1  | 46.57763 | 8.00547 | Eiger |
And the app has saved the answer to `eig` for the rounded crosshair 46.6, 8.0, received 1 h ago, with these places:
| osm | lat      | lon     | name  |
| N1  | 46.57763 | 8.00547 | Eiger |
And the app has saved the answer to `zzz` for the rounded crosshair 46.7, 7.9, received 1 h ago, with these places:
| osm | lat | lon |
Then the app has saved exactly 1 place
And the app has saved an answer to `eig`
And the app has saved an answer to `zzz`
When the app is launched
Then `#search-notice` shows `places 1 answers 3`
And `#search-result-1-line` shows `Eiger | | 2025-12-21T10:00:00.000Z | eiger`

@web @fails-at-2
Scenario: Places are saved before the launch
Given the app is launched
And the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
| osm | lat      | lon     | name  |
| N1  | 46.57763 | 8.00547 | Eiger |

@web @fails-at-1
Scenario: A column that step 18 does not name fails
Given the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
| osm | lat      | lon     | title |
| N1  | 46.57763 | 8.00547 | Eiger |

@web @fails-at-2
Scenario: A wrong count of saved places fails
Given the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
| osm | lat      | lon     | name  |
| N1  | 46.57763 | 8.00547 | Eiger |
Then the app has saved exactly 1 place titled `Eigerstrasse`

@web @fails-at-1
Scenario: Without a database no place is saved
Then the app has saved at least 1 place

@web @fails-at-2
Scenario: A saved answer is not taken for a missing one
Given the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
| osm | lat      | lon     | name  |
| N1  | 46.57763 | 8.00547 | Eiger |
Then the app has not saved an answer to `eiger`

@web @fails-at-2
Scenario: A missing answer is not taken for a saved one
Given the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
| osm | lat      | lon     | name  |
| N1  | 46.57763 | 8.00547 | Eiger |
Then the app has saved an answer to `eiger strasse`

@web @stage-storage-app
Scenario: What the app saves is read by the checks
Given the app is launched
Then the app has saved no places
And the app has not saved an answer to `stub`
When the user taps `#settings-button`
Then the app has saved exactly 1 place titled `Stub place`
And the app has saved an answer to `stub`

@web @stage-storage-app
Scenario: Generated places and answers are saved, the first longest ago and each next 1 s later
Given the app has saved 20000 generated places and 20000 generated answers, the newest received 1 day ago
Then the app has saved exactly 20000 places
And the app has saved exactly 1 place titled `Generated place 1`
And the app has saved exactly 1 place titled `Generated place 20000`
And the app has saved an answer to `generated 1`
And the app has saved an answer to `generated 20000`
And the app has not saved an answer to `generated 20001`
When the app is launched
Then `#search-notice` shows `places 20000 answers 20000`
And `#search-result-3-line` shows `Generated place 1 | | 2025-12-20T05:26:41.000Z | generated place 1`
And `#search-result-4-line` shows `Generated place 20000 | | 2025-12-20T11:00:00.000Z | generated place 20000`

@web @stage-storage-app
Scenario: Generated places and answers can differ in number
Given the app has saved 12 generated places and 3 generated answers, the newest received 1 h ago
And the app is launched
Then `#search-notice` shows `places 12 answers 3`

@web @stage-storage-app
Scenario: A removal that fails fails once, also when asked before the launch and over a reload
Given the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
| osm | lat      | lon     | name  |
| N1  | 46.57763 | 8.00547 | Eiger |
And removing the saved places fails
And the app is launched
When the user reloads the page
And the user taps `#clear-saved-button`
Then `#clear-saved-message` shows `cleared false`
And the app has saved exactly 1 place
And the app has saved an answer to `eiger`
When the user taps `#clear-saved-button`
Then `#clear-saved-message` shows `cleared true`
And the app has saved no places
And the app has not saved an answer to `eiger`

@web @stage-storage-app
Scenario: A removal that fails while the app runs
Given the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
| osm | lat      | lon     | name  |
| N1  | 46.57763 | 8.00547 | Eiger |
And the app is launched
When removing the saved places fails
And the user taps `#clear-saved-button`
Then `#clear-saved-message` shows `cleared false`
When the user reloads the page
And the user taps `#clear-saved-button`
Then `#clear-saved-message` shows `cleared true`
And the app has saved no places

@web @fails-at-1
Scenario: The website keeps no browsed tiles to remove
Given removing some browsed tiles fails

@web @stage-storage-app
Scenario: Clearing the site's data is a fresh install
Given the stored settings are:
| setting     | value           |
| Coordinates | Swiss grid LV95 |
And the stored settings cannot be read as a whole
And the app has saved the answer to `eiger` for the rounded crosshair 46.7, 7.9, received 1 day ago, with these places:
| osm | lat      | lon     | name  |
| N1  | 46.57763 | 8.00547 | Eiger |
And the app is launched
Then `#debug-box` shows `UnknownError, available true`
When the app is closed
And the user clears the app's data
Then the app has saved no places
And the app has not saved an answer to `eiger`
When the app is launched
Then `#coordinates-text` shows `- - - - -`
And `#debug-box` shows `read ok, available true`
And `#search-notice` shows `places 0 answers 0`

@web @stage-storage-app @fails-at-2
Scenario: The data is cleared only while the app is closed
Given the app is launched
When the user clears the app's data

@web @stage-storage-app
Scenario: Tiles that the browser has cached answer the page with their header
Given the browser has cached the map tile `13/4274/2891`, received 10 min ago with the header `Cache-Control: max-age=3600`
And the browser has cached the elevation tile `12/2137/1445`, received 10 min ago with the header `Cache-Control: max-age=3600`
And the app is launched
When the user taps `#date-button`
Then `#offline-notice` shows `200 max-age=3600, 200 max-age=3600`

@web @fails-at-2
Scenario: Tiles are cached before the launch
Given the app is launched
And the browser has cached the map tile `13/4274/2891`, received 10 min ago with the header `Cache-Control: max-age=3600`

@web @fails-at-1
Scenario: A header is written as a name and a value
Given the browser has cached the map tile `13/4274/2891`, received 10 min ago with the header `max-age=3600`
