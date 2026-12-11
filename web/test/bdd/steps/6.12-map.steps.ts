/**
 * STEPS.md 6.12 Map, overlay, sun line, strip and position: steps 141–162, 235–242, 247 and 249.
 * Camera values come from the seam (`camera.get`), drawn states from the attributes of the
 * contract's DRAWN_STATE, pixels from screenshots (6.12's counted pixels, pixels.ts), frames,
 * computations and selected times from the seam's logs.
 */
import { shownElement } from '../support/actions';
import { classHolds, frameColourFits, hex, within, CLASS_TOLERANCE, type OverlayClass } from '../support/colour';
import { then } from '../support/define';
import type { Camera } from '../../../src/e2e/test-api';
import {
  absoluteTolerance,
  countHolds,
  type Count,
  type Instant,
  type Position,
  type Rgb,
  type StripState,
  type Target,
  type TimeValue,
  type Tolerance,
} from '../support/params';
import { countedTest, readArea, square16 } from '../support/pixels';
import { describeInstant } from '../support/zone';
import type { ScenarioWorld } from '../support/world';

const id = (testId: string): Target => ({ kind: 'id', id: testId, raw: `#${testId}` });

/** A difference of longitudes or azimuths, around the circle. */
const circular = (a: number, b: number): number => Math.abs(((((a - b) % 360) + 540) % 360) - 180);

/** A position's tolerance: in °; a relative one has no meaning for a coordinate pair. */
function degTolerance(tol: Tolerance | undefined, dflt: number): number {
  if (!tol) return dflt;
  if (tol.unit !== '°') throw new Error(`a position takes a tolerance in °, not ${tol.text}`);
  return tol.value;
}

async function camera(w: ScenarioWorld): Promise<Camera> {
  return w.seam((api) => api.camera.get(), null);
}

/** Centre ±0.0001°, zoom ±0.01, north-up and flat (step 238's "the camera that the map shows"). */
function sameCamera(a: Camera, b: Camera): boolean {
  return (
    Math.abs(a.lat - b.lat) <= 0.0001 &&
    circular(a.lon, b.lon) <= 0.0001 &&
    Math.abs(a.zoom - b.zoom) <= 0.01 &&
    a.bearing === 0 &&
    a.tilt === 0 &&
    b.bearing === 0 &&
    b.tilt === 0
  );
}
const camText = (c: Camera): string =>
  `${c.lat.toFixed(6)}, ${c.lon.toFixed(6)} at zoom ${c.zoom.toFixed(3)} (bearing ${c.bearing}, tilt ${c.tilt})`;

then(141, 'the map centre is {position}( {tolerance})', async (w, { p: [pos, tol] }) => {
  const c = await camera(w);
  const e = degTolerance(tol as Tolerance | undefined, 0.0001);
  const at = pos as Position;
  if (Math.abs(c.lat - at.lat) > e || circular(c.lon, at.lon) > e) {
    throw new Error(`the map centre is ${c.lat.toFixed(6)}, ${c.lon.toFixed(6)}, not ${at.lat}, ${at.lon} (±${e}°)`);
  }
});

then(142, 'the map zoom is {zoom}( {tolerance})', async (w, { p: [z, tol] }) => {
  const c = await camera(w);
  const t = tol as Tolerance | undefined;
  const e = absoluteTolerance(t, z as number, '', 0.01, 'a map zoom');
  if (Math.abs(c.zoom - (z as number)) > e) throw new Error(`the map zoom is ${c.zoom}, not ${z} (±${e})`);
});

then(143, 'the map is north-up and flat', async (w) => {
  const c = await camera(w);
  if (c.bearing !== 0 || c.tilt !== 0) throw new Error(`the map has the bearing ${c.bearing}° and the tilt ${c.tilt}°`);
});

then(247, "the map centre's latitude is between {angle} and {angle}", async (w, { p: [a, b] }) => {
  const c = await camera(w);
  const [lo, hi] = [Math.min(a as number, b as number), Math.max(a as number, b as number)];
  if (c.lat < lo || c.lat > hi) throw new Error(`the map centre's latitude is ${c.lat}, not between ${a} and ${b}`);
});

async function overlayOpacity(w: ScenarioWorld): Promise<number> {
  return w.seam((api) => api.app.overlayOpacity(), null);
}

