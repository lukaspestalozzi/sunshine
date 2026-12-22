// S1, links and Hands: real touches from outside, their time and whether any is lost, and whether
// Hands stays connected for 30 min. The other measurements run inside those 30 min.
import { drive, stats } from '../shared/rig.mjs';

const APP = 'com.sunshine.spike.links';
const HANDS_MINUTES = Number(process.env.SPIKE_HANDS_MINUTES ?? 30);
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const one = (values) => Math.round(Math.max(0, ...values) * 10) / 10;

await drive('S1', import.meta.url, async (rig) => {
  await Promise.all([rig.boot('iPhone-17'), rig.build()]);
  await rig.install();
  rig.bundle = APP;
  await rig.startHands();

  await rig.part('start of the app', async () => {
    const starts = await rig.series('launch', 10, async () => rig.launchApp());
    rig.line('launch-to-first-message', { ...stats(starts.values.map((start) => start.ms)), lost: starts.lost });
    const connects = stats(starts.values.map((start) => start.hello.connect_ms));
    rig.line('app-connect', { ...connects });
  });
  await rig.part('round trips', async () => {
    for (const end of ['app', 'hands']) {
      const trips = await rig.series(`ping ${end}`, 100, () => timed(() => rig[end]('ping')));
      rig.line(`${end}-round-trip`, { ...stats(trips.values), lost: trips.lost });
    }
  });
  await rig.part('fresh window', async () => {
    const windows = await rig.series('fresh window', 20, async () => (await rig.app('fresh')).window_ms);
    rig.line('fresh-window', { ...stats(windows.values), lost: windows.lost });
  });
  await rig.part('snapshots', async () => {
    let elements = 0;
    const snapshots = await rig.series('snapshot', 200, async () => {
      const start = Date.now();
      const answer = await rig.hands('snapshot');
      const ms = Date.now() - start;
      elements = answer.elements.length;
      const labels = answer.elements.filter((element) => element.identifier.startsWith('label-')).length;
      if (labels !== 120) throw new Error(`the snapshot has ${labels} of 120 labels`);
      return ms;
    });
    rig.line('snapshot', { ...stats(snapshots.values), n: snapshots.tries, lost: snapshots.lost, elements });
  });
  await rig.part('taps', async () => {
    const off = [];
    await rig.app('gestures');
    const taps = await rig.series('tap', 200, async (index) => {
      const target = [40 + (index % 9) * 40, 160 + (index % 11) * 35];
      const ms = await timed(() => rig.hands('tap', { x: target[0], y: target[1] }));
      const gesture = await only(rig);
      off.push(distance(gesture.start, target));
      return ms;
    }, { seconds: 480 });
    rig.line('tap', { ...stats(taps.values), n: taps.tries, lost: taps.lost, max_error_pt: one(off) });
  });
  await rig.part('drags', async () => {
    const ways = [{ velocity: 'default' }, { velocity: 'fast' }, { velocity: 'speed', speed: 2500 }];
    const seen = [];
    for (const way of ways) {
      const few = await dragSeries(rig, `drag ${JSON.stringify(way)}`, 5, way);
      const line = { way, ...stats(few.times), n: few.tries, lost: few.lost, max_error_pt: one(few.off) };
      rig.line('drag-way', line);
      if (few.lost === 0) seen.push(line);
    }
    seen.sort((a, b) => a.median_ms - b.median_ms);
    const way = seen[0]?.way ?? ways[1];
    const drags = await dragSeries(rig, 'drag', 200, way);
    rig.line('drag', { ...stats(drags.times), n: drags.tries, lost: drags.lost, max_error_pt: one(drags.off), way });
  });
  await rig.part('pinches', async () => {
    // Which element a pinch can be performed on: a view that lets touches through, or a bare
    // accessibility element.
    let kind = null;
    for (const candidate of ['view', 'element']) {
      const few = await pinchSeries(rig, `pinch on the ${candidate}`, 3, candidate);
      rig.line('pinch-anchor', { kind: candidate, n: few.tries, lost: few.lost, centre_error_pt: one(few.off) });
      if (few.lost === 0) {
        kind = candidate;
        break;
      }
    }
    const pinches = await pinchSeries(rig, 'pinch', 50, kind ?? 'view');
    rig.line('pinch', {
      ...stats(pinches.times), n: pinches.tries, lost: pinches.lost, centre_error_pt: pinches.off.length ? one(pinches.off) : null, anchor: kind,
    });
  });
  await rig.part('typing', async () => {
    await rig.hands('touch', { is: 'field' });
    const keyboard = await rig.hands('wait', { type: 'keyboard', seconds: 5 });
    rig.line('software-keyboard', { shown: keyboard.exists });
    await rig.shot('keyboard');
    const letters = 'abcdefghijklmnopqrstuvwxyz';
    const typed = await rig.series('type', 50, async (index) => {
      await rig.app('clear');
      const text = Array.from({ length: 12 }, (_, at) => letters[(index * 7 + at * 5) % 26]).join('');
      const ms = await timed(() => rig.hands('type', { text }));
      const field = await rig.app('field');
      if (field.text !== text) throw new Error(`typed ${text}, the field has ${field.text}`);
      return ms;
    }, { seconds: 300 });
    rig.line('type', { ...stats(typed.values), n: typed.tries, lost: typed.lost, letters: 12 });
    await rig.app('clear', { blur: true });
  });
  await rig.part(`Hands for ${HANDS_MINUTES} min`, async () => {
    const minutes = () => (Date.now() - rig.handsSince) / 60_000;
    let last = 'a ping';
    // One more action every 20 s, so that "alive" means that it still works.
    while (minutes() < HANDS_MINUTES && rig.left() > 20 && rig.peers.hands) {
      await rig.sleep(Math.min(20_000, Math.max(0, HANDS_MINUTES - minutes()) * 60_000));
      try {
        await rig.app('gestures');
        await rig.hands('tap', { x: 200, y: 340 });
        await only(rig);
        last = 'a tap';
      } catch (error) {
        rig.log(`while waiting: ${error.message}`);
      }
    }
    rig.line('hands-alive', {
      minutes: Math.floor(minutes() * 10) / 10, wanted: HANDS_MINUTES, starts: rig.handsRuns,
      connected: Boolean(rig.peers.hands), last,
    });
  });
});

