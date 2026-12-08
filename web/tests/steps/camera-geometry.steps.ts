// STEPS.md "Steps: camera and geometry". Sizes in pt are CSS px (DOM-31); colours are read from
// screenshots at the device's pixel density. Trust-critical (PROJ-3).

import { Step } from '../support/fixtures';
import {
  camera, capture, check, crosshair, fail, hex, mapBox, near, parseColour, positionAt,
} from '../support/helpers';
import { fontOf, scrollInfo, touchBox, type Box } from '../support/dom';
import { SETTINGS_KEY, type World } from '../support/world';

const f = (n: number) => (Math.round(n * 1000) / 1000).toString();

Step('the map centre is {float}, {float} within {float}°', async ({ world }, lat: number, lon: number, tol: number) => {
  const c = await camera(world);
  check(near(c.lat, lat, tol) && near(c.lon, lon, tol), `the map centre is ${f(c.lat)}, ${f(c.lon)}, not ${lat}, ${lon} within ${tol}°`);
});

Step('the map zoom is {float} within {float}', async ({ world }, z: number, tol: number) => {
  const c = await camera(world);
  check(near(c.zoom, z, tol), `the map zoom is ${f(c.zoom)}, not ${z} within ${tol}`);
});

Step('the map is north-up and flat', async ({ world }) => {
  const c = await camera(world);
  check(c.bearing === 0 && c.pitch === 0, `the camera's bearing is ${c.bearing}° and its tilt ${c.pitch}°`);
});

Step(
  'the visible area spans latitudes {float} to {float} and longitudes {float} to {float} within {float}°',
  async ({ world }, s: number, n: number, w: number, e: number, tol: number) => {
    const m = await mapBox(world);
    const corners = await Promise.all(
      [
        [m.x, m.y],
        [m.x + m.width, m.y],
        [m.x, m.y + m.height],
        [m.x + m.width, m.y + m.height],
      ].map(([x, y]) => positionAt(world, x, y)),
    );
    const lats = corners.map((c) => c[0]);
    const lons = corners.map((c) => c[1]);
    const got = [Math.min(...lats), Math.max(...lats), Math.min(...lons), Math.max(...lons)];
    const want = [s, n, w, e];
    check(got.every((g, i) => near(g, want[i], tol)), `the visible area spans latitudes ${f(got[0])} to ${f(got[1])} and longitudes ${f(got[2])} to ${f(got[3])}`);
  },
);

async function lastMove(world: World) {
  const m = await world.hooks((t) => t.lastCameraMove());
  if (!m || typeof m.start !== 'number' || typeof m.end !== 'number' || typeof m.frames !== 'number') {
    fail('__sunshineTest.lastCameraMove() gives no move (SEAMS.md)');
  }
  return m as { start: number; end: number; frames: number };
}

Step('the last camera move was animated over {float} ms within {float} ms', async ({ world }, ms: number, tol: number) => {
  const m = await lastMove(world);
  check(near(m.end - m.start, ms, tol) && m.frames > 1, `the last camera move took ${m.end - m.start} ms in ${m.frames} frames, not ${ms} ms within ${tol} ms`);
});

Step('the last camera move happened at once', async ({ world }) => {
  const m = await lastMove(world);
  check(m.frames <= 1 && m.end === m.start, `the last camera move took ${m.end - m.start} ms in ${m.frames} frames`);
});

Step('every map tile requested is of tile zoom {int}', async ({ world }, z: number) => {
  const tiles = world.requests.filter((r) => r.fromApp && r.host === 'tile.opentopomap.org');
  check(tiles.length > 0, 'no map tile was requested');
  const bad = tiles.find((r) => !new RegExp(`^https://tile\\.opentopomap\\.org/${z}/\\d+/\\d+\\.png$`).test(r.url));
  if (bad) fail(`the map tile ${bad.url} is not of tile zoom ${z}`);
});

Step('the map tiles are drawn {float} pt wide within {float} pt', async ({ world }, w: number, tol: number) => {
  const tiles = await world.hooks((t) => t.mapTilesDrawn());
  if (!Array.isArray(tiles) || !tiles.length) fail('__sunshineTest.mapTilesDrawn() gives no tile shown (SEAMS.md)');
  const bad = (tiles as { key: string; widthPt: number }[]).find((t) => !near(t.widthPt, w, tol));
  if (bad) fail(`the map tile ${bad.key} is drawn ${bad.widthPt} pt wide, not ${w} pt within ${tol} pt`);
});