then(144, 'the overlay shows sun/shade/unknown around {point}', async (w, { p: [pt], alt: [cls] }) => {
  const p = await w.point(pt as never);
  const { counted } = await countedTest(w);
  const area = await readArea(w, square16(p), counted);
  const problem = classHolds(
    area.pixels.map((x) => x.rgb),
    cls as OverlayClass,
    await overlayOpacity(w),
  );
  if (problem) throw new Error(`around (${p.x.toFixed(1)}, ${p.y.toFixed(1)}): ${problem}`);
});

then(145, 'the overlay shows sun/shade/unknown in the whole visible area', async (w, { alt: [cls] }) => {
  const { counted, map } = await countedTest(w);
  const area = await readArea(w, map, counted);
  const problem = classHolds(
    area.pixels.map((x) => x.rgb),
    cls as OverlayClass,
    await overlayOpacity(w),
  );
  if (problem) throw new Error(`in the visible area: ${problem}`);
});

then(146, 'the map shows no pixel of the colour {colour}', async (w, { p: [colour] }) => {
  const { counted, map } = await countedTest(w);
  const area = await readArea(w, map, counted);
  const hits = area.pixels.filter((x) => within(x.rgb, colour as Rgb, CLASS_TOLERANCE));
  if (hits.length > 0) {
    throw new Error(
      `${hits.length} counted pixels of the map are within ±8 of ${hex(colour as Rgb)}, e.g. ${hex(hits[0]!.rgb)} at (${hits[0]!.x.toFixed(1)}, ${hits[0]!.y.toFixed(1)})`,
    );
  }
});

/** An exposed attribute of a shown element (DRAWN_STATE). */
async function drawn(w: ScenarioWorld, testId: string, attr: string): Promise<string> {
  const el = await shownElement(w, id(testId));
  const v = await el.getAttribute(attr);
  if (v === null) throw new Error(`#${testId} exposes no ${attr} (UI-54)`);
  return v;
}

then(147, 'the sun line is solid/dashed/dotted', async (w, { alt: [style] }) => {
  const v = await drawn(w, 'sun-line', 'data-style');
  if (v !== style) throw new Error(`the sun line is ${v}`);
});

then(148, 'the sun line points to the azimuth {angle}( {tolerance})', async (w, { p: [az, tol] }) => {
  const v = Number(await drawn(w, 'sun-line', 'data-azimuth'));
  const e = absoluteTolerance(tol as Tolerance | undefined, az as number, '°', 1, 'an angle');
  if (!(circular(v, az as number) <= e)) throw new Error(`the sun line points to ${v}°, not ${az}° (±${e}°)`);
});

then(149, 'the sun line is {n} pt long( {tolerance})', async (w, { p: [n, tol] }) => {
  const v = Number(await drawn(w, 'sun-line', 'data-length'));
  const t = tol as Tolerance | undefined;
  const e = absoluteTolerance(t, n as number, 'pt', 0.5, 'a length');
  if (!(Math.abs(v - (n as number)) <= e)) throw new Error(`the sun line is ${v} pt long, not ${n} pt (±${e})`);
});

/** The index of the step of the selected day that holds the time. */
async function stepIndexAt(w: ScenarioWorld, steps: { start: number; end: number }[], t: TimeValue): Promise<number> {
  const at = await w.timeOf(t);
  const i = steps.findIndex((s) => at >= s.start && at < s.end);
  if (i < 0) throw new Error(`no step of the selected day holds ${t.text}`);
  return i;
}

then(150, 'the strip step at {time} is {state}', async (w, { p: [t, state] }) => {
  const steps = await w.strip();
  const s = steps[await stepIndexAt(w, steps, t as TimeValue)]!;
  if (s.state !== state) throw new Error(`the strip step at ${(t as TimeValue).text} is ${s.state}, not ${state}`);
});

then(151, 'the strip steps from {time} to {time} are {state}', async (w, { p: [a, b, state] }) => {
  const steps = await w.strip();
  const [i, j] = [await stepIndexAt(w, steps, a as TimeValue), await stepIndexAt(w, steps, b as TimeValue)];
  if (j < i) throw new Error(`${(b as TimeValue).text} comes before ${(a as TimeValue).text}`);
  const zone = w.appZone();
  const other = steps.slice(i, j + 1).filter((s) => s.state !== state);
  if (other.length > 0)
    throw new Error(`the strip step at ${describeInstant(other[0]!.start, zone)} is ${other[0]!.state}, not ${state}`);
});

