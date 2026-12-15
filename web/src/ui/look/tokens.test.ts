import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { COLOURS } from './tokens.ts';

test('the colours are those of LOOK-1', () => {
  assert.deepEqual(COLOURS, {
    paper: '#FFFFFF',
    ink: '#14202B',
    slate: '#4A5866',
    sun: '#FFC400',
    shade: '#3A6496',
    night: '#0E1B2C',
    fog: '#E1E6EB',
    hatch: '#66717D',
    here: '#D42A20',
    stale: '#8A949E',
  });
});

test('the custom properties of tokens.css hold the same colours, each once', () => {
  const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');
  const properties = [...css.matchAll(/--c-([a-z]+):\s*(#[0-9a-fA-F]{6})\s*;/g)].map(
    ([, name, value]) => [name, (value as string).toUpperCase()] as const,
  );
  assert.deepEqual(Object.fromEntries(properties), COLOURS);
  assert.equal(properties.length, Object.keys(COLOURS).length);
});
