// The site's stored data (openspec/STEPS.md 4.5, D5.5): what is stored before a launch, what the
// app has stored, and storage that fails. Package 02 wrote the `localStorage` entries that step 52
// needs; package 07 owns the file and writes the rest.

import { unwritten } from './unwritten.ts';
import type { World, WorldPart } from './world.ts';

export interface Storage extends WorldPart {
  /** Writes entries of the origin's `localStorage`, on the harness's blank page: before a launch (steps 33
   *  and 52). An entry that exists is replaced; the others stay. */
  setEntries(entries: Readonly<Record<string, string>>): Promise<void>;
  /** Every entry of the origin's `localStorage` now. */
  entries(): Promise<Record<string, string>>;
  /** Step 42: the site's data is cleared. */
  clear(): Promise<void>;
}

export function createStorage(world: World): Storage {
  return {
    async setEntries(entries) {
      const page = await world.blank();
      await page.evaluate((all) => {
        for (const [key, value] of Object.entries(all)) window.localStorage.setItem(key, value);
      }, entries);
    },
    async entries() {
      const page = await world.blank();
      return page.evaluate(() => {
        const out: Record<string, string> = {};
        for (let i = 0; i < window.localStorage.length; i++) {
          const key = window.localStorage.key(i);
          if (key !== null) out[key] = window.localStorage.getItem(key) ?? '';
        }
        return out;
      });
    },
    clear: unwritten('storage (clearing the data)', '07'),
  };
}
