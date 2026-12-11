/**
 * The keys of the focused tape (TIME-12, WEB-11, UI-46): Left and Right act as `Earlier` and
 * `Later`, and so do the keys a slider takes for its adjustments, Down and Up, Page Down and Page Up.
 */
import { expect, it } from 'vitest';
import { tapeAdjustment } from '../../../src/ui/time/tape-keys';

const press = (key: string, mods: Partial<Record<'altKey' | 'ctrlKey' | 'metaKey', boolean>> = {}) =>
  tapeAdjustment({ key, altKey: false, ctrlKey: false, metaKey: false, ...mods });

it('takes Left, Down and Page Down as Earlier, Right, Up and Page Up as Later', () => {
  expect(['ArrowLeft', 'ArrowDown', 'PageDown'].map((k) => press(k))).toEqual(['earlier', 'earlier', 'earlier']);
  expect(['ArrowRight', 'ArrowUp', 'PageUp'].map((k) => press(k))).toEqual(['later', 'later', 'later']);
});

it('leaves every other key and the shortcuts with a modifier to the browser', () => {
  for (const key of ['Tab', 'Enter', ' ', 'Home', 'End', 'Escape', '+', 'a']) expect(press(key)).toBeUndefined();
  expect(press('ArrowLeft', { altKey: true })).toBeUndefined();
  expect(press('ArrowUp', { ctrlKey: true })).toBeUndefined();
  expect(press('ArrowRight', { metaKey: true })).toBeUndefined();
});
