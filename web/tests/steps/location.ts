// The steps of location (openspec/STEPS.md 6.4: 25 to 29, 31, 32, 203, 205, 206). Package 07.
//
// They drive and read the stand-ins for `navigator.geolocation` and `navigator.permissions`
// (`harness/page/geolocation.ts`, `harness/page/permissions.ts`) through `world.location`, which
// keeps the device's side over the scenario's page loads (4.4). Every one takes no S; none waits.

import type { Instant } from '../../src/core/types.ts';
import { iso } from '../harness/idle.ts';
import type { Access, PromptAnswer } from '../harness/location.ts';
import {
  accuracy,
  alternatives,
  angle,
  arg,
  args,
  count,
  countHolds,
  duration,
  instant,
  optionals,
  position,
  text,
  wallInstant,
} from '../harness/params.ts';
import { defineStep } from '../harness/registry.ts';
import type { World } from '../harness/world.ts';

/** 4.4 and step 27: the accuracy of a reported position where the step gives none. */
const DEFAULT_ACCURACY_M = 10;

/** An `{instant}` (3.2) as an instant of S: elapsed time from the scenario's start, a time of the app's zone
 *  (CLOCK-1), or a duration after a request that has been sent. */
export function instantOf(world: World, raw: string): Instant {
  const spec = instant(raw);
  if (spec.kind === 'elapsed') return world.clock.startOfScenario() + spec.ms;
  if (spec.kind === 'datetime') {
    return wallInstant(spec.at.date, spec.at.time, world.device.appZone ?? world.device.zone);
  }
  const sent = world.requests.find(spec.request)?.sentAt;
  if (sent === undefined) throw new Error(`"${raw}": that request has not been sent`);
  return sent + spec.ms;
}

// 25: location is switched on/off on the device
// The switch of the device. Off: a running request for positions gets POSITION_UNAVAILABLE at once and at
// its start (D9 gap 9), a watch stays and gets positions again once the switch is on; a position that the
// device reports while it is off reaches nothing.
defineStep(25, async (world, call) => {
  await world.location.setSwitchedOn(alternatives(call)[0] === 'on');
});

// 26: the app's location access is {access}
// Before the launch, the access that the browser remembers for the site; after it, a change made outside the
// app, which the page sees as the permission's `change` event. On the web `precise` and `approximate` are
// both `granted` (SITE-5); `refused` is a refusal that the browser does not remember (`prompt`: it asks
// again); `refused for good` is one that it remembers (`denied`). A running request ends with
// PERMISSION_DENIED when access is withdrawn, and a request that waits at the prompt starts when it is granted.
defineStep(26, async (world, call) => {
  const access = arg(call, 'access');
  const web: readonly string[] = ['not decided', 'precise', 'approximate', 'refused', 'refused for good'];
  if (!web.includes(access)) throw new Error(`the access \`${access}\` exists on iOS only (openspec/STEPS.md 3.3)`);
  await world.location.setAccess(access as Access);
});

// 27: the device reports the position {position}( {accuracy})
// At S, with the accuracy given or 10 m. It reaches every running request for positions of the page and
// becomes the device's last known position; with no running request it only becomes the last known one.
// `without an accuracy` exists for the apps only: a browser's position always has one.
defineStep(27, async (world, call) => {
  const at = position(arg(call, 'position'));
  const written = args(call, 'accuracy')[0];
  const metres = written === undefined ? DEFAULT_ACCURACY_M : accuracy(written);
  if (metres === null)
    throw new Error('a browser reports every position with an accuracy: `without an accuracy` is for the apps');
  await world.location.report(at, metres);
});

// 28: the device's last known position is {position}, received {duration} ago
// Before the launch, with an accuracy of 10 m and that long before S as its timestamp. A request reaches it
// only where its `maximumAge` allows (a browser's cached position); with the default of 0 never.
defineStep(28, async (world, call) => {
  const at = position(arg(call, 'position'));
  world.location.setLastKnown(at, DEFAULT_ACCURACY_M, world.clock.now() - duration(arg(call, 'duration')));
});

