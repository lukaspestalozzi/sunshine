import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createNotes, isBox } from './notes.ts';
import type { World } from './world.ts';

const world = {} as World;

test('a note is read back by its name, and a second note of the name replaces the first', () => {
  const notes = createNotes(world);
  notes.note('periods', 'Sunshine 10:09–14:51');
  assert.equal(notes.noted('periods'), 'Sunshine 10:09–14:51');
  assert.equal(notes.text('periods'), 'Sunshine 10:09–14:51');
  notes.note('periods', 'Sunshine 10:10–14:50');
  assert.equal(notes.text('periods'), 'Sunshine 10:10–14:50');
});

test('bounds are noted as a box and read back as bounds only', () => {
  const notes = createNotes(world);
  const box = { x: 8, y: 700.5, width: 384, height: 142 };
  notes.note('badge', box);
  assert.deepEqual(notes.bounds('badge'), box);
  assert.throws(() => notes.text('badge'), /noted as bounds, not as a text/);
  notes.note('label', 'Altitude 568 m');
  assert.throws(() => notes.bounds('label'), /noted as a text, not as bounds/);
});

test('a name that nothing was noted under fails', () => {
  const notes = createNotes(world);
  assert.throws(() => notes.noted('window'), /nothing was noted as `window`/);
  assert.throws(() => notes.text('window'), /nothing was noted/);
  assert.throws(() => notes.bounds('window'), /nothing was noted/);
});

test('a box has four finite numbers', () => {
  assert.equal(isBox({ x: 0, y: 0, width: 1, height: 1 }), true);
  assert.equal(isBox({ x: 0, y: 0, width: 1 }), false);
  assert.equal(isBox({ x: 0, y: 0, width: 1, height: Number.NaN }), false);
  assert.equal(isBox('x'), false);
  assert.equal(isBox(null), false);
});