async function box(world: World, id: string): Promise<Box> {
  const e = await world.shownElement(id);
  return e.box!;
}
function spans(b: Box) {
  return `x ${f(b.x)} to ${f(b.x + b.width)}, y ${f(b.y)} to ${f(b.y + b.height)}`;
}

Step(
  '{string} spans x {float} to {float} and y {float} to {float} pt within {float} pt',
  async ({ world }, id: string, x0: number, x1: number, y0: number, y1: number, tol: number) => {
    const b = await box(world, id);
    check(near(b.x, x0, tol) && near(b.x + b.width, x1, tol) && near(b.y, y0, tol) && near(b.y + b.height, y1, tol), `"${id}" spans ${spans(b)}`);
  },
);

Step('{string} spans x {float} to {float} pt within {float} pt', async ({ world }, id: string, x0: number, x1: number, tol: number) => {
  const b = await box(world, id);
  check(near(b.x, x0, tol) && near(b.x + b.width, x1, tol), `"${id}" spans ${spans(b)}`);
});

Step('{string} spans y {float} to {float} pt within {float} pt', async ({ world }, id: string, y0: number, y1: number, tol: number) => {
  const b = await box(world, id);
  check(near(b.y, y0, tol) && near(b.y + b.height, y1, tol), `"${id}" spans ${spans(b)}`);
});

Step('{string} ends at y {float} pt within {float} pt', async ({ world }, id: string, y: number, tol: number) => {
  const b = await box(world, id);
  check(near(b.y + b.height, y, tol), `"${id}" ends at y ${f(b.y + b.height)}`);
});

Step(
  'the touch box of {string} spans x {float} to {float} and y {float} to {float} pt within {float} pt',
  async ({ world }, id: string, x0: number, x1: number, y0: number, y1: number, tol: number) => {
    await world.shownElement(id);
    const b = await world.requirePage().evaluate(touchBox, { id, margin: 40 });
    if (!b) fail(`no point of the window reaches "${id}" with a tap`);
    check(near(b.x, x0, tol) && near(b.x + b.width, x1, tol) && near(b.y, y0, tol) && near(b.y + b.height, y1, tol), `the touch box of "${id}" spans ${spans(b)}`);
  },
);

Step('{string} is {float} pt wide and {float} pt tall within {float} pt', async ({ world }, id: string, w: number, h: number, tol: number) => {
  const b = await box(world, id);
  check(near(b.width, w, tol) && near(b.height, h, tol), `"${id}" is ${f(b.width)} × ${f(b.height)} pt`);
});

Step('{string} lies inside the safe area', async ({ world }, id: string) => {
  const b = await box(world, id);
  const i = world.insets;
  const W = world.viewport.width;
  const H = world.viewport.height;
  const e = 1e-6;
  check(
    b.x >= i.left - e && b.y >= i.top - e && b.x + b.width <= W - i.right + e && b.y + b.height <= H - i.bottom + e,
    `"${id}" spans ${spans(b)}, outside the safe area x ${i.left} to ${W - i.right}, y ${i.top} to ${H - i.bottom}`,
  );
});

Step('{string} does not overlap {string}', async ({ world }, a: string, b: string) => {
  const p = await box(world, a);
  const q = await box(world, b);
  const overlap = p.x < q.x + q.width && q.x < p.x + p.width && p.y < q.y + q.height && q.y < p.y + p.height;
  check(!overlap, `"${a}" (${spans(p)}) overlaps "${b}" (${spans(q)})`);
});

async function scroll(world: World, id: string) {
  const s = await world.requirePage().evaluate(scrollInfo, id);
  if (!s.found) fail(`no element "${id}" is present`);
  return s;
}

Step('{string} can be scrolled', async ({ world }, id: string) => {
  const s = await scroll(world, id);
  check(s.scrollable && s.scrollHeight > s.clientHeight, `"${id}" cannot be scrolled (content ${s.scrollHeight} pt in ${s.clientHeight} pt)`);
});

