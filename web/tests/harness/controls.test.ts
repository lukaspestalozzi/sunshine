import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  dragPath,
  keyOfAction,
  MOVE_PT,
  monthNumber,
  monthText,
  outsidePoints,
  STEP_KEYS,
  shownMonth,
  sliderPath,
  stepKey,
} from './controls.ts';

test('step 86 presses exactly the keys of its row', () => {
  assert.deepEqual(Object.keys(STEP_KEYS), [
    'Tab',
    'Shift+Tab',
    'Enter',
    'Space',
    'Escape',
    'Backspace',
    'ArrowLeft',
    'ArrowRight',
    'ArrowUp',
    'ArrowDown',
    '+',
    '=',
    '-',
  ]);
  assert.equal(stepKey('Shift+Tab'), 'Shift+Tab');
  assert.equal(stepKey('+'), '+');
  assert.throws(() => stepKey('Delete'), /no key of step 86/);
  assert.throws(() => stepKey('tab'), /no key of step 86/);
});

test('an accessible description names the key of an action in parentheses or after a colon (D8 decision 10)', () => {
  assert.equal(keyOfAction('Zoom in (+), Zoom out (-)', 'Zoom in'), '+');
  assert.equal(keyOfAction('Zoom in (+), Zoom out (-)', 'Zoom out'), '-');
  assert.equal(keyOfAction('Zoom in (+), Zoom out (−)', 'Zoom out'), '-');
  assert.equal(keyOfAction('Earlier (Left), Later (Right)', 'Earlier'), 'ArrowLeft');
  assert.equal(keyOfAction('Earlier (Left), Later (Right)', 'Later'), 'ArrowRight');
  assert.equal(keyOfAction('Earlier: Left arrow. Later: Right arrow.', 'Later'), 'ArrowRight');
  assert.equal(keyOfAction('`Earlier` (`ArrowLeft`), `Later` (`ArrowRight`)', 'Earlier'), 'ArrowLeft');
  assert.equal(keyOfAction('Actions: Zoom in: Plus; Zoom out: minus', 'Zoom out'), '-');
  assert.equal(keyOfAction('Zoom in (=)', 'Zoom in'), '=');
  assert.equal(keyOfAction('Earlier (←), Later (→)', 'Later'), 'ArrowRight');
});

test('a description that names no key for the action gives none', () => {
  assert.equal(keyOfAction('', 'Zoom in'), null);
  assert.equal(keyOfAction('Zoom in (+)', 'Zoom out'), null);
  assert.equal(keyOfAction('Zoom in with two fingers', 'Zoom in'), null);
  // The action's name is compared exactly, as a whole name.
  assert.equal(keyOfAction('zoom in (+)', 'Zoom in'), null);
  assert.equal(keyOfAction('Later (Right)', 'Late'), null);
  assert.equal(keyOfAction('Much Later (Right)', 'Later'), 'ArrowRight');
  assert.equal(keyOfAction('XLater (Right)', 'Later'), null);
  // A named key ends where its word ends.
  assert.equal(keyOfAction('Later (Rightmost)', 'Later'), null);
  // A second mention of the name counts where the first names no key.
  assert.equal(keyOfAction('Later moves on. Later (Right)', 'Later'), 'ArrowRight');
});

test('the month a date grid shows is the month of most of its days', () => {
  assert.equal(monthNumber('2025-12-21'), 2025 * 12 + 11);
  assert.equal(monthText(monthNumber('2000-01-01')), '2000-01');
  assert.equal(monthText(monthNumber('2100-12-31')), '2100-12');
  assert.throws(() => monthNumber('2025-1-1'), /no date/);
  const december = [
    '2025-11-24',
    '2025-11-25',
    ...Array.from({ length: 31 }, (_, i) => `2025-12-${String(i + 1).padStart(2, '0')}`),
    '2026-01-01',
  ];
  assert.equal(monthText(shownMonth(december) as number), '2025-12');
  assert.equal(shownMonth([]), null);
});

test('a drag goes in moves of at most 20 pt and ends exactly', () => {
  assert.deepEqual(dragPath({ x: 100, y: 50 }, -100, 0), [
    { x: 80, y: 50 },
    { x: 60, y: 50 },
    { x: 40, y: 50 },
    { x: 20, y: 50 },
    { x: 0, y: 50 },
  ]);
  assert.deepEqual(dragPath({ x: 0, y: 0 }, 0, 30), [
    { x: 0, y: 15 },
    { x: 0, y: 30 },
  ]);
  assert.deepEqual(dragPath({ x: 0, y: 0 }, 0, 0), [{ x: 0, y: 0 }]);
  const long = dragPath({ x: 0, y: 0 }, 33, -77);
  let from = { x: 0, y: 0 };
  for (const p of long) {
    assert.ok(Math.hypot(p.x - from.x, p.y - from.y) <= MOVE_PT + 1e-9);
    from = p;
  }
  assert.deepEqual(long.at(-1), { x: 33, y: -77 });
});

test("a slider's drag visits its right end, then its left end", () => {
  assert.deepEqual(sliderPath(50, 10, 90, 20), [70, 90, 70, 50, 30, 10]);
  assert.deepEqual(sliderPath(90, 10, 90, 30), [60, 30, 10]);
  assert.deepEqual(sliderPath(10, 10, 30, 15), [25, 30, 15, 10]);
});

test('a tap outside a dialog lands in the window and outside its box', () => {
  assert.deepEqual(outsidePoints({ left: 100, top: 300, right: 300, bottom: 500 }, 400, 850)[0], { x: 4, y: 4 });
  assert.deepEqual(outsidePoints({ left: 0, top: 0, right: 200, bottom: 200 }, 400, 850)[0], { x: 396, y: 4 });
  assert.deepEqual(outsidePoints({ left: 0, top: 0, right: 400, bottom: 850 }, 400, 850), []);
});
