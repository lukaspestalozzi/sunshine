/**
 * The top card's states (ABOUT-1, MAP-14, UI-50): the first-run hint, shown at every launch until
 * `Got it` and hidden while `Sun & shade` is selected; and the attribution card, expanded at launch
 * and after a tap of the attribution button, collapsing to the button at the first map gesture or
 * tap or 5 s of S after it was expanded, time on pages included (UI-3). The card is shown while it
 * is expanded and the hint is not.
 *
 * The 5 s run whatever the user does in the card: ABOUT-1 fixes them (architecture D71). While the
 * layout gives the top card, the hint or the card, no room (UI-14, UI-17), the attribution button
 * shows at once (UI-50), so that the attribution is never off the screen (ABOUT-1's example); the
 * card hidden meanwhile keeps its state and still collapses after its 5 s (D72).
 */
import { computed, signal } from '@preact/signals';
import type { ReadonlySignal, Signal } from '@preact/signals';
import type { Clock, TimerHandle } from '../ports/clock';

/** ABOUT-1: the card collapses 5 s after it was shown. */
export const ATTRIBUTION_SHOWN_MS = 5000;

export interface TopCard {
  /** MAP-14: the first-run hint is shown. */
  readonly hintShown: ReadonlySignal<boolean>;
  /** UI-50: the attribution card is shown, expanded. */
  readonly cardShown: ReadonlySignal<boolean>;
  /** UI-50: the attribution button is shown. */
  readonly buttonShown: ReadonlySignal<boolean>;
  /** `Got it`. */
  dismissHint(): void;
  /** The attribution button: the card again, expanded, for 5 s from now. */
  expand(): void;
  /** The first map gesture or tap (ABOUT-1); the map calls it for every one. */
  mapGesture(): void;
  /**
   * D72: whether the layout gives the top card room (UI-14, UI-17); told at each layout while the
   * hint or the card is in the top card. It holds until the next such layout.
   */
  setTopCardRoom(hasRoom: boolean): void;
}

export interface TopCardDeps {
  readonly clock: Clock;
  /** Stored: the hint has been dismissed (SET-17). */
  readonly hintDismissed: ReadonlySignal<boolean>;
  setHintDismissed(): void;
  /** The overlay toggle shows `Sun & shade`. */
  readonly sunShadeSelected: ReadonlySignal<boolean>;
}

export function createTopCard(deps: TopCardDeps): TopCard {
  const { clock } = deps;
  const hintShown = computed(() => !deps.hintDismissed.value && !deps.sunShadeSelected.value);
  const room = signal(true);
  const expanded: Signal<boolean> = signal(false);
  /** The top card holds the hint or the expanded card, which the layout shows if it has room. */
  const topCardHeld = computed(() => hintShown.value || expanded.value);
  let timer: TimerHandle | null = null;

  function collapse(): void {
    if (timer !== null) clock.clearTimeout(timer);
    timer = null;
    expanded.value = false;
  }

  function expand(): void {
    if (timer !== null) clock.clearTimeout(timer);
    expanded.value = true;
    timer = clock.setTimeout(() => {
      timer = null;
      expanded.value = false;
    }, ATTRIBUTION_SHOWN_MS);
  }

  // ABOUT-1: at launch the card is expanded, collapsing 5 s later or at the first map gesture or
  // tap, whether the hint holds its lines meanwhile or not. So when `Sun & shade` hides the hint, the
  // attribution is as ABOUT-1 has it since the launch: the card while it is still expanded, else the
  // button (MAP-14's example; architecture D18).
  expand();

  return {
    hintShown,
    cardShown: computed(() => !hintShown.value && expanded.value),
    // UI-50: while the card is collapsed and no hint is shown, and at once while the hint or the
    // card is not shown for lack of room.
    buttonShown: computed(() => !topCardHeld.value || !room.value),
    dismissHint() {
      deps.setHintDismissed();
      // UI-50: after `Got it` the attribution is collapsed.
      collapse();
    },
    expand,
    mapGesture() {
      if (expanded.peek()) collapse();
    },
    setTopCardRoom(hasRoom) {
      room.value = hasRoom;
    },
  };
}
