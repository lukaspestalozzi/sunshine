import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DebugGroup } from '../../engine/stats.ts';
import { anyDebugSwitch, cutOrder, debugLines, lineText, NOT_YET } from './debug-lines.ts';

const off = { debugTimings: false, debugTiles: false, debugDayState: false, debugAgreement: false };
const none = (): DebugGroup | undefined => undefined;

test('the box shows while any debug switch is on (CFG-4)', () => {
  assert.equal(anyDebugSwitch(off), false);
  assert.equal(anyDebugSwitch({ ...off, debugTiles: true }), true);
  assert.equal(anyDebugSwitch({ ...off, debugAgreement: true }), true);
});

test('no switch on gives no line', () => {
  assert.deepEqual(debugLines(off, new Map([['Horizon', '12 ms']]), none), []);
});

test("a group gives CFG-4's lines in order, each `<label>: <value>`, unset ones in words", () => {
  const lines = new Map([
    ['Horizon tiles', 'network 3, storage 0, memory 1, unavailable 0'],
    ['Horizon', '120 ms (tiles 80 ms)'],
  ]);
  const shown = debugLines({ ...off, debugTiles: true }, lines, none).map(lineText);
  assert.deepEqual(shown, [
    `Overlay tiles: ${NOT_YET}`,
    'Horizon tiles: network 3, storage 0, memory 1, unavailable 0',
    `Memory: ${NOT_YET}`,
  ]);
});

test('the groups stand in the order of CFG-4, whatever the order of the switches', () => {
  const all = { debugTimings: true, debugTiles: true, debugDayState: true, debugAgreement: true };
  const groups = [...new Set(debugLines(all, new Map(), none).map((l) => l.group))];
  assert.deepEqual(groups, ['timings', 'tiles', 'day-state', 'agreement']);
  const labels = debugLines(all, new Map(), none).map((l) => l.label);
  assert.deepEqual(labels, [
    'Horizon',
    'Sun periods',
    'Overlay',
    'Whole day',
    'Overlay tiles',
    'Horizon tiles',
    'Memory',
    'Steps ready',
    'Cell and step',
    'Area and zoom',
    'Reused cells',
    'Kept days',
    'Agreement',
  ]);
  for (const l of debugLines(all, new Map(), none)) assert.equal(l.set, false);
});

test('a line that a producer set in a group beyond those of CFG-4 follows them, in that group only', () => {
  const lines = new Map([
    ['Altitude', '0.1 ms'],
    ['Horizon', '120 ms (tiles 80 ms)'],
    ['Sun', '0.3 ms'],
  ]);
  const groupOf = (label: string): DebugGroup | undefined =>
    label === 'Altitude' || label === 'Sun' || label === 'Horizon' ? 'timings' : undefined;
  const timings = debugLines({ ...off, debugTimings: true }, lines, groupOf).map(lineText);
  assert.deepEqual(timings, [
    'Horizon: 120 ms (tiles 80 ms)',
    `Sun periods: ${NOT_YET}`,
    `Overlay: ${NOT_YET}`,
    `Whole day: ${NOT_YET}`,
    'Altitude: 0.1 ms',
    'Sun: 0.3 ms',
  ]);
  const tiles = debugLines({ ...off, debugTiles: true }, lines, groupOf).map((l) => l.label);
  assert.ok(!tiles.includes('Altitude'));
});

test('every line has the form `<label>: <value>` (step 225 reads it)', () => {
  const all = { debugTimings: true, debugTiles: true, debugDayState: true, debugAgreement: true };
  for (const l of debugLines(all, new Map([['Agreement', '98 % of 50 cells']]), none)) {
    assert.match(lineText(l), /^[A-Z][A-Za-z ]*: \S/);
  }
});

test('while the box is cut, the lines without a value give way first; else CFG-4 order holds (VIEW-11)', () => {
  assert.equal(cutOrder(false, false), 0);
  assert.equal(cutOrder(true, false), 0);
  assert.equal(cutOrder(true, true), 0);
  assert.equal(cutOrder(false, true), 1);
});
