import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rolesOf } from './a11y.ts';

test('step 187: each {role} of 3.3 stands for ARIA roles on the web', () => {
  assert.deepEqual(rolesOf('a button'), ['button']);
  assert.deepEqual(rolesOf('a switch'), ['switch']);
  assert.deepEqual(rolesOf('a slider'), ['slider']);
  assert.deepEqual(rolesOf('an adjustable control'), ['slider']);
  assert.deepEqual(rolesOf('a link'), ['link']);
  assert.deepEqual(rolesOf('a heading'), ['heading']);
  assert.deepEqual(rolesOf('a text field'), ['textbox', 'searchbox']);
  assert.deepEqual(rolesOf('a group of single choices'), ['radiogroup']);
  assert.throws(() => rolesOf('a toggle'), /no \{role\}/);
});
