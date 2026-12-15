// The checks of the map, the overlay, the sun line, the strip and the position (openspec/STEPS.md
// 6.12): steps 141 to 162, 235 to 242, 247 and 261. Package 13.
//
// Each check reads the state once, when the runner has waited for idle (5.2); none waits for a state.
// Where a row leaves the form of a reading to the definitions, the comment above the definition says
// which form is read. The readable states of 10.3 are the `data-<state>` attributes on the element with
// the test id (D5.3 item 4); instants in them are ISO 8601 in UTC.

import { azimuthDifference, distanceMetres, metresPerPt, positionAt, screenOf } from '../harness/geo.ts';
import {
  computedTwice,
  countedPixels,
  dateOf,
  dotDifference,
  FOG,
  formatPosition,
  frameColourIsOverlay,
  HATCH,
  hex,
  isoOf,
  near,
  type OverlayClass,
  overlayPalette,
  overlayVerdict,
  positionHolds,
  readInstant,
  rgbAt,
  SHADE,
  type StepState,
  stepHolding,
  timeOnDay,
  toleranceIn,
  withinTolerance,
} from '../harness/map.ts';
import {
  alternatives,
  angle,
  arg,
  args,
  colour,
  count,
  countHolds,
  distance,
  duration,
  num,
  optionals,
  point,
  position,
  type Target,
  type Tolerance,
  targetText,
  text,
  time,
  tolerance,
  whole,
  zooms,
} from '../harness/params.ts';
import { defineStep } from '../harness/registry.ts';
import type { World } from '../harness/world.ts';

const toleranceOf = (call: Parameters<Parameters<typeof defineStep>[1]>[1]): Tolerance | null => {
  const written = args(call, 'tolerance')[0];
  return written === undefined ? null : tolerance(written);
};

/** 3.8: a position within the step's tolerance, ±0.0001° by default; a tolerance in metres is a distance. */
function positionTolerance(t: Tolerance | null): Parameters<typeof positionHolds>[2] {
  if (t === null) return { degrees: 0.0001 };
  if (t.unit === '°') return { degrees: t.value };
  if (t.unit === 'm') return { metres: t.value, distance: distanceMetres };
  throw new Error(`a tolerance in ${t.unit || 'no unit'} is no tolerance of a position (3.2)`);
}

// --- the camera (4.6 item 3) ------------------------------------------------------------------------------

// 141: the map centre is {position}( {tolerance})
// The hook's camera; latitude and longitude each within ±0.0001° by default (3.8), the longitude around
// the circle. A tolerance in metres is the great-circle distance (EARTH-6).
defineStep(141, async (world, call) => {
  const expected = position(arg(call, 'position'));
  const { centre } = await world.map.camera();
  if (!positionHolds(centre, expected, positionTolerance(toleranceOf(call)))) {
    throw new Error(`the map centre is ${formatPosition(centre)}, not ${formatPosition(expected)}`);
  }
});

// 142: the map zoom is {zoom}( {tolerance})
// The hook's camera zoom (EARTH-4); ±0.01 by default.
defineStep(142, async (world, call) => {
  const expected = num(arg(call, 'zoom'));
  const t = toleranceIn(toleranceOf(call), { value: 0.01, relative: false }, ['', '%'], 'a map zoom');
  const { zoom } = await world.map.camera();
  if (!withinTolerance(zoom, expected, t.value, t.relative))
    throw new Error(`the map zoom is ${zoom}, not ${expected}`);
});

