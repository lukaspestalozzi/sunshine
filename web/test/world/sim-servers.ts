/**
 * The three simulated servers (STEPS.md 4.1–4.3, 6.2): what each answers to a request, by the
 * answer rules and the defaults. The bodies of tiles come from the definitions (TILE_BODY_BINDING);
 * this module only says which body to ask for.
 */
import type {
  Defect,
  PlaceRow,
  TerrainSpec,
  TileBodyRequest,
  TileKey,
  TileKind,
  TileVersion,
} from '../../src/e2e/test-api';
import type { Aspects, RuleBook, SimRequest } from './rules';

/** How to make an answer's body: a tile through the binding, or a text. */
export type BodySource = { readonly tile: TileBodyRequest } | { readonly text: string };

export interface ServerAnswer {
  readonly status: number;
  /** Lower-case names. */
  readonly headers: Readonly<Record<string, string>>;
  readonly body: BodySource | null;
}

export type ServerDecision =
  | { readonly kind: 'held' }
  | { readonly kind: 'network-error'; readonly delayMs: number }
  | { readonly kind: 'answer'; readonly answer: ServerAnswer; readonly delayMs: number };

const CORS = { 'access-control-allow-origin': '*' } as const;
const EMPTY_SEARCH = '{"type":"FeatureCollection","features":[]}';
const CONTENT_TYPE: Readonly<Record<TileKind, string>> = { map: 'image/png', dem: 'image/webp' };

export class SimServers {
  private readonly versions = new Map<string, number>();

  constructor(
    readonly rules: RuleBook,
    public terrain: TerrainSpec,
    versions: readonly TileVersion[] = [],
  ) {
    for (const v of versions) this.versions.set(`${v.kind} ${v.key}`, v.version);
  }

  version(kind: TileKind, key: TileKey): number {
    return this.versions.get(`${kind} ${key}`) ?? 0;
  }

  /** Step 19: new content and new validators. */
  changeTile(kind: TileKind, key: TileKey): void {
    this.versions.set(`${kind} ${key}`, this.version(kind, key) + 1);
  }

  tileVersions(): TileVersion[] {
    return [...this.versions.entries()].map(([id, version]) => {
      const [kind, key] = id.split(' ') as [TileKind, TileKey];
      return { kind, key, version };
    });
  }

  /**
   * The answer to `request`, which carries `conditional` (the HTTP cache's validators). `withoutHold`
   * answers a held request (step 13) by its other rules, at once.
   */
  decide(request: SimRequest, conditional: Readonly<Record<string, string>>, withoutHold = false): ServerDecision {
    if (request.target.kind === 'unknown') {
      // An address that is no request form of Appendix A: the server knows no such file.
      return { kind: 'answer', answer: { status: 404, headers: { ...CORS }, body: null }, delayMs: 0 };
    }
    const aspects = this.rules.aspects(request, withoutHold);
    const delayMs = withoutHold ? 0 : aspects.delayMs;
    const outcome = aspects.outcome;
    if (outcome?.kind === 'hold') return { kind: 'held' };
    if (outcome?.kind === 'network-error') return { kind: 'network-error', delayMs };
    if (outcome?.kind === 'status') {
      const headers: Record<string, string> = { ...CORS };
      if (outcome.header !== null) {
        const colon = outcome.header.indexOf(':');
        headers[outcome.header.slice(0, colon).trim().toLowerCase()] = outcome.header.slice(colon + 1).trim();
      }
      if (outcome.status === 304) Object.assign(headers, this.validators(request, aspects));
      return { kind: 'answer', answer: { status: outcome.status, headers, body: null }, delayMs };
    }

    const added = this.addedHeaders(request, aspects);
    if (this.notModified(conditional, added)) {
      return { kind: 'answer', answer: { status: 304, headers: { ...added, ...CORS }, body: null }, delayMs };
    }
    const made = this.okBody(request, aspects);
    return {
      kind: 'answer',
      answer: { status: 200, headers: { ...made.headers, ...added, ...CORS }, body: made.body },
      delayMs,
    };
  }

  /** The headers that rules add to the 200 and 304 answers, validators by the tile's version. */
  private addedHeaders(request: SimRequest, aspects: Aspects): Record<string, string> {
    const headers: Record<string, string> = {};
    for (const [name, [, value]] of aspects.headers) headers[name] = value;
    return { ...headers, ...this.validators(request, aspects) };
  }

