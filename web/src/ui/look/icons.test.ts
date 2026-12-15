import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { test } from 'node:test';
import { ICON_NAMES, isIconName, SYMBOL_SET, symbolShape } from './icons.ts';

const require = createRequire(import.meta.url);
const ROUNDED = path.join(path.dirname(require.resolve('@material-symbols/svg-500/package.json')), 'rounded');

test('every symbol in use is a symbol of Material Symbols Rounded, outlined and filled (LOOK-2)', () => {
  assert.equal(SYMBOL_SET, 'Material Symbols Rounded');
  assert.equal(new Set(ICON_NAMES).size, ICON_NAMES.length);
  for (const name of ICON_NAMES) {
    for (const file of [`${name}.svg`, `${name}-fill.svg`]) {
      const full = path.join(ROUNDED, file);
      assert.ok(existsSync(full), `the set has no ${file}`);
      const shape = symbolShape(readFileSync(full, 'utf8'));
      assert.equal(shape.viewBox, '0 -960 960 960', file);
      assert.ok(shape.paths.length >= 1, file);
    }
  }
});

test('the symbols of the readable states of 10.3 are in use', () => {
  for (const name of ['location_searching', 'my_location', 'settings', 'arrow_back', 'close', 'info']) {
    assert.ok(isIconName(name), name);
  }
  assert.equal(isIconName('not_a_symbol'), false);
});

test('Icon.tsx imports the two files of every symbol in use, and no other', () => {
  const source = readFileSync(new URL('./Icon.tsx', import.meta.url), 'utf8');
  const imported = [...source.matchAll(/'@material-symbols\/svg-500\/rounded\/([a-z0-9_]+)(-fill)?\.svg\?raw'/g)].map(
    ([, name, fill]) => `${name}${fill ?? ''}`,
  );
  assert.deepEqual(imported.sort(), ICON_NAMES.flatMap((name) => [name, `${name}-fill`]).sort());
});

test('a symbol file is read as its view box and paths', () => {
  assert.deepEqual(symbolShape('<svg xmlns="x" width="48" viewBox="0 -960 960 960"><path d="M1 2Z"/></svg>'), {
    viewBox: '0 -960 960 960',
    paths: ['M1 2Z'],
  });
  assert.throws(() => symbolShape('<svg><path d="M1Z"/></svg>'), /view box/);
  assert.throws(() => symbolShape('<svg viewBox="0 0 1 1"></svg>'), /no path/);
});
