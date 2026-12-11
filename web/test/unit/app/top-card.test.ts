/**
 * Review B3 and B13 (ABOUT-1, UI-50, UI-14; architecture G4, G6): the attribution card's 5 s stand
 * still while it is held (keyboard focus or a hovering pointer in it) on the map screen, and run on
 * pages; a first-run hint hidden for lack of room counts as not shown for the attribution button.
 */
import { signal } from '@preact/signals';
import { describe, expect, it } from 'vitest';
import { ATTRIBUTION_SHOWN_MS, createTopCard } from '../../../src/app/attribution';
import { simTime } from '../helpers';

function card(dismissed: boolean) {
  const t = simTime();
  const hintDismissed = signal(dismissed);
  const sunShade = signal(false);
  const mapOnTop = signal(true);
  const top = createTopCard({
    clock: t.clock,
    hintDismissed,
    setHintDismissed: () => (hintDismissed.value = true),
    sunShadeSelected: sunShade,
    mapOnTop,
  });
  return { ...t, top, sunShade, mapOnTop };
}

describe('G4: the 5 s stand still while the card is held', () => {
  it('pauses while held and goes on with what is left when let go', async () => {
    const { top, advance } = card(true);
    await advance(2000);
    top.holdCard(true);
    await advance(60_000);
    expect(top.cardShown.value).toBe(true);
    top.holdCard(false);
    await advance(ATTRIBUTION_SHOWN_MS - 2000 - 1);
    expect(top.cardShown.value).toBe(true);
    await advance(1);
    expect([top.cardShown.value, top.buttonShown.value]).toEqual([false, true]);
  });

  it('runs on pages, also while held (UI-50: time on pages counts)', async () => {
    const { top, advance, mapOnTop } = card(true);
    top.holdCard(true);
    await advance(1000);
    mapOnTop.value = false;
    await advance(ATTRIBUTION_SHOWN_MS);
    expect(top.cardShown.value).toBe(false);
  });

  it('a card shown again by the button while held starts held, and a gesture collapses it at once', async () => {
    const { top, advance } = card(true);
    await advance(ATTRIBUTION_SHOWN_MS);
    top.holdCard(true);
    top.expand();
    await advance(ATTRIBUTION_SHOWN_MS * 2);
    expect(top.cardShown.value).toBe(true);
    top.mapGesture();
    expect(top.buttonShown.value).toBe(true);
    top.holdCard(false);
    top.expand();
    await advance(ATTRIBUTION_SHOWN_MS);
    expect(top.buttonShown.value).toBe(true);
  });
});

describe('G6: a first-run hint hidden for lack of room', () => {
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
