// run.txt as the workflow's matrix.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { plan } from '../shared/plan.mjs';

const spikes = join(import.meta.dirname, '..');

test('run.txt is a list that the workflow takes', () => {
  assert.doesNotThrow(() => plan(readFileSync(join(spikes, 'run.txt'), 'utf8')));
});

test('every pair of D6.9 is known; S6 becomes three jobs', () => {
  const all = ['s1 xcode-27', 's2 xcode-27', 's3 xcode-27', 's3 macos-26', 's4 xcode-27', 's4 macos-26', 's5 xcode-27', 's5 macos-26', 's6 xcode-27'];
  const { jobs, spikes: names } = plan(`${all.join('\n')}\n`);
  assert.deepEqual(names, ['S1', 'S2', 'S3', 'S4', 'S5', 'S6']);
  assert.equal(jobs.length, 11);
  assert.deepEqual(jobs[0], { spike: 's1', runner: 'xcode-27', copy: '', name: 's1-xcode-27' });
  assert.deepEqual(jobs.slice(-3).map((job) => [job.copy, job.name]), [['1', 's6-xcode-27-1'], ['2', 's6-xcode-27-2'], ['3', 's6-xcode-27-3']]);
});

test('one line alone runs one spike again', () => {
  assert.deepEqual(plan('s3 macos-26').jobs, [{ spike: 's3', runner: 'macos-26', copy: '', name: 's3-macos-26' }]);
});

for (const [why, text] of [
  ['an unknown spike', 's7 xcode-27'], ['an unknown runner', 's1 ubuntu-latest'], ['a runner that the spike does not need', 's1 macos-26'],
  ['no runner', 's1'], ['a third word', 's1 xcode-27 now'], ['a capital letter', 'S1 xcode-27'], ['a comment', '# s1 xcode-27'],
  ['a line twice', 's1 xcode-27\ns1 xcode-27'], ['no line', '\n'],
]) {
  test(`${why} fails`, () => assert.throws(() => plan(text)));
}

test('plan.mjs prints the outputs of the job, or the reason and exits with 1', () => {
  const command = join(spikes, 'shared', 'plan.mjs');
  const good = spawnSync(process.execPath, [command], { encoding: 'utf8' });
  assert.equal(good.status, 0);
  assert.match(good.stdout, /^jobs=\[\{.*\}\]\nspikes=S\d( S\d)*\n$/);
  const bad = spawnSync(process.execPath, [command, join(spikes, 's1', 'project.yml')], { encoding: 'utf8' });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /is no known pair; known are: s1 xcode-27, s2 xcode-27, /);
  assert.equal(bad.stdout, '');
});