// 143: the map is north-up and flat
// Read three ways (D5.3 item 3): the hook's bearing and tilt are 0; neither `#map` nor anything inside it is
// rotated or skewed by a CSS transform; and every map tile of the last frame is drawn as a square, as a
// tilted map cannot draw it. An SVG paint server or other resource (a pattern, a gradient, a clip path, a mask,
// a marker, a symbol, a filter) is not drawn where it stands: its transform turns the paint it lends, such as
// the 45° stripes of LOOK-3, not the map.
defineStep(143, async (world) => {
  const { bearing, tilt } = await world.map.camera();
  if (bearing !== 0 || tilt !== 0) throw new Error(`the camera has the bearing ${bearing}° and the tilt ${tilt}°`);
  const map = await world.one({ kind: 'id', id: 'map' });
  const turned = await map.evaluate((root) => {
    const RESOURCES = new Set([
      'defs',
      'pattern',
      'lineargradient',
      'radialgradient',
      'clippath',
      'mask',
      'marker',
      'symbol',
      'filter',
    ]);
    const inResource = (element: Element): boolean => {
      for (let at: Element | null = element; at !== null && at !== root; at = at.parentElement) {
        if (at.namespaceURI === 'http://www.w3.org/2000/svg' && RESOURCES.has(at.localName.toLowerCase())) return true;
      }
      return false;
    };
    const out: string[] = [];
    for (const element of [root, ...root.querySelectorAll('*')]) {
      if (inResource(element)) continue;
      const transform = getComputedStyle(element).transform;
      if (transform === 'none' || transform === '') continue;
      const m = new DOMMatrixReadOnly(transform);
      const flat = m.is2D && Math.abs(m.b) < 1e-9 && Math.abs(m.c) < 1e-9;
      if (!flat) out.push(`<${element.tagName.toLowerCase()}> ${transform}`);
    }
    return out;
  });
  if (turned.length > 0) throw new Error(`the map is rotated, skewed or tilted: ${turned.join('; ')}`);
  const frames = await world.map.frames(0);
  const last = frames[frames.length - 1];
  for (const tile of last?.tiles ?? []) {
    if (Math.abs(tile.box[2] - tile.box[3]) > 0.5) {
      throw new Error(
        `the last frame draws the tile ${tile.key.z}/${tile.key.x}/${tile.key.y} ${tile.box[2]} × ${tile.box[3]} pt: not flat`,
      );
    }
  }
});

// 247: the map centre's latitude is between {angle} and {angle}
// Both ends included, the two angles in either order.
defineStep(247, async (world, call) => {
  const [a, b] = args(call, 'angle').map(angle) as [number, number];
  const { centre } = await world.map.camera();
  if (centre.lat < Math.min(a, b) || centre.lat > Math.max(a, b)) {
    throw new Error(`the map centre's latitude is ${centre.lat}°, not between ${a}° and ${b}°`);
  }
});

// --- the overlay (6.12, D4.11) -----------------------------------------------------------------------------

// 144: the overlay shows sun/shade/unknown around {point}
// The map's pixels as the screen shows them (a screenshot at the device's pixels), classified at the `Overlay
// opacity` chosen, which is the CSS opacity of `#overlay-layer` (D4.11) and must be a value of CFG-1: the pixels
// whose centres lie in the 16 × 16 pt square centred on the point, inside the map and the window, without those
// that 6.12 leaves out. An overlay that is hidden or covered shows as the white tiles below it. The crosshair is
// the centre of `#map` (VIEW-7); a point on the tape is resolved by the gestures part. No counted pixel fails.
defineStep(144, async (world, call) => {
  const cls = alternatives(call)[0] as OverlayClass;
  const at = await resolvePoint(world, arg(call, 'point'));
  const { pixels, palette } = await world.map.overlay({ x: at.x - 8, y: at.y - 8, w: 16, h: 16 });
  const verdict = overlayVerdict(pixels, cls, palette);
  if (verdict !== null) throw new Error(`around (${at.x.toFixed(1)}, ${at.y.toFixed(1)}) pt: ${verdict}`);
});

// 145: the overlay shows sun/shade/unknown in the whole visible area
// As step 144, over every counted pixel of the map inside the window.
defineStep(145, async (world, call) => {
  const cls = alternatives(call)[0] as OverlayClass;
  const { pixels, palette } = await world.map.overlay(null);
  const verdict = overlayVerdict(pixels, cls, palette);
  if (verdict !== null) throw new Error(`in the visible area: ${verdict}`);
});

