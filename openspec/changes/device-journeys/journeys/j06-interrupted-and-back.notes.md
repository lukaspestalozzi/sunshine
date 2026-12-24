# Notes: j06-interrupted-and-back

S before the second launch: launch 1 s, pan 2 s, two rotations up to 4 s, 1 s after the return 5 s, two more rotations up to 7 s, then 5 min: 12:05:07, so `12:05`. Three launches (first, after the close, after the update) and one return.

## Where the set-ups and values come from

| Block | Source |
| --- | --- |
| Custom resolution 8 pt, 30 min (little overlay work) | map-screen, `Nothing but the floating elements, the crosshair and the sun line is drawn over the map` |
| Rotation | screens-and-navigation, `A rotation keeps the camera, the date, the time, the overlay choice and the details` |
| Swiss grid | map-screen, `The search pill shows the coordinates as Swiss grid LV95 …`: `2'632'479, 1'170'652` at Interlaken |
| Open dialog restored | screens-and-navigation, `The return restores the Settings page with its open choice dialog`; the options: settings and sun-and-shade-overlay, the scenarios that list `Shade resolution` |
| Camera, date, time, overlay restored | screens-and-navigation, `The return restores the map screen with its camera, time and overlay choice …` |
| Overlay computed again after the return: no notice, no step not computed | sun-and-shade-overlay, `The other steps of the day wait until the selected time is shown` |
| Text kept | the same file, `A rotation keeps the text typed in the search field` |
| Second launch | the same file, `A later launch opens the map screen again, …`; common-states, `A launch starts with the location button idle and the attribution card expanded` |
| Collapse at the drag | map-screen, `A drag on the map collapses the attribution card before the 5 s are over` |
| Update | common-states, `Stored values are there after an update of the app`; map-screen, `The last view is kept across an update of the app` |

## Values without a direct anchor

1. `2'632'<e>, 1'170'<n>`: the anchored value with its last three digits open, since a pan ends within ±0.0001° (about 10 m) of Interlaken.
2. The overlay is sun everywhere at 09:30 on 21 June. Existing scenarios show it on the plain at 12:00 on 21 December; on 21 June the sun rises at 05:34, so at 09:30 it is well up and a plain casts no shade.
3. `Custom` marked in the dialog: the existing scenarios mark `Normal` and `Detailed`; here `Custom` is stored.
4. 7.871783° E after a drag of 50 pt at zoom 12: the value of map-screen's double-tap scenario, which moves the centre by the same 50 pt at zoom 12. ±0.0003° adds the pan's ±0.0001° to a drag's ±0.0002°. The same reason gives ±0.0002° after the pan and the rotations.

## Choices to review

- After the return 1 s passes before the overlay is read. The process is new, so the overlay is computed again (VIEW-4), and that starts only when the camera is at rest (VIEW-8, OVL-6), which a timer on S may decide. The return and the two taps take no S. The notice and the strip are read too, because sun is the untinted map: without them the pixel check would also pass with no overlay at all.
- `Coordinates` is set after the overlay and the details, so the map screen is left only once.
- That the return is no launch shows in the kept date, time and overlay choice.
- `#attribution` collapses at a drag here, for j01, where it cannot be shown.

## Left out

Nothing of the outline. The keyboard is not checked after the rotation (no rule says that it stays open). The settings and details are not checked again one by one after the update: the coordinates and the resolution stand for them.

## Device steps

Rotation (45), close (54), background and foreground (55, 56), end by the platform (59), update (209), layout (128), overlay (145). No emulator-only step.
