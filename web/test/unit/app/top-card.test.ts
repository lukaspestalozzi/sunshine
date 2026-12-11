/**
 * Review B3 and B13 (ABOUT-1, UI-50, UI-14; architecture D71, D72): the attribution card collapses
 * 5 s after it was shown, whatever the user does in it (the keyboard focus or a pointer in the card
 * holds nothing); a first-run hint hidden for lack of room counts as not shown for the attribution
 * button.
 */
import { signal } from '@preact/signals';
import { describe, expect, it } from 'vitest';
import { ATTRIBUTION_SHOWN_MS, createTopCard } from '../../../src/app/attribution';
import { simTime } from '../helpers';

function card(dismissed: boolean) {
  const t = simTime();
  const hintDismissed = signal(dismissed);
  const sunShade = signal(false);
  const top = createTopCard({
    clock: t.clock,
    hintDismissed,
    setHintDismissed: () => (hintDismissed.value = true),
    sunShadeSelected: sunShade,
  });
  return { ...t, top, sunShade };
}

describe('D71: the card collapses 5 s after it was shown, also while it holds the focus', () => {
  it('offers the view nothing that would hold the card: focus and pointer do not reach the model', () => {
    const { top } = card(true);
    expect(Object.keys(top).sort()).toEqual([
      'buttonShown',
      'cardShown',
      'dismissHint',
      'expand',
      'hintShown',
      'mapGesture',
      'setHintRoom',
    ]);
  });

  it('collapses at 5 s after the launch, the button taking its place', async () => {
    const { top, advance } = card(true);
    await advance(ATTRIBUTION_SHOWN_MS - 1);
    expect([top.cardShown.value, top.buttonShown.value]).toEqual([true, false]);
    await advance(1);
    expect([top.cardShown.value, top.buttonShown.value]).toEqual([false, true]);
  });

  it('collapses at 5 s after the button showed it again', async () => {
    const { top, advance } = card(true);
    await advance(ATTRIBUTION_SHOWN_MS + 30_000);
    top.expand();
    await advance(ATTRIBUTION_SHOWN_MS - 1);
    expect(top.cardShown.value).toBe(true);
    await advance(1);
    expect([top.cardShown.value, top.buttonShown.value]).toEqual([false, true]);
  });
});

describe('D72: a first-run hint hidden for lack of room', () => {
  it('shows the attribution button once the card has collapsed, and hides it when the hint has room', async () => {
    const { top, advance } = card(false);
    top.setHintRoom(false);
    expect([top.hintShown.value, top.cardShown.value, top.buttonShown.value]).toEqual([true, false, false]);
    await advance(ATTRIBUTION_SHOWN_MS);
    expect([top.hintShown.value, top.cardShown.value, top.buttonShown.value]).toEqual([true, false, true]);
    top.setHintRoom(true);
    expect(top.buttonShown.value).toBe(false);
  });

  it('a hint with room shows no button, as before', async () => {
    const { top, advance } = card(false);
    top.setHintRoom(true);
    await advance(ATTRIBUTION_SHOWN_MS);
    expect(top.buttonShown.value).toBe(false);
  });
});
