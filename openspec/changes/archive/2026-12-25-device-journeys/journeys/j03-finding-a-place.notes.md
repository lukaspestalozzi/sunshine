# Notes for j03-finding-a-place

61 steps, one launch at Interlaken at map zoom 12. All sources are in `place-search` unless another capability is named.

## Where the set-up and the values come from

| Block | Source |
| --- | --- |
| Focused empty field, keyboard | `The search pill opens Search with an empty, focused field`; `The on-screen keyboard is shown when Search opens` |
| `Searching…` until the held request is answered | `Searching… shows while the request runs and No places found after an empty answer` |
| The entry of the Eiger with kind, place and 16 km | `An entry shows its title, its second line and its distance at the right` |
| Choosing it: page closed, centre, zoom 13 | `An entry chosen below map zoom 13 is shown at zoom 13` (from zoom 10 there, 12 here; also `An entry whose extent fits …` from 12) |
| Recent entries | `A chosen place is the first recent entry while the field is empty`; `A text left without a choice is recorded trimmed, with its whitespace collapsed` |
| LV95: title, line, no request, centre | `The title repeats typed Swiss LV95 values while positions are shown as Decimal`; `Choosing typed Swiss LV95 coordinates centres the map on their position` |
| Decimal degrees to Lauterbrunnen | `Chosen coordinates get the current zoom, kept within 13 to 17` |
| Degrees, minutes and seconds to Interlaken | `Coordinates are recognised offline` (same text) |
| The pill in both formats | settings, `A chosen coordinate format shows on the map without a restart` |
| Offline notice, saved match, `No places found` | `Offline the notice line says that saved places are shown`; `No places found stands offline when no saved place matches` |
| Failing server | `After a failed request the notice line says so and the saved places stay`; HTTP 500 from `A failed search request is not retried` |
| The system's back | screens-and-navigation, `The platform's back leaves Settings and Search as their back arrows do` |
| Clearing | `Recent entries stay across a restart until Clear saved places`; settings, `Clear saved places removes the places and the answers without asking` |

Coordinates are absent from the recent entries, as in `Coordinates are never recorded, whether chosen or typed`.

## Not anchored to a scenario

1. The pill reads exactly `46.6863° N, 7.8632° E` and `46°41′10.7″ N, 7°51′47.5″ E` after the position was typed in seconds. The sources launch at 46.6863, 7.8632. The typed values are 46.686306, 7.863194, which round to the same texts.
2. `the next request to `photon.komoot.io` is not answered`: the source holds every search. The rule lapses once used (6.2), so step 13 answers the held request by the other rule, with the Eiger.

## Changed or left out

- That the keyboard is gone after a result is chosen is not checked: no rule says it.
- `Coordinates` is changed once, to `Degrees, minutes, seconds`. `Swiss grid LV95` is left out: after typed seconds or typed LV95 the centre can lie a metre from the source's, and the text would then differ.
- Offline and online are switched while the app stands on the map and on the page; the page's own reaction to the network alone is not checked, as the text changes at the same instant.

## To watch at the first run

The system's back is pressed while the keyboard may be open. On Android a first back can close only the keyboard. The existing scenarios press back once from the same state, and VIEW-2 wants back to leave the page.

## Device steps (4.8)

The keyboard check (119) and the system's back (81). No step needs the emulator only.
