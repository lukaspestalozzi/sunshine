/**
 * Step 207: what the browser's HTTP cache holds for a tile before the launch, as step 37 says what
 * a stored tile holds: the answer the simulated world gives for that tile at the launch (HTTP 200,
 * its content type and `Access-Control-Allow-Origin: *` as 4.1 says, the headers that answer rules
 * add, and the header of the step), its body drawn from the scenario's terrain (elevation) or as 4.1
 * and the rules say (map). Rules that decide the outcome (a status, a hold) do not apply: the step
 * states an answer of HTTP 200 that the cache holds.
 */
import {
  TILE_URL_TEMPLATE,
  type AnswerRule,
  type Defect,
  type HttpCacheEntry,
  type RequestMatch,
  type TerrainSpec,
  type TileKind,
  type TileVersion,
} from '../../../src/e2e/test-api';

/** Whether a rule's requests include a tile request (STEPS.md 3.6); `next` rules count requests
 *  sent from then on and do not apply to an answer the cache already holds. */
export function ruleMatchesTile(m: RequestMatch, kind: TileKind, key: string): boolean {
  const host = kind === 'map' ? 'tile.opentopomap.org' : 'tiles.mapterhorn.com';
  if ('every' in m) return m.every === host;
  if ('next' in m) return false;
  if ('searches' in m) return false;
  if (kind === 'map' ? !('mapTiles' in m) : !('demTiles' in m)) return false;
  const z = Number(key.split('/')[0]);
  if (m.key !== undefined && m.key !== key) return false;
  if (m.zooms !== undefined && !m.zooms.includes(z)) return false;
  return true;
}

export function tileUrl(kind: TileKind, key: string): string {
  const [z, x, y] = key.split('/');
  return TILE_URL_TEMPLATE[kind].replace('{z}', z!).replace('{x}', x!).replace('{y}', y!);
}

export function cachedTile(
  kind: TileKind,
  key: string,
  header: string | null,
  receivedAt: number,
  world: { rules: AnswerRule[]; terrain: TerrainSpec; tileVersions: TileVersion[] },
): HttpCacheEntry {
  let defect: Defect | null = null;
  let fileKiB: number | null = null;
  const headers: Record<string, string> = {
    'content-type': kind === 'map' ? 'image/png' : 'image/webp',
    'access-control-allow-origin': '*',
  };
  const added: string[] = [];
  for (const r of world.rules) {
    if (!ruleMatchesTile(r.match, kind, key)) continue;
    if ('reset' in r) {
      defect = null;
      fileKiB = null;
      added.length = 0;
    } else if ('defect' in r) defect = r.defect;
    else if ('fileKiB' in r) fileKiB = r.fileKiB;
    else if ('addHeader' in r) added.push(r.addHeader);
  }
  for (const h of [...added, ...(header ? [header] : [])]) {
    const i = h.indexOf(': ');
    if (i < 1) throw new Error(`"${h}" is not Name: value`);
    headers[h.slice(0, i).toLowerCase()] = h.slice(i + 2);
  }
  const version = world.tileVersions.find((v) => v.kind === kind && v.key === key)?.version ?? 0;
  return {
    url: tileUrl(kind, key),
    receivedAt,
    status: 200,
    headers,
    body: { tile: { kind, key, version, terrain: world.terrain, defect, fileKiB } },
  };
}
