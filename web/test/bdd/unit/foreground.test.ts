/** Step 136's foreground (support/colour.ts `foregroundOf`): the colour the text is drawn in, also
 *  where antialiasing, subpixel antialiasing in particular, makes pale fringe colours the most
 *  common of the pixels that are not the background. */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { describe, expect, test } from 'vitest';
import { backgroundAndForeground, CLASS_TOLERANCE, foregroundOf, hex, within } from '../support/colour';
import { decodePng } from '../support/png';
import type { Rgb } from '../support/params';

const WHITE: Rgb = [255, 255, 255];
const SLATE: Rgb = [0x4a, 0x58, 0x66];
const rep = (c: Rgb, n: number): Rgb[] => Array.from({ length: n }, () => c);

describe('foregroundOf', () => {
  test('a pale fringe that outnumbers the text pixels does not win; the channel extremes give the text colour (CI read #FFF9E2)', () => {
    const others = [
      ...rep([0xff, 0xf9, 0xe2], 20),
      ...rep([0xe2, 0xf9, 0xff], 12),
      ...rep([0xb0, 0xb6, 0xbc], 9),
      ...rep(SLATE, 8),
    ];
    expect(foregroundOf(others, WHITE)).toEqual(SLATE);
  });
  test('Ink text is Ink and a wrong grey is that grey: they cannot pass as Slate', () => {
    const fringe = [...rep([0xff, 0xf9, 0xe2], 20), ...rep([0xb0, 0xb6, 0xbc], 9)];
    const ink = foregroundOf([...fringe, ...rep([0x14, 0x20, 0x2b], 6)], WHITE)!;
    const grey = foregroundOf([...fringe, ...rep([0x5a, 0x68, 0x76], 6)], WHITE)!;
    expect(within(ink, SLATE, CLASS_TOLERANCE)).toBe(false);
    expect(within(grey, SLATE, CLASS_TOLERANCE)).toBe(false);
    expect(within(foregroundOf([...fringe, ...rep(SLATE, 6)], WHITE)!, SLATE, CLASS_TOLERANCE)).toBe(true);
  });
  test('another colour in the element, a Paper edge on a Sun surface, does not mix into Ink text', () => {
    const sun: Rgb = [0xff, 0xc4, 0x00];
    const ink: Rgb = [0x14, 0x20, 0x2b];
    const others = [
      ...rep(WHITE, 30),
      ...rep(ink, 8),
      ...rep([0x7f, 0x72, 0x15], 10),
      ...rep([0xea, 0xb4, 0x03], 12),
      ...rep([0x20, 0x2b, 0x36], 6),
    ];
    expect(foregroundOf(others, sun)).toEqual(ink);
  });
  test('no other pixel gives no foreground', () => {
    expect(foregroundOf([], WHITE)).toBeNull();
  });
});

/** Slate, Ink and a wrong grey text, drawn by Chromium with grayscale and with subpixel (LCD)
 *  antialiasing (a fontconfig that asks for RGB subpixels). */
describe('foreground of text drawn by Chromium', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sunshine-fc-'));
  const conf = join(dir, 'fonts.conf');
  writeFileSync(
    conf,
    `<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd"><fontconfig><include ignore_missing="yes">/etc/fonts/fonts.conf</include><match target="font"><edit name="rgba" mode="assign"><const>rgb</const></edit><edit name="antialias" mode="assign"><bool>true</bool></edit><edit name="hintstyle" mode="assign"><const>hintslight</const></edit><edit name="lcdfilter" mode="assign"><const>lcddefault</const></edit></match></fontconfig>`,
  );
  async function foregroundOfText(
    color: string,
    lcd: boolean,
    text: string,
    size: number,
  ): Promise<{ fg: Rgb | null; mode: Rgb | null }> {
    const browser = await chromium.launch(
      lcd ? { env: { ...process.env, FONTCONFIG_FILE: conf } as Record<string, string> } : {},
    );
    const page = await browser.newPage({ viewport: { width: 200, height: 40 } });
    await page.setContent(
      `<body style="margin:0;background:#fff"><span style="position:absolute;left:8px;top:8px;font:${size}px sans-serif;color:${color}">${text}</span>`,
    );
    // Under load Chromium sometimes fails a capture; it is the same page, so draw it again.
    let shot: Buffer | null = null;
    for (let attempt = 0; attempt < 3 && !shot; attempt += 1) shot = await page.screenshot().catch(() => null);
    if (!shot) throw new Error('Chromium captured no screenshot in three attempts');
    const png = decodePng(new Uint8Array(shot));
    await browser.close();
    const px: Rgb[] = [];
    for (let i = 0; i < png.width * png.height; i += 1)
      px.push([png.data[i * 4]!, png.data[i * 4 + 1]!, png.data[i * 4 + 2]!]);
    const { background } = backgroundAndForeground(px);
    const others = px.filter((p) => !within(p, background, CLASS_TOLERANCE));
    return { fg: foregroundOf(others, background), mode: backgroundAndForeground(others).background };
  }
  for (const lcd of [false, true]) {
    for (const [text, size] of [
      ['1.2 km', 13],
      ['16 km away', 13],
      ['5 min', 13],
      ['30 days', 13],
      ['30 days', 16],
      ['5 min', 16],
    ] as const) {
      test(`${lcd ? 'subpixel' : 'grayscale'} antialiasing: "${text}" at ${size} px`, async () => {
        const slate = await foregroundOfText('#4A5866', lcd, text, size);
        expect(within(slate.fg!, SLATE, CLASS_TOLERANCE), `Slate read as ${hex(slate.fg!)}`).toBe(true);
        const ink = await foregroundOfText('#14202B', lcd, text, size);
        expect(within(ink.fg!, SLATE, CLASS_TOLERANCE), `Ink read as ${hex(ink.fg!)}`).toBe(false);
        expect(
          within(ink.fg!, [0x14, 0x20, 0x2b], CLASS_TOLERANCE),
          `Ink read as ${hex(ink.fg!)}, old ${hex(ink.mode!)}`,
        ).toBe(true);
        const grey = await foregroundOfText('#5A6876', lcd, text, size);
        expect(within(grey.fg!, SLATE, CLASS_TOLERANCE), `a wrong grey read as ${hex(grey.fg!)}`).toBe(false);
      }, 30_000);
    }
  }
});
