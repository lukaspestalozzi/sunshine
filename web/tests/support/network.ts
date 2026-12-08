// What the simulated servers answer (STEPS.md "Steps: servers and terrain"): the map tile server,
// the elevation tile server with its arranged tiles, zooms and pinned tile sets of B.11, and
// Photon, with the statuses, network errors, hangs, delays and headers a scenario arranges, on the
// simulated clock. Also records what reached the servers (preflights, requests in progress,
// cancellations). Part of the step definitions (trust-critical, PROJ-3).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { constants, type Http2ServerRequest, type Http2ServerResponse } from 'node:http2';
import { flatTile, whiteMapTile } from './images';
import { readManifest, REPO } from './tiles';

export const MAP_HOST = 'tile.opentopomap.org';
export const DEM_HOST = 'tiles.mapterhorn.com';
export const PHOTON_HOST = 'photon.komoot.io';
export const NET3_HOSTS = [MAP_HOST, DEM_HOST, PHOTON_HOST];

/** The clock the servers answer on: the world's simulated clock. */
export interface SimClock {
  now(): number;
  /**
   * When the page started the request of this URL that reached the servers now, on the simulated
   * clock: a request reaches the servers in real time, possibly after the clock has moved on.
   */
  startOf?(url: string): number | null;
  /** Resolves once the simulated clock reaches `at` (or at once when it is there). */
  until(at: number): Promise<void>;
  /** Reports a fact that fails the scenario at its end. */
  violation(text: string): void;
}

type Content =
  | { kind: 'flat'; height: number; width: number; tall: number }
  | { kind: 'sets' }
  | { kind: 'undecodable' };
type Fault = { kind: 'status'; status: number } | { kind: 'neterr' } | { kind: 'delay'; seconds: number };

interface Rule<T> {
  reach: 'tile' | 'zoom' | 'every';
  key?: string;
  zoom?: number;
  order: number;
  what: T;
}

interface HostState {
  status: { status: number; header: [string, string] | null } | null;
  neterr: boolean;
  hang: boolean;
  delay: number | null;
  headers: [string, string][];
  conditionalStatus: number | null;
}

export interface ServerRecord {
  id: number;
  host: string;
  method: string;
  url: string;
  headers: Record<string, string>;
  sentAt: number;
  /** When the answer is due on the simulated clock; Infinity for a hang; null when answered at once. */
  dueAt: number | null;
  answeredAt: number | null;
  cancelled: boolean;
  preflight: boolean;
  done: boolean;
  /** Order of arrival and of ending among the server's events, for requests in progress at once. */
  seq: number;
  endSeq: number | null;
}

export function parseHeader(text: string): [string, string] {
  const i = text.indexOf(':');
  if (i <= 0) throw new Error(`a header is written "Name: value", not "${text}"`);
  return [text.slice(0, i).trim(), text.slice(i + 1).trim()];
}

/** A Photon result written `key=value; key=value` (STEPS.md) as a GeoJSON feature as Photon sends it. */
export function photonFeature(text: string): { key: string; feature: any } {
  const props: Record<string, any> = {};
  let lat: number | null = null;
  let lon: number | null = null;
  for (const part of text.split('; ')) {
    const i = part.indexOf('=');
    if (i <= 0) throw new Error(`bad Photon result part "${part}" in "${text}"`);
    const k = part.slice(0, i);
    const v = part.slice(i + 1);
    switch (k) {
      case 'lat':
        lat = Number(v);
        break;
      case 'lon':
        lon = Number(v);
        break;
      case 'osm_id':
        props.osm_id = Number(v);
        break;
      case 'extent':
        props.extent = v.split(',').map(Number);
        break;
      case 'name':
      case 'street':
      case 'housenumber':
      case 'osm_type':
      case 'osm_key':
      case 'osm_value':
      case 'type':
      case 'city':
      case 'county':
      case 'state':
      case 'countrycode':
        props[k] = v;
        break;
      default:
        throw new Error(`unknown Photon result key "${k}"`);
    }
  }
  if (lat === null || lon === null || Number.isNaN(lat) || Number.isNaN(lon)) throw new Error(`a Photon result needs lat and lon: "${text}"`);
  if (!props.osm_type || props.osm_id === undefined) throw new Error(`a Photon result needs osm_type and osm_id: "${text}"`);
  return {
    key: `${props.osm_type}${props.osm_id}`,
    feature: { type: 'Feature', geometry: { type: 'Point', coordinates: [lon, lat] }, properties: props },
  };
}