Step('{string} cannot be scrolled', async ({ world }, id: string) => {
  const s = await scroll(world, id);
  check(!(s.scrollable && s.scrollHeight > s.clientHeight), `"${id}" can be scrolled (content ${s.scrollHeight} pt in ${s.clientHeight} pt)`);
});

Step('the scroll position of {string} is {float} pt within {float} pt', async ({ world }, id: string, y: number, tol: number) => {
  const s = await scroll(world, id);
  check(near(s.scrollTop, y, tol), `"${id}" is scrolled by ${s.scrollTop} pt`);
});

function within(c: [number, number, number], want: [number, number, number], tol: number): boolean {
  return c.every((v, i) => Math.abs(v - want[i]) <= tol);
}

Step(
  'the pixel of {string} at {float}, {float} pt has the colour {string} within {int} per channel',
  async ({ world }, id: string, x: number, y: number, colour: string, tol: number) => {
    const b = await box(world, id);
    const want = parseColour(colour);
    const px = b.x + x;
    const py = b.y + y;
    const shot = await capture(world.requirePage(), px, py, 1, 1, world.dpr);
    const got = shot.at(px, py);
    check(within(got, want, tol), `the pixel of "${id}" at ${x}, ${y} pt is ${hex(got)}, not ${colour} within ${tol}`);
  },
);

Step('the pixel at {float}, {float} pt has the colour {string} within {int} per channel', async ({ world }, x: number, y: number, colour: string, tol: number) => {
  const want = parseColour(colour);
  const shot = await capture(world.requirePage(), x, y, 1, 1, world.dpr);
  const got = shot.at(x, y);
  check(within(got, want, tol), `the pixel at ${x}, ${y} pt is ${hex(got)}, not ${colour} within ${tol}`);
});

const SHADE: [number, number, number] = [0x3a, 0x64, 0x96];
const HATCH: [number, number, number] = [0x66, 0x71, 0x7d];
const OPACITIES = [20, 30, 40, 50, 60, 70, 80, 90];

/** The chosen `Overlay opacity` (SET-9): the stored value when it is allowed, else 60 %. */
async function chosenOpacity(world: World): Promise<number> {
  const stored = await world.readStorage();
  try {
    const s = JSON.parse(stored[SETTINGS_KEY] ?? '{}');
    const m = /^(\d+) %$/.exec(String(s['Overlay opacity'] ?? ''));
    if (m && OPACITIES.includes(+m[1])) return +m[1] / 100;
  } catch {
    // Unreadable settings: the default applies (SET-19).
  }
  return 0.6;
}

/** Over white, a colour at opacity a ± 1 % (SHADE-8), each channel ± 1 for rounding. */
function tinted(c: [number, number, number], base: [number, number, number], a: number): boolean {
  return c.every((v, i) => {
    const lo = 255 + (base[i] - 255) * (a + 0.01);
    const hi = 255 + (base[i] - 255) * (a - 0.01);
    return v >= Math.min(lo, hi) - 1 && v <= Math.max(lo, hi) + 1;
  });
}

