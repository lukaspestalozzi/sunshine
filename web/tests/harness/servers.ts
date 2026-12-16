// The three servers of SRC-1 as the world simulates them (openspec/STEPS.md 4.2, 6.2, D5.4): the
// route of every request, its pairing with the page's log, the answer rules of 6.2 with their
// aspects, the defaults of 4.1, answers that come at once, after a duration of S, or never, the
// defects of step 15, the places of step 18, the validators and `304` of 4.2 with the changed tiles
// of step 19, and the device's connection (steps 5 and 7) with the `online` stand-in.
//
// A request's life (D5.4): the page calls `net.get`, and its log gets an entry with the next
// order. The route's handler receives the request. The two are paired by address: of the requests
// to one address, the first that is in progress takes the first route that arrived. Then the
// world decides the outcome: offline, the cache, a rule, else the default. `idle.ts` serves what
// is due, in the order of the requests, each complete before the next.
//
// The answer rules (6.2): a rule applies from the moment it is given to the requests sent from then
// on, and to held requests when they are answered. A rule sets one aspect: the outcome, the delay,
// added headers, or the file size; for each aspect the latest rule that matches decides. Headers
// are decided name by name, so that `Cache-Control` and `Age` given by two rules are both added.
// `the next n` lapses once it has decided an aspect of n requests. Step 14 takes, for its requests,
// every rule given before it out of play; rules given later apply again.

import { crc32, deflateSync } from 'node:zlib';
import type { Request, Route } from '@playwright/test';
import type { Instant, TileKey } from '../../src/core/types.ts';
import type { NetLogEntry } from '../../src/testhook/contract.ts';
import { type CacheRequest, headerOf, httpDate } from './http-cache.ts';
import type { OnlineDriver } from './page/online.ts';
import { type Defect, ELEVATION_SERVER, MAP_SERVER, type RequestFilter, type RequestsSelector } from './params.ts';
import { classify, type LoggedRequest, matches } from './requests.ts';
import { losslessWebp, terrariumColour } from './terrain.ts';
import type { World, WorldPart } from './world.ts';

/** A whole answer: headers and body arrive together (4.2). */
export interface Answer {
  readonly status: number;
  /** Beside `Access-Control-Allow-Origin: *`, which every answer carries (4.1). */
  readonly headers: Readonly<Record<string, string>>;
  readonly body: Buffer | string;
}

/** What a server does with a request. */
export type Outcome =
  | { readonly kind: 'answer'; readonly answer: Answer }
  /** The server takes the request and sends nothing (step 10). */
  | { readonly kind: 'held' }
  /** The request fails without an answer (steps 5, 7 and 12). */
  | { readonly kind: 'network-error' };

/** An outcome whose answer depends on the request, made when the request is answered: the defects of step 15,
 *  which change the terrain's tile of the request. */
export interface MadeOutcome {
  readonly kind: 'made';
  /** For messages: what the rule answers with. */
  readonly what: string;
  make(request: LoggedRequest): Promise<Answer>;
}

/** One rule of 6.2 as a mechanism: it sets one or more aspects of the answers to the requests it names. */
export interface AnswerRule {
  readonly selector: RequestsSelector;
  /** The outcome aspect; without one the default of 4.1 answers. */
  readonly outcome?: Outcome | MadeOutcome;
  /** The delay aspect: the answer is due that long after the request was sent. */
  readonly delayMs?: number;
  /** The header aspect: added to the answers with status 200 and 304, name by name. */
  readonly headers?: Readonly<Record<string, string>>;
  /** The file size aspect (step 17): an image answered with status 200 is padded to this many KiB. */
  readonly sizeKiB?: number;
}

/** A request on its way through the world. */
export interface Exchange {
  readonly request: LoggedRequest;
  /** `route`: the page has sent it and the harness has not received it yet. `due`: it gets its outcome at
   *  `dueAt`. `held`: no answer until a release. `done`: it has ended, for the page or for good. */
  state: 'route' | 'due' | 'held' | 'done';
  dueAt: Instant;
}

/** The device's connection (steps 5 and 7). */
export type Connection = 'online' | 'offline' | 'no-internet';

