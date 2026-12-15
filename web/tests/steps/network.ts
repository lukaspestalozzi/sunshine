// The steps of the network and the servers (openspec/STEPS.md 6.2): the device's connection (5, 7)
// and the answer rules of the three servers (8 to 19). Each world step changes the world at the
// moment it runs (section 4); the mechanisms are those of `tests/harness/servers.ts`. Package 05.
// Step 6 (mobile data) exists on the apps only.

import { alternatives, arg, defect, duration, key, optionals, requests, server, whole } from '../harness/params.ts';
import { defineStep } from '../harness/registry.ts';
import { type AnswerRule, defectAnswer, placesAnswer } from '../harness/servers.ts';
import type { World } from '../harness/world.ts';

/** A header as steps 8 and 16 write it, `Name: value`. */
function header(world: World, raw: string): [string, string] {
  const written = world.written(raw);
  const at = written.indexOf(':');
  if (at <= 0) throw new Error(`"${written}" is no header of the form \`Name: value\``);
  return [written.slice(0, at).trim(), written.slice(at + 1).trim()];
}

const rule = (world: World, raw: string, aspect: Omit<AnswerRule, 'selector'>): void => {
  world.servers.addRule({ selector: requests(raw), ...aspect });
};

// 5: the device is/goes online/offline
// Offline: `navigator.onLine` is false and the page gets `offline` (the stand-in of `page/online.ts`); every
// request fails at once with a network error and reaches no server, those in progress too; the log says
// `offline`. Online: the stand-in reports true again and the page gets `online` where it was offline.
// `is` and `goes` do the same: before a launch the state is the one the page loads with.
defineStep(5, async (world, call) => {
  const state = alternatives(call)[1];
  await world.servers.setConnection(state === 'offline' ? 'offline' : 'online');
});

// 7: the device is/goes connected to a network without internet access
// The browser reports online (`navigator.onLine` true, the website's only source); every request to the three
// servers fails at once with a network error, those in progress too. Step 5 ends it.
defineStep(7, async (world) => {
  await world.servers.setConnection('no-internet');
});

// 8: {requests} is/are answered with HTTP {n}( and the header {text})
// Outcome: the status with an empty body of type `text/plain`; the header, where written, is part of that
// outcome (it is sent whatever the status, unlike the headers of step 16).
defineStep(8, async (world, call) => {
  const status = whole(arg(call, 'n'));
  if (status < 100 || status > 599) throw new Error(`HTTP ${status} is no status`);
  const headers: Record<string, string> = { 'Content-Type': 'text/plain' };
  if (optionals(call)[0] === true) {
    const [name, value] = header(world, arg(call, 'text'));
    headers[name] = value;
  }
  rule(world, arg(call, 'requests'), { outcome: { kind: 'answer', answer: { status, headers, body: '' } } });
});

// 9: {requests} is/are answered after {duration}
// Delay: the answer is a due instant of the harness, that long after the sending; S reaches it exactly (5.4).
defineStep(9, async (world, call) => {
  rule(world, arg(call, 'requests'), { delayMs: duration(arg(call, 'duration')) });
});

// 10: {requests} is/are not answered
defineStep(10, async (world, call) => {
  rule(world, arg(call, 'requests'), { outcome: { kind: 'held' } });
});

// 11: {requests} is/are not accepted
// On the web as step 10: a page cannot tell a connection that is not made from an answer that does not come.
defineStep(11, async (world, call) => {
  rule(world, arg(call, 'requests'), { outcome: { kind: 'held' } });
});

// 12: {requests} fail/fails with a network error
defineStep(12, async (world, call) => {
  rule(world, arg(call, 'requests'), { outcome: { kind: 'network-error' } });
});

// 13: the held requests to {server} are answered
// Each is answered at this instant by its other rules: a rule that holds it is passed over, the next older
// outcome rule or the default decides (6.2).
defineStep(13, async (world, call) => {
  await world.servers.release({ kind: 'server', server: server(arg(call, 'server')) });
});

// 14: {requests} is/are answered normally again
// No rule given before applies any more to these requests, also a rule for a wider set (it still applies to
// the rest of its set); rules given later apply.
defineStep(14, async (world, call) => {
  world.servers.removeRules(requests(arg(call, 'requests')));
});

// 15: {requests} is/are answered with {defect}
// Outcome: HTTP 200 with the request's content type and the defect, made from the answer that the server
// would give by itself (see `defectAnswer` in servers.ts for each defect).
defineStep(15, async (world, call) => {
  const written = arg(call, 'defect');
  const what = defect(written);
  rule(world, arg(call, 'requests'), {
    outcome: {
      kind: 'made',
      what: written,
      async make(request) {
        const base =
          request.tile !== null && request.tile.tiles === 'elevation'
            ? await world.terrain.tile(request.tile.key)
            : {
                status: 200,
                headers: { 'Content-Type': request.server === 'photon.komoot.io' ? 'application/json' : 'image/png' },
                body: '',
              };
        return defectAnswer(request, base, what);
      },
    },
  });
});

// 16: {requests} is/are answered with the header {text}
// Headers: added to the answers with status 200 and 304, name by name; two rules with two names add both.
defineStep(16, async (world, call) => {
  const [name, value] = header(world, arg(call, 'text'));
  rule(world, arg(call, 'requests'), { headers: { [name]: value } });
});

// 17: {requests} is/are answered with files of {n} KiB
// File size: an image answered with 200 is padded to exactly n × 1024 bytes and stays a valid image (a PNG with
// a private ancillary chunk, a WebP with a chunk of its own after its image data).
defineStep(17, async (world, call) => {
  const selector = requests(arg(call, 'requests'));
  if (
    selector.filter.kind === 'searches' ||
    (selector.filter.kind === 'server' && selector.filter.server === 'photon.komoot.io')
  ) {
    throw new Error('files of a size are answers to tile requests (step 17)');
  }
  const kib = whole(arg(call, 'n'));
  if (kib < 1) throw new Error(`${kib} KiB is no file size`);
  world.servers.addRule({ selector, sizeKiB: kib });
});

// 18: {requests} is/are answered with these places:
// Outcome: Photon's GeoJSON (`placesAnswer` in servers.ts), HTTP 200 with the search's headers of 4.1.
defineStep(18, async (world, call) => {
  if (call.table === null) throw new Error('step 18 needs its table of places');
  const answer = placesAnswer(call.table);
  rule(world, arg(call, 'requests'), { outcome: { kind: 'answer', answer } });
});

// 19: the map/elevation tile {key} changes on the server
// The content changes (the top-left pixel: one step greyer on a map tile, 1/256 m higher on an elevation tile)
// and each validator that the rules give the tile gets a new value: the ETag a suffix, the Last-Modified the
// instant of the change (at least 1 s after the old value). A conditional request then gets 200.
defineStep(19, async (world, call) => {
  const tiles = alternatives(call)[0] === 'map' ? 'map' : 'elevation';
  world.servers.changeTile(tiles, key(arg(call, 'key')));
});
