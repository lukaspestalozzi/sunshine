// The timing and data volume steps (openspec/STEPS.md 6.16, D6.3, BUDGET-2, BUDGET-4, BUDGET-5):
// steps 194 to 198. Package 13.
//
// The works run in a page load of the built website without its user interface (the seed's mode
// `works`), through the services that the app uses (4.6 item 6). The first measurement of a scenario
// launches that page; every later one uses the same page load, so that a ratio compares measurements of
// one run (BUDGET-2). A measurement is the median of 5 runs after a cold run, which records the tiles
// that the work reads, and a warm-up run (D6.3). Only budgets of 20 ms or less, ratios and tile counts
// are written as timing steps (BUDGET-2).

import type { TimedView, Work } from '../../src/testhook/contract.ts';
import {
  arg,
  args,
  count,
  countHolds,
  datetime,
  label,
  num,
  optionals,
  position,
  text,
  wallInstant,
  zooms,
} from '../harness/params.ts';
import { defineStep } from '../harness/registry.ts';
import { differentTiles, unreportedTiles } from '../harness/timing.ts';

/** 3.3 `{work}`, in the order of 6.16, and the names of the hook's works (D4.8). */
export const WORKS: Readonly<Record<string, Work>> = {
  "the sun position, events and day length at the timed view's centre": 'sun',
  "the altitude at the timed view's centre": 'altitude',
  "the horizon at the timed view's centre": 'horizon',
  "the sun periods at the timed view's centre": 'periods',
  'the overlay of the timed view': 'overlay',
  'a fresh day of the timed view': 'fresh-day',
  'the day of the timed view after a pan by half its width to the east': 'day-after-pan',
  'a fresh day of the timed view after a pan by half its width to the east': 'fresh-day-after-pan',
};

/** The shade resolutions of CFG-1 as a timed view takes them (`Normal` by default, 6.16). */
const RESOLUTIONS: Readonly<Record<string, TimedView['resolution']>> = {
  Fast: 'fast',
  Normal: 'normal',
  Detailed: 'detailed',
  Custom: 'custom',
};

// 194: the timed view is {n} × {n} pt at map zoom {zoom} centred on {position}, at {datetime}( with {text})
// The view of the works: its size in pt, its zoom and centre, the instant (a time of the device's zone,
// CLOCK-1) and the zone, and the shade resolution, written as CFG-1 names it (`Fast`, `Normal`, `Detailed`,
// `Custom`). Whether the works run offline is read at each measurement from the world (step 5).
defineStep(194, async (world, call) => {
  const [w, h] = args(call, 'n').map(num) as [number, number];
  const zoom = num(arg(call, 'zoom'));
  const centre = position(arg(call, 'position'));
  const at = datetime(arg(call, 'datetime'));
  const zone = world.device.zone;
  const written = optionals(call)[0] === true ? text(arg(call, 'text')) : 'Normal';
  const resolution = RESOLUTIONS[written];
  if (resolution === undefined) throw new Error(`\`${written}\` is no shade resolution of CFG-1`);
  if (!(w > 0 && h > 0)) throw new Error(`a timed view of ${w} × ${h} pt has no area`);
  world.timing.view = {
    view: { centre, zoom, widthPt: w, heightPt: h },
    at: wallInstant(at.date, at.time, zone),
    zone,
    resolution,
    offline: false,
  };
});

// 195: {work} is measured as {label}
// D6.3: in the works' page load, 2 runs that do not count (the first cold), then the median of 5. The view
// is the scenario's timed view, offline while the world is (step 5).
defineStep(195, async (world, call) => {
  const written = arg(call, 'work');
  const work = WORKS[written];
  if (work === undefined) throw new Error(`"${written}" is no work of 6.16`);
  const view = world.timing.view;
  if (view === null) throw new Error('the scenario has no timed view (step 194)');
  const name = label(arg(call, 'label'));
  const measurement = await world.timing.measure(work, { ...view, offline: !world.servers.online });
  world.timing.keep(name, measurement);
});

// 196: the measurement {label} is {bound} {n} ms
// The median of the measurement; `at most` includes the bound, `less than` does not (3.8: compared exactly).
defineStep(196, async (world, call) => {
  const m = world.timing.get(label(arg(call, 'label')));
  const bound = arg(call, 'bound');
  const limit = num(arg(call, 'n'));
  const holds = bound === 'at most' ? m.medianMs <= limit : m.medianMs < limit;
  if (!holds) {
    throw new Error(
      `the measurement \`${label(arg(call, 'label'))}\` is ${m.medianMs} ms (the median of ${m.runsMs.join(', ')} ms), not ${bound} ${limit} ms`,
    );
  }
});

// 197: the measurement {label} is at most {n} times the measurement {label}
// A ratio of two medians of the same page load (BUDGET-2).
defineStep(197, async (world, call) => {
  const [a, b] = args(call, 'label').map(label) as [string, string];
  const factor = num(arg(call, 'n'));
  const first = world.timing.get(a);
  const second = world.timing.get(b);
  if (first.load !== second.load) {
    throw new Error(`\`${a}\` and \`${b}\` were measured in different page loads: a ratio compares one run (BUDGET-2)`);
  }
  if (!(first.medianMs <= factor * second.medianMs)) {
    throw new Error(
      `the measurement \`${a}\` is ${first.medianMs} ms, more than ${factor} times \`${b}\`, ${second.medianMs} ms ` +
        `(${second.medianMs === 0 ? 'which is 0' : `a ratio of ${(first.medianMs / second.medianMs).toFixed(3)}`})`,
    );
  }
});

// 198: the work measured as {label} read {count} different elevation tiles( of zoom {zooms})
// The different tiles that the cold run read (BUDGET-5), of those zooms where given, as the work reports them;
// and every elevation tile that the harness's request log holds for the cold run is among them, so that the
// count is never less than the tiles that the work asked the elevation server for (4.2: the log leaves out what
// the HTTP cache answered). A work may read more than it asked for: tiles that it held already.
defineStep(198, async (world, call) => {
  const name = label(arg(call, 'label'));
  const m = world.timing.get(name);
  const c = count(arg(call, 'count'));
  const only = optionals(call)[0] === true ? zooms(arg(call, 'zooms')) : null;
  const unreported = unreportedTiles(m.tilesRead, m.tilesRequested);
  if (unreported.length > 0) {
    throw new Error(
      `the cold run of \`${name}\` asked for ${unreported.length} elevation tiles that the work does not report as read: ` +
        `${unreported.slice(0, 20).join(', ')}${unreported.length > 20 ? ', …' : ''} ` +
        `(it reports ${differentTiles(m.tilesRead, null).length}, the request log holds ${differentTiles(m.tilesRequested, null).length})`,
    );
  }
  const tiles = differentTiles(m.tilesRead, only);
  if (!countHolds(c, tiles.length)) {
    throw new Error(
      `the work measured as \`${name}\` read ${tiles.length} different elevation tiles${only === null ? '' : ` of zoom ${only.join(', ')}`}` +
        (tiles.length > 0 && tiles.length <= 20 ? `: ${tiles.join(', ')}` : ''),
    );
  }
});