then(152, 'every/no strip step is {state}', async (w, { p: [state], alt: [which] }) => {
  const steps = await w.strip();
  const zone = w.appZone();
  const bad = which === 'every' ? steps.find((s) => s.state !== state) : steps.find((s) => s.state === state);
  if (bad) throw new Error(`the strip step at ${describeInstant(bad.start, zone)} is ${bad.state}`);
});

then(
  153,
  'the first/last strip step that is not {state} is between {time} and {time}',
  async (w, { p: [state, a, b], alt: [which] }) => {
    const steps = (await w.strip()).filter((s) => s.state !== (state as StripState));
    const s = which === 'first' ? steps[0] : steps[steps.length - 1];
    if (!s) throw new Error(`every strip step is ${state}`);
    const [lo, hi] = [await w.timeOf(a as TimeValue), await w.timeOf(b as TimeValue)];
    if (s.start < lo || s.start > hi)
      throw new Error(
        `the ${which} strip step that is not ${state} starts at ${describeInstant(s.start, w.appZone())}`,
      );
  },
);

then(154, 'the strip has {n} steps of {duration}', async (w, { p: [n, d] }) => {
  const steps = await w.strip();
  const wrong = steps.filter((s) => s.end - s.start !== d);
  if (steps.length !== n || wrong.length > 0) {
    throw new Error(
      `the strip has ${steps.length} steps; ${wrong.length} of them do not last ${(d as number) / 60_000} min`,
    );
  }
});

async function needleTime(w: ScenarioWorld): Promise<number> {
  return Number(await drawn(w, 'time-tape-needle', 'data-time'));
}

then(155, 'the time under the needle is {time}', async (w, { p: [t] }) => {
  const at = await needleTime(w);
  const want = await w.timeOf(t as TimeValue);
  if (at !== want)
    throw new Error(`the time under the needle is ${describeInstant(at, w.appZone())}, not ${(t as TimeValue).text}`);
});

then(236, 'the needle is on a step', async (w) => {
  const at = await needleTime(w);
  if (!(await w.strip()).some((s) => s.start === at))
    throw new Error(`the needle is at ${describeInstant(at, w.appZone())}, no step's time`);
});

then(249, 'the selected time took every step that the last fling passed', async (w) => {
  const f = w.lastFling;
  if (!f) throw new Error('no fling of the time tape (step 77) came before');
  if (f.launch !== w.launchCount) throw new Error('the app was launched again since the last fling');
  const steps = await w.strip();
  const index = (t: number): number => steps.findIndex((s) => t >= s.start && t < s.end);
  const changes = (await w.selectedTimes()).filter((c) => c.launch === f.launch && c.seq > f.afterSeq);
  const path = [index(f.selectedAtStart), ...changes.map((c) => index(c.time))].filter(
    (v, i, a) => i === 0 || v !== a[i - 1],
  );
  const end = index(await needleTime(w));
  if (path.includes(-1)) throw new Error('the selected time left the selected day during the fling');
  if (path[path.length - 1] !== end)
    throw new Error(`the selected time did not end on the step under the needle (step ${end + 1})`);
  for (let i = 1; i < path.length; i += 1) {
    const d = path[i]! - path[i - 1]!;
    const dir = Math.sign(path[path.length - 1]! - path[0]!);
    if (d !== dir)
      throw new Error(
        `the selected time went from step ${path[i - 1]! + 1} to step ${path[i]! + 1}: ${Math.abs(d) - 1} steps skipped or a turn`,
      );
  }
});

then(156, "the time tape's hour labels are {text}", async (w, { p: [s] }) => {
  const v = await drawn(w, 'time-tape', 'data-hour-labels');
  if (v !== s) throw new Error(`the hour labels are "${v}"`);
});

then(157, 'the position dot is fresh/old at {position}( {tolerance})', async (w, { p: [pos, tol], alt: [state] }) => {
  const fresh = await drawn(w, 'position-dot', 'data-fresh');
  const lat = Number(await drawn(w, 'position-dot', 'data-lat'));
  const lon = Number(await drawn(w, 'position-dot', 'data-lon'));
  const e = degTolerance(tol as Tolerance | undefined, 0.0001);
  const at = pos as Position;
  if (fresh !== state) throw new Error(`the position dot is ${fresh}`);
  if (!(Math.abs(lat - at.lat) <= e) || !(circular(lon, at.lon) <= e))
    throw new Error(`the position dot is at ${lat}, ${lon}, not ${at.lat}, ${at.lon} (±${e}°)`);
});

