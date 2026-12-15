import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deflateSync } from 'node:zlib';
import type { ComputationRecord } from '../../src/testhook/contract.ts';
import * as m from './map.ts';
import { colour } from './params.ts';

const px = (x: number, y: number, hexColour: string): m.CountedPixel => ({ x, y, c: colour(hexColour) });

test('6.12: the colours of the overlay over white at the opacity', () => {
  const p = m.overlayPalette(0.6);
  assert.deepEqual(p.sun, m.WHITE);
  // Shade #3A6496 at 60 % over white: 255 + (58 - 255) * 0.6 = 136.8, and so on.
  assert.equal(m.hex(p.shade), '#89A2C0');
  assert.equal(m.hex(m.canvasOverWhite(0x3a, 0x64, 0x96, 255, 0.6)), '#89A2C0');
  // A transparent canvas pixel is the white tile under it.
  assert.deepEqual(m.canvasOverWhite(0, 0, 0, 0, 0.6), m.WHITE);
  // Half the alpha is half the strength.
  assert.equal(
    m.hex(m.canvasOverWhite(0x3a, 0x64, 0x96, 255, 0.3)),
    m.hex(m.canvasOverWhite(0x3a, 0x64, 0x96, 127.5, 0.6)),
  );
});

test('6.12: the overlay is classified at the opacity chosen, so that a hidden or covered overlay is not shade', () => {
  assert.equal(m.chosenOpacity(0.6), 0.6);
  assert.equal(m.chosenOpacity(0.2), 0.2);
  assert.equal(m.chosenOpacity(0.9), 0.9);
  // A computed opacity as a float of the engine.
  assert.equal(m.chosenOpacity(0.699999988079071), 0.7);
  for (const css of [0, 1, 0.35, 0.1, 0.95]) {
    assert.match(String(m.chosenOpacity(css)), /no `Overlay opacity` of CFG-1/, `opacity ${css}`);
  }
  // At an opacity of 0 every class would be white: the screen of a hidden overlay would pass as shade.
  assert.deepEqual(m.overlayPalette(0).shade, m.WHITE);
  // At the opacity chosen, the white tiles that a covered or hidden overlay leaves on the screen are sun, not shade.
  const white = [px(10.5, 10.5, '#FFFFFF'), px(11.5, 10.5, '#FFFFFF')];
  assert.equal(m.overlayVerdict(white, 'sun', m.overlayPalette(0.6)), null);
  assert.match(m.overlayVerdict(white, 'shade', m.overlayPalette(0.6)) ?? '', /2 of 2 counted pixels are not shade/);
  assert.match(m.overlayVerdict(white, 'unknown', m.overlayPalette(0.6)) ?? '', /not unknown/);
});

test('a box widened to whole pt for a screenshot', () => {
  assert.deepEqual(m.wholePt({ x: 152.5, y: 417, w: 16, h: 16 }), { x: 152, y: 417, w: 17, h: 16 });
  assert.deepEqual(m.wholePt({ x: 0, y: 0, w: 400, h: 850 }), { x: 0, y: 0, w: 400, h: 850 });
  assert.deepEqual(m.wholePt({ x: -0.25, y: 3.75, w: 1, h: 0.5 }), { x: -1, y: 3, w: 2, h: 2 });
});

test('3.8: ±8 per channel, both ends included, and mixes of two colours', () => {
  assert.ok(m.near(colour('#808080'), colour('#888888')));
  assert.ok(!m.near(colour('#808080'), colour('#898080')));
  const fog = colour('#E1E6EB');
  const hatch = colour('#66717D');
  assert.ok(m.isMix(fog, fog, hatch));
  assert.ok(m.isMix(hatch, fog, hatch));
  assert.ok(m.isMix({ r: (0xe1 + 0x66) / 2, g: (0xe6 + 0x71) / 2, b: (0xeb + 0x7d) / 2 }, fog, hatch));
  assert.ok(!m.isMix(colour('#FFFFFF'), fog, hatch), 'white lies beyond Fog');
  assert.ok(!m.isMix(colour('#3A6496'), fog, hatch), 'Shade is no mix of the two');
  assert.ok(m.isMix(colour('#E8E6EB'), fog, hatch), 'within 8 of Fog');
});

