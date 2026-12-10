/** STEPS.md 6.3 Terrain, horizon and sun: steps 20–24 and 202. */
import type { InjectedHorizon, TerrainRow, TerrainSpec } from '../../../src/e2e/test-api';
import { given } from '../support/define';
import { parseAngle, parseDistance, type Position } from '../support/params';
import { pinnedManifest } from '../support/tile-bodies';
import type { ScenarioWorld } from '../support/world';

async function setTerrain(w: ScenarioWorld, t: TerrainSpec): Promise<void> {
  w.terrain = t;
  if (w.running) await w.seam((api, x) => api.world.setTerrain(x), t);
}

async function setHorizon(w: ScenarioWorld, h: InjectedHorizon): Promise<void> {
  // A later statement for the same location replaces the earlier one.
  w.horizons = [...w.horizons.filter((x) => x.at.lat !== h.at.lat || x.at.lon !== h.at.lon), h];
  if (w.running) await w.seam((api, x) => api.world.setHorizon(x), h);
}

/** `170°–190°` (clockwise, both included) or one azimuth `173.5°`. */
function azimuths(cell: string): [number, number] {
  const parts = cell.split('–');
  if (parts.length === 1) {
    const a = parseAngle(parts[0]!.trim());
    return [a, a];
  }
  if (parts.length !== 2) throw new Error(`azimuths "${cell}" are not <from>°–<to>°`);
  return [parseAngle(parts[0]!.trim()), parseAngle(parts[1]!.trim())];
}

given(20, 'the terrain is a plain at {height}', async (w, { p: [h] }) => {
  await setTerrain(w, { plain: h as number });
});

given(21, 'the terrain around {position} is:', async (w, { p: [pos], rows, header }) => {
  for (const c of ['part', 'from', 'to', 'azimuths', 'height'])
    if (!header.includes(c)) throw new Error(`the terrain table needs the column ${c}`);
  const out: TerrainRow[] = rows
    .map((r) => {
      const part = r['part'];
      const need = (c: string): string => {
        const v = r[c] ?? '';
        if (v === '') throw new Error(`a ${part} row needs ${c}`);
        return v;
      };
      switch (part) {
        case 'ground':
        case 'plain':
          // `ground`: the height within 5 m of the anchor (default 500 m); `plain`: every other
          // position no row gives a height (default the ground's) (B.6). An empty height keeps the default.
          if (r['height'] === '') return part === 'ground' ? { part, heightM: 500 } : null;
          return { part, heightM: parseDistance(need('height')) };
        case 'sector': {
          const hText = need('height');
          let height: Extract<TerrainRow, { part: 'sector' }>['height'];
          let m = /^(.+) above the eye$/.exec(hText);
          if (m) height = { aboveEyeM: parseDistance(m[1]!) };
          else if ((m = /^at (.+)$/.exec(hText))) height = { atDeg: parseAngle(m[1]!) };
          else height = { m: parseDistance(hText) };
          return {
            part,
            fromM: parseDistance(need('from')),
            toM: parseDistance(need('to')),
            azimuths: azimuths(need('azimuths')),
            height,
          };
        }
        case 'band':
          return {
            part,
            northFromM: parseDistance(need('from')),
            northToM: parseDistance(need('to')),
            heightM: parseDistance(need('height')),
          };
        case 'no heights':
          if ((r['height'] ?? '') !== '') throw new Error('a no heights row has no height');
          return {
            part: 'no-heights',
            fromM: parseDistance(need('from')),
            toM: parseDistance(need('to')),
            azimuths: azimuths(need('azimuths')),
          };
        default:
          throw new Error(`unknown part "${part}" (ground, plain, sector, band, no heights)`);
      }
    })
    .filter((x): x is TerrainRow => x !== null);
  const anchor = pos as Position;
  await setTerrain(w, { synthetic: { anchor: { lat: anchor.lat, lon: anchor.lon }, rows: out } });
});

given(22, 'the terrain is the pinned tile set/sets {sets}', async (w, { p: [sets] }) => {
  const known = pinnedManifest().sets;
  for (const s of sets as string[])
    if (!known.has(s)) throw new Error(`no tile set ${s} in spec/testdata/manifest.csv (B.11)`);
  await setTerrain(w, { pinned: sets as string[] });
});

given(23, 'the horizon at {position} is complete at {angle} in every direction', async (w, { p: [pos, angle] }) => {
  const at = pos as Position;
  await setHorizon(w, {
    at: { lat: at.lat, lon: at.lon },
    rows: [{ azimuths: [0, 359.75], angleDeg: angle as number, upperDeg: null }],
  });
});

given(24, 'the horizon at {position} is:', async (w, { p: [pos], rows, header }) => {
  for (const c of ['azimuths', 'angle'])
    if (!header.includes(c)) throw new Error(`the horizon table needs the column ${c}`);
  const out = rows.map((r) => ({
    azimuths: azimuths(r['azimuths'] ?? ''),
    angleDeg: parseAngle(r['angle'] ?? ''),
    upperDeg: (r['upper'] ?? '') === '' ? null : parseAngle(r['upper']!),
  }));
  // Together the rows cover every grid azimuth of HOR-1 (0°, 0.25°, …, 359.75°).
  for (let k = 0; k < 1440; k += 1) {
    const a = k * 0.25;
    if (
      !out.some((r) => {
        const span = (((r.azimuths[1] - r.azimuths[0]) % 360) + 360) % 360;
        return (((a - r.azimuths[0]) % 360) + 360) % 360 <= span;
      })
    )
      throw new Error(`the horizon rows leave the grid azimuth ${a}° out`);
  }
  const at = pos as Position;
  await setHorizon(w, { at: { lat: at.lat, lon: at.lon }, rows: out });
});

given(
  202,
  'the sun at the crosshair is at the azimuth {angle} and the geometric elevation {angle}',
  async (w, { p: [az, el] }) => {
    // From now on the sun position of the selected location at the selected instant (4.6 item 7);
    // the app shows it from its next computation of the sun position.
    w.sun = { azimuthDeg: az as number, elevationDeg: el as number };
    if (w.running) await w.seam((api, s) => api.world.setSun(s), w.sun);
  },
);
