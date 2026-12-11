# debug-info Specification

## Purpose

The debug switches of the Settings page and the debug box on the map: its groups `Timings`, `Tiles`, `Day state` and `Agreement check`, their lines, values and formats, and the agreement check of the `Sun & shade` overlay against the point tracer: spec/SPEC.md section 3.11, rules DEBUG-1 to DEBUG-7.

## Requirements

### Requirement: DEBUG-1 Debug switches
The `Debug` section MUST hold the switches `Timings`, `Tiles`, `Day state` and `Agreement check` in every build of the app, including the release build and the published website. Each switch MUST show one group of lines in the debug box. While `Agreement check` is off, the agreement check (DEBUG-7) MUST NOT run.

#### Scenario: The Debug section holds the four switches in order
@android @ios @web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-section-debug` lies above `#debug-switch-timings`
- AND `#debug-switch-timings` lies above `#debug-switch-tiles`
- AND `#debug-switch-tiles` lies above `#debug-switch-day-state`
- AND `#debug-switch-day-state` lies above `#debug-switch-agreement`
- AND the accessible name of `#debug-switch-timings` is `Timings`
- AND the accessible name of `#debug-switch-tiles` is `Tiles`
- AND the accessible name of `#debug-switch-day-state` is `Day state`
- AND the accessible name of `#debug-switch-agreement` is `Agreement check`

#### Scenario: The Agreement check switch shows its one line
@android @ios @web
- GIVEN the stored settings are:
  | setting         | value     |
  | Agreement check | on        |
  | First-run hint  | dismissed |
- AND the app is launched
- WHEN the clock reaches 6 s
- THEN `#debug-box` shows the lines:
  | line        |
  | Agreement – |

#### Scenario: The Tiles switch shows the tiles group
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user turns `#debug-switch-tiles` on
- AND the user goes back
- AND the clock reaches 6 s
- THEN `#debug-box` shows `Grid tiles <grid> Horizon tiles <horizon>` where:
  | placeholder | value    |
  | grid        | any text |
  | horizon     | any text |

#### Scenario: The agreement check does not run while its switch is off
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the horizon at Interlaken is complete at 0° in every direction
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Custom    |
  | Sun & shade cell | 8 pt      |
  | Sun & shade step | 30 min    |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 11
- WHEN the user taps `#overlay-option-sun-shade`
- THEN the overlay shows shade around the crosshair
- AND no elevation tile requests of zoom 14 have been sent

#### Scenario: Manual check: the release build and the published website hold the debug switches
@android @ios @web
- GIVEN the release build of the app installed on the device, or the published website opened in the browser, without any test-only switch
- WHEN the user opens the Settings page and turns on `Timings`, `Tiles`, `Day state` and `Agreement check` one after the other, returning to the map after each
- THEN the `Debug` section holds the four switches in this order, and each switch adds its own group of lines to the debug box on the map

### Requirement: DEBUG-2 Debug box
While at least one debug switch is on, the map screen MUST show the debug box (UI-21); while every switch is off, it MUST NOT be shown. It MUST show the lines of the groups switched on, in the order `Timings`, `Tiles`, `Day state`, `Agreement check`, and within each group in the order of DEBUG-4 to DEBUG-7, one value per line.

#### Scenario: No debug box while every switch is off
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN `#debug-box` is not shown

#### Scenario: One switch on shows the debug box and switching it off hides it
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN the user taps `#settings-button`
- AND the user turns `#debug-switch-day-state` on
- AND the user goes back
- THEN `#debug-box` is shown
- WHEN the user taps `#settings-button`
- AND the user turns `#debug-switch-day-state` off
- AND the user goes back
- THEN `#debug-box` is not shown

#### Scenario: Timings, Day state and Agreement check follow in their order, one value per line
@android @ios @web
- GIVEN the window is 820 × 1180 pt
- AND the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Custom    |
  | Sun & shade cell | 8 pt      |
  | Sun & shade step | 30 min    |
  | Timings          | on        |
  | Day state        | on        |
  | Agreement check  | on        |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 11
