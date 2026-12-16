// The base steps (openspec/STEPS.md 6.1, 6.6, 6.9, 6.10): the clock (1, 3, 4), the launches (51 to
// 54), a tap (79), and the two checks that almost every scenario uses (100, 102). Package 02.

import { iso } from '../harness/idle.ts';
import {
  arg,
  args,
  datetime,
  duration,
  instant,
  num,
  optionals,
  position,
  targetText,
  textTolerance,
  wallInstant,
} from '../harness/params.ts';
import { defineStep } from '../harness/registry.ts';

// 1: the current time is {datetime}
defineStep(1, async (world, call) => {
  world.clock.setStart(datetime(arg(call, 'datetime')));
});

// 3: {duration} pass/passes
defineStep(3, async (world, call) => {
  await world.clock.advance(duration(arg(call, 'duration')));
});

// 4: the clock reaches {instant}
defineStep(4, async (world, call) => {
  const clock = world.clock;
  const spec = instant(arg(call, 'instant'));
  let to: number;
  if (spec.kind === 'elapsed') to = clock.startOfScenario() + spec.ms;
  else if (spec.kind === 'datetime') to = wallInstant(spec.at.date, spec.at.time, world.device.zone);
  else {
    const sent = (): number | null => world.requests.find(spec.request)?.sentAt ?? null;
    // The request has not been sent yet: S first advances until it is, for at most 1 h.
    if (sent() === null) await clock.advanceTo(clock.now() + 3_600_000, () => sent() !== null);
    const at = sent();
    if (at === null) throw new Error(`the app did not send ${arg(call, 'instant').split(' after ')[1]} within 1 h`);
    to = at + spec.ms;
  }
  if (clock.now() > to) throw new Error(`S is at ${iso(clock.now())}, past ${iso(to)}`);
  await clock.advanceTo(to);
});

// 51: the app is launched
defineStep(51, async (world) => {
  await world.launch();
});

// 52: the app is launched showing {position} at map zoom {zoom}
defineStep(52, async (world, call) => {
  const at = position(arg(call, 'position'));
  const zoom = num(arg(call, 'zoom'));
  let format: typeof import('../../src/data/settings-format.ts');
  try {
    format = await import('../../src/data/settings-format.ts');
  } catch (error) {
    throw new Error(
      `the format of the stored settings cannot be loaded (web/src/data/settings-format.ts, D4.6): ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  // The last view as the app itself stores it; `Start at` is `Last view` unless the scenario stored another.
  await world.storage.setEntries(format.toEntries({}, { lastView: { lat: at.lat, lon: at.lon, zoom } }));
  await world.launch();
});

// 53: the user reloads the page
defineStep(53, async (world) => {
  await world.reload();
});

// 54: the app is closed
defineStep(54, async (world) => {
  await world.close();
});

// 79: the user taps {target}( in {target})
defineStep(79, async (world, call) => {
  const [first, second] = args(call, 'target');
  const target = world.target(first as string);
  const within = second === undefined ? undefined : world.target(second);
  let locator = await world.one(target, within);
  // A line that holds one link is tapped on the link's text.
  const link = locator.locator('a');
  const inControl = await locator.evaluate(
    (element) => element.closest('a, button, [role="button"], [role="link"]') !== null,
  );
  if (!inControl && (await link.count()) === 1) locator = link;
  const where = await world.dom(locator, 'tapPoint');
  if ('blocked' in where) throw new Error(`${targetText(target)} cannot be tapped: ${where.blocked}`);
  // σ for `#location-button` and a search result or a part of it.
  const ids = await world.dom(locator, 'testIds');
  if (ids.some((id) => id === 'location-button' || /^search-result-\d+$/.test(id))) world.requestSettle();
  await world.tapAt(where.x, where.y);
});

// 100: {target} is( not) shown
defineStep(100, async (world, call) => {
  const target = world.target(arg(call, 'target'));
  const not = optionals(call)[0] === true;
  const found = await world.el(target).all();
  let shown = 0;
  for (const element of found) if (await world.dom(element, 'shown')) shown++;
  if (not) {
    if (shown > 0) throw new Error(`${targetText(target)} is shown`);
    return;
  }
  if (shown === 0) throw new Error(`${targetText(target)} is ${found.length === 0 ? 'not on the screen' : 'hidden'}`);
  if (shown > 1) throw new Error(`${targetText(target)} is shown ${shown} times: a target is unique (3.2)`);
});

// 102: {target} shows {text}( {text-tolerance})
defineStep(102, async (world, call) => {
  const tolerance = args(call, 'text-tolerance')[0];
  await world.text.expect(
    world.target(arg(call, 'target')),
    world.written(arg(call, 'text')),
    tolerance === undefined ? null : textTolerance(tolerance),
  );
});
