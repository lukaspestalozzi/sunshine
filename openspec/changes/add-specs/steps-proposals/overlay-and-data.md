## Steps: stored data and the app's life

- `the stored elevation tile {string} cannot be removed` — Apps: from now on, every attempt of the app to remove the stored elevation tile with this key `z/x/y` from its storage fails, as when its file cannot be deleted; the tile stays stored and readable, and other tiles are removed as usual.

## Steps: requests

- `every request to {string} carried a header named {string}` — Every request to this host carried a header of this name, whatever its value (e.g. `Referer`, `Origin`).
- `no preflight request was sent to {string}` — No CORS preflight, an `OPTIONS` request carrying `Access-Control-Request-Method`, went to this host (in the apps, no `OPTIONS` request went to it).
- `the requests {string} were sent at intervals of {string} s within {float} s` — The requests with this URL, in the order they were sent, are separated on the simulated clock by these comma-separated durations in seconds, from the first request on (e.g. `5, 10, 20` for four requests), each within the tolerance; requests after the last listed interval are not checked.