// 146: the map shows no pixel of the colour {colour}
// A screenshot of the map's box inside the window (D5.5), at the device's pixels; every pixel whose centre
// is not left out by 6.12 counts, within ±8 per channel.
defineStep(146, async (world, call) => {
  const unwanted = colour(arg(call, 'colour'));
  const scene = await world.map.scene();
  const image = await world.map.screen(scene.map);
  const pixels = countedPixels(image, scene.map, scene.map, scene.exclusions, null, (i) => rgbAt(image, i));
  if (pixels.length === 0) throw new Error('no pixel of the map counts (6.12 leaves out every one)');
  const found = pixels.filter((p) => near(p.c, unwanted));
  if (found.length > 0) {
    const first = found[0]!;
    throw new Error(
      `${found.length} of ${pixels.length} counted pixels of the map are within ±8 of ${hex(unwanted)}; the first at ` +
        `(${first.x.toFixed(1)}, ${first.y.toFixed(1)}) pt is ${hex(first.c)}`,
    );
  }
});

// --- the sun line and the sun symbol (INFO-10, 10.3) ---------------------------------------------------------

// 147: the sun line is solid/dashed/dotted
// `data-style` of `#sun-line`.
defineStep(147, async (world, call) => {
  const expected = alternatives(call)[0];
  const style = await world.map.state('sun-line', 'style');
  if (style !== expected) throw new Error(`the sun line is ${style}, not ${expected}`);
});

// 148: the sun line points to the azimuth {angle}( {tolerance})
// `data-azimuth` of `#sun-line`, degrees clockwise from north, compared around the circle; ±1° by default.
defineStep(148, async (world, call) => {
  const expected = angle(arg(call, 'angle'));
  const t = toleranceIn(toleranceOf(call), { value: 1, relative: false }, ['°'], 'an azimuth');
  const written = await world.map.state('sun-line', 'azimuth');
  const azimuth = Number(written);
  if (written.trim() === '' || !Number.isFinite(azimuth))
    throw new Error(`the sun line's azimuth "${written}" is no number`);
  if (azimuthDifference(azimuth, expected) > t.value + 1e-9) {
    throw new Error(`the sun line points to the azimuth ${azimuth}°, not ${expected}° ±${t.value}°`);
  }
});

// 149: the sun line is {n} pt long( {tolerance})
// `data-length` of `#sun-line` in pt (10.3); ±0.5 pt by default (3.8), or the tolerance in pt or in %.
defineStep(149, async (world, call) => {
  const expected = num(arg(call, 'n'));
  const t = toleranceIn(toleranceOf(call), { value: 0.5, relative: false }, ['pt', '%'], 'a length on the screen');
  const written = await world.map.state('sun-line', 'length');
  const length = Number(written);
  if (written.trim() === '' || !Number.isFinite(length))
    throw new Error(`the sun line's length "${written}" is no number`);
  if (!withinTolerance(length, expected, t.value, t.relative)) {
    throw new Error(`the sun line is ${length} pt long, not ${expected} pt ±${t.value}${t.relative ? ' %' : ' pt'}`);
  }
});

// 261: the sun symbol's fill is sun/empty/night/hatched/fog
// `data-fill` of `#sun-symbol`.
defineStep(261, async (world, call) => {
  const expected = alternatives(call)[0];
  const fill = await world.map.state('sun-symbol', 'fill');
  if (fill !== expected) throw new Error(`the sun symbol's fill is ${fill}, not ${expected}`);
});

// --- the strip, the needle and the badge (INFO-5 to INFO-7, CLOCK-3, CLOCK-4) --------------------------------

/** The strip and the selected date: the date in the app's zone on which the strip's first step starts. */
async function stripOfDay(world: World) {
  const steps = await world.map.strip();
  if (steps.length === 0) throw new Error('the strip has no step');
  const zone = world.map.zone();
  return { steps, zone, day: dateOf(steps[0]!.start, zone) };
}

const stateOf = (call: Parameters<Parameters<typeof defineStep>[1]>[1]): StepState => arg(call, 'state') as StepState;

