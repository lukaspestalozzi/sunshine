# Package 05: steps of the network and of requests

Wave 3. Read `00-common.md` first; design D5.3 to D5.5, D6.2; `openspec/STEPS.md` 3.6, 4.2,
4.6 item 14, 5.4, 6.2, 6.13; SPEC NETW-1 to NETW-9, SRC-1.

## Goal

Steps 5, 7 to 19 (6.2) and 163 to 176, 243, 262 (6.13) are defined: the three servers answer by
rules, the HTTP cache works as RFC 9111 says, and the request log answers every request check.

## What every step package does

- A definition is `defineStep(<number>, impl)` (D6.2) in the file named below, written from the
  step's row in section 6 of `openspec/STEPS.md` and the sections it names; the row is the
  contract. A definition does its action or reads its state once; the runner waits for idle and
  adds the settle second. A definition never sleeps, never retries and never waits for a state.
- A check computes its expected value with the harness's own arithmetic (`tests/harness/geo.ts`,
  `params.ts`), never with the app's code, and compares as 3.8 says.
- You write against the stub page and the self-test (D6.2): for each step at least one scenario
  in which it passes; for each check also one tagged `@fails-at-<n>` in which it fails; stage
  scripts put the stub into the state you need. The real app has no behaviour yet: the web
  scenarios that use your steps are not expected to pass now.
- Where a step is not available in Firefox or WebKit (D5.5), register it with `engines` and say
  so in a comment beside it; such a step fails there, it is never skipped.
- Document beside each definition what the row leaves to the definitions (limits, the form in
  which a state is read).

## Files you own

- `web/tests/steps/network.ts`, `web/tests/steps/requests.ts`
- `web/tests/harness/servers.ts`, `http-cache.ts`, `requests.ts`, `page/online.ts` (created by
  package 02; you complete them), and their tests
- `web/tests/selftest/network.feature`, `requests.feature`, `stage/network-*.js`

## What to build

1. The rules of 6.2 over the selectors of 3.6 (`{requests}`, `{request}`, `{server}`,
   `{key}`): a status with or without a header, an answer after a duration (a due instant of
   the harness, D5.4), held answers and their release (step 13), not accepted, a network error,
   normal again, the defects of step 15, headers, file sizes, the places of step 18 as Photon's
   GeoJSON, a changed tile with its validators and `304` (step 19, 4.2).
2. Offline and "no internet access" (steps 5, 7) as D5.5 says, with the `online` stand-in.
3. The cache of 4.6 item 14 below the routes: freshness, validators, the cache modes, kept over
   the scenario's page loads; `world.cache.put(...)` for step 207 (package 07 calls it).
4. The log's queries: counts by `{request-kind}` and window (163), addresses and their forms
   (164, 165), how a request ended and when (166 to 169), headers (170 to 172), preflights
   (173, D5.4), concurrency and windows (174, 175), coordinates in any request (176), the
   origin's own files (243), query parameters (262).

## Rules

QA-6; the simulation side of NETW-1 to NETW-9.

## Checks (beside the common ones)

- `pnpm --dir web test:selftest --feature network` and `--feature requests` pass; every step
  above ran. Unit tests cover the cache (fresh, stale with and without a validator, each cache
  mode) and each log query.

## Out of scope

The app's scheduler (17). Terrain as tiles (06). Step 207's definition (07).
