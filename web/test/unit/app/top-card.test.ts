/**
 * Review B3 and B13 (ABOUT-1, UI-50, UI-14; architecture D71, D72): the attribution card collapses
 * 5 s after it was shown, whatever the user does in it (the keyboard focus or a pointer in the card
 * holds nothing); while the top card (the first-run hint or the attribution card) is not shown for
 * lack of room, the attribution button shows at once (UI-50 since spec draft 0.11), so that
 * ABOUT-1's example holds.
 */
import { signal } from '@preact/signals';
import fc from 'fast-check';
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
      'setTopCardRoom',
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

describe('UI-50 (draft 0.11), D72: the button shows at once while the top card has no room', () => {
  it('a first-run hint hidden for lack of room shows the button at once; it leaves when the hint has room', async () => {
    const { top, advance } = card(false);
    top.setTopCardRoom(false);
    expect([top.hintShown.value, top.cardShown.value, top.buttonShown.value]).toEqual([true, false, true]);
    await advance(ATTRIBUTION_SHOWN_MS);
    expect([top.hintShown.value, top.cardShown.value, top.buttonShown.value]).toEqual([true, false, true]);
    top.setTopCardRoom(true);
    expect(top.buttonShown.value).toBe(false);
  });

  it('an attribution card hidden for lack of room shows the button at once and still collapses after its 5 s', async () => {
    const { top, advance } = card(true);
    top.setTopCardRoom(false);
    expect([top.cardShown.value, top.buttonShown.value]).toEqual([true, true]);
    await advance(ATTRIBUTION_SHOWN_MS - 1);
    expect([top.cardShown.value, top.buttonShown.value]).toEqual([true, true]);
    await advance(1);
    expect([top.cardShown.value, top.buttonShown.value]).toEqual([false, true]);
    top.setTopCardRoom(true);
    expect([top.cardShown.value, top.buttonShown.value]).toEqual([false, true]);
  });

  it('a card that gets room before its 5 s end is shown without the button, and collapses on time', async () => {
    const { top, advance } = card(true);
    top.setTopCardRoom(false);
    await advance(2000);
    top.setTopCardRoom(true);
    expect([top.cardShown.value, top.buttonShown.value]).toEqual([true, false]);
    await advance(ATTRIBUTION_SHOWN_MS - 2000);
    expect([top.cardShown.value, top.buttonShown.value]).toEqual([false, true]);
  });

  it('a tap on the button while the card has no room keeps the button; the 5 s count from the tap', async () => {
    const { top, advance } = card(true);
    top.setTopCardRoom(false);
    await advance(ATTRIBUTION_SHOWN_MS + 1000);
    top.expand();
    expect([top.cardShown.value, top.buttonShown.value]).toEqual([true, true]);
    await advance(ATTRIBUTION_SHOWN_MS - 1);
    expect(top.cardShown.value).toBe(true);
    await advance(1);
    expect([top.cardShown.value, top.buttonShown.value]).toEqual([false, true]);
  });

  it('a top card with room shows no button until it is collapsed or dismissed, as before', async () => {
    const hint = card(false);
    hint.top.setTopCardRoom(true);
    await hint.advance(ATTRIBUTION_SHOWN_MS);
    expect(hint.top.buttonShown.value).toBe(false);
    hint.top.dismissHint();
    expect(hint.top.buttonShown.value).toBe(true);
    const attribution = card(true);
    attribution.top.setTopCardRoom(true);
    expect(attribution.top.buttonShown.value).toBe(false);
  });

  it("ABOUT-1's example: exactly one of the card, the hint and the button is visible, whatever happens", async () => {
    type Step =
      | { kind: 'advance'; ms: number }
      | { kind: 'room'; hasRoom: boolean }
      | { kind: 'gesture' | 'tap' | 'gotIt' | 'sunShade' | 'off' };
    const step: fc.Arbitrary<Step> = fc.oneof(
      fc.record({ kind: fc.constant('advance' as const), ms: fc.integer({ min: 1, max: 7000 }) }),
      fc.record({ kind: fc.constant('room' as const), hasRoom: fc.boolean() }),
      fc.record({
        kind: fc.constantFrom(
          'gesture' as const,
          'tap' as const,
          'gotIt' as const,
          'sunShade' as const,
          'off' as const,
        ),
      }),
    );
    await fc.assert(
      fc.asyncProperty(
        fc.boolean(),
        fc.boolean(),
        fc.array(step, { maxLength: 12 }),
        async (dismissed, room, steps) => {
          const { top, advance, sunShade } = card(dismissed);
          let hasRoom = room;
          top.setTopCardRoom(hasRoom);
          const check = () => {
            // The layout hides the hint or the card, whichever holds the top card, for lack of room.
            const hintVisible = top.hintShown.value && hasRoom;
            const cardVisible = top.cardShown.value && hasRoom;
            expect([hintVisible, cardVisible, top.buttonShown.value].filter(Boolean)).toHaveLength(1);
          };
          check();
          for (const s of steps) {
            if (s.kind === 'advance') await advance(s.ms);
            else if (s.kind === 'room') top.setTopCardRoom((hasRoom = s.hasRoom));
            else if (s.kind === 'gesture') top.mapGesture();
            else if (s.kind === 'tap') {
              if (top.buttonShown.value) top.expand();
            } else if (s.kind === 'gotIt') {
              if (top.hintShown.value && hasRoom) top.dismissHint();
            } else sunShade.value = s.kind === 'sunShade';
            check();
          }
        },
      ),
      { numRuns: 200 },
    );
  });
});