test('6.12: an overlay class holds when every counted pixel is of it', () => {
  const p = m.overlayPalette(0.6);
  assert.equal(m.overlayVerdict([px(1, 1, '#89A2C0'), px(2, 1, '#8FA2C0')], 'shade', p), null);
  assert.match(
    m.overlayVerdict([px(1, 1, '#89A2C0'), px(2, 1, '#FFFFFF')], 'shade', p) ?? '',
    /1 of 2 counted pixels are not shade.*\(2\.0, 1\.0\) pt is #FFFFFF/,
  );
  assert.equal(m.overlayVerdict([px(1, 1, '#FFFFFF'), px(2, 1, '#F8FAFF')], 'sun', p), null);
  assert.match(m.overlayVerdict([], 'sun', p) ?? '', /no pixel/);
  const fog = m.hex(p.fog);
  const hatch = m.hex(p.hatch);
  assert.equal(m.overlayVerdict([px(1, 1, fog), px(2, 1, hatch), px(3, 1, '#C0C4C8')], 'unknown', p), null);
  assert.match(m.overlayVerdict([px(1, 1, fog), px(2, 1, fog)], 'unknown', p) ?? '', /none is within ±8 of Hatch/);
  assert.match(
    m.overlayVerdict([px(1, 1, fog), px(2, 1, hatch), px(3, 1, '#89A2C0')], 'unknown', p) ?? '',
    /not unknown/,
  );
});

test('step 239: a recorded colour is the canvas over white at full strength', () => {
  const p = m.overlayPalette(0.6);
  for (const ok of ['#FFFFFF', '#3A6496', '#E1E6EB', '#66717D']) assert.ok(m.frameColourIsOverlay(colour(ok), p), ok);
  // A blend of Shade and Fog, as a smoothed edge or two overlays at once draw.
  assert.ok(!m.frameColourIsOverlay(colour('#8EA5C1'), p));
  assert.ok(!m.frameColourIsOverlay(colour('#9CB2CA'), m.overlayPalette(1)));
});

test('6.12: the crosshair, the sun line and the floating elements leave pixels out', () => {
  const ex: m.Exclusions = {
    rects: [{ x: 10, y: 10, w: 5, h: 5 }],
    segments: [{ x1: 100, y1: 100, x2: 100, y2: 0, r: 3 }],
  };
  assert.ok(m.excluded(12, 12, ex));
  assert.ok(!m.excluded(15, 12, ex), 'the right edge is outside');
  assert.ok(m.excluded(103, 50, ex));
  assert.ok(!m.excluded(103.1, 50, ex));
  assert.ok(m.excluded(100, 103, ex), 'beyond the start, within the radius');
  assert.equal(m.segmentDistance(0, 0, { x1: 3, y1: 4, x2: 3, y2: 4, r: 0 }), 5);
});

test('6.12: a floating element covers the map out to where its shadows fade', () => {
  assert.deepEqual(m.shadowReach('none'), { left: 0, top: 0, right: 0, bottom: 0 });
  assert.deepEqual(m.shadowReach(''), { left: 0, top: 0, right: 0, bottom: 0 });
  // The website's own: 0 1px 4px of Ink at 30 %, as Chromium computes it.
  assert.deepEqual(m.shadowReach('color(srgb 0.12 0.16 0.2 / 0.3) 0px 1px 4px 0px'), {
    left: 6,
    top: 5,
    right: 6,
    bottom: 7,
  });
  assert.deepEqual(m.shadowReach('rgba(0, 0, 0, 0.5) -2px 3px 0px 1px'), { left: 3, top: 0, right: 0, bottom: 4 });
  assert.deepEqual(
    m.shadowReach('rgb(0, 0, 0) 0px 0px 2px 0px inset, rgba(0, 0, 0, 0.2) 0px 0px 0px 2px'),
    { left: 2, top: 2, right: 2, bottom: 2 },
    'an inset shadow stays inside; the largest outer one counts',
  );
});