- WHEN the user taps `#overlay-option-sun-shade`
- AND the clock reaches 6 s
- THEN `#debug-box` shows the lines:
  | line                                |
  | Horizon <a> (tiles <b>)             |
  | Sun periods <c>                     |
  | Grid <d>, image <e>                 |
  | Day 48 steps (<f> night) <g>        |
  | Day 48/48 steps, 8 pt / 30 min      |
  | Area 820×1180 pt, zoom 11.0          |
  | Reused 0 %                          |
  | Cache <h>                           |
  | Agreement <i> of <j> cells (100 %)  |

#### Scenario: Timings come before Tiles and Tiles before Day state
@android @ios @web
- GIVEN the window is 820 × 1180 pt
- AND the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Custom    |
  | Sun & shade cell | 8 pt      |
  | Sun & shade step | 30 min    |
  | Timings          | on        |
  | Tiles            | on        |
  | Day state        | on        |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 11
- WHEN the user taps `#overlay-option-sun-shade`
- AND the clock reaches 6 s
- THEN `#debug-box` shows `Horizon <a> Sun periods <b> Grid <c>, image <d> Day 48 steps (<e> night) <f> Grid tiles <g> Day 48/48 steps, 8 pt / 30 min Area 820×1180 pt, zoom 11.0 Reused 0 % Cache <h>` where:
  | placeholder | value            |
  | c           | any duration     |
  | d           | any duration     |
  | e           | any whole number |
  | f           | any duration     |

### Requirement: DEBUG-3 Values and formats
Each line MUST show the value of the most recent computation of its kind since launch; before the first, it shows its label, the text before its first value, then a space and `–`, such as `Grid –`. Values MUST be recorded whether or not the box is shown, so that switching a group on shows the latest values at once; they are not kept across restarts. Durations are shown in ms or s, readable at a glance.

#### Scenario: Lines without a computation yet show their label and a dash
@android @ios @web
- GIVEN the stored settings are:
  | setting        | value     |
  | Timings        | on        |
  | First-run hint | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the clock reaches 6 s
- THEN `#debug-box` shows the lines:
  | line                    |
  | Horizon <a> (tiles <b>) |
  | Sun periods <c>         |
  | Grid –                  |
  | Day –                   |

#### Scenario: The Day state lines show a dash before the first day
@android @ios @web
- GIVEN the stored settings are:
  | setting        | value     |
  | Day state      | on        |
  | First-run hint | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the clock reaches 6 s
- THEN `#debug-box` shows the lines:
  | line       |
  | Day –      |
  | Area –     |
  | Reused –   |
  | Cache <c>  |

#### Scenario: Values recorded while the box is hidden show as soon as the group is switched on
@android @ios @web
- GIVEN the window is 440 × 956 pt
- AND the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Custom    |
  | Sun & shade cell | 8 pt      |
  | Sun & shade step | 30 min    |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 11
- AND the user taps `#overlay-option-sun-shade`
- AND the clock reaches 6 s
- WHEN the user taps `#settings-button`
- AND the user turns `#debug-switch-day-state` on
- AND the user goes back
- THEN `#debug-box` shows the lines:
  | line                           |
  | Day 48/48 steps, 8 pt / 30 min |
  | Area 440×956 pt, zoom 11.0     |
  | Reused 0 %                     |
  | Cache <c>                      |

#### Scenario: Values are not kept across a restart
@android @ios @web
- GIVEN the window is 440 × 956 pt
- AND the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Custom    |
  | Sun & shade cell | 8 pt      |
  | Sun & shade step | 30 min    |
  | Day state        | on        |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 11
- AND the user taps `#overlay-option-sun-shade`
- WHEN the app is closed
- AND the app is launched
- AND the clock reaches 12 s
- THEN `#debug-box` shows the lines:
  | line      |
  | Day –     |
  | Area –    |
  | Reused –  |
  | Cache <c> |

### Requirement: DEBUG-4 Timings group
`Timings` MUST show four lines, first `Horizon <t> (tiles <t>)`: the last horizon profile of the selected location, its total duration and the part spent loading its elevation tiles; then `Sun periods <t>`: the last computation of the day's sun periods from a horizon profile.

