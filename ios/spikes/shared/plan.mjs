// The jobs that ios/spikes/run.txt asks for:
//   node ios/spikes/shared/plan.mjs [<file>]
// prints `jobs=…` (the workflow's matrix) and `spikes=…` (the spikes to decide), as GITHUB_OUTPUT
// takes them. A line is `<spike> <runner>`, such as `s1 xcode-27`; one that is no known pair, or
// that stands twice, fails.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COPIES, RUNNERS } from './decide.mjs';

export function plan(text) {
  const jobs = [];
  const seen = new Set();
  text.split('\n').forEach((row, index) => {
    const line = row.trim();
    if (line === '') return;
    const [name, runner, ...rest] = line.split(/\s+/);
    const spike = name.toUpperCase();
    if (name !== name.toLowerCase() || rest.length > 0 || !RUNNERS[spike]?.includes(runner)) {
      const known = Object.entries(RUNNERS).flatMap(([one, runners]) => runners.map((label) => `${one.toLowerCase()} ${label}`));
      throw new Error(`line ${index + 1}, "${line}", is no known pair; known are: ${known.join(', ')}`);
    }
    if (seen.has(line)) throw new Error(`line ${index + 1}, "${line}", stands twice`);
    seen.add(line);
    const copies = COPIES[spike] ?? 1;
    for (let copy = 1; copy <= copies; copy += 1) {
      jobs.push({ spike: name, runner, copy: copies > 1 ? `${copy}` : '', name: [name, runner, ...(copies > 1 ? [copy] : [])].join('-') });
    }
  });
  if (jobs.length === 0) throw new Error('the list is empty');
  return { jobs, spikes: [...new Set(jobs.map((job) => job.spike.toUpperCase()))] };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = process.argv[2] ?? join(import.meta.dirname, '..', 'run.txt');
  try {
    const { jobs, spikes } = plan(readFileSync(file, 'utf8'));
    console.log(`jobs=${JSON.stringify(jobs)}`);
    console.log(`spikes=${spikes.join(' ')}`);
  } catch (error) {
    console.error(`${file}: ${error.message}`);
    process.exit(1);
  }
}
