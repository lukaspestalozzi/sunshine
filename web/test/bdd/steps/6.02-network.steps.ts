/** STEPS.md 6.2 Network and servers: steps 5, 7–19 (6 is for the apps only). */
import type { AnswerRule, Connectivity, Host, RequestMatch, TileKind } from '../../../src/e2e/test-api';
import { given } from '../support/define';
import type { DefectValue, Requests, TileKeyValue } from '../support/params';
import { placeRows } from '../support/places-table';
import type { ScenarioWorld } from '../support/world';

/** A rule applies from the moment it is given: to the world before the launch, else to the page. */
async function addRule(w: ScenarioWorld, rule: AnswerRule): Promise<void> {
  if (w.running) await w.seam((api, r) => api.world.addRule(r), rule);
  else w.rules.push(rule);
}

async function setConnectivity(w: ScenarioWorld, c: Connectivity): Promise<void> {
  w.connectivity = c;
  if (w.running) await w.seam((api, x) => api.world.setConnectivity(x), c);
}

const match = (r: Requests): RequestMatch => r as RequestMatch;

given(5, 'the device is/goes online/offline', async (w, { alt: [, state] }) => {
  // `goes online` after offline is "the network returns" (DOM-29); the browser's online state and
  // its events follow (the seam's connectivity).
  await setConnectivity(w, state === 'online' ? 'online' : 'offline');
});

given(7, 'the device is/goes connected to a network without internet access', async (w) => {
  await setConnectivity(w, 'no-internet');
});

given(8, '{requests} is/are answered with HTTP {n}( and the header {text})', async (w, { p: [r, n, header] }) => {
  const status = n as number;
  if (!Number.isInteger(status) || status < 100 || status > 599) throw new Error(`HTTP ${status} is no status`);
  const rule: AnswerRule =
    header === undefined ? { match: match(r), status } : { match: match(r), status, header: header as string };
  await addRule(w, rule);
});

given(9, '{requests} is/are answered after {duration}', async (w, { p: [r, ms] }) => {
  await addRule(w, { match: match(r), delayMs: ms as number });
});

given(10, '{requests} is/are not answered', async (w, { p: [r] }) => {
  await addRule(w, { match: match(r), hold: true });
});

given(11, '{requests} is/are not accepted', async (w, { p: [r] }) => {
  // No connection is made; on the web the same as step 10 (the e2e transport holds it).
  await addRule(w, { match: match(r), refuse: true });
});

given(12, '{requests} fail/fails with a network error', async (w, { p: [r] }) => {
  await addRule(w, { match: match(r), networkError: true });
});

given(13, 'the held requests to {server} are answered', async (w, { p: [host] }) => {
  // Answers now, by their other rules, the requests that step 10 holds at that server. While the
  // app is not running no request is held.
  if (w.running) await w.seam((api, h) => api.world.answerHeld(h), host as Host);
});

given(14, '{requests} is/are answered normally again', async (w, { p: [r] }) => {
  if (w.running) await w.seam((api, m) => api.world.resetRules(m), match(r));
  else w.rules.push({ match: match(r), reset: true });
});

given(15, '{requests} is/are answered with {defect}', async (w, { p: [r, d] }) => {
  await addRule(w, { match: match(r), defect: d as DefectValue });
});

given(16, '{requests} is/are answered with the header {text}', async (w, { p: [r, header] }) => {
  if (!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+: .*$/.test(header as string)) throw new Error(`"${header}" is not Name: value`);
  await addRule(w, { match: match(r), addHeader: header as string });
});

given(17, '{requests} is/are answered with files of {n} KiB', async (w, { p: [r, n] }) => {
  if (!Number.isInteger(n) || (n as number) < 1) throw new Error('files of a whole number of KiB');
  await addRule(w, { match: match(r), fileKiB: n as number });
});

given(18, '{requests} is/are answered with these places:', async (w, { p: [r], rows, header }) => {
  await addRule(w, { match: match(r), places: placeRows(rows, header) });
});

given(19, 'the map/elevation tile {key} changes on the server', async (w, { alt: [kind], p: [k] }) => {
  const key = (k as TileKeyValue).key;
  const tk: TileKind = kind === 'map' ? 'map' : 'dem';
  if (w.running) {
    await w.seam((api, [a, b]: [TileKind, string]) => api.world.changeTile(a, b), [tk, key] as [TileKind, string]);
    return;
  }
  const v = w.tileVersions.find((t) => t.kind === tk && t.key === key);
  if (v) v.version += 1;
  else w.tileVersions.push({ kind: tk, key, version: 1 });
});