then(158, 'the accuracy circle has a radius of {distance}( {tolerance})', async (w, { p: [m, tol] }) => {
  // Measured on the ground: half the drawn circle's width in pt, times the map's metres per pt at
  // the position dot's latitude.
  const el = await shownElement(w, id('position-accuracy'));
  const b = await el.evaluate((e) => window.__sunshineBddHelpers!.visibleBounds(e));
  const lat = Number(await drawn(w, 'position-dot', 'data-lat'));
  const mPerPt = await w.seam((api, l) => api.camera.metresPerPt(l), lat);
  const r = (b.width / 2) * mPerPt;
  const t = tol as Tolerance | undefined;
  const e = !t
    ? ((m as number) * 10) / 100
    : t.unit === '%'
      ? ((m as number) * t.value) / 100
      : t.unit === 'm'
        ? t.value
        : NaN;
  if (Number.isNaN(e)) throw new Error(`a distance takes a tolerance in m or %, not ${t!.text}`);
  if (!(Math.abs(r - (m as number)) <= e))
    throw new Error(`the accuracy circle has a radius of ${r.toFixed(1)} m, not ${m} m (±${e} m)`);
});

then(159, 'the location button is idle/waiting/ready', async (w, { alt: [state] }) => {
  const sym = await drawn(w, 'location-button', 'data-symbol');
  const icon = await drawn(w, 'location-button', 'data-icon');
  const ok =
    state === 'idle'
      ? sym === 'location_searching' && icon === 'steady'
      : state === 'waiting'
        ? sym === 'location_searching' && icon === (w.dev.reducedMotion ? 'dimmed' : 'pulsing')
        : sym === 'my_location' && icon === 'steady';
  if (!ok) throw new Error(`the location button shows ${sym}, ${icon}: it is not ${state}`);
});

then(160, "the location button's icon is pulsing/dimmed/steady", async (w, { alt: [state] }) => {
  const icon = await drawn(w, 'location-button', 'data-icon');
  if (icon !== state) throw new Error(`the location button's icon is ${icon}`);
});

then(161, 'the app does( not) keep the screen on', async (w, { opt: [not] }) => {
  const held = await w.seam((api) => api.world.wakeLockHeld(), null);
  if (held === !!not) throw new Error(held ? 'a screen wake lock is held' : 'no screen wake lock is held');
});

then(162, 'the app is( not) in the foreground', async (w, { opt: [not] }) => {
  // Web: in the foreground while its page is shown (not hidden: steps 55–57) and holds the app.
  let foreground = w.running && !!w.page && !w.page.isClosed() && !w.background && !w.screenOff;
  if (foreground) {
    foreground = await w.requirePage().evaluate(() => document.visibilityState === 'visible');
  }
  if (foreground === !!not) throw new Error(`the app is ${foreground ? '' : 'not '}in the foreground`);
});

then(235, 'the position dot shows no direction', async (w) => {
  await shownElement(w, id('position-dot'));
  const patch = w.dotPatch;
  if (!patch)
    throw new Error(
      'no position was reported (step 27) while the position dot was in the window, so there is nothing to compare',
    );
  const c = patch.centre;
  const clip = { x: c.x - 48, y: c.y - 48, width: 96, height: 96 };
  const now = await w.screenshot(clip);
  const img = now.image;
  if (img.width !== patch.image.width || img.height !== patch.image.height)
    throw new Error('the window changed since the position was reported');
  let differing = 0;
  let first = '';
  for (let j = 0; j < img.height; j += 1) {
    for (let i = 0; i < img.width; i += 1) {
      const x = now.origin.x + (i + 0.5) / now.dpr;
      const y = now.origin.y + (j + 0.5) / now.dpr;
      if (Math.hypot(x - c.x, y - c.y) > 48) continue;
      const k = (j * img.width + i) * 4;
      const a: Rgb = [img.data[k]!, img.data[k + 1]!, img.data[k + 2]!];
      const b: Rgb = [patch.image.data[k]!, patch.image.data[k + 1]!, patch.image.data[k + 2]!];
      if (!within(a, b, CLASS_TOLERANCE)) {
        differing += 1;
        if (!first) first = `(${x.toFixed(1)}, ${y.toFixed(1)}): ${hex(b)} then, ${hex(a)} now`;
      }
    }
  }
  if (differing > 0)
    throw new Error(
      `${differing} pixels within 48 pt of the position dot changed since the position was reported, e.g. ${first}`,
    );
});