// 150: the strip step at {time} is {state}
// `data-steps` of `#time-tape-strip` (10.3). The time is one of the selected day, the date on which the strip's
// first step starts in the app's zone; the step that holds it is the last one that starts at or before it.
defineStep(150, async (world, call) => {
  const { steps, zone, day } = await stripOfDay(world);
  const t = timeOnDay(day, time(arg(call, 'time')), zone);
  const i = stepHolding(steps, t);
  if (i < 0) throw new Error(`no step of the strip holds ${isoOf(t)}: the first starts at ${isoOf(steps[0]!.start)}`);
  const expected = stateOf(call);
  const step = steps[i]!;
  if (step.state !== expected)
    throw new Error(`the strip step at ${isoOf(step.start)} is ${step.state}, not ${expected}`);
});

// 151: the strip steps from {time} to {time} are {state}
// As step 150, for every step from the one that holds the first time to the one that holds the second.
defineStep(151, async (world, call) => {
  const { steps, zone, day } = await stripOfDay(world);
  const [from, to] = args(call, 'time').map((raw) => timeOnDay(day, time(raw), zone)) as [number, number];
  if (to < from) throw new Error(`${isoOf(to)} lies before ${isoOf(from)}`);
  const first = stepHolding(steps, from);
  const last = stepHolding(steps, to);
  if (first < 0) throw new Error(`no step of the strip holds ${isoOf(from)}`);
  const expected = stateOf(call);
  const wrong = steps.slice(first, last + 1).filter((s) => s.state !== expected);
  if (wrong.length > 0) {
    throw new Error(
      `${wrong.length} of the strip steps from ${isoOf(steps[first]!.start)} to ${isoOf(steps[last]!.start)} are not ` +
        `${expected}: ${wrong.map((s) => `${isoOf(s.start)} ${s.state}`).join(', ')}`,
    );
  }
});

// 152: every/no strip step is {state}
defineStep(152, async (world, call) => {
  const { steps } = await stripOfDay(world);
  const every = alternatives(call)[0] === 'every';
  const expected = stateOf(call);
  const wrong = steps.filter((s) => (s.state === expected) !== every);
  if (wrong.length > 0) {
    throw new Error(
      `${wrong.length} of ${steps.length} strip steps are ${every ? 'not ' : ''}${expected}: ` +
        wrong
          .slice(0, 6)
          .map((s) => `${isoOf(s.start)} ${s.state}`)
          .join(', '),
    );
  }
});

// 153: the first/last strip step that is not {state} is between {time} and {time}
// Its start lies in the range of the selected day, both ends included (INFO-6).
defineStep(153, async (world, call) => {
  const { steps, zone, day } = await stripOfDay(world);
  const which = alternatives(call)[0] as 'first' | 'last';
  const state = stateOf(call);
  const [from, to] = args(call, 'time').map((raw) => timeOnDay(day, time(raw), zone)) as [number, number];
  const others = steps.filter((s) => s.state !== state);
  const step = which === 'first' ? others[0] : others[others.length - 1];
  if (step === undefined) throw new Error(`every strip step is ${state}`);
  if (step.start < from || step.start > to) {
    throw new Error(
      `the ${which} strip step that is not ${state} starts at ${isoOf(step.start)} (${step.state}), not between ` +
        `${isoOf(from)} and ${isoOf(to)}`,
    );
  }
});

// 154: the strip has {n} steps of {duration}
// So many steps, each consecutive pair the duration apart in real time (CLOCK-4).
defineStep(154, async (world, call) => {
  const expected = whole(arg(call, 'n'));
  const size = duration(arg(call, 'duration'));
  const steps = await world.map.strip();
  if (steps.length !== expected) throw new Error(`the strip has ${steps.length} steps, not ${expected}`);
  for (let i = 1; i < steps.length; i++) {
    const gap = steps[i]!.start - steps[i - 1]!.start;
    if (gap !== size) {
      throw new Error(
        `the strip steps at ${isoOf(steps[i - 1]!.start)} and ${isoOf(steps[i]!.start)} are ${gap / 60_000} min apart`,
      );
    }
  }
});

/** The instant under the needle: `data-needle-time` of `#time-tape` (10.3). */
async function needleTime(world: World): Promise<number> {
  return readInstant(await world.map.state('time-tape', 'needle-time'), 'the time under the needle');
}