// 29: the user {answer} in the location permission dialog
// Answers the prompt that is open (4.4); fails when none is. Allowing (precise or approximate: one on the web)
// grants access, which the browser remembers over reloads (SITE-5); `refuses for good` is a refusal that it
// remembers; `refuses` and `closes the prompt without deciding` answer the waiting requests with
// PERMISSION_DENIED and leave access not decided, so the browser asks again. `allows access once` is iOS's.
defineStep(29, async (world, call) => {
  const answers: Readonly<Record<string, PromptAnswer>> = {
    'allows precise access': 'granted',
    'allows approximate access': 'granted',
    refuses: 'dismissed',
    'refuses for good': 'denied',
    'closes the prompt without deciding': 'dismissed',
  };
  const written = arg(call, 'answer');
  const answer = answers[written];
  if (answer === undefined) throw new Error(`the answer \`${written}\` exists on iOS only (openspec/STEPS.md 3.3)`);
  await world.location.answerPrompt(answer);
});

// 31: the location/notification permission dialog is( not) shown( with the text {text})
// The location prompt is open from the page's first request for a position while access is not decided until
// step 29 answers it (4.4); a page that is not running shows none. The website never asks for notifications,
// so no notification dialog is ever shown; the browser's prompt has no text of the website, so `with the
// text` never holds on the web.
defineStep(31, async (world, call) => {
  const which = alternatives(call)[0];
  const [not, withText] = optionals(call);
  const shown = which === 'location' ? await world.location.promptOpen() : false;
  if (not === true) {
    if (shown) throw new Error(`the ${which} permission dialog is shown`);
    return;
  }
  if (!shown) throw new Error(`the ${which} permission dialog is not shown`);
  if (withText === true) {
    throw new Error(
      `the browser's permission prompt shows no text of the website, so not \`${text(arg(call, 'text'))}\` (that is iOS's purpose text)`,
    );
  }
});

// 32: the app is( not) receiving position updates
// Receiving: the page has a `watchPosition` that it has not cleared and that no refusal has ended, whether it
// waits at the prompt or runs. A `getCurrentPosition` is no request for updates.
defineStep(32, async (world, call) => {
  const not = optionals(call)[0] === true;
  const watches = (await world.location.requests()).filter((r) => r.kind === 'watch');
  if (not && watches.length > 0) throw new Error(`the app has ${watches.length} request(s) for positions running`);
  if (!not && watches.length === 0) throw new Error('the app has no request for positions running');
});

// 203: the device reports the heading {angle}
// From now on (D5.5, 4.6 item 7): every position carries it as `coords.heading`, and the window gets
// `deviceorientationabsolute` and `deviceorientation` with `alpha` = 360° − heading and `absolute` true, and
// `webkitCompassHeading` where the browser has it; a listener that the page adds later gets it once.
defineStep(203, async (world, call) => {
  const degrees = angle(arg(call, 'angle'));
  await world.location.setHeading(((degrees % 360) + 360) % 360);
});

// 205: the app's request for positions asks for the platform's highest accuracy
// The page has a running `watchPosition` (step 32) and one of them asks with `enableHighAccuracy: true`.
defineStep(205, async (world) => {
  const watches = (await world.location.requests()).filter((r) => r.kind === 'watch');
  if (watches.length === 0) throw new Error('the app has no request for positions running');
  if (!watches.some((r) => r.options.enableHighAccuracy === true)) {
    throw new Error(
      `the app's request for positions does not ask for the highest accuracy: its options are ${watches
        .map((r) => JSON.stringify(r.options))
        .join(', ')}`,
    );
  }
});

// 206: the app has taken {count} position/positions( between {instant} and {instant})
// The positions that the app's own code took and used, as it records them for the hook (4.6 item 8,
// `TestHook.positions().taken`), in the page load that runs now, with S in the range, both ends included.
defineStep(206, async (world, call) => {
  const wanted = count(arg(call, 'count'));
  const ranged = optionals(call)[0] === true;
  const from = ranged ? instantOf(world, arg(call, 'instant', 0)) : Number.NEGATIVE_INFINITY;
  const to = ranged ? instantOf(world, arg(call, 'instant', 1)) : Number.POSITIVE_INFINITY;
  const taken = world.running ? (await world.hook.positions()).taken : [];
  const inRange = taken.filter((p) => p.at >= from && p.at <= to);
  if (!countHolds(wanted, inRange.length)) {
    const list = inRange.map((p) => `${p.position.lat}, ${p.position.lon} at ${iso(p.at)}`).join('; ');
    throw new Error(
      `the app has taken ${inRange.length} position(s)${ranged ? ` between ${iso(from)} and ${iso(to)}` : ''}${list === '' ? '' : `: ${list}`}`,
    );
  }
});
