// One command of the lock's test: takes the worktree's lock <times> times and, while it holds it,
// creates a marker that only one holder may have at a time; exits 3 when another holder has it.

import { rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { acquireLock } from '../../run.mjs';

const [android, times] = process.argv.slice(2);
const marker = path.join(android, 'held');
for (let i = 0; i < Number(times); i++) {
  const release = await acquireLock(android, { label: `contender ${process.pid}`, pollMs: 1, log: () => {} });
  try {
    writeFileSync(marker, `${process.pid}\n`, { flag: 'wx' });
  } catch {
    process.exit(3);
  }
  await new Promise((resolve) => setTimeout(resolve, 1));
  rmSync(marker);
  release();
}