export interface Servers extends WorldPart {
  /** Step 5 as a mechanism: while false, every request that the app starts fails at once and reaches no
   *  server. Setting it changes nothing else: `setConnection` is the step's whole effect. */
  online: boolean;
  /** The device's connection now. */
  readonly connection: Connection;
  /** Steps 5 and 7: the connection changes now. Offline, `navigator.onLine` becomes false and the page gets
   *  `offline`; online and without internet access it is true and the page gets `online` where it was false.
   *  Without a working connection every request fails at once with a network error, those in progress too. */
  setConnection(connection: Connection): Promise<void>;
  /** Adds a rule: it applies to the requests sent from now on, and to held requests when they are answered. */
  addRule(rule: AnswerRule): void;
  /** Step 14 as a mechanism: no rule given before applies any more to the requests that the selector names. */
  removeRules(selector: RequestsSelector): void;
  /** Step 13 as a mechanism: the held requests that the filter names are answered now, by their other rules. */
  release(filter: RequestFilter): Promise<void>;
  /** Step 19: the tile's content changes on the server, and each of its validators gets a new value. */
  changeTile(tiles: 'map' | 'elevation', key: TileKey): void;
  /** The requests that are in progress: sent, and neither answered nor failed nor cancelled. */
  inProgress(): LoggedRequest[];

  // For `world.ts` and `idle.ts`.
  /** A request of the context to one of the three servers; false for any other address. */
  arrived(route: Route, request: Request): Promise<boolean>;
  /** Reads what the page has sent and how its requests ended, and pairs the requests with their routes; waits
   *  in real time until every request in progress has reached the harness. */
  sync(): Promise<void>;
  /** The request whose outcome is due at or before S and that was sent first; null when none is due. */
  nextDue(now: Instant): Exchange | null;
  /** The earliest instant in (after, upTo] at which an outcome is due; null when none is. */
  earliestDue(after: Instant, upTo: Instant): Instant | null;
  /** The place of an exchange among the timers of its page load (5.4). */
  orderOf(exchange: Exchange): number;
  /** Gives a due request its outcome and waits until the page has taken it and is quiet again. */
  serve(exchange: Exchange, limitMs: number): Promise<void>;
}

// --- images ------------------------------------------------------------------------------------------

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function pngChunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

/** An opaque PNG of one colour, RGB with 8 bits per channel; `topLeft` gives its top-left pixel another one. */
export function solidPng(
  width: number,
  height: number,
  colour: readonly [number, number, number] = [255, 255, 255],
  topLeft: readonly [number, number, number] | null = null,
): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8 bits per channel, RGB, no interlace
  const row = Buffer.alloc(1 + width * 3);
  for (let x = 0; x < width; x++) row.set(colour, 1 + x * 3);
  const rows = Array.from({ length: height }, () => row);
  if (topLeft !== null && height > 0) {
    const first = Buffer.from(row);
    first.set(topLeft, 1);
    rows[0] = first;
  }
  return Buffer.concat([
    PNG_SIGNATURE,
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(Buffer.concat(rows))),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

/** 4.1: a map tile is an opaque white PNG of 256 x 256 px. Made once. */
let white: Buffer | null = null;
export function whitePng(): Buffer {
  white ??= solidPng(256, 256);
  return white;
}

/** Step 17: an image padded to exactly `bytes`, still valid: a PNG gets a private ancillary chunk before its
 *  end, a WebP a chunk of its own after its image data, inside its RIFF container. */
export function padImage(image: Buffer, bytes: number): Buffer {
  const isPng = image.subarray(0, 8).equals(PNG_SIGNATURE);
  const isWebp =
    image.subarray(0, 4).toString('latin1') === 'RIFF' && image.subarray(8, 12).toString('latin1') === 'WEBP';
  if (!isPng && !isWebp) throw new Error('only a PNG or a WebP can be padded to a file size');
  const extra = bytes - image.length - (isPng ? 12 : 8);
  if (extra < 0 || (isWebp && extra % 2 !== 0)) {
    throw new Error(`an image of ${image.length} bytes cannot be padded to ${bytes} bytes`);
  }
  if (isPng) {
    const end = image.length - 12; // IEND is the last chunk, 12 bytes
    return Buffer.concat([image.subarray(0, end), pngChunk('paDd', Buffer.alloc(extra)), image.subarray(end)]);
  }
  const chunk = Buffer.alloc(8 + extra);
  chunk.write('PADD', 0, 'latin1');
  chunk.writeUInt32LE(extra, 4);
  const out = Buffer.concat([image, chunk]);
  out.writeUInt32LE(out.length - 8, 4);
  return out;
}

let decoder: Promise<(bytes: ArrayBuffer) => Promise<ImageData>> | null = null;

/** Decodes a WebP to RGBA with libwebp, the decoder of the website's package (TERR-1); for the harness's own
 *  changes of the terrain's tiles. */
export async function decodeWebp(bytes: Buffer): Promise<{ data: Uint8ClampedArray; width: number; height: number }> {
  decoder ??= (async () => {
    const { readFileSync } = await import('node:fs');
    const { createRequire } = await import('node:module');
    const path = await import('node:path');
    const require = createRequire(import.meta.url);
    const file = path.join(path.dirname(require.resolve('@jsquash/webp/decode.js')), 'codec', 'dec', 'webp_dec.wasm');
    const module = new WebAssembly.Module(readFileSync(file));
    const { default: decode, init } = await import('@jsquash/webp/decode.js');
    await (init as unknown as (module: WebAssembly.Module) => Promise<unknown>)(module);
    return decode;
  })();
  const decode = await decoder;
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  const image = await decode(copy.buffer);
  return { data: image.data, width: image.width, height: image.height };
}

/** The height that a Terrarium pixel holds (TERR-1). */
function heightOf(data: Uint8ClampedArray, at: number): number {
  return (data[at] as number) * 256 + (data[at + 1] as number) + (data[at + 2] as number) / 256 - 32768;
}

/** A lossless WebP of one Terrarium height everywhere, of any size. */
async function uniformWebp(width: number, height: number, metres: number): Promise<Buffer> {
  const { r, g, b } = terrariumColour(metres);
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < rgba.length; i += 4) rgba.set([r, g, b, 255], i);
  return losslessWebp(rgba, width, height);
}