test('6.12: counted pixels of an image map pixel centres to pt, inside the area and the square', () => {
  // 4 × 2 pixels over a box of 2 × 1 pt: 2 pixels per pt.
  const image: m.Pixmap = { width: 4, height: 2, rgba: new Uint8Array(32).fill(255) };
  const box = { x: 10, y: 20, w: 2, h: 1 };
  const all = m.countedPixels(image, box, box, { rects: [], segments: [] }, null, (i) => m.rgbAt(image, i));
  assert.equal(all.length, 8);
  assert.deepEqual([all[0]!.x, all[0]!.y], [10.25, 20.25]);
  const left = m.countedPixels(image, box, { x: 0, y: 0, w: 11, h: 100 }, { rects: [], segments: [] }, null, (i) =>
    m.rgbAt(image, i),
  );
  assert.equal(left.length, 4);
  const square = m.countedPixels(image, box, box, { rects: [], segments: [] }, { x: 11, y: 20, w: 1, h: 0.5 }, (i) =>
    m.rgbAt(image, i),
  );
  assert.deepEqual(
    square.map((p) => p.x),
    [11.25, 11.75],
  );
  assert.deepEqual(m.intersect({ x: 0, y: 0, w: 10, h: 10 }, { x: 5, y: 5, w: 10, h: 10 }), { x: 5, y: 5, w: 5, h: 5 });
  assert.equal(m.intersect({ x: 0, y: 0, w: 1, h: 1 }, { x: 2, y: 2, w: 1, h: 1 }), null);
});

/** A PNG of RGB or RGBA rows with each of the five filters. */
function png(width: number, height: number, channels: 3 | 4, pixels: number[][]): Uint8Array {
  const chunk = (type: string, body: Uint8Array): Buffer => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(body.length, 0);
    head.write(type, 4, 'latin1');
    return Buffer.concat([head, Buffer.from(body), Buffer.alloc(4)]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = channels === 4 ? 6 : 2;
  const stride = width * channels;
  const rows: number[] = [];
  let previous = new Array<number>(stride).fill(0);
  for (let y = 0; y < height; y++) {
    const filter = y % 5;
    const line = pixels.slice(y * width, (y + 1) * width).flatMap((p) => p.slice(0, channels));
    rows.push(filter);
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? line[i - channels]! : 0;
      const b = previous[i]!;
      const c = i >= channels ? previous[i - channels]! : 0;
      const p = a + b - c;
      const paeth =
        Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c)
          ? a
          : Math.abs(p - b) <= Math.abs(p - c)
            ? b
            : c;
      const predictor = [0, a, b, (a + b) >> 1, paeth][filter]!;
      rows.push((line[i]! - predictor) & 255);
    }
    previous = line;
  }
  return new Uint8Array(
    Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk('IHDR', ihdr),
      chunk('IDAT', deflateSync(Buffer.from(rows))),
      chunk('IEND', new Uint8Array(0)),
    ]),
  );
}

test('a screenshot decodes from PNG with every filter, RGB and RGBA', () => {
  const pixels: number[][] = [];
  for (let i = 0; i < 3 * 6; i++)
    pixels.push([(i * 37) & 255, (i * 91 + 7) & 255, (255 - i * 13) & 255, (i * 50) & 255]);
  for (const channels of [3, 4] as const) {
    const image = m.decodePng(png(3, 6, channels, pixels));
    assert.equal(image.width, 3);
    assert.equal(image.height, 6);
    for (let i = 0; i < pixels.length; i++) {
      assert.deepEqual(m.rgbAt(image, i), { r: pixels[i]![0], g: pixels[i]![1], b: pixels[i]![2] }, `pixel ${i}`);
      assert.equal(image.rgba[i * 4 + 3], channels === 4 ? pixels[i]![3] : 255);
    }
  }
  assert.throws(() => m.decodePng(new Uint8Array([1, 2, 3])), /not a PNG/);
});

