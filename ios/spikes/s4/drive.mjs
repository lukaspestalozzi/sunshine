// S4, close and return, on both runners: which way of saving brings the app's state back after the
// system ended it, and what makes a start a launch, as after the user's close (step 54).
import { drive } from '../shared/rig.mjs';

const APPS = [
  { app: 'activity', bundle: 'com.sunshine.spike.activity', icon: 'SpikeActivity' },
  { app: 'storage', bundle: 'com.sunshine.spike.storage', icon: 'SpikeStorage' },
];

await drive('S4', import.meta.url, async (rig) => {
  await Promise.all([rig.boot('iPhone-17'), rig.build()]);
  await rig.install();
  rig.bundle = APPS[0].bundle;
  await rig.startHands();

  /** Counts up in the running app; its count is then at least 1. */
  const add = async () => {
    const { count } = await rig.app('add');
    if (count < 1) throw new Error('the app did not count');
    return count;
  };
  /** To the Home Screen, as a user leaves an app; then time for the system to save the scene. */
  const leave = async (one) => {
    const from = rig.events.length;
    await rig.hands('home');
    if (one.app === 'activity') await rig.event('saved', from, 8);
    await rig.sleep(2000);
  };
  const end = async (one) => {
    await rig.simctl('terminate', rig.device, one.bundle);
    if (!(await rig.appEnds(5))) throw new Error('the app did not end');
  };
  /** The count that a start from the icon shows; the view may set it after its first message. */
  const fromIcon = async (one) => {
    const hello = await rig.launchFromIcon(one.icon);
    await rig.sleep(500);
    const { count } = await rig.app('count');
    return { count, session: hello.session };
  };

  for (const one of APPS) {
    rig.bundle = one.bundle;
    await rig.part(`${one.app}: a kill in the background`, async () => {
      await rig.launchApp();
      let returned = 0;
      let sameSession = 0;
      let session = rig.peers.app.hello.session;
      const series = await rig.series(`${one.app} background kill`, 10, async () => {
        if (!rig.peers.app) await rig.launchApp();
        const before = await add();
        await leave(one);
        await end(one);
        const after = await fromIcon(one);
        rig.log(`count ${before}, after the return ${after.count}; session ${session} then ${after.session}`);
        if (after.count === before) returned += 1;
        if (after.session === session) sameSession += 1;
        session = after.session;
      }, { giveUp: 4 });
      rig.line('background-kill', { app: one.app, tries: series.tries, returned, same_session: sameSession });
    });

    await rig.part(`${one.app}: scene destruction`, async () => {
      let gone = 0;
      let refused = 0;
      let refusal = '';
      const series = await rig.series(`${one.app} destruction`, 10, async () => {
        if (!rig.peers.app) await rig.launchApp();
        await add();
        // The state is saved first, so that there is something to forget.
        await leave(one);
        await rig.must('xcrun', ['simctl', 'launch', rig.device, one.bundle]);
        await rig.sleep(1000);
        const answer = await rig.app('destroy', {}, 10).catch((error) => ({ refusal: `no answer: ${error.message}` }));
        // An app that is gone before it answers was not refused by the system.
        if (answer.refusal && !answer.refusal.startsWith('no answer')) refused += 1;
        refusal = answer.refusal || refusal;
        await end(one);
        const after = await fromIcon(one);
        if (after.count === 0) gone += 1;
      }, { giveUp: 4 });
      rig.line('destruction', { app: one.app, tries: series.tries, gone, refused, refusal: refusal.slice(0, 300) });
    });

    // What the counter does without the request and without the flag. Neither decides anything:
    // they say which kills and which starts keep the state (steps 58 and 59).
    await rig.part(`${one.app}: the same without the request`, async () => {
      let returned = 0;
      const series = await rig.series(`${one.app} foreground kill`, 5, async () => {
        if (!rig.peers.app) await rig.launchApp();
        const before = await add();
        await leave(one);
        await rig.must('xcrun', ['simctl', 'launch', rig.device, one.bundle]);
        await rig.sleep(1000);
        await end(one);
        if ((await fromIcon(one)).count === before) returned += 1;
      }, { giveUp: 2 });
      rig.line('foreground-kill', { app: one.app, tries: series.tries, returned });
    });
    await rig.part(`${one.app}: the same without the flag`, async () => {
      let returned = 0;
      const series = await rig.series(`${one.app} start by simctl`, 5, async () => {
        if (!rig.peers.app) await rig.launchApp();
        const before = await add();
        await leave(one);
        await end(one);
        await rig.launchApp();
        await rig.sleep(500);
        if ((await rig.app('count')).count === before) returned += 1;
      }, { giveUp: 2 });
      rig.line('simctl-start', { app: one.app, tries: series.tries, returned });
    });

    await rig.part(`${one.app}: the launch flag`, async () => {
      let gone = 0;
      const series = await rig.series(`${one.app} launch flag`, 10, async () => {
        if (!rig.peers.app) await rig.launchApp();
        await add();
        await leave(one);
        await end(one);
        await rig.launchApp(['--discard-restoration']);
        await rig.sleep(500);
        if ((await rig.app('count')).count === 0) gone += 1;
      }, { giveUp: 4 });
      rig.line('discard-flag', { app: one.app, tries: series.tries, gone });
    });

    await rig.part(`${one.app}: the app switcher`, async () => {
      let closed = 0;
      let survived = 0;
      let way = null;
      const series = await rig.series(`${one.app} switcher`, 5, async (index) => {
        if (!rig.peers.app) await rig.launchApp();
        const before = await add();
        await leave(one);
        way = await closeInSwitcher(rig, one, index === 0, way);
        if (!way) throw new Error('the swipe did not close the app');
        closed += 1;
        const after = await fromIcon(one);
        rig.log(`count ${before}, after the user's close ${after.count}`);
        if (after.count === before) survived += 1;
      }, { giveUp: 2 });
      rig.line('switcher', { app: one.app, tries: series.tries, closed, survived, way });
    });
    if (rig.peers.app) await rig.simctl('terminate', rig.device, one.bundle);
  }
});

