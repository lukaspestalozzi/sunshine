# Package 17: requests, tiles and the search request

Wave 3 (needs only packages 01 and 04). Read `00-common.md` first; design D4.7, D5.1 (the rules
for users of `Platform`), D5.4, D9 gaps 4 to 7 and 13; SPEC SRC-1, NETW-1 to NETW-9, STATE-2,
TERR-2, FIND-2, in full; `openspec/STEPS.md` 5.4; the findings about NETW.

## Goal

The five services of D4.7 work against `Platform` and are unit-tested with the fake platform
on simulated time.

## Files you own

- `web/src/data/scheduler.ts`, `connectivity.ts`, `elevation.ts`, `maptiles.ts`, `photon.ts`
  (stubs of package 04), a private `tile-url.ts`, and their tests

## What to build

1. **Scheduler**: per server the limits in progress and, on the web, the 10 s and 60 min
   windows of NETW-4, counted from the page load for every request started; a request held by
   them is sent at the instant a timer releases it; the timeouts of NETW-6 on `clock`, set
   after `net.get` is called (D5.1); 404 as `not-published` for tiles; every other failure as
   NETW-6 says; the pause of NETW-9 (D9 gap 7); `needed()` asked at release, a request no
   longer needed dropped unsent; cancel; `slowed` (D9 gap 6); offline requests fail at once and
   count for the windows (5.4).
2. **Elevation store**: one request per tile however many ask (NETW-3); raw bytes in memory
   with a bound; failures remembered until `renew()` (NETW-8); `cancel(purpose)`.
3. **Map tiles**: the wanted set; a failed or unpublished tile is `blank` (D9 gap 4); a failed
   tile still wanted is requested again after waits that start at 1 s and grow (NETW-8,
   step 169), also when the network returns; decoding through `env.decodeImage`; an image of
   the wrong size or an unreadable one is a failure.
4. **Photon**: `searchUrl` of `core/search.ts` (package 16 writes it in this wave: build
   against its signature), one request at a time, cancel, no retry, an unreadable answer is a
   failure.
5. **Connectivity** from `env.online`.

## Rules

NETW-1 to NETW-9 (the web's part), SRC-1, STATE-2 (the slowed state), BUDGET-3 (nothing here
blocks). The scenarios of `network-etiquette` need the map and pass from wave 4 on.

## Checks (beside the common ones)

- Unit tests on the fake platform for every row of NETW-4's tables, every timeout and status of
  NETW-6, every retry rule of NETW-8, the pause, the windows at their exact instants, and the
  order of an answer and a timeout at one instant.

## Out of scope

Every user interface. The workers (20).