// 155: the time under the needle is {time}
// `data-needle-time` of `#time-tape`, compared exactly as an instant. The time is one of the selected day,
// the date of the needle's own time in the app's zone (the needle stays inside the selected day, INFO-5).
defineStep(155, async (world, call) => {
  const at = await needleTime(world);
  const zone = world.map.zone();
  const expected = timeOnDay(dateOf(at, zone), time(arg(call, 'time')), zone);
  if (at !== expected) throw new Error(`the time under the needle is ${isoOf(at)}, not ${isoOf(expected)}`);
});

// 156: the time tape's hour labels are {text}
// `data-hour-labels` of `#time-tape`: a JSON list of the labels in order, joined by one space.
defineStep(156, async (world, call) => {
  const expected = text(arg(call, 'text'));
  const written = await world.map.state('time-tape', 'hour-labels');
  let labels: unknown;
  try {
    labels = JSON.parse(written);
  } catch {
    throw new Error(`the readable state \`hour-labels\` is no JSON: ${written}`);
  }
  if (!Array.isArray(labels) || !labels.every((l) => typeof l === 'string' || typeof l === 'number')) {
    throw new Error(`the readable state \`hour-labels\` is no JSON list of labels: ${written}`);
  }
  const shown = labels.map(String).join(' ');
  if (shown !== expected) throw new Error(`the hour labels are \`${shown}\`, not \`${expected}\``);
});

// 236: the needle is on a step
// The needle's time equals the start of one of the strip's steps exactly.
defineStep(236, async (world) => {
  const at = await needleTime(world);
  const steps = await world.map.strip();
  if (!steps.some((s) => s.start === at)) {
    const i = stepHolding(steps, at);
    throw new Error(
      `the time under the needle ${isoOf(at)} is on no step${i >= 0 ? `; it lies after the step at ${isoOf(steps[i]!.start)}` : ''}`,
    );
  }
});

// 237: the state badge is {state}
// `data-state` of `#sun-state`.
defineStep(237, async (world, call) => {
  const expected = stateOf(call);
  const state = await world.map.state('sun-state', 'state');
  if (state !== expected) throw new Error(`the state badge is ${state}, not ${expected}`);
});

// --- the position (POS-1, POS-4) ----------------------------------------------------------------------------

/** The centre of the one shown element of a test id, in pt of the window. */
async function centreOf(world: World, target: Target): Promise<{ x: number; y: number; w: number; h: number }> {
  const locator = await world.one(target);
  if (!(await world.dom(locator, 'shown'))) throw new Error(`${targetText(target)} is not shown`);
  return locator.evaluate((e) => {
    const r = e.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
  });
}

// 157: the position dot is fresh/old at {position}( {tolerance})
// The centre of `#position-dot`'s box, as the position that the map shows there for the hook's camera with
// the camera's centre at the centre of `#map` (VIEW-7); ±0.0001° by default. Its `data-age`.
defineStep(157, async (world, call) => {
  const expected = position(arg(call, 'position'));
  const age = alternatives(call)[0];
  const dot = await centreOf(world, { kind: 'id', id: 'position-dot' });
  const scene = await world.map.scene();
  const camera = await world.map.camera();
  const shown = positionAt(dot, camera, scene.crosshair);
  if (!positionHolds(shown, expected, positionTolerance(toleranceOf(call)))) {
    throw new Error(`the position dot is at ${formatPosition(shown)}, not at ${formatPosition(expected)}`);
  }
  const state = await world.map.state('position-dot', 'age');
  if (state !== age) throw new Error(`the position dot is ${state}, not ${age}`);
});

// 158: the accuracy circle has a radius of {distance}( {tolerance})
// Half the width of `#position-accuracy`'s box in pt, as metres on the ground at the latitude that the map
// shows at its centre and at the camera's zoom (EARTH-4); ±10 % by default, or the tolerance in % or m.
defineStep(158, async (world, call) => {
  const expected = distance(arg(call, 'distance'));
  const t = toleranceIn(toleranceOf(call), { value: 10, relative: true }, ['%', 'm'], 'a radius on the ground');
  const circle = await centreOf(world, { kind: 'id', id: 'position-accuracy' });
  const scene = await world.map.scene();
  const camera = await world.map.camera();
  const at = positionAt(circle, camera, scene.crosshair);
  const radius = (circle.w / 2) * metresPerPt(at.lat, camera.zoom);
  if (!withinTolerance(radius, expected, t.value, t.relative)) {
    throw new Error(
      `the accuracy circle has a radius of ${radius.toFixed(1)} m (${circle.w / 2} pt), not ${expected} m`,
    );
  }
});

