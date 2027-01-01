import { describe, expect, test } from 'vitest';
import { type LabelSpace, placeOfLabel } from '../../src/ui/label.ts';

/** An upright phone of 390 × 844 pt at the usual size of text, as the page measures it. */
const PHONE: LabelSpace = {
  shape: 'upright',
  rem: 16,
  crosshair: { x: 195, y: 346 },
  room: { left: 0, right: 390, top: 0, bottom: 815 },
  headBottom: 87,
  pill: { left: 12, right: 293, top: 12, bottom: 60 },
  buttons: [
    { left: 330, right: 378, top: 70, bottom: 154 },
    { left: 330, right: 378, top: 164, bottom: 212 },
  ],
  hasNotice: false,
};
/** On its side, with large text and the location button under the pill. */
const SIDE: LabelSpace = {
  shape: 'side',
  rem: 44,
  crosshair: { x: 333.5, y: 112 },
  room: { left: 0, right: 667, top: 0, bottom: 346 },
  headBottom: 200,
  pill: { left: 12, right: 419, top: 12, bottom: 77 },
  buttons: [
    { left: 607, right: 655, top: 12, bottom: 96 },
    { left: 549, right: 597, top: 85, bottom: 133 },
  ],
  hasNotice: false,
};
const place = (space: LabelSpace) => {
  const { left, gap, isTwoLines, isAbove } = placeOfLabel(space);
  return { left, gap, isTwoLines, isAbove };
};

describe('E08-REQ-14, VIEW-11: the label at the crosshair', () => {
  test('stands at the upper right of the crosshair', () => {
    expect(placeOfLabel(PHONE)).toEqual({ left: 198, gap: 9, height: 22, isTwoLines: false, isAbove: true, isBesideNotice: false });
  });

  test('begins further to the left with large text, clear of the ring, in one line as long as that has room', () => {
    // 16 + 7.5 · 32 = 256 pt end at 378.
    expect(place({ ...PHONE, rem: 32, headBottom: 182, buttons: [] })).toEqual({ left: 110, gap: 13, isTwoLines: false, isAbove: false });
    // 16 + 3.5 · 50 = 191 pt end there, too.
    expect(place({ ...PHONE, rem: 50, headBottom: 260, buttons: [] })).toEqual({ left: 175, gap: 13, isTwoLines: true, isAbove: false });
  });

  test('stands lower under the search field in a low window, 8 pt from it', () => {
    const low = { ...PHONE, crosshair: { x: 195, y: 95 }, buttons: [] };
    expect(place(low).gap).toBe(5);
    expect(place({ ...low, pill: { left: 12, right: 185, top: 12, bottom: 60 } }).gap).toBe(9);
  });

  test('gives way to the location button at its height', () => {
    const low = { ...PHONE, crosshair: { x: 195, y: 230 }, room: { ...PHONE.room, bottom: 530 } };
    // It ends 8 pt before the button.
    expect(place(low)).toEqual({ left: 174, gap: 13, isTwoLines: false, isAbove: true });
    expect(place({ ...low, buttons: [] }).left).toBe(198);
  });

  test('beside a notice it keeps to the right half, in two lines or under the button', () => {
    const low = { ...PHONE, rem: 25.6, crosshair: { x: 160, y: 233 }, room: { left: 0, right: 320, top: 0, bottom: 200 }, hasNotice: true };
    const button = { left: 260, right: 308, top: 236, bottom: 284 };
    expect(placeOfLabel({ ...low, buttons: [] })).toEqual({ left: 163, gap: 9, height: 66, isTwoLines: true, isAbove: false, isBesideNotice: true });
    expect(place({ ...low, buttons: [button] })).toEqual({ left: 163, gap: 59, isTwoLines: true, isAbove: false });
  });

  test('on a phone on its side it takes a second line, and goes under the button where that is too wide, too', () => {
    expect(place({ ...SIDE, buttons: [] })).toEqual({ left: 336.5, gap: 9, isTwoLines: true, isAbove: false });
    expect(place(SIDE)).toEqual({ left: 336.5, gap: 9, isTwoLines: true, isAbove: false });
    const [overlay, location] = SIDE.buttons.map((button) => ({ ...button, left: button.left - 30, right: button.right - 30 }));
    expect(place({ ...SIDE, buttons: [overlay!, location!] })).toEqual({ left: 336.5, gap: 29, isTwoLines: true, isAbove: false });
  });

  test('never leaves the window, however narrow the right half', () => {
    // 16 + 3.5 · 49.92 = 190.72 pt end at 363, under both buttons.
    const narrow = { ...SIDE, rem: 49.92, crosshair: { x: 187.5, y: 112 }, room: { ...SIDE.room, right: 375 } };
    const buttons = [{ left: 315, right: 363, top: 12, bottom: 96 }, { left: 257, right: 305, top: 93, bottom: 141 }];
    expect(place({ ...narrow, buttons })).toEqual({ left: expect.closeTo(160.28), gap: 37, isTwoLines: true, isAbove: false });
  });
});