/** An elevation tile with its top-left pixel at a height, the rest as it is. */
export async function withTopLeftHeight(tile: Buffer, metres: number): Promise<Buffer> {
  const image = await decodeWebp(tile);
  const { r, g, b } = terrariumColour(metres);
  const data = new Uint8ClampedArray(image.data);
  data.set([r, g, b, 255], 0);
  return losslessWebp(data, image.width, image.height);
}

// --- answers -----------------------------------------------------------------------------------------

/** 4.1: a search is answered with no places and `Cache-Control: max-age=3600`. */
export const NO_PLACES: Answer = {
  status: 200,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'max-age=3600' },
  body: '{"type":"FeatureCollection","features":[]}',
};

/** Step 18's columns besides `osm`, `lat` and `lon`, as Photon names its properties. */
const PLACE_FIELDS: Readonly<Record<string, string>> = {
  key: 'osm_key',
  value: 'osm_value',
  type: 'type',
  name: 'name',
  street: 'street',
  housenumber: 'housenumber',
  city: 'city',
  county: 'county',
  state: 'state',
  countrycode: 'countrycode',
};

/** Step 18: the rows of a places table (the header row first) as Photon's GeoJSON answer: one feature per row,
 *  in the rows' order, a point at `[lon, lat]`, the properties `osm_type`, `osm_id`, the named fields and
 *  `extent` as `[west, north, east, south]`. An empty cell leaves the field out, `<empty>` sends an empty
 *  string and `<blank>` two spaces. The answer keeps the search's headers of 4.1. */
export function placesAnswer(table: readonly (readonly string[])[]): Answer {
  const [header, ...rows] = table;
  if (header === undefined) throw new Error('a places table has a header row');
  const columns = header.map((c) => c.trim());
  for (const column of columns) {
    if (!['osm', 'lat', 'lon', 'extent'].includes(column) && PLACE_FIELDS[column] === undefined) {
      throw new Error(`a places table has no column ${column} (openspec/STEPS.md step 18)`);
    }
  }
  for (const required of ['osm', 'lat', 'lon']) {
    if (!columns.includes(required)) throw new Error(`a places table needs the column ${required} (step 18)`);
  }
  const cellText = (cell: string): string => (cell === '<empty>' ? '' : cell === '<blank>' ? '  ' : cell);
  const degrees = (cell: string, what: string): number => {
    const n = Number(cell.replace('−', '-'));
    if (cell === '' || !Number.isFinite(n)) throw new Error(`"${cell}" is no ${what} in degrees`);
    return n;
  };
  const features = rows.map((row) => {
    const cell = (column: string): string => (row[columns.indexOf(column)] ?? '').trim();
    const osm = /^([NWR])(\d+)$/.exec(cell('osm'));
    if (osm === null) throw new Error(`"${cell('osm')}" is no OpenStreetMap id such as N31664302`);
    const properties: Record<string, unknown> = { osm_type: osm[1], osm_id: Number(osm[2]) };
    for (const column of columns) {
      const raw = row[columns.indexOf(column)] ?? '';
      const value = raw.trim();
      if (value === '' || ['osm', 'lat', 'lon'].includes(column)) continue;
      if (column === 'extent') {
        const parts = value.split(',').map((p) => degrees(p.trim(), 'extent'));
        if (parts.length !== 4) throw new Error(`"${value}" is no extent of <west>, <north>, <east>, <south>`);
        properties.extent = parts;
      } else properties[PLACE_FIELDS[column] as string] = cellText(value);
    }
    return {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [degrees(cell('lon'), 'longitude'), degrees(cell('lat'), 'latitude')] },
      properties,
    };
  });
  return { ...NO_PLACES, body: JSON.stringify({ type: 'FeatureCollection', features }) };
}

