// S6, timing noise: the reference loop, built Release, ten times each on the simulator of this
// runner. Three runners do the same (the workflow's copies); `linux.json` holds the same works on
// the generation's Linux machine.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { drive } from '../shared/rig.mjs';

const APP = 'com.sunshine.spike.timing';

await drive('S6', import.meta.url, async (rig) => {
  const linux = JSON.parse(readFileSync(join(rig.folder, 'linux.json'), 'utf8')).works;
  const tiles = resolve(rig.folder, '..', '..', '..', 'spec', 'testdata', 'mapterhorn');
  await rig.libwebp();
  await Promise.all([rig.boot('iPhone-17'), rig.build({ configuration: 'Release', action: 'build' })]);
  await rig.install('Release');
  await rig.launchApp([], APP);
  // The simulator goes on working for a while after its boot; the jobs of D7.1 will meet that too,
  // but the spike is about the runner.
  await rig.sleep(30_000);

  await rig.part('ten runs of each work', async () => {
    const from = rig.events.length;
    await rig.app('measure', { folder: tiles, runs: 10 });
    await rig.event('done', from, Math.max(60, rig.left() - 60)).catch((error) => rig.log(error.message));
    const results = rig.events.slice(from).filter((event) => event.event === 'measured').map((event) => JSON.parse(event.line));
    for (const { what, ...line } of results) {
      const known = linux[what];
      rig.line(what, { ...line, linux_ms: known.median_ms, same_result: Math.abs(known.check - line.check) <= Math.abs(known.check) * 1e-6 });
    }
    if (results.length < Object.keys(linux).length) throw new Error(`only ${results.length} works were measured`);
  });
});
