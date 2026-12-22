// S2, pixels: which way of reading the screen gives the colours that were drawn, exactly.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { drive, stats } from '../shared/rig.mjs';
import { readPng } from './png.mjs';

const APP = 'com.sunshine.spike.pixels';
const SRGB = '/System/Library/ColorSync/Profiles/sRGB Profile.icc';

await drive('S2', import.meta.url, async (rig) => {
  await Promise.all([rig.boot('iPhone-17'), rig.build({ action: 'build' })]);
  await measure(rig);
  await rig.part('the iPad', async () => {
    await rig.simctl('shutdown', rig.device);
    await rig.boot('iPad-A16');
    await measure(rig);
  });
});

async function measure(rig) {
  const device = rig.type;
  await rig.install();
  await rig.launchApp([], APP);
  await rig.sleep(3000);
  const { samples, scale } = await rig.app('samples');
  if (samples.length === 0) throw new Error('the app has drawn nothing yet');
  rig.log(`${samples.length} samples at ${scale} px a pt`);
  await rig.shot(`screen-${device}`);

  for (const method of ['context', 'renderer', 'layer']) {
    await rig.part(`${device}, in-process by ${method}`, async () => {
      const screens = await rig.series(`${device} ${method}`, 20, () => rig.app('read', { method, whole: true }), { giveUp: 3 });
      const areas = await rig.series(`${device} ${method}, an area`, 20, () => rig.app('read', { method, whole: false }), { giveUp: 3 });
      const last = screens.values.at(-1);
      if (!last) throw new Error('no read worked');
      rig.line('in-process', {
        device, method, ...compare(rig, samples, last.colours), ...stats(screens.values.map((read) => read.ms_drawn)),
        area_ms: stats(areas.values.map((read) => read.ms_drawn)).median_ms, space: last.space, drawn: last.drawn, size: last.size,
      });
    });
  }
  await rig.part(`${device}, from the host`, async () => {
    let shown = [];
    let raw = [];
    const shots = await rig.series(`${device} screenshot`, 10, async () => {
      const start = Date.now();
      const file = await rig.shot(`host-${device}`);
      const converted = join(rig.out, `host-${device}-srgb.png`);
      await rig.must('sips', ['--matchTo', SRGB, file, '--out', converted]);
      const png = readPng(readFileSync(converted));
      const ms = Date.now() - start;
      shown = samples.map(({ x, y }) => png.at(x, y));
      if (raw.length === 0) {
        const unconverted = readPng(readFileSync(file));
        raw = samples.map(({ x, y }) => unconverted.at(x, y));
        await rig.run('sips', ['-g', 'profile', '-g', 'bitsPerSample', '-g', 'space', file]);
      }
      return ms;
    }, { giveUp: 3 });
    if (shown.length === 0) throw new Error('no screenshot could be read');
    rig.line('host-raw', { device, ...compare(rig, samples, raw) });
    rig.line('host-screenshot', { device, ...compare(rig, samples, shown), ...stats(shots.values) });
  });
}

/** The largest difference of a channel, over every sample but the blended one, and what is off. */
function compare(rig, samples, colours) {
  const difference = (index) => Math.max(...samples[index].rgb.map((part, channel) => Math.abs(part - colours[index][channel])));
  const judged = samples.map((_, index) => index).filter((index) => samples[index].kind !== 'blend');
  const off = judged.filter((index) => difference(index) > 0);
  for (const index of off) rig.log(`${samples[index].name}: drew ${samples[index].rgb}, read ${colours[index]}`);
  const map = judged.filter((index) => ['map', 'edge'].includes(samples[index].kind));
  const blend = samples.findIndex((sample) => sample.kind === 'blend');
  return {
    samples: judged.length, exact: judged.length - off.length, max_diff: Math.max(...judged.map(difference)),
    // Not in the image at all is more than a few steps off.
    map_in_image: map.every((index) => difference(index) <= 24),
    blend_diff: blend < 0 ? null : difference(blend),
  };
}