#### Scenario: The Timings lines give durations and the day's steps
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Custom    |
  | Sun & shade cell | 8 pt      |
  | Sun & shade step | 30 min    |
  | Timings          | on        |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 11
- WHEN the user taps `#overlay-option-sun-shade`
- AND the clock reaches 6 s
- THEN `#debug-box` shows `Horizon <a> (tiles <b>) Sun periods <c> Grid <d>, image <e> Day 48 steps (<f> night) <g>` where:
  | placeholder | value            |
  | a           | any duration     |
  | b           | any duration     |
  | c           | any duration     |
  | d           | any duration     |
  | e           | any duration     |
  | f           | any whole number |
  | g           | any duration     |

### Requirement: DEBUG-4 Timings group – overlay lines
The third and fourth `Timings` lines MUST be `Grid <t>, image <t>`: the last `Sun & shade` overlay computed for the selected time, the sun/shade grid and drawing its image; and `Day <n> steps (<m> night) <t>`: the last `Sun & shade` day computed to its end, its number of steps, how many of them are overlay night steps (SHADE-5), and its duration.

#### Scenario: The Day timing counts the steps of a Fast day
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | Timings          | on        |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- AND the clock reaches 6 s
- THEN `#debug-box` shows `Horizon <a> Sun periods <b> Grid <c>, image <d> Day 144 steps (<e> night) <f>` where:
  | placeholder | value            |
  | e           | any whole number |
  | f           | any duration     |

### Requirement: DEBUG-5 Tiles group
`Tiles` MUST show these lines about elevation tiles, as far as the implementation can tell, first `Grid tiles`, then the number of elevation tiles of the last `Sun & shade` grid (all parts of one step together) and how many of them came from the network, from storage on the device (apps only) and from memory, and how many were unavailable (missing, offline or failed).

#### Scenario: After an overlay both tile lines start with a number
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Custom    |
  | Sun & shade cell | 8 pt      |
  | Sun & shade step | 30 min    |
  | Tiles            | on        |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 11
- WHEN the user taps `#overlay-option-sun-shade`
- AND the clock reaches 6 s
- THEN `#debug-box` shows `Grid tiles <g><grid> Horizon tiles <h><horizon>` where:
  | placeholder | value            |
  | g           | any whole number |
  | grid        | any text         |
  | h           | any whole number |
  | horizon     | any text         |

### Requirement: DEBUG-5 Tiles group – horizon tiles and memory
The `Tiles` group MUST then show `Horizon tiles`, then the same for the last horizon profile of the selected location, and `Memory`, then the memory that the elevation tiles kept in memory take now, if the implementation keeps tiles in memory between uses.

#### Scenario: Before any overlay the grid tiles line shows a dash and the horizon tiles a number
@android @ios @web
- GIVEN the stored settings are:
  | setting        | value     |
  | Tiles          | on        |
  | First-run hint | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the clock reaches 6 s
- THEN `#debug-box` shows `Grid tiles – Horizon tiles <n><rest>` where:
  | placeholder | value            |
  | n           | any whole number |
  | rest        | any text         |

### Requirement: DEBUG-6 Day state group
`Day state` MUST show these lines about the `Sun & shade` day, first `Day <c>/<n> steps, <cell> pt / <step> min`: its steps ready to be shown (TIME-17) of all its steps, its cell size and its step; then `Area <w>×<h> pt, zoom <z>`: its area's width and height in whole pt, and its map zoom with one decimal, each rounded half up.

#### Scenario: The Day state lines of a fresh Fast day
@android @ios @web
- GIVEN the window is 440 × 956 pt
- AND the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | Day state        | on        |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- AND the clock reaches 6 s
- THEN `#debug-box` shows the lines:
  | line                            |
  | Day 144/144 steps, 4 pt / 10 min |
  | Area 440×956 pt, zoom 12.0      |
  | Reused 0 %                      |
  | Cache <c>                       |

