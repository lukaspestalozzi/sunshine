/**
 * The pure parts of the request checks (STEPS.md 6.13): which requests a `{request-kind}` counts,
 * step 165's address forms, step 170's headers and step 176's ways of writing a coordinate.
 * Unit-tested.
 */
import type { Host, LoggedRequest } from '../../../src/e2e/test-api';
import type { RequestKind, RequestRef } from './params';

const MAP: Host = 'tile.opentopomap.org';
const DEM: Host = 'tiles.mapterhorn.com';
const PHOTON: Host = 'photon.komoot.io';

/** Whether a logged request is of a `{request-kind}` (3.6). */
export function ofKind(k: RequestKind, r: LoggedRequest): boolean {
  const zoomOk = (zooms: number[] | undefined): boolean =>
    !zooms || zooms.includes(Number(tileKeyOf(r.url)?.split('/')[0]));
  if ('to' in k) return r.host === k.to;
  if ('tiles' in k) return r.host === (k.tiles === 'map' ? MAP : DEM) && tileKeyOf(r.url) !== null && zoomOk(k.zooms);
  if ('searches' in k) return r.host === PHOTON;
  if ('tile' in k) return r.host === (k.tile === 'map' ? MAP : DEM) && tileKeyOf(r.url) === k.key;
  if ('search' in k) return r.host === PHOTON && searchQueryOf(r.url) === k.search;
  return r.host === (k.different === 'map' ? MAP : DEM) && tileKeyOf(r.url) !== null && zoomOk(k.zooms);
}

/** Step 165's form: `<name>` matches one or more characters other than `/`, `?`, `&` and `=`. */
export function formRegExp(form: string): RegExp {
  const parts = form.split(/(<[^<>]+>)/);
  const src = parts.map((p) => (/^<[^<>]+>$/.test(p) ? '[^/?&=]+' : p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('');
  return new RegExp(`^${src}$`);
}

/** `Name: value` (that value exactly) or `Name` (any value): whether the request's wire headers
 *  carry it. Header names compare without case. */
export function carries(r: LoggedRequest, header: string): boolean {
  const i = header.indexOf(':');
  const name = (i < 0 ? header : header.slice(0, i)).trim().toLowerCase();
  const entry = Object.entries(r.wire.headers).find(([n]) => n.toLowerCase() === name);
  if (!entry) return false;
  return i < 0 || entry[1] === header.slice(i + 1).trim();
}

/** Step 176: the ways to write a coordinate with 2 or more decimals: a number that starts with it
 *  cut or rounded to 2 decimals (more decimals continue it). */
export function coordinatePatterns(v: number): RegExp[] {
  const cut = (Math.trunc(v * 100) / 100).toFixed(2);
  const rounded = v.toFixed(2);
  return [...new Set([cut, rounded])].map((s) => new RegExp(`(?<![0-9])${s.replace('.', '\\.').replace('-', '[-−]')}`));
}

export function describeRef(ref: RequestRef): string {
  const what =
    'to' in ref
      ? `request to ${ref.to}`
      : 'mapTile' in ref
        ? `request for the map tile ${ref.mapTile}`
        : 'demTile' in ref
          ? `request for the elevation tile ${ref.demTile}`
          : `request for the search "${ref.search}"`;
  return `the ${ref.which} ${what}`;
}

/** The tile key of a tile request's address, or null. */
export function tileKeyOf(url: string): string | null {
  const m = /^https:\/\/[^/]+\/(\d+)\/(\d+)\/(\d+)\.(?:png|webp)(?:$|\?)/.exec(url);
  return m ? `${m[1]}/${m[2]}/${m[3]}` : null;
}

/** The decoded `q` of a search request (SRCH-8), or null. */
export function searchQueryOf(url: string): string | null {
  try {
    const u = new URL(url);
    return u.host === 'photon.komoot.io' ? u.searchParams.get('q') : null;
  } catch {
    return null;
  }
}

export function requestMatches(ref: RequestRef, r: LoggedRequest): boolean {
  if ('to' in ref) return r.host === ref.to;
  if ('mapTile' in ref) return r.host === 'tile.opentopomap.org' && tileKeyOf(r.url) === ref.mapTile;
  if ('demTile' in ref) return r.host === 'tiles.mapterhorn.com' && tileKeyOf(r.url) === ref.demTile;
  return r.host === 'photon.komoot.io' && searchQueryOf(r.url) === ref.search;
}
