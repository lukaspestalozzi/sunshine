import { parse } from 'smol-toml';
import manifest from '../../spec/testdata/manifest.csv?raw';
import { connect } from '../src/platform/connect';
import type { Tiles } from '../src/platform/port';
import { compare } from './compare';
import { kinds, msForOneHeight } from './kinds';
import { instantOf } from './times';

/*
 * The approved cases of `spec/cases` (INV-2), as its README says, with the code of the app. The same
 * page runs in the browsers and in both shells. The tiles come through the port of the platform, and
 * the tests' own server answers with the pinned ones.
 */

const files = import.meta.glob<string>('../../spec/cases/*/case.toml', { query: '?raw', import: 'default', eager: true });

/** `z/x/y` of the pinned tiles, with the sets that hold them. */
const setsOfTile = new Map(
  manifest
    .trim()
    .split('\n')
    .slice(1)
    .map((line) => {
      const [z, x, y, , , , sets] = line.split(',') as [string, string, string, string, string, string, string];
      return [`${z}/${x}/${y}`, sets.trim().split(' ')];
    }),
);

const port = connect();

/** What went wrong in the page or in a worker during a case. It fails the case. */
const errors: string[] = [];
window.addEventListener('error', ({ message }) => errors.push(message));

/** What is wrong with the result of a case, or `pass`. */
async function run(text: string): Promise<string> {
  const { kind, dem, input, expected, tolerance } = parse(text) as unknown as {
    kind: string;
    dem: string[];
    input: Record<string, unknown>;
    expected: Record<string, unknown>;
    tolerance: Record<string, number>;
  };
  const compute = kinds[kind];
  if (!compute) return `No code for the kind ${kind}`;
  const strays: string[] = [];
  const pinned: Tiles = {
    tile: async (source, z, x, y, signal) => {
      const key = `${z}/${x}/${y}`;
      if (source === 'elevation' && dem.some((set) => setsOfTile.get(key)?.includes(set))) {
        const answer = await port.tile(source, z, x, y, signal);
        if (answer.kind === 'unavailable') strays.push(`${key}, which is unavailable`);
        return answer;
      }
      strays.push(`${source} ${key}, which is not in ${dem}`);
      return { kind: 'unavailable' };
    },
  };
  const instant = (time: string) => instantOf(time, input.date as string, input.zone as string);
  const computed = await compute({ input, dem, port: pinned, expected });
  const wrong = [...strays.map((tile) => `read ${tile}`), ...compare(computed, expected, tolerance, instant)];
  return wrong.join('; ') || 'pass';
}

const results: Record<string, string> = {};
for (const [path, text] of Object.entries(files)) {
  const name = path.split('/').at(-2) as string;
  const result = await run(text).catch(String);
  results[name] = [...errors.splice(0), result].join('; ');
}
document.body.textContent = JSON.stringify(results);
document.body.dataset.msForOneHeight = String(await msForOneHeight());
document.title = 'done';