/** Step 15 for one request, from the answer that the server would give it (`base`: the terrain's tile, a white
 *  map tile, an empty search answer). What each defect is:
 *  - an unreadable body: status 200 and the request's content type with a body that is no image and no JSON;
 *  - an undecodable file: an elevation tile that is a valid PNG, so no WebP; a map tile that starts as a PNG
 *    and breaks off;
 *  - an image of w × h px: an elevation tile of that size, every pixel the height of the terrain's top-left
 *    pixel; a map tile, a white PNG of that size;
 *  - a pixel of a height: the terrain's elevation tile with its top-left pixel at that height. */
export async function defectAnswer(
  request: Pick<LoggedRequest, 'server' | 'tile' | 'url'>,
  base: Answer,
  defect: Defect,
): Promise<Answer> {
  const contentType = headerOf(base, 'Content-Type') ?? 'application/octet-stream';
  const answer = (body: Buffer | string, type = contentType): Answer => ({
    status: 200,
    headers: { 'Content-Type': type },
    body,
  });
  if (defect.kind === 'unreadable-body') return answer('this is no image and no JSON {');
  const elevation = request.server === ELEVATION_SERVER;
  const tileOf = (): Buffer => {
    if (base.status !== 200 || typeof base.body === 'string') {
      throw new Error(`the terrain has no tile for ${request.url} to change (it answers HTTP ${base.status})`);
    }
    return base.body;
  };
  if (defect.kind === 'undecodable-file') {
    if (elevation) return answer(whitePng(), 'image/webp');
    if (request.server === MAP_SERVER) return answer(whitePng().subarray(0, 64), 'image/png');
    throw new Error('an undecodable file is a defect of a tile, not of a search');
  }
  if (defect.kind === 'image-size') {
    if (elevation) {
      const image = await decodeWebp(tileOf());
      return answer(await uniformWebp(defect.width, defect.height, heightOf(image.data, 0)), 'image/webp');
    }
    if (request.server === MAP_SERVER) return answer(solidPng(defect.width, defect.height), 'image/png');
    throw new Error('an image of a size is a defect of a tile, not of a search');
  }
  if (!elevation) throw new Error('a pixel of a height is a defect of an elevation tile');
  return answer(await withTopLeftHeight(tileOf(), defect.height), 'image/webp');
}

/** Step 19: a validator after `n` changes, from the value that the rules give it. */
export function changedValidator(
  name: 'etag' | 'last-modified',
  value: string,
  change: { readonly n: number; readonly at: Instant },
): string {
  if (name === 'etag') {
    const m = /^(W\/)?"(.*)"$/.exec(value);
    return m === null ? `${value}-changed-${change.n}` : `${m[1] ?? ''}"${m[2]}-changed-${change.n}"`;
  }
  const old = httpDate(value) ?? 0;
  const at = Math.floor(change.at / 1000) * 1000;
  return new Date(Math.max(at, old + change.n * 1000)).toUTCString();
}

/** 4.2: whether a request's conditions hold for an answer's validators, so that the server answers `304`. */
export function notModified(requestHeaders: Readonly<Record<string, string>> | null, answer: Answer): boolean {
  if (requestHeaders === null) return false;
  const etag = headerOf(answer, 'ETag');
  const ifNoneMatch = requestHeaders['if-none-match'];
  if (etag !== null && ifNoneMatch !== undefined) {
    if (ifNoneMatch.split(',').some((tag) => tag.trim() === etag || tag.trim() === '*')) return true;
  }
  const lastModified = httpDate(headerOf(answer, 'Last-Modified'));
  const since = httpDate(requestHeaders['if-modified-since'] ?? null);
  return lastModified !== null && since !== null && since >= lastModified;
}

// --- the servers -------------------------------------------------------------------------------------

/** How long the harness waits in real time for a request of the page to arrive at its route. */
const ROUTE_LIMIT_MS = 15_000;
/** How long one look at the page lasts while the harness waits for it to take an answer. */
const TAKE_SLICE_MS = 250;