test('3.8: tolerances in their units and positions in degrees or metres', () => {
  assert.ok(m.withinTolerance(12.01, 12, 0.01));
  assert.ok(!m.withinTolerance(12.011, 12, 0.01));
  assert.ok(m.withinTolerance(110, 100, 10, true));
  assert.ok(!m.withinTolerance(110.1, 100, 10, true));
  assert.deepEqual(m.toleranceIn(null, { value: 1, relative: false }, ['°'], 'x'), { value: 1, relative: false });
  assert.deepEqual(m.toleranceIn({ value: 5, unit: '%' }, { value: 1, relative: false }, ['pt', '%'], 'x'), {
    value: 5,
    relative: true,
  });
  assert.throws(
    () => m.toleranceIn({ value: 5, unit: 'm' }, { value: 1, relative: false }, ['°'], 'an azimuth'),
    /no tolerance of an azimuth/,
  );
  const a = { lat: 46.6863, lon: 7.8632 };
  assert.ok(m.positionHolds({ lat: 46.6864, lon: 7.8631 }, a, { degrees: 0.0001 }));
  assert.ok(!m.positionHolds({ lat: 46.68641, lon: 7.8632 }, a, { degrees: 0.0001 }));
  assert.ok(
    m.positionHolds({ lat: 0, lon: 179.99995 }, { lat: 0, lon: -179.99995 }, { degrees: 0.0001 }),
    'around the circle',
  );
  assert.ok(m.positionHolds({ lat: 0, lon: 0 }, { lat: 0, lon: 0.001 }, { metres: 112, distance: () => 111.2 }));
});

const S = Date.parse('2025-12-20T23:00:00Z');

test('10.3: the strip reads as a JSON list of starts and states, in order', () => {
  const steps = m.parseSteps(
    '[{"start":"2025-12-20T23:00:00Z","state":"night"},{"start":"2025-12-20T23:15:00Z","state":"not computed"}]',
  );
  assert.deepEqual(steps, [
    { start: S, state: 'night' },
    { start: S + 900_000, state: 'not computed' },
  ]);
  assert.throws(() => m.parseSteps('{"start":1}'), /no JSON list/);
  assert.throws(() => m.parseSteps('[{"start":"2025-12-20T23:00:00Z","state":"dark"}]'), /no state of 10.3/);
  assert.throws(() => m.parseSteps('[{"start":"yesterday","state":"sun"}]'), /no instant/);
  assert.throws(
    () =>
      m.parseSteps('[{"start":"2025-12-20T23:15:00Z","state":"sun"},{"start":"2025-12-20T23:00:00Z","state":"sun"}]'),
    /not in order/,
  );
  assert.equal(m.stepHolding(steps, S - 1), -1);
  assert.equal(m.stepHolding(steps, S), 0);
  assert.equal(m.stepHolding(steps, S + 899_999), 0);
  assert.equal(m.stepHolding(steps, S + 5_000_000), 1);
});

test('3.2: a time of the selected day, which the day must hold', () => {
  const day = m.dateOf(S, 'Europe/Zurich');
  assert.deepEqual(day, { y: 2025, m: 12, d: 21 });
  assert.equal(
    m.timeOnDay(day, { h: 12, min: 0, s: 0, offsetMin: null }, 'Europe/Zurich'),
    Date.parse('2025-12-21T11:00:00Z'),
  );
  assert.equal(
    m.timeOnDay(day, { h: 12, min: 0, s: 30, offsetMin: 60 }, 'Europe/Zurich'),
    Date.parse('2025-12-21T11:00:30Z'),
  );
  assert.throws(
    () => m.timeOnDay(day, { h: 23, min: 30, s: 0, offsetMin: -300 }, 'Europe/Zurich'),
    /not on the selected day/,
  );
  assert.equal(m.isoOf(S), '2025-12-20T23:00:00Z');
});