  private validators(request: SimRequest, aspects: Aspects): Record<string, string> {
    const t = request.target;
    const version = t.kind === 'map' || t.kind === 'dem' ? this.version(t.kind, t.key) : 0;
    const result: Record<string, string> = {};
    const etag = aspects.headers.get('etag')?.[1];
    if (etag !== undefined) result.etag = versionedEtag(etag, version);
    const lastModified = aspects.headers.get('last-modified')?.[1];
    if (lastModified !== undefined) result['last-modified'] = versionedDate(lastModified, version);
    return result;
  }

  private notModified(conditional: Readonly<Record<string, string>>, headers: Record<string, string>): boolean {
    const inm = conditional['if-none-match'];
    if (inm !== undefined && headers.etag !== undefined && sameEtag(inm, headers.etag)) return true;
    const ims = conditional['if-modified-since'];
    const lm = headers['last-modified'];
    if (ims !== undefined && lm !== undefined) {
      const since = Date.parse(ims);
      const modified = Date.parse(lm);
      if (Number.isFinite(since) && Number.isFinite(modified) && since >= modified) return true;
    }
    return false;
  }

  private okBody(request: SimRequest, aspects: Aspects): { headers: Record<string, string>; body: BodySource } {
    const t = request.target;
    const outcome = aspects.outcome;
    if (t.kind === 'search') {
      const json = { 'content-type': 'application/json' };
      if (outcome?.kind === 'defect') return { headers: json, body: { text: 'This is not JSON.' } };
      const text = outcome?.kind === 'places' ? featureCollection(outcome.places) : EMPTY_SEARCH;
      return { headers: { ...json, 'cache-control': 'max-age=3600' }, body: { text } };
    }
    if (t.kind === 'map' || t.kind === 'dem') {
      const headers = { 'content-type': CONTENT_TYPE[t.kind] };
      const defect: Defect | null = outcome?.kind === 'defect' ? outcome.defect : null;
      if (defect === 'unreadable-body') return { headers, body: { text: 'This is not an image.' } };
      if (defect === 'undecodable-file') return { headers, body: { text: 'This is not a WebP file.' } };
      const tile: TileBodyRequest = {
        kind: t.kind,
        key: t.key,
        version: this.version(t.kind, t.key),
        terrain: this.terrain,
        defect,
        fileKiB: aspects.fileKiB,
      };
      return { headers, body: { tile } };
    }
    return { headers: { 'content-type': 'text/plain' }, body: { text: '' } };
  }
}

function sameEtag(a: string, b: string): boolean {
  // If-None-Match uses the weak comparison; a list of tags matches when one does.
  const opaque = (tag: string) => tag.trim().replace(/^W\//, '');
  return a.split(',').some((tag) => opaque(tag) === opaque(b) || tag.trim() === '*');
}

/** Step 19: each version of a tile has its own ETag. */
export function versionedEtag(etag: string, version: number): string {
  if (version === 0) return etag;
  const m = /^(W\/)?"(.*)"$/.exec(etag);
  return m ? `${m[1] ?? ''}"${m[2] ?? ''}-${version}"` : `${etag}-${version}`;
}

/** Step 19: each version of a tile is modified a minute later. */
export function versionedDate(date: string, version: number): string {
  const at = Date.parse(date);
  if (version === 0 || !Number.isFinite(at)) return date;
  return new Date(at + version * 60_000).toUTCString();
}

/** Step 18: one GeoJSON feature per row, as Photon answers. */
export function featureCollection(rows: readonly PlaceRow[]): string {
  const features = rows.map((row) => {
    const m = /^([NWR])(\d+)$/.exec(row.osm);
    const properties: Record<string, unknown> = {
      osm_type: m?.[1] ?? row.osm,
      osm_id: m ? Number(m[2]) : row.osm,
    };
    const fields: [keyof PlaceRow, string][] = [
      ['key', 'osm_key'],
      ['value', 'osm_value'],
      ['type', 'type'],
      ['name', 'name'],
      ['street', 'street'],
      ['housenumber', 'housenumber'],
      ['city', 'city'],
      ['county', 'county'],
      ['state', 'state'],
      ['countrycode', 'countrycode'],
    ];
    for (const [from, to] of fields) if (row[from] !== undefined) properties[to] = row[from];
    if (row.extent !== undefined) properties.extent = [...row.extent];
    return { type: 'Feature', geometry: { type: 'Point', coordinates: [row.lon, row.lat] }, properties };
  });
  return JSON.stringify({ type: 'FeatureCollection', features });
}