#### Scenario: The map zoom of the day is shown with one decimal rounded half up
@android @ios @web
- GIVEN the window is 440 × 956 pt
- AND the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Custom    |
  | Sun & shade cell | 8 pt      |
  | Sun & shade step | 30 min    |
  | Day state        | on        |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 11.36
- WHEN the user taps `#overlay-option-sun-shade`
- AND the clock reaches 6 s
- THEN `#debug-box` shows the lines:
  | line                           |
  | Day 48/48 steps, 8 pt / 30 min |
  | Area 440×956 pt, zoom 11.4     |
  | Reused 0 %                     |
  | Cache <c>                      |

### Requirement: DEBUG-6 Day state group – reuse and cache
The `Day state` group MUST then show `Reused <p> %`: the share of the day's area covered by cells reused from earlier days (SHADE-14), in whole percent, rounded half up, `Reused 0 %` when nothing is reused; and `Cache`, then the number of computed days kept (SHADE-13) and, as far as the implementation can tell, the memory they take.

#### Scenario: Nothing is reused after zooming in
@android @ios @web
- GIVEN the window is 440 × 956 pt
- AND the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Custom    |
  | Sun & shade cell | 8 pt      |
  | Sun & shade step | 30 min    |
  | Day state        | on        |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 11
- AND the user taps `#overlay-option-sun-shade`
- WHEN the user pinches the map to zoom in by 1 level
- AND the clock reaches 6 s
- THEN the map zoom is 12
- AND `#debug-box` shows the lines:
  | line                           |
  | Day 48/48 steps, 8 pt / 30 min |
  | Area 440×956 pt, zoom 12.0     |
  | Reused 0 %                     |
  | Cache <c>                      |

### Requirement: DEBUG-7 Agreement check
While `Agreement check` is on, the app MUST check every shown `Sun & shade` overlay one time, after it has stopped changing: at least 50 of its cells, chosen at random over its area, against the point tracer. An overlay that has already stopped changing when the check is switched on MUST be checked at once.

#### Scenario: An overlay that has stopped changing is checked as soon as the switch is on
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Custom    |
  | Sun & shade cell | 8 pt      |
  | Sun & shade step | 30 min    |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 11
- AND the user taps `#overlay-option-sun-shade`
- AND the clock reaches 6 s
- WHEN the user taps `#settings-button`
- AND the user turns `#debug-switch-agreement` on
- AND the user goes back
- THEN `#debug-box` shows the lines:
  | line                               |
  | Agreement <a> of <n> cells (100 %) |

#### Scenario: The check traces terrain of its own once the overlay has stopped changing
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the horizon at Interlaken is complete at 0° in every direction
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Custom    |
  | Sun & shade cell | 8 pt      |
  | Sun & shade step | 30 min    |
  | Agreement check  | on        |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 11
- WHEN the user taps `#overlay-option-sun-shade`
- AND the clock reaches 6 s
- THEN the overlay shows shade around the crosshair
- AND at least 1 elevation tile request of zoom 14 has been sent
- AND `#debug-box` shows the lines:
  | line                               |
  | Agreement <a> of <n> cells (100 %) |

#### Scenario: The check compares at least 50 cells
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | Agreement check  | on        |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- AND the clock reaches 6 s
- THEN `#debug-box` shows `Agreement <a> of <n> cells (100 %)` where:
  | placeholder | value       |
  | n           | at least 50 |

### Requirement: DEBUG-7 Agreement check – comparison of a cell
For each checked cell, the app MUST compare the sunshine at an instant (sun, shade or unknown) at its sample point, at the overlay's time, with the sun position of the centre of the area that cell was computed for, with the cell's state; a cell whose horizon profile cannot be computed MUST be skipped.

#### Scenario: Every cell of a night overlay on a plain agrees with the point tracer
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Fast      |
  | Agreement check  | on        |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 12
- WHEN the user taps `#overlay-option-sun-shade`
- AND the clock reaches 6 s
- THEN `#debug-box` shows the lines:
  | line                               |
  | Agreement <a> of <n> cells (100 %) |

#### Scenario: Cells without a horizon profile are skipped
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the device is offline
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Custom    |
  | Sun & shade cell | 8 pt      |
  | Sun & shade step | 30 min    |
  | Agreement check  | on        |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 11
