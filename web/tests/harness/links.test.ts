import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sameAddress, serializedAddress } from './links.ts';

test('step 111: addresses are compared as the URL standard writes them out', () => {
  assert.ok(sameAddress('https://opentopomap.org', 'https://opentopomap.org/'));
  assert.ok(sameAddress('HTTPS://OpenTopoMap.org/', 'https://opentopomap.org/'));
  assert.ok(!sameAddress('https://opentopomap.org/a', 'https://opentopomap.org/a/'));
  assert.ok(!sameAddress('https://www.openstreetmap.org/copyright', 'https://openstreetmap.org/copyright'));
  assert.ok(!sameAddress('no address', 'no address'));
  assert.equal(serializedAddress('https://photon.komoot.io'), 'https://photon.komoot.io/');
});