// 159: the location button is idle/waiting/ready
// `data-symbol` and `data-icon` of `#location-button` (10.3, the table below it).
defineStep(159, async (world, call) => {
  const expected = alternatives(call)[0];
  const states = await world.map.states('location-button');
  const { symbol, icon } = states;
  if (symbol === undefined || icon === undefined) {
    throw new Error('`#location-button` exposes no readable states `symbol` and `icon` (10.3)');
  }
  const is =
    symbol === 'location_searching' && icon === 'steady'
      ? 'idle'
      : symbol === 'location_searching' && (icon === 'pulsing' || icon === 'dimmed')
        ? 'waiting'
        : symbol === 'my_location' && icon === 'steady'
          ? 'ready'
          : null;
  if (is !== expected) {
    throw new Error(
      `the location button shows the symbol ${symbol} with its icon ${icon}: ${is ?? 'no state of step 159'}`,
    );
  }
});

// 160: the location button's icon is pulsing/dimmed/steady
// `data-icon` of `#location-button`.
defineStep(160, async (world, call) => {
  const expected = alternatives(call)[0];
  const icon = await world.map.state('location-button', 'icon');
  if (icon !== expected) throw new Error(`the location button's icon is ${icon}, not ${expected}`);
});

// 235: the position dot shows no direction
// The screen within 48 pt of `#position-dot`'s centre now, against the same pixels at the end of the last
// step of this page load after which the app had taken a new position (the hook's positions, 4.6 item 8)
// with the dot shown: that is the step that reported it (step 27). A heading arrives with the same position
// and makes no new one. Pixels are compared at the same offset from the dot's centre, ±8 per channel.
defineStep(235, async (world) => {
  const before = world.map.dotDrawing();
  if (typeof before === 'string') throw new Error(before);
  const now = await world.map.dotNow();
  if (now === null) throw new Error('`#position-dot` is not shown');
  const difference = dotDifference(before, now);
  if (difference !== null) throw new Error(`the drawing around the dot has changed: ${difference}`);
});

// --- the screen and the page (CFG-2, VIEW-2) ------------------------------------------------------------

// 161: the app does( not) keep the screen on
// Web: a screen wake lock is held. Read from the wake lock stand-in's record of requests and releases
// (`window.__sunshineWorld.wakeLock.log()`, D5.5): held while more requests than releases are recorded. An
// app that is not running keeps nothing on.
defineStep(161, async (world, call) => {
  const not = optionals(call)[0] === true;
  let held = false;
  if (world.running) {
    const log = await world.page.evaluate(() => {
      const driver = (window as unknown as { __sunshineWorld?: { wakeLock?: { log?: () => unknown } } }).__sunshineWorld
        ?.wakeLock;
      return typeof driver?.log === 'function' ? (driver.log() as { kind: string }[]) : null;
    });
    if (log === null) throw new Error('the wake lock stand-in is not installed (D5.5): its record cannot be read');
    const requests = log.filter((e) => e.kind === 'request').length;
    const releases = log.filter((e) => e.kind === 'release').length;
    held = requests > releases;
  }
  if (held === not) throw new Error(not ? 'the app holds a screen wake lock' : 'the app holds no screen wake lock');
});

// 162: the app is( not) in the foreground
// Web: the app's tab is open, shows a page of the app's origin, and its `document.visibilityState` (the
// stand-in's, D5.5) is `visible`. Closed, hidden, or another page shown (VIEW-2 left the site): not.
defineStep(162, async (world, call) => {
  const not = optionals(call)[0] === true;
  let front = false;
  let why = 'the app is not running';
  if (world.running) {
    const url = world.page.url();
    if (!url.startsWith(`${world.origin}/`)) why = `the tab shows ${url}`;
    else {
      const visibility = await world.page.evaluate(() => document.visibilityState);
      front = visibility === 'visible';
      why = `the page is ${visibility}`;
    }
  }
  if (front === not) throw new Error(not ? 'the app is in the foreground' : `the app is not in the foreground: ${why}`);
});

