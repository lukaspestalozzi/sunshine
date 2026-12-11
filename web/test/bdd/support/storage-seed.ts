/**
 * Step 33's rows (and those of steps 35 and 52) into the seed of the seam contract (StorageSeed):
 * `Last view` as `<lat>, <lon>, <zoom>`, every other row as written.
 */
import type { StorageSeed } from '../../../src/e2e/test-api';
import { RE, parseN, parsePosition } from './params';
import type { ScenarioWorld } from './world';

export function addSettings(w: ScenarioWorld, rows: { setting: string; value: string }[]): void {
  const seed: StorageSeed = (w.storage.seed ??= {});
  const settings = (seed.settings ??= []);
  for (const r of rows) {
    let value = r.value;
    if (r.setting === 'Last view' && value !== 'unreadable') {
      const m = new RegExp(`^(.+) at map zoom (${RE.N})$`).exec(value);
      if (!m) throw new Error(`Last view "${value}" is not "{position} at map zoom {zoom}"`);
      const pos = parsePosition(m[1]!);
      value = `${pos.lat}, ${pos.lon}, ${parseN(m[2]!)}`;
    }
    settings.push({ setting: r.setting, value });
  }
}
