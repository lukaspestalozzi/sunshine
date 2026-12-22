// S3, location: whether the system's own permission dialog, its switch for the precise location
// and simctl's privacy commands can be used, on both runners.
import { drive, stats } from '../shared/rig.mjs';

const APP = 'com.sunshine.spike.where';
const ACCESS = { none: 0, denied: 2, whenInUse: 4 };
const BUTTONS = [['Allow Once', ACCESS.whenInUse], ['While Using', ACCESS.whenInUse], ['Don', ACCESS.denied]];
const PRECISE = 'Precise';

await drive('S3', import.meta.url, async (rig) => {
  const privacy = (command) => rig.must('xcrun', ['simctl', 'privacy', rig.device, command, 'location', APP]);
  /** The app, started anew, that has asked: the dialog as Hands sees it. */
  const ask = async ({ reset = true } = {}) => {
    if (reset) await privacy('reset');
    await rig.launchApp();
    await rig.sleep(1000);
    await rig.app('ask');
    const alert = await rig.hands('wait', { in: 'board', type: 'alert', seconds: 10 });
    if (!alert.exists) throw new Error('no dialog within 10 s');
    return alert;
  };
  const press = async (label) => {
    const button = await rig.hands('touch', { in: 'board', type: 'button', has: label });
    if (!button.exists) throw new Error(`the dialog has no button ${label}`);
  };
  /** The app's state once `good` holds, or the last one after `seconds`. */
  const state = async (good, seconds = 8) => {
    const end = Date.now() + (rig.hurry ? 200 : seconds * 1000);
    let now = await rig.app('state');
    while (!good(now) && Date.now() < end) {
      await rig.sleep(300);
      now = await rig.app('state');
    }
    return now;
  };
  const expectAccess = async (access, accuracy) => {
    const now = await state((one) => one.access === access && (accuracy === undefined || one.accuracy === accuracy));
    if (now.access !== access) throw new Error(`access is ${now.access}, not ${access}`);
    if (accuracy !== undefined && now.accuracy !== accuracy) throw new Error(`accuracy is ${now.accuracy}, not ${accuracy}`);
    return now;
  };

  await Promise.all([rig.boot('iPhone-17'), rig.build()]);
  await rig.install();
  rig.bundle = APP;
  await rig.startHands();

  // The dialog of the first run had neither a map nor the switch on it, and the simulator had no
  // position: the scenarios always give it one.
  await rig.must('xcrun', ['simctl', 'location', rig.device, 'set', '46.6863,7.8632']);

  let dialogTree = '';
  await rig.part('the dialog on a fresh simulator', async () => {
    const alert = await ask({ reset: false });
    await rig.sleep(1500);
    await rig.shot('dialog');
    dialogTree = await rig.tree('dialog-tree', { in: 'board' });
    const { elements } = await rig.hands('snapshot', { in: 'board' });
    const near = elements.filter((element) => inside(element.frame, alert.frame) && (element.label || element.identifier));
    for (const element of near) rig.log(`in the dialog: ${JSON.stringify(element)}`);
    rig.line('dialog-content', {
      label: alert.label, frame: alert.frame, buttons: near.filter((element) => element.type === 'button').map((element) => element.label),
      precise_in_tree: new RegExp(PRECISE, 'i').test(dialogTree),
    });
    await press('While Using');
    await expectAccess(ACCESS.whenInUse);
  });

  await rig.part('the dialog 20 times', async () => {
    const series = await rig.series('dialog', 20, async (index) => {
      const [label, access] = BUTTONS[index % BUTTONS.length];
      await ask();
      await press(label);
      await expectAccess(access);
    }, { giveUp: 5 });
    rig.line('dialog', { tries: series.tries, worked: series.values.length });
  });

  await rig.part('the dialog’s Precise', async () => {
    // Where the switch may be: an element with the word, else places on the dialog's map, which
    // lies between the texts and the first button.
    const places = ['label', 'top left', 'top right', 'bottom left', 'middle'];
    const once = async (place) => {
      const alert = await ask();
      await rig.sleep(800);
      if (place === 'label') {
        const seen = await rig.hands('touch', { in: 'board', has: PRECISE });
        if (!seen.exists) throw new Error('no element with "Precise"');
      } else {
        const [x, y] = await onMap(rig, alert, place);
        await rig.hands('tap', { in: 'board', x, y });
      }
      await rig.sleep(500);
      await rig.shot(`precise-${place}`);
      await press('While Using');
      await expectAccess(ACCESS.whenInUse, 1);
    };
    let place = null;
    for (const candidate of places) {
      const first = await rig.series(`Precise at the ${candidate}`, 1, () => once(candidate));
      if (first.lost === 0 && first.tries === 1) {
        place = candidate;
        break;
      }
      // Leave no dialog behind for the next candidate.
      await rig.series('close the dialog', 1, () => press('Don'));
    }
    if (!place) return rig.line('precise-in-alert', { tries: places.length, worked: 0, place });
    const series = await rig.series('Precise', 20, () => once(place), { giveUp: 3 });
    rig.line('precise-in-alert', { tries: series.tries, worked: series.values.length, place });
  });

  await rig.part('Precise in Settings', async () => {
    const settings = { bundle: 'com.apple.Preferences' };
    await privacy('grant');
    await rig.launchApp();
    /** Taps a row of a list in Settings, which scrolls until the row is there. */
    const row = async (name) => {
      for (let page = 0; page < 6; page += 1) {
        const seen = await rig.hands('wait', { ...settings, type: 'button', is: name, seconds: 1 });
        if (seen.exists && seen.hittable) return rig.hands('touch', { ...settings, type: 'button', is: name });
        await rig.hands('drag', { ...settings, x: 200, y: 700, toX: 200, toY: 250, velocity: 'fast' });
      }
      throw new Error(`Settings shows no row "${name}"`);
    };
    const ways = {
      // The app's own link to its page; iOS 27.2 opened the front page of Settings instead.
      link: () => rig.app('settings'),
      list: async () => {
        await rig.must('xcrun', ['simctl', 'launch', '--terminate-running-process', rig.device, settings.bundle]);
        await row('Apps');
        await row('SpikeWhere');
      },
    };
    const change = async (way) => {
      // The app is in front first: in the background it is suspended and answers nothing.
      await rig.must('xcrun', ['simctl', 'launch', rig.device, APP]);
      await rig.sleep(500);
      const accuracy = 1 - (await rig.app('state')).accuracy;
      const start = Date.now();
      await ways[way]();
      // The row "Location" of the app's page: which kind of element it is differs by the system.
      let kind = null;
      for (const type of ['button', 'cell', 'any']) {
        const seen = await rig.hands('wait', { ...settings, has: 'Location', type, seconds: 2 });
        if (seen.exists && seen.hittable) {
          kind = type;
          break;
        }
      }
      if (!kind) throw new Error('the app’s page in Settings shows no row "Location"');
      await rig.hands('touch', { ...settings, has: 'Location', type: kind });
      const toggle = await rig.hands('wait', { ...settings, type: 'switch', has: PRECISE, seconds: 5 });
      if (!toggle.exists) throw new Error('Settings shows no switch "Precise"');
      // The switch itself is at the row's right end.
      const [x, y, width, height] = toggle.frame;
      await rig.hands('tap', { ...settings, x: x + width - 30, y: y + height / 2 });
      const ms = Date.now() - start;
      // Back to the app without a new start, to hear what it was told.
      await rig.must('xcrun', ['simctl', 'launch', rig.device, APP]);
      await rig.sleep(500);
      if (!rig.peers.app) await rig.nextHello('app', 20);
      await expectAccess(ACCESS.whenInUse, accuracy);
      return ms;
    };
    let way = null;
    for (const candidate of Object.keys(ways)) {
      const first = await rig.series(`Precise in Settings by the ${candidate}`, 1, () => change(candidate));
      await rig.tree(`settings-tree-${candidate}`, settings);
      if (first.lost === 0 && first.tries === 1) {
        way = candidate;
        break;
      }
    }
    if (!way) return rig.line('precise-in-settings', { ...stats([]), tries: Object.keys(ways).length, worked: 0, way });
    const series = await rig.series('Precise in Settings', 10, () => change(way), { giveUp: 3 });
    rig.line('precise-in-settings', { ...stats(series.values), tries: series.tries, worked: series.values.length, way });
  });

  await rig.part('privacy while the app runs', async () => {
    const wanted = { revoke: ACCESS.denied, grant: ACCESS.whenInUse, reset: ACCESS.none };
    for (const command of ['revoke', 'grant', 'reset']) {
      let ended = 0;
      let told = 0;
      const series = await rig.series(`${command} while running`, 5, async () => {
        await privacy(command === 'grant' ? 'reset' : 'grant');
        await rig.launchApp();
        await rig.sleep(1000);
        await privacy(command);
        if (await rig.appEnds(4)) ended += 1;
        else if ((await state((now) => now.access === wanted[command], 4)).access === wanted[command]) told += 1;
      }, { giveUp: 2 });
      rig.line('privacy-running', { command, tries: series.values.length, ended, told });
    }
  });
  await rig.part('privacy before the start', async () => {
    const wanted = { revoke: ACCESS.denied, grant: ACCESS.whenInUse, reset: ACCESS.none };
    for (const command of ['revoke', 'grant', 'reset']) {
      const series = await rig.series(`${command} before the start`, 3, async () => {
        await rig.simctl('terminate', rig.device, APP);
        await privacy(command);
        const { hello } = await rig.launchApp();
        if (hello.access !== wanted[command]) throw new Error(`access is ${hello.access} at the start`);
      });
      rig.line('privacy-before-start', { command, tries: series.tries, worked: series.values.length });
    }
  });
  await rig.part('Allow Once at the next launch', async () => {
    let again = 0;
    const seen = [];
    const series = await rig.series('Allow Once', 5, async () => {
      await ask();
      await press('Allow Once');
      await expectAccess(ACCESS.whenInUse);
      await rig.simctl('terminate', rig.device, APP);
      await rig.sleep(2000);
      const { hello } = await rig.launchApp();
      seen.push(hello.access);
      if (hello.access === ACCESS.none) again += 1;
    }, { giveUp: 3 });
    rig.line('allow-once', { tries: series.values.length, asked_again: again, access_at_next_launch: seen });
  });
});