Step(
  'the overlay is drawn {string} at {float} pt right and {float} pt down from the crosshair',
  async ({ world }, state: string, dx: number, dy: number) => {
    if (!['shade', 'sun', 'unknown'].includes(state)) fail(`unknown overlay look "${state}"`);
    const [cx, cy] = await crosshair(world);
    const x0 = cx + dx - 4;
    const y0 = cy + dy - 4;
    const a = await chosenOpacity(world);
    const shot = await capture(world.requirePage(), x0, y0, 8, 8, world.dpr);
    const d = world.dpr;
    const n = Math.round(8 * d);
    const sx = Math.round(x0 * d);
    const sy = Math.round(y0 * d);
    const px: [number, number, number][][] = [];
    for (let j = 0; j < n; j++) {
      px.push([]);
      for (let i = 0; i < n; i++) px[j].push(shot.at((sx + i + 0.5) / d, (sy + j + 0.5) / d));
    }
    const all = px.flat();
    if (state === 'sun') {
      const bad = all.find((c) => !within(c, [255, 255, 255], 0));
      if (bad) fail(`the overlay is tinted at ${dx}, ${dy} pt from the crosshair: ${hex(bad)}, not untinted white`);
      return;
    }
    if (state === 'shade') {
      const bad = all.find((c) => !tinted(c, SHADE, a));
      if (bad) fail(`the overlay at ${dx}, ${dy} pt from the crosshair has ${hex(bad)}, not Shade at ${Math.round(a * 100)} %`);
      return;
    }
    // unknown: every pixel a Hatch stripe at the opacity or white, both present, stripes rising to
    // the right at 45°: (⌊x⌋ + ⌊y⌋) mod 8 < 2 in pt for some origin (UI-35).
    const kind = px.map((row) => row.map((c) => (tinted(c, HATCH, a) ? 1 : within(c, [255, 255, 255], 0) ? 0 : -1)));
    const badAt = kind.flat().indexOf(-1);
    if (badAt >= 0) fail(`the overlay at ${dx}, ${dy} pt from the crosshair has ${hex(all[badAt])}, neither a Hatch stripe at ${Math.round(a * 100)} % nor white`);
    // The overlay's corner may lie anywhere on the device pixel grid: try every alignment.
    let ok = false;
    for (let ox = 0; ox < Math.ceil(d) && !ok; ox++) {
      for (let oy = 0; oy < Math.ceil(d) && !ok; oy++) {
        ok = [0, 1, 2, 3, 4, 5, 6, 7].some((k) =>
          kind.every((row, j) =>
            row.every((v, i) => {
              const ptx = Math.floor((sx + i + ox) / d);
              const pty = Math.floor((sy + j + oy) / d);
              return (((ptx + pty + k) % 8) + 8) % 8 < 2 ? v === 1 : v === 0;
            }),
          ),
        );
      }
    }
    check(ok, `the overlay at ${dx}, ${dy} pt from the crosshair does not show the unknown hatching of UI-35`);
  },
);

Step(
  'the text of {string} is set in {string} at {float} pt with weight {int}',
  async ({ world }, id: string, face: string, size: number, weight: number) => {
    await world.shownElement(id);
    const font = await world.requirePage().evaluate(fontOf, id);
    if (!font) fail(`no element "${id}" is present`);
    const familyOk = font.family === face || font.family === `${face} Variable`;
    check(
      familyOk && near(font.size, size, 0) && font.weight === weight && font.loaded,
      `the text of "${id}" is set in "${font.family}" at ${font.size} pt with weight ${font.weight}${font.loaded ? '' : ' (font not loaded)'}`,
    );
  },
);

const INK: [number, number, number] = [0x14, 0x20, 0x2b];

Step('{string} shows the focus ring', async ({ world }, id: string) => {
  const e = await world.shownElement(id);
  check(e.focused, `"${id}" does not have the keyboard focus`);
  const visible = await world.requirePage().evaluate((sid) => {
    const el = document.querySelector(`[data-testid="${sid}"]`)!;
    const a = document.activeElement;
    return !!a && (a === el || el.contains(a)) && (a as Element).matches(':focus-visible');
  }, id);
  check(visible, `"${id}" has the focus without :focus-visible`);
  // UI-38: a 2 pt Ink ring 2 pt outside the edge, a 2 pt Paper ring outside it. Read outwards from
  // the middle of each edge: an Ink pixel, then further out a Paper pixel.
  const b = e.box!;
  const page = world.requirePage();
  const shot = await capture(page, b.x - 8, b.y - 8, b.width + 16, b.height + 16, world.dpr);
  const dirs: [number, number, number, number][] = [
    [b.x, b.y + b.height / 2, -1, 0],
    [b.x + b.width, b.y + b.height / 2, 1, 0],
    [b.x + b.width / 2, b.y, 0, -1],
    [b.x + b.width / 2, b.y + b.height, 0, 1],
  ];
  for (const [x, y, ux, uy] of dirs) {
    let ink = -1;
    let paper = -1;
    for (let k = 0.25; k <= 7.5; k += 0.25) {
      const c = shot.at(x + ux * k, y + uy * k);
      if (ink < 0 && within(c, INK, 0)) ink = k;
      else if (ink >= 0 && within(c, [255, 255, 255], 0)) {
        paper = k;
        break;
      }
    }
    check(ink >= 0 && paper > ink, `"${id}" shows no Ink focus ring with a Paper ring outside it (UI-38)`);
  }
});
