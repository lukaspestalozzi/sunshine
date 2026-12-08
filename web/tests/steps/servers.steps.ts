// STEPS.md "Steps: servers and terrain": arrangements of the simulated servers (network.ts).
// Trust-critical (PROJ-3).

import { Step } from '../support/fixtures';
import { fail } from '../support/helpers';
import { NET3_HOSTS } from '../support/network';

function host(h: string): string {
  if (!NET3_HOSTS.includes(h)) fail(`"${h}" is not one of the simulated servers ${NET3_HOSTS.join(', ')}`);
  return h;
}
function tileKey(k: string): string {
  if (!/^\d+\/\d+\/\d+$/.test(k)) fail(`an elevation tile is named z/x/y, not "${k}"`);
  return k;
}

Step('the elevation tiles of the set {string} are served', async ({ world }, set: string) => {
  world.net.serveSet(set);
});

Step('every elevation tile is served as a flat tile at {float} m', async ({ world }, h: number) => {
  world.net.flatEvery(h);
});

Step('every elevation tile of zoom {int} is served as a flat tile at {float} m', async ({ world }, z: number, h: number) => {
  world.net.flatZoom(z, h);
});

Step('every elevation tile of zoom {int} is answered with status {int}', async ({ world }, z: number, s: number) => {
  world.net.statusZoom(z, s);
});

Step('the elevation tile {string} is answered with status {int}', async ({ world }, k: string, s: number) => {
  world.net.statusTile(tileKey(k), s);
});

Step('the elevation tile {string} is served as a flat tile at {float} m', async ({ world }, k: string, h: number) => {
  world.net.flatTile(tileKey(k), h);
});

Step('the elevation tile {string} is served as an undecodable file', async ({ world }, k: string) => {
  world.net.undecodable(tileKey(k));
});

Step(
  'the elevation tile {string} is served as a flat tile of {int} × {int} px at {float} m',
  async ({ world }, k: string, w: number, h: number, m: number) => {
    world.net.flatTile(tileKey(k), m, w, h);
  },
);

Step('the elevation tile {string} fails with a network error', async ({ world }, k: string) => {
  world.net.neterrTile(tileKey(k));
});

Step('every map tile is served as a plain white tile', async ({ world }) => {
  world.net.whiteMapTiles();
});

Step('the server {string} answers every request with status {int}', async ({ world }, h: string, s: number) => {
  world.net.hostStatus(host(h), s, null);
});

Step(
  'the server {string} answers every request with status {int} and the header {string}',
  async ({ world }, h: string, s: number, header: string) => {
    world.net.hostStatus(host(h), s, header);
  },
);

Step('the server {string} adds the header {string} to every answer', async ({ world }, h: string, header: string) => {
  world.net.hostHeader(host(h), header);
});

Step('the server {string} answers every conditional request with status {int}', async ({ world }, h: string, s: number) => {
  world.net.hostConditional(host(h), s);
});

Step('the server {string} fails every request with a network error', async ({ world }, h: string) => {
  world.net.hostNetError(host(h));
});

Step('the server {string} accepts every connection and sends nothing', async ({ world }, h: string) => {
  world.net.hostHang(host(h));
});

Step('the server {string} answers every request after {float} s', async ({ world }, h: string, s: number) => {
  world.net.hostDelay(host(h), s);
});

Step('the server {string} answers normally again', async ({ world }, h: string) => {
  world.net.hostNormal(host(h));
});

Step("Photon's answer for {string} holds the result {string}", async ({ world }, text: string, result: string) => {
  world.net.photonResult(text, result);
});

Step("Photon's answer for {string} holds no result", async ({ world }, text: string) => {
  world.net.photonNone(text);
});

Step('the elevation tile {string} is answered after {float} s', async ({ world }, k: string, s: number) => {
  world.net.delayTile(tileKey(k), s);
});
