# Notes: j08-bad-connection

S: launch 1 s, network back 6 s, headline 11 s, the pan without internet 12 s, second return 17 s, Interlaken 18 s, Lauterbrunnen 19 s, Grindelwald 20 s, then 47.9 s and 51 s. The 429 falls in the pan that starts at 18 s, so the pause ends between 48 s and 49 s. The pan without internet is for the iPhone, which only learns from requests that fail that a network has no internet behind it.

## Where the set-ups and values come from

| Block | Source |
| --- | --- |
| Offline notice | common-states, `The notice shows when the device goes offline` |
| Fog, then white within 5 s | the same file, `Blank map tiles are loaded within 5 s of the network's return, …` |
| Hatched tape | look-and-accessibility, `Unknown steps of the tape are diagonal Hatch stripes on Fog` |
| Altitude unknown, then 500 m within 5 s | selected-location, `An unknown altitude becomes known within 5 s of the network's return` |
| Headline unknown, then known after 10 s | time-and-sun-information, `The headline updates when the network returns after an unknown result`; dotted line: common-states, `A place without elevation data reads unknown …` |
| No internet access | common-states, `A connection without internet access counts as offline in the apps` |
| Elevation server fails | common-states, `A failed elevation tile shows in the panel without a dialog`, `A place without elevation data …` |
| `Retry-After: 30` | network-etiquette, `A 429 with Retry-After pauses its server for the seconds it gives` (shifted by 17 s) |
| Full storage | offline-regions, `Tiles that cannot be stored for lack of space are used without being kept` |
| Waiting for storage at 40 % | offline-regions, `An incomplete region reads that it waits for storage while storage is low` |
| Resumes, completes | storage, `A download pauses while storage is low and resumes …`; offline-regions, `A download that waited for the network resumes …` |

## Values without a direct anchor

1. `Downloading` 30 s after storage returns. The rules say only that the download resumes by itself; the existing scenarios look after 5 min. At 40 % at least 196 elevation tiles are left, which take at least 39 s at 5 requests per second (NETW-4), so it cannot finish in 30 s. If a platform's scheduler needs longer, the wait can grow only to about 38 s.
2. `<p>` at least 41: 40 % before, and 30 s allow up to 150 tiles on each server, where 1 % is about 4 tiles.
3. The elevation tile `12/2146/1444`: the zoom-12 tile of Bristen, computed from its coordinates; it is in `T-BRI` (2145–2147 / 1443–1445).
4. The region's status in the same step in which the device goes offline: existing scenarios read `waiting for network` only after a launch offline.
5. The network values at the Alps overview, where the sources use Interlaken: the default plain is the same everywhere.

## Choices to review

- **The region stands in the storage before the first launch**, so the install is fresh but for it. Adding it with the button would open Android's notification dialog, which only an Android step answers, and the journey would have to be split.
- **Storage is low from the start.** Otherwise the region would download as soon as the network returns, take the 429 and finish before step 6. Low storage pauses only region downloads (KEEP-3); browsed tiles are still kept.
- **Storage is set to low again before the page is opened.** The step before made it full. On iOS full also counts as low, but on Android low is the job scheduler's condition (KEEP-3, step 38), so with `full` alone the region might start to download there.
- **The region is at Rjukan**, so that none of its stored tiles serves the Alps while the app is offline or the server fails.
- Two pans follow the 429, as in the source: the first one meets it, the second one needs tiles during the pause.

## Left out

- That the failed tiles are requested again is read from their pixels and values, not from the request log.
- The error check covers the altitude and the headline; a failed search is j03's.

## To watch at the first run

- `waiting for network` is read in the same instant in which the device goes offline (value 4). If the status follows with a delay, 1 s must pass first.
- Whether the download resumes within 30 s of the storage's return on each platform.

## Device steps

Storage (38), pixel and hatching (135, 230). No emulator-only step. The network steps (5, 7) rest on the simulated world on the emulator too (4.8).