export class NetworkSim {
  private order = 0;
  private content: Rule<Content>[] = [];
  private faults: Rule<Fault>[] = [];
  private sets: string[] = [];
  private hosts = new Map<string, HostState>();
  private photon = new Map<string, any[]>();
  /** Offline, or online without internet access: every request to a server fails at once. */
  failAll = false;
  records: ServerRecord[] = [];
  private nextId = 1;
  private seq = 0;

  private ended(rec: ServerRecord): void {
    if (rec.answeredAt === null) rec.answeredAt = this.clock.now();
    if (rec.endSeq === null) rec.endSeq = ++this.seq;
  }

  constructor(private clock: SimClock) {}

  private host(h: string): HostState {
    let s = this.hosts.get(h);
    if (!s) {
      s = { status: null, neterr: false, hang: false, delay: null, headers: [], conditionalStatus: null };
      this.hosts.set(h, s);
    }
    return s;
  }

  // ---- arrangements --------------------------------------------------------------------------

  serveSet(set: string): void {
    if (!readManifest().size) throw new Error('spec/testdata/manifest.csv is empty');
    const known = [...readManifest().values()].some((r) => r.sets.includes(set));
    if (!known) throw new Error(`no tile of spec/testdata/manifest.csv belongs to the set "${set}"`);
    if (!this.sets.includes(set)) this.sets.push(set);
    this.content.push({ reach: 'every', order: ++this.order, what: { kind: 'sets' } });
  }
  flatEvery(height: number): void {
    this.content.push({ reach: 'every', order: ++this.order, what: { kind: 'flat', height, width: 512, tall: 512 } });
  }
  flatZoom(zoom: number, height: number): void {
    this.content.push({ reach: 'zoom', zoom, order: ++this.order, what: { kind: 'flat', height, width: 512, tall: 512 } });
  }
  flatTile(key: string, height: number, width = 512, tall = 512): void {
    this.content.push({ reach: 'tile', key, order: ++this.order, what: { kind: 'flat', height, width, tall } });
  }
  undecodable(key: string): void {
    this.content.push({ reach: 'tile', key, order: ++this.order, what: { kind: 'undecodable' } });
  }
  statusZoom(zoom: number, status: number): void {
    this.faults.push({ reach: 'zoom', zoom, order: ++this.order, what: { kind: 'status', status } });
  }
  statusTile(key: string, status: number): void {
    this.faults.push({ reach: 'tile', key, order: ++this.order, what: { kind: 'status', status } });
  }
  neterrTile(key: string): void {
    this.faults.push({ reach: 'tile', key, order: ++this.order, what: { kind: 'neterr' } });
  }
  delayTile(key: string, seconds: number): void {
    this.faults.push({ reach: 'tile', key, order: ++this.order, what: { kind: 'delay', seconds } });
  }
  hostStatus(h: string, status: number, header: string | null): void {
    this.host(h).status = { status, header: header ? parseHeader(header) : null };
  }
  hostHeader(h: string, header: string): void {
    this.host(h).headers.push(parseHeader(header));
  }
  hostConditional(h: string, status: number): void {
    this.host(h).conditionalStatus = status;
  }
  hostNetError(h: string): void {
    this.host(h).neterr = true;
  }
  hostHang(h: string): void {
    this.host(h).hang = true;
  }
  hostDelay(h: string, seconds: number): void {
    this.host(h).delay = seconds;
  }
  /** `the server … answers normally again`: every status, error, delay, hang and added header goes. */
  hostNormal(h: string): void {
    const s = this.host(h);
    s.status = null;
    s.neterr = false;
    s.hang = false;
    s.delay = null;
    s.headers = [];
    s.conditionalStatus = null;
    if (h === DEM_HOST) this.faults = [];
  }
  /** The default white map tiles (the default world; the map server's content cannot change). */
  whiteMapTiles(): void {}
  photonResult(text: string, result: string): void {
    const list = this.photon.get(text) ?? [];
    list.push(photonFeature(result).feature);
    this.photon.set(text, list);
  }
  photonNone(text: string): void {
    this.photon.set(text, []);
  }