interface Arrival {
  readonly route: Route;
  readonly request: Request;
  taken: boolean;
  /** The browser has given the request up: the page cancelled it, or its page went away. */
  failed: boolean;
}

interface Live extends Exchange {
  arrival: Arrival | null;
  outcome: Outcome | null;
  /** How the request reaches the cache and the server. */
  cache: CacheRequest;
  /** It failed because the device was offline (step 5): the log says `offline`. */
  offline: boolean;
}

interface RuleEntry {
  readonly rule: AnswerRule;
  left: number | null;
  /** Step 14: the requests to which this rule no longer applies. */
  readonly except: RequestFilter[];
}

const tileId = (tiles: 'map' | 'elevation', key: TileKey): string => `${tiles}:${key.z}/${key.x}/${key.y}`;

export function createServers(world: World): Servers {
  const rules: RuleEntry[] = [];
  /** The exchanges of the current page load, by their index in the page's log; null for an entry that is no
   *  request to one of the three servers. */
  let current: (Live | null)[] = [];
  let firstOpen = 0;
  const arrivals = new Map<string, Arrival[]>();
  let arrivalSeen: (() => void) | null = null;
  let connection: Connection = 'online';
  /** Step 19: the changes of each tile so far, and the instant of the last. */
  const changes = new Map<string, { n: number; at: Instant }>();
  /** Tiles that the harness made, by what they are, so that a scenario makes each once. */
  const made = new Map<string, Promise<Answer>>();

  const once = (id: string, make: () => Promise<Answer>): Promise<Answer> => {
    let answer = made.get(id);
    if (answer === undefined) {
      answer = make();
      made.set(id, answer);
      answer.catch(() => made.delete(id));
    }
    return answer;
  };

  /** What the server answers by itself (4.1), with the content of a changed tile (step 19). */
  const defaultAnswer = async (request: LoggedRequest): Promise<Answer> => {
    const change = request.tile === null ? undefined : changes.get(tileId(request.tile.tiles, request.tile.key));
    if (request.server === MAP_SERVER) {
      if (change === undefined) return { status: 200, headers: { 'Content-Type': 'image/png' }, body: whitePng() };
      const grey = 255 - (change.n % 256);
      return {
        status: 200,
        headers: { 'Content-Type': 'image/png' },
        body: solidPng(256, 256, [255, 255, 255], [grey, grey, grey]),
      };
    }
    if (request.server === ELEVATION_SERVER) {
      if (request.tile === null) return { status: 404, headers: { 'Content-Type': 'text/plain' }, body: '' };
      const base = await world.terrain.tile(request.tile.key);
      if (change === undefined || base.status !== 200 || typeof base.body === 'string') return base;
      const { key } = request.tile;
      return once(`changed ${key.z}/${key.x}/${key.y} ${change.n} ${crc32(base.body)}`, async () => {
        const image = await decodeWebp(base.body as Buffer);
        return {
          ...base,
          body: await withTopLeftHeight(base.body as Buffer, heightOf(image.data, 0) + change.n / 256),
        };
      });
    }
    return NO_PLACES;
  };

  const applies = (entry: RuleEntry, request: LoggedRequest): boolean =>
    entry.left !== 0 && matches(request, entry.rule.selector.filter) && !entry.except.some((f) => matches(request, f));

  /** The outcome and the delay by the rules that hold now: for each aspect the latest rule that matches. */
  const byRules = async (request: LoggedRequest, held: boolean): Promise<{ outcome: Outcome; delayMs: number }> => {
    let outcome: Outcome | MadeOutcome | undefined;
    let delayMs: number | undefined;
    let sizeKiB: number | undefined;
    const headers = new Map<string, readonly [string, string]>();
    for (let i = rules.length - 1; i >= 0; i--) {
      const entry = rules[i] as RuleEntry;
      if (!applies(entry, request)) continue;
      const { rule } = entry;
      let used = false;
      // A request that was held is answered "by its other rules" (step 13).
      if (outcome === undefined && rule.outcome !== undefined && !(held && rule.outcome.kind === 'held')) {
        outcome = rule.outcome;
        used = true;
      }
      if (delayMs === undefined && rule.delayMs !== undefined) {
        delayMs = rule.delayMs;
        used = true;
      }
      if (sizeKiB === undefined && rule.sizeKiB !== undefined) {
        sizeKiB = rule.sizeKiB;
        used = true;
      }
      for (const [name, value] of Object.entries(rule.headers ?? {})) {
        if (headers.has(name.toLowerCase())) continue;
        headers.set(name.toLowerCase(), [name, value]);
        used = true;
      }
      // `the next n` lapses once used.
      if (used && entry.left !== null) entry.left--;
    }
    let decided: Outcome;
    if (outcome === undefined) decided = { kind: 'answer', answer: await defaultAnswer(request) };
    else if (outcome.kind === 'made') decided = { kind: 'answer', answer: await outcome.make(request) };
    else decided = outcome;
    if (decided.kind !== 'answer') return { outcome: decided, delayMs: delayMs ?? 0 };

    // The headers of the rules, with the validators of a changed tile (step 19).
    const change = request.tile === null ? undefined : changes.get(tileId(request.tile.tiles, request.tile.key));
    const added: Record<string, string> = {};
    for (const [lower, [name, value]] of headers) {
      added[name] =
        change !== undefined && (lower === 'etag' || lower === 'last-modified')
          ? changedValidator(lower, value, change)
          : value;
    }
    let answer = decided.answer;
    if (answer.status === 200 && sizeKiB !== undefined && typeof answer.body !== 'string') {
      answer = { ...answer, body: padImage(answer.body, sizeKiB * 1024) };
    }
    if ([200, 304].includes(answer.status) && headers.size > 0) {
      const kept = Object.fromEntries(
        Object.entries(answer.headers).filter(([name]) => !headers.has(name.toLowerCase())),
      );
      answer = { ...answer, headers: { ...kept, ...added } };
    }
    // 4.2: a conditional request whose condition holds for the answer's validators gets a 304 with the rules'
    // headers.
    if (answer.status === 200 && notModified(request.headers, answer)) {
      answer = { status: 304, headers: added, body: '' };
    }
    return { outcome: { kind: 'answer', answer }, delayMs: delayMs ?? 0 };
  };

  const failNow = (x: Live, offline: boolean): void => {
    x.outcome = { kind: 'network-error' };
    x.offline = offline;
    x.dueAt = Math.max(x.request.sentAt, world.clock.now());
    x.state = 'due';
  };

  /** Decides what happens to a request that has reached the harness (D5.4, steps 1 to 3 of its life). */
  const decide = async (x: Live): Promise<void> => {
    const { request } = x;
    // The browser's cache lies below the website's requests and above the network (4.6 item 14): a fresh
    // entry answers without a connection, as a browser's cache does offline; only what goes on to a server
    // fails without one.
    const lookup = world.cache.lookup(x.cache);
    if (lookup.kind === 'hit' || lookup.kind === 'failure') {
      request.fromCache = lookup.kind === 'hit';
      x.outcome = lookup.kind === 'hit' ? { kind: 'answer', answer: lookup.answer } : { kind: 'network-error' };
      x.dueAt = request.sentAt;
      x.state = 'due';
      return;
    }
    if (connection !== 'online') {
      failNow(x, connection === 'offline');
      x.dueAt = request.sentAt;
      return;
    }
    if (lookup.kind === 'conditional') request.headers = { ...request.headers, ...lowerCase(lookup.headers) };
    const { outcome, delayMs } = await byRules(request, false);
    x.outcome = outcome;
    x.dueAt = request.sentAt + delayMs;
    x.state = outcome.kind === 'held' ? 'held' : 'due';
  };

  const open = (entry: NetLogEntry, index: number): Live | null => {
    const kind = classify(entry.url);
    if (kind === null) return null;
    const url = addressAsSent(entry.url);
    const request: LoggedRequest = {
      load: world.load,
      order: entry.order,
      index,
      ...kind,
      url,
      method: entry.method,
      sentAt: entry.sentAt,
      cacheMode: entry.cache,
      pageHeaders: entry.headers,
      headers: null,
      end: null,
      endBefore: null,
      fromCache: false,
    };
    world.requests.add(request);
    return {
      request,
      state: 'route',
      dueAt: entry.sentAt,
      arrival: null,
      outcome: null,
      cache: { url, mode: entry.cache, now: entry.sentAt },
      offline: false,
    };
  };

  /** The page's own view of the end: an answer, a failure, or a cancellation by the app. */
  const ended = (x: Live, end: NonNullable<NetLogEntry['end']>): void => {
    if (x.request.end === null) {
      const offline = x.offline && end.kind === 'failure';
      x.request.end = end.status === undefined ? { kind: offline ? 'offline' : end.kind, at: end.at } : { ...end };
    }
    if (x.state !== 'done') {
      // The app gave the request up before its outcome came.
      x.state = 'done';
      void x.arrival?.route.abort('aborted').catch(() => {});
    }
  };

  const freeArrival = (url: string): Arrival | null => {
    for (const arrival of arrivals.get(addressAsSent(url)) ?? []) if (!arrival.taken && !arrival.failed) return arrival;
    return null;
  };

  /** Pairs what can be paired; returns whether a request in progress still waits for its route. */
  const pair = async (): Promise<boolean> => {
    let waiting = false;
    for (const x of current) {
      if (x === null || x.state !== 'route') continue;
      const arrival = freeArrival(x.request.url);
      if (arrival === null) {
        waiting = true;
        continue;
      }
      arrival.taken = true;
      x.arrival = arrival;
      // The log keeps the address exactly as the browser sent it (4.2).
      (x.request as { url: string }).url = arrival.request.url();
      x.request.headers = lowerCase(await arrival.request.allHeaders());
      await decide(x);
    }
    return waiting;
  };

  const nextArrival = (limitMs: number): Promise<boolean> =>
    new Promise((resolve) => {
      const timer = setTimeout(() => {
        arrivalSeen = null;
        resolve(false);
      }, limitMs);
      arrivalSeen = () => {
        clearTimeout(timer);
        arrivalSeen = null;
        resolve(true);
      };
    });

  const sync = async (): Promise<void> => {
    if (!world.running) return;
    const deadline = Date.now() + Math.min(ROUTE_LIMIT_MS, Math.max(0, world.timeLeft()));
    for (;;) {
      const from = firstOpen;
      const entries = await world.hook.netLog(from);
      for (const [i, entry] of entries.entries()) {
        const index = from + i;
        if (index >= current.length) current[index] = open(entry, index);
        const x = current[index] ?? null;
        if (x !== null && entry.end !== null) ended(x, entry.end);
      }
      while (firstOpen < current.length && (current[firstOpen] === null || current[firstOpen]?.request.end))
        firstOpen++;
      if (!(await pair())) return;
      // A request in progress has not arrived yet: it is on its way from the browser.
      const left = deadline - Date.now();
      if (left <= 0 || !(await nextArrival(Math.min(left, TAKE_SLICE_MS)))) {
        if (deadline - Date.now() > 0) continue;
        const missing = current.filter((x): x is Live => x !== null && x.state === 'route').map((x) => x.request.url);
        throw new Error(
          `requests of the page did not reach the harness within ${ROUTE_LIMIT_MS / 1000} s: ${missing.join(', ')}`,
        );
      }
    }
  };

  const fulfil = async (x: Live): Promise<void> => {
    const route = x.arrival?.route;
    const outcome = x.outcome;
    if (!route || !outcome || outcome.kind === 'held')
      throw new Error(`the request ${x.request.url} has no outcome to give`);
    try {
      if (outcome.kind === 'network-error') {
        await route.abort(x.offline ? 'internetdisconnected' : 'failed');
      } else {
        // An answer of the cache is given as it is; one of a server passes the cache, which may keep it.
        const answer = x.request.fromCache ? outcome.answer : world.cache.received(x.cache, outcome.answer);
        await route.fulfill({
          status: answer.status,
          headers: { ...answer.headers, 'Access-Control-Allow-Origin': '*' },
          body: answer.body,
        });
      }
    } catch {
      // The browser has given the request up meanwhile; the page's log says how it ended.
    }
  };

  const serve = async (exchange: Exchange, limitMs: number): Promise<void> => {
    const x = exchange as Live;
    const deadline = Date.now() + limitMs;
    x.state = 'done';
    // The requests that the page has sent so far were sent before this end (step 174).
    x.request.endBefore = current.length;
    await fulfil(x);
    for (;;) {
      const snap = await world.hook.netSettled(
        x.request.order,
        Math.max(0, Math.min(TAKE_SLICE_MS, deadline - Date.now())),
      );
      const taken = !snap.doing.some((doing) => doing === `request ${x.request.order} has not ended`);
      if (taken && snap.idle) return;
      if (!taken && x.arrival?.failed) {
        // The route was that of an earlier request to the same address, which the app had cancelled while its
        // route was on its way. This request's own route is the next one.
        const again =
          freeArrival(x.request.url) ?? ((await nextArrival(TAKE_SLICE_MS)) ? freeArrival(x.request.url) : null);
        if (again !== null) {
          again.taken = true;
          x.arrival = again;
          await fulfil(x);
        }
      }
      if (Date.now() >= deadline) {
        throw new Error(
          taken
            ? `the app was not idle within the real-time limit after the answer to ${x.request.url}; it was still doing: ${snap.doing.join(', ')}`
            : `the page did not take the answer to ${x.request.url} within the real-time limit`,
        );
      }
    }
  };

  const servers: Servers = {
    get online() {
      return connection !== 'offline';
    },
    set online(value: boolean) {
      connection = value ? 'online' : 'offline';
    },
    get connection() {
      return connection;
    },
    async setConnection(next) {
      const before = connection;
      connection = next;
      if (!world.running) return;
      const online = next !== 'offline';
      if ((before !== 'offline') !== online) {
        await world.page.evaluate((value) => {
          const driver = window.__sunshineWorld?.online as OnlineDriver | undefined;
          if (driver === undefined) throw new Error('the page has no stand-in for navigator.onLine');
          driver.set(value);
        }, online);
      }
      if (next === 'online') return;
      // No working connection: what is in progress fails now, in the order sent.
      for (const x of current) {
        if (x === null || x.request.end !== null) continue;
        if (x.state === 'held' || (x.state === 'due' && x.dueAt > world.clock.now())) failNow(x, next === 'offline');
      }
    },
    addRule(rule) {
      rules.push({ rule, left: rule.selector.next, except: [] });
    },
    removeRules(selector) {
      for (const entry of rules) entry.except.push(selector.filter);
    },
    async release(filter) {
      for (const x of current) {
        if (x === null || x.state !== 'held' || !matches(x.request, filter)) continue;
        const { outcome } = await byRules(x.request, true);
        x.outcome = outcome;
        x.dueAt = world.clock.now();
        x.state = 'due';
      }
    },
    changeTile(tiles, key) {
      const id = tileId(tiles, key);
      changes.set(id, { n: (changes.get(id)?.n ?? 0) + 1, at: world.clock.now() });
    },
    inProgress() {
      return current.filter((x): x is Live => x !== null && x.request.end === null).map((x) => x.request);
    },
    async arrived(route, request) {
      const kind = classify(request.url());
      if (kind === null) return false;
      if (request.method() === 'OPTIONS') {
        // A CORS preflight (step 173). Chromium's never come here: Playwright answers them itself.
        world.requests.addPreflight({ server: kind.server, url: request.url(), at: world.clock.now() });
        const headers = await request.allHeaders();
        await route.fulfill({
          status: 204,
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': headers['access-control-request-method'] ?? 'GET',
            'Access-Control-Allow-Headers': headers['access-control-request-headers'] ?? '',
          },
          body: '',
        });
        return true;
      }
      const key = addressAsSent(request.url());
      const list = arrivals.get(key) ?? [];
      list.push({ route, request, taken: false, failed: false });
      arrivals.set(key, list);
      arrivalSeen?.();
      return true;
    },
    sync,
    nextDue(now) {
      let found: Live | null = null;
      for (const x of current) {
        if (x === null || x.state !== 'due' || x.dueAt > now) continue;
        if (found === null || x.request.order < found.request.order) found = x;
      }
      return found;
    },
    earliestDue(after, upTo) {
      let found: Instant | null = null;
      for (const x of current) {
        if (x === null || x.state !== 'due' || x.dueAt <= after || x.dueAt > upTo) continue;
        if (found === null || x.dueAt < found) found = x.dueAt;
      }
      return found;
    },
    orderOf: (exchange) => exchange.request.order,
    serve,
    pageState() {
      return { online: { online: connection !== 'offline' } };
    },
    contextMade(context) {
      context.on('requestfailed', (request) => {
        for (const arrival of arrivals.get(addressAsSent(request.url())) ?? [])
          if (arrival.request === request) arrival.failed = true;
        arrivalSeen?.();
      });
    },
    pageGone() {
      // The page's requests end with it: for the log they were cancelled at this instant.
      const at = world.clock.now();
      for (const x of current) {
        if (x === null) continue;
        x.request.end ??= { kind: 'cancellation', at };
        if (x.state !== 'done') void x.arrival?.route.abort('aborted').catch(() => {});
        x.state = 'done';
      }
      current = [];
      firstOpen = 0;
      arrivals.clear();
    },
  };
  return servers;
}

/** The address as a browser sends it: parsed and written out by the URL standard (WHATWG), which
 *  percent-encodes what the page's text left as it was, such as `'` in a query (`%27`). The page's log holds
 *  the text that the app passed to `fetch`; the browser's request holds the address it sent. */
export function addressAsSent(url: string): string {
  try {
    return new URL(url).href;
  } catch {
    return url;
  }
}

function lowerCase(headers: Readonly<Record<string, string>>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, value] of Object.entries(headers)) out[name.toLowerCase()] = value;
  return out;
}