async function timed(work) {
  const start = performance.now();
  await work();
  return performance.now() - start;
}

/** The one gesture that the app saw since the last question; anything else is a lost action. */
async function only(rig) {
  let gestures = [];
  // The last touch may still be on its way through the app's main thread.
  for (let look = 0; look < 10 && gestures.length === 0; look += 1) {
    gestures = (await rig.app('gestures')).gestures;
    if (gestures.length === 0) await rig.sleep(20);
  }
  if (gestures.length !== 1) throw new Error(`the app saw ${gestures.length} gestures instead of 1`);
  if (gestures[0].how !== 'up') throw new Error('the gesture was cancelled');
  return gestures[0];
}

/** Drags of 300 pt, up and down and to both sides, with a hold at the end so that nothing flings. */
async function dragSeries(rig, what, n, way) {
  const drags = [[200, 500, 200, 200], [200, 200, 200, 500], [50, 340, 350, 340], [350, 340, 50, 340]];
  const off = [];
  await rig.app('gestures');
  const series = await rig.series(what, n, async (index) => {
    const [x, y, toX, toY] = drags[index % drags.length];
    const ms = await timed(() => rig.hands('drag', { x, y, toX, toY, press: 0.02, hold: 0.05, ...way }));
    const gesture = await only(rig);
    off.push(distance(gesture.end, [toX, toY]));
    if (off.at(-1) > 10) throw new Error(`the drag ended at ${gesture.end} instead of ${toX}, ${toY}`);
    return ms;
  }, { seconds: 480 });
  return { ...series, times: series.values, off };
}

/** Pinches about points of the map; the error is that of the point halfway between the fingers. */
async function pinchSeries(rig, what, n, kind) {
  const off = [];
  await rig.app('gestures');
  const series = await rig.series(what, n, async (index) => {
    const at = [120 + (index % 5) * 40, 240 + (index % 4) * 50];
    const larger = index % 2 === 0;
    await rig.app('anchor', { x: at[0], y: at[1], size: 160, kind });
    const ms = await timed(() => rig.hands('pinch', { is: 'anchor', scale: larger ? 2 : 0.5, speed: larger ? 2 : -2 }));
    const gesture = await only(rig);
    if (gesture.fingers !== 2 || gesture.centres.length === 0) throw new Error(`the app saw ${gesture.fingers} fingers`);
    const errors = gesture.centres.map((centre) => distance(centre, at)).sort((a, b) => a - b);
    // The start decides about which point the map zooms; the middle value guards against a drift.
    off.push(Math.max(distance(gesture.centres[0], at), errors[errors.length >> 1]));
    return ms;
  }, { seconds: 300, giveUp: 10 });
  return { ...series, times: series.values, off };
}
