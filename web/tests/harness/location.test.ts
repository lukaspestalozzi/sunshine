import assert from 'node:assert/strict';
import { test } from 'node:test';
import { permissionOf } from './location.ts';

test('the access of the web reads as the permission state that the page can query (SITE-5)', () => {
  assert.equal(permissionOf('not decided'), 'prompt');
  assert.equal(permissionOf('precise'), 'granted');
  assert.equal(permissionOf('approximate'), 'granted');
  // A refusal that the browser does not remember: it asks again.
  assert.equal(permissionOf('refused'), 'prompt');
  // A refusal that it remembers counts as refused for good.
  assert.equal(permissionOf('refused for good'), 'denied');
});
