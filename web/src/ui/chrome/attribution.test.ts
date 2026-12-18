import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFakePlatform } from '../../platform/testing.ts';
import { ATTRIBUTION_OPEN_MS, createAttributionCard } from './attribution-card.ts';

test('the card expanded at the launch collapses after 5 s, or at a gesture on the map (VIEW-13)', async () => {
  const p = createFakePlatform();
  const card = createAttributionCard(p.clock);
  assert.equal(card.expanded.value, true);
  await p.run(ATTRIBUTION_OPEN_MS - 1);
  assert.equal(card.expanded.value, true);
  await p.run(1);
  assert.equal(card.expanded.value, false);
  const other = createAttributionCard(p.clock);
  other.collapse();
  assert.equal(other.expanded.value, false);
});

test('the button toggles the card, which then stays as it is: no gesture and no time collapses it (VIEW-13)', async () => {
  const p = createFakePlatform();
  const card = createAttributionCard(p.clock);
  card.toggle(true);
  assert.equal(card.expanded.value, false);
  card.toggle(false);
  assert.equal(card.expanded.value, true);
  assert.equal(card.byButton.value, true);
  card.collapse();
  await p.run(60_000);
  assert.equal(card.expanded.value, true);
  card.toggle(true);
  assert.equal(card.expanded.value, false);
  card.toggle(false);
  card.dismiss();
  assert.equal(card.expanded.value, false);
});