  // ---- answers -------------------------------------------------------------------------------

  private pick<T>(rules: Rule<T>[], key: string, zoom: number): Rule<T> | null {
    const best = (reach: Rule<T>['reach']) =>
      rules
        .filter((r) => r.reach === reach && (reach === 'every' || (reach === 'zoom' ? r.zoom === zoom : r.key === key)))
        .sort((a, b) => b.order - a.order)[0] ?? null;
    return best('tile') ?? best('zoom') ?? best('every');
  }

  /** The elevation tile's content: status and body, or null when it is outside the named sets. */
  private elevationContent(key: string, zoom: number): { status: number; body: Buffer } | null {
    const rule = this.pick(this.content, key, zoom);
    const c: Content = rule ? rule.what : { kind: 'flat', height: 500, width: 512, tall: 512 };
    if (c.kind === 'flat') return { status: 200, body: flatTile(c.height, c.width, c.tall) };
    if (c.kind === 'undecodable') return { status: 200, body: Buffer.from('this is not a WebP image\n') };
    const row = readManifest().get(key);
    if (!row || !row.sets.some((s) => this.sets.includes(s))) return null;
    if (row.status === 404) return { status: 404, body: Buffer.alloc(0) };
    return {
      status: 200,
      body: readFileSync(join(REPO, 'spec/testdata/mapterhorn', String(row.z), String(row.x), `${row.y}.webp`)),
    };
  }

  /** Handles one request that reached the simulated servers. */
  handle(req: Http2ServerRequest, res: Http2ServerResponse): void {
    const host = String(req.headers[':authority'] ?? req.headers.host ?? '').replace(/:\d+$/, '').toLowerCase();
    const url = `https://${host}${req.url}`;
    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries(req.headers)) if (!k.startsWith(':') && v !== undefined) headers[k] = Array.isArray(v) ? v.join(', ') : String(v);
    const preflight = req.method === 'OPTIONS' && 'access-control-request-method' in headers;
    const rec: ServerRecord = {
      id: this.nextId++, host, method: req.method, url, headers, sentAt: (!preflight && this.clock.startOf?.(url)) || this.clock.now(), dueAt: null,
      answeredAt: null, cancelled: false, preflight, done: false, seq: ++this.seq, endSeq: null,
    };
    this.records.push(rec);
    const finish = () => {
      rec.done = true;
    };
    res.on('close', () => {
      if (rec.answeredAt === null) rec.cancelled = true;
      if (rec.endSeq === null) rec.endSeq = ++this.seq;
      finish();
    });

    if (!NET3_HOSTS.includes(host)) {
      // A link the user opened in a new tab (ABOUT-2) lands here; whether a request to another host
      // breaks NET-3 is decided by the page's request log (world.ts).
      this.ended(rec);
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end('<!doctype html><title>Opened link</title><p>A page outside the app.</p>');
      return;
    }
    const hs = this.host(host);
    const resetStream = () => {
      this.ended(rec);
      if (res.stream) res.stream.close(constants.NGHTTP2_INTERNAL_ERROR);
      else (req as any).socket?.destroy();
    };
    if (this.failAll || hs.neterr) {
      resetStream();
      return;
    }
    if (preflight) {
      const allow =
        host === MAP_HOST ? 'Origin, Authorization, Accept' : headers['access-control-request-headers'] ?? '';
      this.ended(rec);
      res.writeHead(204, {
        'access-control-allow-origin': '*',
        'access-control-allow-methods': 'GET, HEAD, OPTIONS',
        ...(allow ? { 'access-control-allow-headers': allow } : {}),
        'access-control-max-age': '600',
      });
      res.end();
      return;
    }