- WHEN the user taps `#overlay-option-sun-shade`
- AND the clock reaches 6 s
- THEN `#debug-box` shows the lines:
  | line                          |
  | Agreement 0 of 0 cells (0 %)  |

### Requirement: DEBUG-7 Agreement check – the line
The line MUST read `Agreement …` while checking, then, until the next check starts, `Agreement <a> of <n> cells (<p> %)`, where `<n>` is the number of cells compared, `<a>` how many agree, and `<p>` = a × 100 / n rounded down (`0 %` when n = 0).

#### Scenario: The line reads Agreement … while checking and then the result
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND every elevation tile of zoom 14 is not answered
- AND the horizon at Interlaken is complete at 0° in every direction
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Custom    |
  | Sun & shade cell | 8 pt      |
  | Sun & shade step | 30 min    |
  | Agreement check  | on        |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 11
- WHEN the user taps `#overlay-option-sun-shade`
- AND the clock reaches 6 s
- THEN the overlay shows shade around the crosshair
- AND `#debug-box` shows the lines:
  | line        |
  | Agreement … |
- WHEN every elevation tile of zoom 14 is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#debug-box` shows the lines:
  | line                               |
  | Agreement <a> of <n> cells (100 %) |

### Requirement: DEBUG-7 Agreement check – abandoned checks and side effects
A check MUST be abandoned, and never reported, when its overlay is no longer shown or the check is switched off; the line then reads `Agreement –`. The check MUST run in the background. Its horizon profiles MUST NOT change the `Horizon` lines nor the selected location's values.

#### Scenario: Switching the overlay off abandons a running check
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND every elevation tile of zoom 14 is not answered
- AND the horizon at Interlaken is complete at 0° in every direction
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Custom    |
  | Sun & shade cell | 8 pt      |
  | Sun & shade step | 30 min    |
  | Agreement check  | on        |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 11
- AND the user taps `#overlay-option-sun-shade`
- WHEN the clock reaches 6 s
- THEN `#debug-box` shows the lines:
  | line        |
  | Agreement … |
- WHEN the user taps `#overlay-option-off`
- THEN `#debug-box` shows the lines:
  | line        |
  | Agreement – |
- WHEN every elevation tile of zoom 14 is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#debug-box` shows the lines:
  | line        |
  | Agreement – |

#### Scenario: The check leaves the selected location's sun periods unchanged
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the horizon at Interlaken is complete at 90° in every direction
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Custom    |
  | Sun & shade cell | 8 pt      |
  | Sun & shade step | 30 min    |
  | Agreement check  | on        |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 11
- THEN `#sunshine-headline` shows `Sunshine none this day`
- WHEN the user taps `#overlay-option-sun-shade`
- AND the clock reaches 6 s
- THEN `#debug-box` shows the lines:
  | line                               |
  | Agreement <a> of <n> cells (100 %) |
- AND `#sunshine-headline` shows `Sunshine none this day`

#### Scenario: The check leaves the Horizon lines unchanged
@android @ios @web
- GIVEN the current time is 2025-12-21 02:00
- AND the stored settings are:
  | setting          | value     |
  | Shade resolution | Custom    |
  | Sun & shade cell | 8 pt      |
  | Sun & shade step | 30 min    |
  | Timings          | on        |
  | First-run hint   | dismissed |
- AND the app is launched showing Interlaken at map zoom 11
- AND the user taps `#overlay-option-sun-shade`
- AND the clock reaches 6 s
- WHEN the text of `#debug-box` is noted as `before the check`
- AND the user taps `#settings-button`
- AND the user turns `#debug-switch-agreement` on
- AND the user goes back
- THEN `#debug-box` shows `<timings> Agreement <a> of <n> cells (100 %)` where:
  | placeholder | value       |
  | n           | at least 50 |
- WHEN the user taps `#settings-button`
- AND the user turns `#debug-switch-agreement` off
- AND the user goes back
- THEN `#debug-box` shows the text noted as `before the check`
