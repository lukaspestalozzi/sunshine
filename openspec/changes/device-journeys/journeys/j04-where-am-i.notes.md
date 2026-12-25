# Notes for j04-where-am-i

69 steps, three launches: the first, one for `Start at`, one after the withdrawn permission. All sources are in `my-location` unless another capability is named.

## Where the set-up and the values come from

| Block | Source |
| --- | --- |
| No dialog at launch, dialog at the tap, both choices | `No location permission dialog is shown at launch or on a return to the app`; `A tap of the location button asks for location access`; `The location permission dialog offers precise and approximate access` |
| Approximate access: notice, waiting | `A tap that the user answers with approximate access shows the approximate notice` |
| Grindelwald with 2 km, centre ±0.04° | `A tap on the ready button with approximate access centres the map and shows the approximate notice` |
| Old and idle after 61 s | `A position stays fresh for at least 20 s and at most 60 s`; `The ready button turns idle again when the position gets old` |
| Precise access given while the app is away, dot with the next position | `Access granted in the system's settings shows the dot with the next position` |
| Old after a return | `The last position is old after a return from the background until a new one arrives` |
| Pixels #D42A20 and #8A949E | look-and-accessibility, `The position dot is Here while fresh and Stale when old, …` (same offset from the crosshair, at Interlaken) |
| `Start at` `My location`: last view, one move, no second move | map-screen, `My location shows the last view, then moves once to the first position after the launch` |
| No dialog when the choice is made with access | POS-2; `My location stays selected without a note once access is allowed` is the nearest |
| `Location is switched off.` | `A tap with the device's location switched off shows the notice` |
| Withdrawn access, launch, a tap asks again | platform-ios, `After the session a tap asks for access again` |
| Refused for good, notice, action | `A tap after the user refused for good in the dialog shows the notice`; `The Settings action of the refused notice opens the app's system settings` |
| Screen reader: still shown after 60 s, then dismissed | `With a screen reader on a location notice stays until the user acts` |

## Not anchored to a scenario

1. The dot's position is checked with ±0.04° under approximate access. POS-2 gives this tolerance; the source scenario uses it for the map centre only.
2. The accuracy circle of 2 km under approximate access on Android. Only an iOS scenario checks it (`Access allowed with Precise Location off shows the approximate notice`).
3. The position 46.5935° N, 7.9262° E: Lauterbrunnen plus the 0.0171° of longitude that the colour scenario uses at Interlaken, about 100 pt right of the crosshair.
4. Access raised from approximate to precise while the app is in the background. The source starts from `not decided`; POS-4 covers the change, but no scenario has it.

## Changed or left out

- "The map centres" needs a second tap: a position that arrives while the button waits does not move the map (POS-1).
- Approximate access becomes precise in step 3 of the path, while the app is in the background. The later checks then have exact positions.
- Stale grey is checked in step 3, not in step 2: in step 2 the dot lies under the crosshair, which is left out of pixel checks.
- The action of `Location is switched off.` is read but not tapped: it opens the location settings on Android and the app's page on iOS (APPLE-2), so one expected value cannot serve both.
- "Withdraw the permission, which ends the app" is written as: the app is closed, then its access is not decided. No step says that the withdrawal ends the process. After the background and a withdrawal the platform may restore the app, and that start would be no launch.
- The withdrawn state is `not decided`: `refused`, from which Android also asks again, does not exist on iOS.
- The screen reader is switched on in the middle of the scenario. The existing scenarios switch it on before the launch.

## Device steps (4.8)

The location steps (25 to 29, 31, 256), the background, the return and the close (54 to 56), the screen reader (48) and the pixels (135). No step needs the emulator only.

## To watch at the first run

- **The screen reader is switched on in a running app**, after the refusal for good. The check that the notice is still shown after 60 s holds only if the definitions can switch it on there and the app reads its state when it shows the notice, not only at its start. If the notice goes after its 8 s or more, look at this first.
- **The accuracy circle of 2 km on Android.** With approximate access the platform coarsens the position and may report another accuracy than the 2 km given, beyond the default ±10 %. If so, the check can move to the precise position later in the journey, with the 300 m of `The fresh dot is red with a circle of the reported accuracy`.

## Corrected at the first run

- Lauterbrunnen lies outside the window while the map shows Grindelwald at zoom 12, so the dot is read after the tap that centres the map (JVM: `#position-dot` is not shown).