    let key = '';
    let zoom = -1;
    const dem = host === DEM_HOST ? /^\/(\d+)\/(\d+)\/(\d+)\.webp$/.exec(req.url) : null;
    if (dem) {
      key = `${dem[1]}/${dem[2]}/${dem[3]}`;
      zoom = +dem[1];
    }
    let fault = dem ? this.pick(this.faults, key, zoom) : null;
    // A later content step for this tile (`… is served as a flat tile …`, `… as an undecodable
    // file`) says the tile is answered with status 200, so it replaces an earlier status or
    // network error arranged for it; a delay stays ("answered as otherwise arranged").
    const content = dem ? this.pick(this.content, key, zoom) : null;
    if (fault && fault.what.kind !== 'delay' && content && content.order > fault.order) fault = null;
    const tileFault = fault?.what;
    if (tileFault?.kind === 'neterr') {
      resetStream();
      return;
    }
    if (hs.hang) {
      rec.dueAt = Infinity;
      return; // accepted, and nothing is ever sent (NET-6): the app gives up.
    }
    const delay = (hs.delay ?? 0) + (tileFault?.kind === 'delay' ? tileFault.seconds : 0);
    const answer = () => {
      if (rec.cancelled || rec.done) return;
      if (this.failAll || this.host(host).neterr) {
        resetStream();
        return;
      }
      this.answer(req, res, rec, host, hs, key, zoom, tileFault?.kind === 'status' ? tileFault.status : null);
    };
    if (delay > 0) {
      rec.dueAt = rec.sentAt + Math.round(delay * 1000);
      void this.clock.until(rec.dueAt).then(answer);
    } else answer();
  }

  private answer(
    req: Http2ServerRequest,
    res: Http2ServerResponse,
    rec: ServerRecord,
    host: string,
    hs: HostState,
    key: string,
    zoom: number,
    tileStatus: number | null,
  ): void {
    const added = hs.headers;
    const expose = [...new Set(added.map(([n]) => n).concat(hs.status?.header ? [hs.status.header[0]] : []))];
    const cors: Record<string, string> = { 'access-control-allow-origin': '*' };
    if (expose.length) cors['access-control-expose-headers'] = expose.join(', ');
    const send = (status: number, base: Record<string, string>, body: Buffer) => {
      const h: Record<string, string> = { ...base, ...cors };
      for (const [n, v] of added) h[n.toLowerCase()] = v;
      this.ended(rec);
      res.writeHead(status, h);
      if (status === 304 || req.method === 'HEAD') res.end();
      else res.end(body);
    };
    if (hs.status) {
      const base: Record<string, string> = {};
      if (hs.status.header) base[hs.status.header[0].toLowerCase()] = hs.status.header[1];
      send(hs.status.status, base, Buffer.alloc(0));
      return;
    }
    if (tileStatus !== null) {
      send(tileStatus, {}, Buffer.alloc(0));
      return;
    }
    const conditional = 'if-none-match' in rec.headers || 'if-modified-since' in rec.headers;
    if (conditional && hs.conditionalStatus !== null) {
      send(hs.conditionalStatus, {}, Buffer.alloc(0));
      return;
    }
    const url = new URL(rec.url);
    if (host === MAP_HOST) {
      if (!/^\/\d+\/\d+\/\d+\.png$/.test(url.pathname)) {
        send(404, {}, Buffer.alloc(0));
        return;
      }
      send(200, { 'content-type': 'image/png', 'cache-control': 'max-age=604800' }, whiteMapTile());
      return;
    }
    if (host === DEM_HOST) {
      if (!key) {
        send(404, {}, Buffer.alloc(0));
        return;
      }
      const c = this.elevationContent(key, zoom);
      if (!c) {
        this.clock.violation(`elevation tile ${key} was requested, outside the named tile sets ${this.sets.join(', ')} (B.11)`);
        send(500, {}, Buffer.alloc(0));
        return;
      }
      const base: Record<string, string> = { 'cache-control': 'max-age=604800' };
      if (c.status === 200) base['content-type'] = 'image/webp';
      send(c.status, base, c.body);
      return;
    }
    // Photon
    if (url.pathname !== '/api/' && url.pathname !== '/api') {
      send(404, {}, Buffer.alloc(0));
      return;
    }
    const q = url.searchParams.get('q') ?? '';
    const features = this.photon.get(q) ?? [];
    send(
      200,
      { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'max-age=3600' },
      Buffer.from(JSON.stringify({ type: 'FeatureCollection', features })),
    );
  }

  /** Requests the servers hold: not answered yet, not cancelled. */
  held(): ServerRecord[] {
    return this.records.filter((r) => !r.done && r.answeredAt === null && !r.cancelled);
  }
}