const area = { centre: { lat: 46.6863, lon: 7.8632 }, zoom: 12, widthPt: 400, heightPt: 850 };
const day = { area, date: { y: 2025, m: 12, d: 21 }, cellPt: 4, stepMin: 10 };
const record = (seq: number, step: number, startedAt: number, endedAt: number | null): ComputationRecord => ({
  seq,
  kind: 'Sun & shade',
  startedAt,
  endedAt,
  day,
  step,
});

test('step 242: a step computed again after its computation had ended', () => {
  const t = Date.parse('2025-12-21T11:00:00Z');
  assert.deepEqual(m.computedTwice([{ load: 1, records: [record(1, t, 0, 10), record(2, t + 600_000, 10, 20)] }]), []);
  // Abandoned before its end: computing it again is no second computation.
  assert.deepEqual(m.computedTwice([{ load: 1, records: [record(1, t, 0, null), record(2, t, 10, 20)] }]), []);
  const twice = m.computedTwice([{ load: 1, records: [record(1, t, 0, 10), record(2, t, 10, 20)] }]);
  assert.equal(twice.length, 1);
  assert.match(
    twice[0]!,
    /page load 1: the step 2025-12-21T11:00:00Z of the day 2025-12-21.*computation 2,.*computation 1 had ended/,
  );
  // Another resolution, another day; another page load, another launch.
  const other = { ...record(2, t, 10, 20), day: { ...day, cellPt: 8 } };
  assert.deepEqual(m.computedTwice([{ load: 1, records: [record(1, t, 0, 10), other] }]), []);
  assert.deepEqual(
    m.computedTwice([
      { load: 1, records: [record(1, t, 0, 10)] },
      { load: 2, records: [record(1, t, 30, 40)] },
    ]),
    [],
  );
  const horizon: ComputationRecord = { seq: 3, kind: 'horizon', startedAt: 0, endedAt: 1 };
  assert.deepEqual(m.computedTwice([{ load: 1, records: [horizon, horizon] }]), []);
  assert.throws(
    () => m.computedTwice([{ load: 1, records: [{ seq: 4, kind: 'Sun & shade', startedAt: 0, endedAt: 1 }] }]),
    /names no day and step/,
  );
});

test('step 235: the drawing within 48 pt of the dot, compared at the same offset from its centre', () => {
  const image = (fill: number, at?: [number, number]): m.Pixmap => {
    const rgba = new Uint8Array(100 * 100 * 4).fill(fill);
    if (at !== undefined) for (let k = 0; k < 3; k++) rgba[(at[1] * 100 + at[0]) * 4 + k] = 0;
    return { width: 100, height: 100, rgba };
  };
  const before: m.DotDrawing = { centre: { x: 50, y: 50 }, box: { x: 0, y: 0, w: 100, h: 100 }, image: image(200) };
  // The same drawing moved by 10 pt, at the same offsets from its centre.
  const moved: m.DotDrawing = { centre: { x: 60, y: 50 }, box: { x: 10, y: 0, w: 100, h: 100 }, image: image(205) };
  assert.equal(m.dotDifference(before, moved), null);
  const arrow: m.DotDrawing = { ...before, image: image(200, [70, 50]) };
  assert.match(m.dotDifference(before, arrow) ?? '', /1 of \d+ pixels .* at \(20\.5, 0\.5\) pt/);
  // A change farther than 48 pt from the centre is no direction of the dot.
  assert.equal(m.dotDifference(before, { ...before, image: image(200, [99, 99]) }), null);
});