// --- frames (4.6 item 9) ------------------------------------------------------------------------------------

/** 238: the camera of a frame against the camera now: centre ±0.0001°, zoom ±0.01. */
const sameCamera = (
  a: { centre: { lat: number; lon: number }; zoom: number },
  b: { centre: { lat: number; lon: number }; zoom: number },
): boolean => positionHolds(a.centre, b.centre, { degrees: 0.0001 }) && Math.abs(a.zoom - b.zoom) <= 0.01 + 1e-12;

// 238: the map has drawn no frame with another camera since the launch/return
// The hook's frames of the current page load (every page load is a launch, SITE-3): since the launch, all of
// them, which the ring of 2000 must still hold from the first; since the return, those after the last frame
// drawn at the end of the last step that ended with a page shown (`#settings-page`, `#custom-resolution-page`
// or `#search-page`), the step that left the page being the next. North-up and flat: the hook's constants.
defineStep(238, async (world, call) => {
  const since = alternatives(call)[0] as 'launch' | 'return';
  let frames: Awaited<ReturnType<typeof world.map.frames>>;
  if (since === 'launch') {
    frames = await world.map.frames(0);
    if (frames.length > 0 && frames[0]!.seq > 1) {
      throw new Error(`the hook holds the frames from ${frames[0]!.seq} on: the first frames of the launch are gone`);
    }
  } else {
    const found = await world.map.framesSinceReturn();
    if (typeof found === 'string') throw new Error(found);
    frames = found;
  }
  if (frames.length === 0) throw new Error(`the map has drawn no frame since the ${since}`);
  const camera = await world.map.camera();
  if (camera.bearing !== 0 || camera.tilt !== 0) throw new Error('the map is not north-up and flat');
  const other = frames.filter((f) => !sameCamera(f.camera, camera));
  if (other.length > 0) {
    const f = other[0]!;
    throw new Error(
      `${other.length} of ${frames.length} frames since the ${since} show another camera than ${formatPosition(camera.centre)} ` +
        `at zoom ${camera.zoom}; the first, frame ${f.seq} at ${isoOf(f.at)}, shows ${formatPosition(f.camera.centre)} at zoom ${f.camera.zoom}`,
    );
  }
});

// 239: every map frame drawn since {instant} shows only sun, shade and unknown overlay pixels
// The frames of the current page load with an instant at or after the given one, and the overlay colours that
// each recorded (the world asks for them before the launch of a scenario that has this step). A recorded
// colour is a pixel of the overlay canvas drawn over white at full strength; drawn at the `Overlay opacity`
// chosen now (step 144), each must be within ±8 of white, Shade, Fog or Hatch over white. No frame since:
// nothing to fail.
defineStep(239, async (world, call) => {
  const from = world.map.instantOf(arg(call, 'instant'));
  const palette = overlayPalette(await world.map.overlayOpacity());
  const frames = (await world.map.frames(0)).filter((f) => f.at >= from);
  for (const f of frames) {
    if (f.overlayColours === null) {
      throw new Error(`frame ${f.seq} at ${isoOf(f.at)} recorded no overlay colours (the seed's recordOverlayColours)`);
    }
    const wrong = Object.entries(f.overlayColours).filter(
      ([h, n]) => n > 0 && !frameColourIsOverlay(colour(h), palette),
    );
    if (wrong.length > 0) {
      throw new Error(
        `frame ${f.seq} at ${isoOf(f.at)} shows overlay pixels that are neither sun, shade (${hex(SHADE)}), Fog ` +
          `(${hex(FOG)}) nor Hatch (${hex(HATCH)}) at the opacity ${palette.opacity}: ${wrong.map(([h, n]) => `${h} × ${n}`).join(', ')}`,
      );
    }
  }
});