function inside([x, y, width, height], [left, top, wide, high]) {
  return x >= left - 1 && y >= top - 1 && x + width <= left + wide + 1 && y + height <= top + high + 1;
}

/** A point on the dialog's map: below the last text, above the first button. */
async function onMap(rig, alert, place) {
  const [left, top, width, height] = alert.frame;
  const { elements } = await rig.hands('snapshot', { in: 'board' });
  const within = elements.filter((element) => inside(element.frame, alert.frame));
  const buttons = within.filter((element) => element.type === 'button').map((element) => element.frame[1]);
  const texts = within.filter((element) => element.type === 'text' && element.frame[1] < Math.min(...buttons));
  const from = Math.max(top, ...texts.map(({ frame }) => frame[1] + frame[3]));
  const to = Math.min(top + height, ...buttons);
  rig.log(`the dialog's map may lie from ${from} to ${to} pt`);
  if (to - from < 60) throw new Error(`no room for a map between the texts and the buttons (${Math.round(to - from)} pt)`);
  const across = { 'top left': 60, 'bottom left': 60, 'top right': width - 60, middle: width / 2 }[place];
  const down = { 'top left': from + 26, 'top right': from + 26, 'bottom left': to - 26, middle: (from + to) / 2 }[place];
  return [left + across, down];
}