then(237, 'the state badge is {state}', async (w, { p: [state] }) => {
  const v = await drawn(w, 'sun-state', 'data-state');
  if (v !== state) throw new Error(`the state badge is ${v}`);
});

then(238, 'the map has drawn no frame with another camera since the launch/return', async (w, { alt: [since] }) => {
  let after = 0;
  if (since === 'return') {
    const r = w.returnFrameSeq;
    if (!r || r.launch !== w.launchCount)
      throw new Error('the map screen has not returned from a page since the launch');
    after = r.afterSeq;
  }
  const frames = await w.frames(after);
  if (frames.length === 0) throw new Error(`the map has drawn no frame since the ${since}`);
  const now = await camera(w);
  const other = frames.find((f) => !sameCamera(f.camera, now));
  if (other) throw new Error(`frame ${other.seq} showed ${camText(other.camera)}; the map shows ${camText(now)}`);
});

then(
  239,
  'every map frame drawn since {instant} shows only sun, shade and unknown overlay pixels',
  async (w, { p: [i] }) => {
    const from = await w.instant(i as Instant);
    const opacity = await overlayOpacity(w);
    for (const f of (await w.frames()).filter((x) => x.at >= from)) {
      const bad = f.colours.filter(
        ([rgb]) => !frameColourFits([(rgb >> 16) & 255, (rgb >> 8) & 255, rgb & 255], opacity),
      );
      if (bad.length > 0) {
        const n = bad.reduce((s, [, c]) => s + c, 0);
        const sample = bad
          .slice(0, 5)
          .map(([rgb]) => `#${rgb.toString(16).padStart(6, '0').toUpperCase()}`)
          .join(', ');
        throw new Error(
          `frame ${f.seq} (at ${describeInstant(f.at, w.appZone())}) has ${n} pixels that are no overlay class at opacity ${opacity}: ${sample}`,
        );
      }
    }
  },
);

then(
  240,
  'the map shows only map tiles of zoom {zooms}, each drawn {n} pt wide( {tolerance})',
  async (w, { p: [zooms, n, tol] }) => {
    const frames = await w.frames();
    const last = frames[frames.length - 1];
    if (!last) throw new Error('the map has drawn no frame');
    const t = tol as Tolerance | undefined;
    const e = absoluteTolerance(t, n as number, 'pt', 0.5, 'a width');
    const inside = last.tiles.filter(
      (x) =>
        x.bounds.x < w.dev.width &&
        x.bounds.y < w.dev.height &&
        x.bounds.x + x.bounds.width > 0 &&
        x.bounds.y + x.bounds.height > 0,
    );
    if (inside.length === 0) throw new Error('the map draws no map tile inside the window');
    for (const tile of inside) {
      const z = Number(tile.key.split('/')[0]);
      if (!(zooms as number[]).includes(z)) throw new Error(`the map draws the tile ${tile.key} of zoom ${z}`);
      if (Math.abs(tile.bounds.width - (n as number)) > e)
        throw new Error(`the tile ${tile.key} is drawn ${tile.bounds.width} pt wide, not ${n} pt (±${e})`);
    }
  },
);

then(
  241,
  '{count} {computation} has/have started( between {instant} and {instant})',
  async (w, { p: [count, kind, a, b] }) => {
    let starts = (await w.computations()).filter((c) => c.kind === kind && c.event === 'start');
    if (a !== undefined) {
      const [lo, hi] = [await w.instant(a as Instant), await w.instant(b as Instant)];
      starts = starts.filter((c) => c.at >= lo && c.at <= hi);
    }
    if (!countHolds(count as Count, starts.length))
      throw new Error(`${starts.length} have started, not ${(count as Count).text}`);
  },
);

then(242, 'no Sun & shade step has been computed twice', async (w) => {
  // A step is computed when a computation of it ends; within a launch, a second end of the same
  // step of the same day is a computation again. Abandoned computations do not count.
  const ended = new Map<string, number>();
  for (const c of await w.computations()) {
    if (c.kind !== 'sun-shade' || c.event !== 'end') continue;
    if (c.day === undefined || c.step === undefined)
      throw new Error(`the computation log's event ${c.seq} names no day or step`);
    const k = `${c.launch}|${c.day}|${c.step}`;
    ended.set(k, (ended.get(k) ?? 0) + 1);
    if (ended.get(k)! > 1)
      throw new Error(
        `the step at ${describeInstant(c.step, w.appZone())} of the day ${c.day} was computed again (launch ${c.launch})`,
      );
  }
});
