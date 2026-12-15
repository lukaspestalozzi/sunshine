import assert from 'node:assert/strict';
import { test } from 'node:test';
import { refuseNetwork } from './no-network.ts';

test('a request is refused and remembered, in every form of its address; the thread gets its fetch back', async () => {
  const before = globalThis.fetch;
  const network = refuseNetwork();
  try {
    assert.notEqual(globalThis.fetch, before);
    await assert.rejects(
      fetch('https://tiles.example/12/1/2.webp'),
      /reaches no network \(QA-6\): https:\/\/tiles\.example\/12\/1\/2\.webp/,
    );
    await assert.rejects(fetch(new URL('https://photon.example/api?q=x')), /photon\.example/);
    await assert.rejects(fetch(new Request('https://third.example/a')), /third\.example/);
    assert.deepEqual(network.reached, [
      'https://tiles.example/12/1/2.webp',
      'https://photon.example/api?q=x',
      'https://third.example/a',
    ]);
  } finally {
    network.restore();
  }
  assert.equal(globalThis.fetch, before);
});