// 240: the map shows only map tiles of zoom {zooms}, each drawn {n} pt wide( {tolerance})
// The last frame's tiles (4.6 item 9) that are drawn (ready or blank; a loading tile is not drawn yet) and
// whose box meets the window; ±0.5 pt by default.
defineStep(240, async (world, call) => {
  const allowed = zooms(arg(call, 'zooms'));
  const width = num(arg(call, 'n'));
  const t = toleranceIn(toleranceOf(call), { value: 0.5, relative: false }, ['pt', '%'], 'a width on the screen');
  const frames = await world.map.frames(0);
  const last = frames[frames.length - 1];
  if (last === undefined) throw new Error('the map has drawn no frame');
  const scene = await world.map.scene();
  const w = scene.window;
  const drawn = last.tiles.filter(
    (tile) =>
      tile.status !== 'loading' &&
      tile.box[0] < w.x + w.w &&
      tile.box[0] + tile.box[2] > w.x &&
      tile.box[1] < w.y + w.h &&
      tile.box[1] + tile.box[3] > w.y,
  );
  if (drawn.length === 0) throw new Error(`frame ${last.seq} draws no map tile inside the window`);
  const wrong = drawn.filter(
    (tile) => !allowed.includes(tile.key.z) || !withinTolerance(tile.box[2], width, t.value, t.relative),
  );
  if (wrong.length > 0) {
    throw new Error(
      `${wrong.length} of ${drawn.length} map tiles are not of zoom ${allowed.join(', ')} drawn ${width} pt wide: ` +
        wrong
          .slice(0, 6)
          .map((tile) => `${tile.key.z}/${tile.key.x}/${tile.key.y} ${tile.box[2]} pt`)
          .join(', '),
    );
  }
});

// --- computations (4.6 item 11, 3.3 `{computation}`) ---------------------------------------------------------

// 241: {count} {computation} has/have started( between {instant} and {instant})
// The hook's computations of every page load of the scenario (those of a page load that has gone as the
// harness noted them at the end of its last step), by their kind and the instant of S at which they started.
defineStep(241, async (world, call) => {
  const c = count(arg(call, 'count'));
  const written = arg(call, 'computation');
  const kind = written.startsWith('Sun & shade') ? 'Sun & shade' : 'horizon';
  const range =
    optionals(call)[0] === true
      ? (args(call, 'instant').map((raw) => world.map.instantOf(raw)) as [number, number])
      : null;
  const loads = await world.map.allComputations();
  const started = loads
    .flatMap((l) => l.records)
    .filter((r) => r.kind === kind && (range === null || (r.startedAt >= range[0] && r.startedAt <= range[1])));
  if (!countHolds(c, started.length)) {
    throw new Error(
      `${started.length} ${kind} computations have started${range === null ? '' : ` between ${isoOf(range[0])} and ${isoOf(range[1])}`}` +
        (started.length > 0 ? `, at ${started.map((r) => isoOf(r.startedAt)).join(', ')}` : ''),
    );
  }
});

// 242: no Sun & shade step has been computed twice
// Within each page load: no step of a day (area, date, cell, step size) whose computation had ended was
// computed again afterwards (`computedTwice` in the harness's map part).
defineStep(242, async (world) => {
  const twice = computedTwice(await world.map.allComputations());
  if (twice.length > 0) throw new Error(twice.join('; '));
});

// --- points (3.5) -------------------------------------------------------------------------------------------

/** A `{point}` of 3.5 in pt of the window: the crosshair is the centre of `#map` (VIEW-7), a map position is
 *  where the map draws it for the hook's camera; the tape's points come from the gestures part. */
async function resolvePoint(world: World, raw: string): Promise<{ x: number; y: number }> {
  const spec = point(raw);
  if (spec.kind === 'crosshair' || spec.kind === 'map-position') {
    const scene = await world.map.scene();
    if (spec.kind === 'crosshair') return { x: scene.crosshair.x + spec.dx, y: scene.crosshair.y + spec.dy };
    return screenOf(spec.position, await world.map.camera(), scene.crosshair);
  }
  if (spec.kind === 'centre') {
    const c = await centreOf(world, spec.target);
    return { x: c.x, y: c.y };
  }
  return world.gestures.resolve(spec);
}