/**
 * The user's close: a drag from the bottom edge that rests opens the app switcher; then the app's
 * card goes up, in the first way that ends the process. Answers the way, or null.
 */
async function closeInSwitcher(rig, one, first, known) {
  const card = { in: 'board', has: `card:${one.bundle}` };
  await rig.hands('drag', { in: 'board', x: 201, y: 870, toX: 201, toY: 520, press: 0.05, velocity: 'slow', hold: 1.5 });
  const seen = await rig.hands('wait', { ...card, seconds: 5 });
  if (first) {
    await rig.shot(`switcher-${one.app}`);
    await rig.tree(`switcher-${one.app}`, { in: 'board' });
  }
  let used = null;
  if (seen.exists) {
    const [x, y, width, height] = seen.frame;
    const middle = Math.min(Math.max(x + width / 2, 40), 362);
    const ways = {
      'fast swipe': () => rig.hands('swipe', { ...card, to: 'up', velocity: 'fast' }),
      flick: () => rig.hands('drag', { in: 'board', x: middle, y: y + height * 0.6, toX: middle, toY: 20, press: 0.02, velocity: 'speed', speed: 3000, hold: 0 }),
      'slow drag': () => rig.hands('drag', { in: 'board', x: middle, y: y + height * 0.8, toX: middle, toY: 5, press: 0.1, velocity: 'default', hold: 0 }),
    };
    for (const [way, swipe] of Object.entries(ways)) {
      if (known && way !== known) continue;
      if (!(await rig.hands('wait', { ...card, seconds: 1 })).exists) break;
      await swipe();
      if (await rig.appEnds(4)) {
        used = way;
        break;
      }
    }
  } else rig.log('the app switcher shows no card of the app');
  await rig.hands('home');
  await rig.sleep(1000);
  return used;
}
