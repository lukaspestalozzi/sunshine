/**
 * The B.9 smoke test (spec B.9, 9.5): the app's horizon at every azimuth of `spec/testdata/SETS.md`
 * section 2, for the observers at the centres of the point sets named there, judged by B.9's rule.
 * It writes `docs/generation/web-b9-smoke.md` for the generation report.
 *
 * Informative, not a gate: a value that misses B.9's rule does not fail the run. The run fails only
 * when it cannot compute the table: SETS.md unreadable, a tile outside the observer's set asked for
 * (the case runner's tile source refuses it), an unknown ground height, or a network attempt.
 *
 * The values come from the app's own horizon code, the engine that the app's worker F runs for the
 * crosshair (src/engine/engine.ts over src/core/horizon), on the pinned tiles through the case
 * runner's tile source and the app's WebP decoder (test/cases/kinds/terrain-common.ts), each place
 * with fresh caches. Run with `npm run test:b9` in `web/`.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { gridAzimuthsAround, horizonAt } from '../../src/core/horizon/profile';
import type { CaseContext } from '../cases/engine/adapter';
import { installNetworkGuard } from '../cases/engine/network-guard';
import { createCaseTiles, readManifest } from '../cases/engine/tiles';
import { caseEngine } from '../cases/kinds/terrain-common';
import { readB9, renderB9, type B9Result, type B9Row } from './b9';

const REPO = fileURLToPath(new URL('../../../', import.meta.url));
const REPORT = join(REPO, 'docs/generation/web-b9-smoke.md');
/** The longest the five places may take together. */
const LIMIT_MS = 1_500_000;

const HOW = [
  "How the app's values were computed: for each observer, the app's horizon code (`engine.horizon` of",
  "`web/src/engine/engine.ts` over `web/src/core/horizon/`, which the app's worker F runs for the",
  "crosshair) on the pinned tiles of the observer's set, served by the case runner's tile source",
  '(`web/test/cases/engine/tiles.ts`, by `spec/testdata/manifest.csv`; a tile outside the set fails the',
  "run) and decoded by the app's WebP decoder, with fresh caches for each place.",
  '',
  "- **App**: HOR-1's horizon at the azimuth (DOM-25), its ray traced to its end at 150 km (HOR-4): the",
  '  options with which the app traces the crosshair while a test sun is active, and those of the case',
  '  kind `horizon`. The verdict judges this value.',
  "- **Crosshair profile**: the whole profile with the options of the app's crosshair under its own sun",
  "  (HOR-5's early stop). `same`: it holds the App value. Where the sun never reaches the azimuth, or",
  '  never the angles beyond the terrain traced so far, the ray may stop early (HOR-5); its value there',
  '  is then the terrain traced up to that point, not the horizon, and the sunshine is unchanged.',
  '- **Ground**: the ground under the eye (HOR-2, zoom 14); the reference took its ground from zoom 13.',
];

const attempts: string[] = [];
let removeGuard: (() => void) | undefined;

beforeAll(() => {
  removeGuard = installNetworkGuard((what) => attempts.push(what));
});

afterAll(() => {
  removeGuard?.();
});

test('B.9 smoke test: horizons at the centres of T-INT, T-LAU, T-GRI, T-MUE and T-KS', async () => {
  const places = readB9(readFileSync(join(REPO, 'spec/testdata/SETS.md'), 'utf8'));
  const manifest = readManifest(join(REPO, 'spec/testdata'));
  const signal = AbortSignal.timeout(LIMIT_MS);
  const results: B9Result[] = [];

  for (const place of places) {
    const at = { lat: place.lat, lon: place.lon };
    const violations: string[] = [];
    const tiles = createCaseTiles({
      manifest,
      dem: [place.set],
      allowSynthetic: false,
      onViolation: (m) => violations.push(m),
    });
    const ctx: CaseContext = {
      name: `b9-${place.set}`,
      kind: 'horizon',
      dem: [place.set],
      zone: undefined,
      instant: () => {
        throw new Error('the B.9 smoke test has no times');
      },
      tiles,
      signal,
    };
    const { engine } = await caseEngine(ctx, at, undefined);
    const azimuths = [...place.reference.keys()];
    const full = await engine.horizon(at, { azimuths: [...new Set(azimuths.flatMap(gridAzimuthsAround))], signal });
    const crosshair = await engine.horizon(at, { yearClamp: true, signal });
    if (full === undefined || crosshair === undefined)
      throw new Error(`${place.name}: the ground height is unknown (HOR-8) on the pinned tiles of ${place.set}`);
    if (violations.length > 0) throw new Error(`${place.name}: ${violations.join('; ')}`);

    const rows: B9Row[] = azimuths.map((az) => {
      const ref = place.reference.get(az)!;
      const v = horizonAt(full, az);
      const c = horizonAt(crosshair, az);
      return {
        azimuthDeg: az,
        referenceText: ref.text,
        referenceDeg: ref.deg,
        appDeg: v.angleDeg,
        complete: v.complete,
        crosshair: {
          deg: c.angleDeg,
          complete: c.complete,
          stoppedEarly: gridAzimuthsAround(az).some((i) => crosshair.clamped[i] === 1),
        },
      };
    });
    results.push({ place, groundM: full.groundM, rows });
  }

  expect(attempts, 'network attempts (TEST-6)').toEqual([]);
  writeFileSync(REPORT, renderB9(results, HOW));
  const all = results.flatMap((r) => r.rows);
  console.log(`B.9 smoke test: ${REPORT} written, ${all.length} azimuths of ${results.length} places`);
});
