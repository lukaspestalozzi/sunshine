/**
 * The top card's states (ABOUT-1, MAP-14, UI-50): the first-run hint, shown at every launch until
 * `Got it` and hidden while `Sun & shade` is selected; and the attribution card, shown expanded
 * when the hint is not, collapsing to the attribution button at the first map gesture or tap or
 * 5 s of S after it was shown, time on pages included (UI-3).
 */
import { computed, effect, signal } from '@preact/signals';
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
  const expanded: Signal<boolean> = signal(false);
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

  // At launch the card is shown unless the hint is (UI-8). When the hint gives way to `Sun & shade`,
  // the card is shown as at a launch (architecture §11 D14).
  let hintWasShown = hintShown.peek();
  if (!hintWasShown) expand();
  effect(() => {
    const shown = hintShown.value;
    if (hintWasShown && !shown && !deps.hintDismissed.peek()) expand();
    hintWasShown = shown;
  });

  return {
    hintShown,
    cardShown: computed(() => !hintShown.value && expanded.value),
    buttonShown: computed(() => !hintShown.value && !expanded.value),
    dismissHint() {
      deps.setHintDismissed();
      // UI-50: after `Got it` the attribution is collapsed.
      collapse();
    },
    expand,
    mapGesture() {
      if (expanded.peek()) collapse();
    },
  };
}
