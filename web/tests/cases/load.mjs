// Where the case runner gets code that it does not import itself (design D6.1): the case kinds
// and the app's calculations. Trust-critical (QA-8).
//
// - A case kind is one file `kinds/<kind>.ts`, found by its name. The kinds are those of
//   spec/cases/README.md section 3 and no others (QA-4: a generation adds cases of known kinds
//   only). A kind whose file does not exist is unknown, and its cases fail (QA-4).
// - The app's calculations are every export of every module `web/src/core/*.ts`, as one namespace:
//   `ctx.calc`.
//
// Every address below is written out, as the boundary check asks of every import (design D3):
// what the runner can load is what this file names. A kind's file is found as soon as it exists,
// without a change here. A new module of `web/src/core/` needs its line in CORE; `loadCalc`
// refuses to run without it, so that `ctx.calc` is never a part of the calculations only.
//
// This file is JavaScript with its types beside it (`load.d.mts`), because it names files that
// other work packages add later, which a type check could not resolve until then.

import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** The kinds of spec/cases/README.md section 3, in its order, each with its file. */
const KIND_FILES = {
  'sun-position': () => import('./kinds/sun-position.ts'),
  'sun-events': () => import('./kinds/sun-events.ts'),
  'day-steps': () => import('./kinds/day-steps.ts'),
  'sun-periods': () => import('./kinds/sun-periods.ts'),
  'terrarium-decode': () => import('./kinds/terrarium-decode.ts'),
  elevation: () => import('./kinds/elevation.ts'),
  horizon: () => import('./kinds/horizon.ts'),
  'height-bound': () => import('./kinds/height-bound.ts'),
  'point-state': () => import('./kinds/point-state.ts'),
  overlay: () => import('./kinds/overlay.ts'),
  'map-scale': () => import('./kinds/map-scale.ts'),
  'wgs84-to-lv95': () => import('./kinds/wgs84-to-lv95.ts'),
  'lv95-to-wgs84': () => import('./kinds/lv95-to-wgs84.ts'),
  'coordinate-text': () => import('./kinds/coordinate-text.ts'),
  'coordinate-search': () => import('./kinds/coordinate-search.ts'),
  distance: () => import('./kinds/distance.ts'),
};

/** The modules of `web/src/core/` (design D3), each by its file's name. */
const CORE = {
  'coords-parse.ts': () => import('../../src/core/coords-parse.ts'),
  'coords.ts': () => import('../../src/core/coords.ts'),
  'earth.ts': () => import('../../src/core/earth.ts'),
  'horizon.ts': () => import('../../src/core/horizon.ts'),
  'overlay.ts': () => import('../../src/core/overlay.ts'),
  'search.ts': () => import('../../src/core/search.ts'),
  'sun.ts': () => import('../../src/core/sun.ts'),
  'sunshine.ts': () => import('../../src/core/sunshine.ts'),
  'terrain.ts': () => import('../../src/core/terrain.ts'),
  'terrarium.ts': () => import('../../src/core/terrarium.ts'),
  'time.ts': () => import('../../src/core/time.ts'),
  'types.ts': () => import('../../src/core/types.ts'),
  'webp.ts': () => import('../../src/core/webp.ts'),
};

const KINDS_DIR = fileURLToPath(new URL('./kinds/', import.meta.url));
const CORE_DIR = fileURLToPath(new URL('../../src/core/', import.meta.url));

const isModule = (file) => file.endsWith('.ts') && !file.endsWith('.test.ts') && !file.endsWith('.d.ts');

/** A case's kind is none of the README's, or has no file: "a case of a kind the runner does not know fails" (QA-4). */
export class UnknownKind extends Error {
  name = 'UnknownKind';
}

/** The kinds of spec/cases/README.md section 3. */
export const KINDS = Object.freeze(Object.keys(KIND_FILES));

/** The kinds that have their file, in the README's order. */
export function knownKinds() {
  return KINDS.filter((kind) => existsSync(`${KINDS_DIR}${kind}.ts`));
}

/** The module of a kind: what `kinds/<kind>.ts` exports. Throws UnknownKind. */
export async function loadKind(kind) {
  if (!Object.hasOwn(KIND_FILES, kind))
    throw new UnknownKind(
      `unknown kind ${JSON.stringify(kind)}: spec/cases/README.md section 3 has no such kind (QA-4)`,
    );
  if (!existsSync(`${KINDS_DIR}${kind}.ts`))
    throw new UnknownKind(`unknown kind ${JSON.stringify(kind)}: there is no web/tests/cases/kinds/${kind}.ts (QA-4)`);
  const module = await KIND_FILES[kind]();
  if (typeof module.check !== 'function')
    throw new Error(`web/tests/cases/kinds/${kind}.ts exports no function \`check\``);
  return module;
}

/**
 * The app's calculations: every export of every module `web/src/core/*.ts` (without the tests),
 * by its name. Throws where a module of the folder has no line in CORE, and where two modules
 * export the same name: the namespace would leave a calculation out or hide one.
 */
export async function loadCalc() {
  const files = readdirSync(CORE_DIR).filter(isModule).sort();
  const unlisted = files.filter((file) => !Object.hasOwn(CORE, file));
  if (unlisted.length > 0) {
    throw new Error(
      `web/src/core/${unlisted.join(', web/src/core/')} ${unlisted.length === 1 ? 'has' : 'have'} no line in CORE of web/tests/cases/load.mjs: ctx.calc holds every export of web/src/core/*.ts (D6.1)`,
    );
  }
  const calc = {};
  const from = new Map();
  for (const file of files) {
    const module = await CORE[file]();
    for (const [name, value] of Object.entries(module)) {
      if (name === 'default') continue;
      if (from.has(name))
        throw new Error(
          `web/src/core/${from.get(name)} and web/src/core/${file} both export ${name}: ctx.calc can hold one`,
        );
      from.set(name, file);
      calc[name] = value;
    }
  }
  return Object.freeze(calc);
}
