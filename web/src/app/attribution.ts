/**
 * The top card's states (ABOUT-1, MAP-14, UI-50): the first-run hint, shown at every launch until
 * `Got it` and hidden while `Sun & shade` is selected; and the attribution card, expanded at launch
 * and after a tap of the attribution button, collapsing to the button at the first map gesture or
 * tap or 5 s of S after it was expanded, time on pages included (UI-3). The card is shown while it
 * is expanded and the hint is not.
 *
 * Two readings of gaps (architecture section 11):
 * - G4 (WCAG 2.2.1): the 5 s stand still while the keyboard focus is in the card or a hovering
 *   pointer rests on it, on the map screen; they go on when it leaves, and on pages they run.
 * - G6: a hint hidden for lack of room (UI-14) counts as not shown for the attribution button, so
 *   the button shows once the card has collapsed, as it does for a card hidden for lack of room.
 */
import { computed, effect, signal } from '@preact/signals';
import type { ReadonlySignal, Signal } from '@preact/signals';
import type { Clock, TimerHandle } from '../ports/clock';
import { elapsedClock } from '../ports/clock';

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
  /** G4: the keyboard focus or a hovering pointer is in the shown card (true) or left it (false). */
  holdCard(held: boolean): void;
  /** G6: whether the layout gives the hint room (UI-14); told while the hint is in the top card. */
  setHintRoom(hasRoom: boolean): void;
}

export interface TopCardDeps {
  readonly clock: Clock;
  /** Stored: the hint has been dismissed (SET-17). */
  readonly hintDismissed: ReadonlySignal<boolean>;
  setHintDismissed(): void;
  /** The overlay toggle shows `Sun & shade`. */
  readonly sunShadeSelected: ReadonlySignal<boolean>;
  /** The map screen is in front, with no page over it (the card is held only then); default true. */
  readonly mapOnTop?: ReadonlySignal<boolean>;
}

export function createTopCard(deps: TopCardDeps): TopCard {
  const { clock } = deps;
  const elapsed = elapsedClock(clock);
  const hintShown = computed(() => !deps.hintDismissed.value && !deps.sunShadeSelected.value);
  const hintRoom = signal(true);
  /** UI-50's "no first-run hint is shown": none, or one that the layout hides for lack of room. */
  const noHintSeen = computed(() => !hintShown.value || !hintRoom.value);
  const expanded: Signal<boolean> = signal(false);
  const held = signal(false);
  const mapOnTop = deps.mapOnTop ?? signal(true);
  let timer: TimerHandle | null = null;
  /** What is left of the 5 s, and when they end while they run. */
  let remainingMs = 0;
  let endsAt = 0;

  function stop(): void {
    if (timer === null) return;
    clock.clearTimeout(timer);
    timer = null;
    remainingMs = Math.max(0, endsAt - elapsed.now());
  }

  function run(): void {
    if (timer !== null || !expanded.peek()) return;
    endsAt = elapsed.now() + remainingMs;
    timer = clock.setTimeout(() => {
      timer = null;
      expanded.value = false;
    }, remainingMs);
  }

  function collapse(): void {
    stop();
    expanded.value = false;
  }

  function expand(): void {
    stop();
    expanded.value = true;
    remainingMs = ATTRIBUTION_SHOWN_MS;
    if (!(held.peek() && mapOnTop.peek())) run();
  }

  // G4: the count stands still while the card is held on the map screen.
  effect(() => {
    if (held.value && mapOnTop.value) stop();
    else run();
  });

  // ABOUT-1: at launch the card is expanded, collapsing 5 s later or at the first map gesture or
  // tap, whether the hint holds its lines meanwhile or not. So when `Sun & shade` hides the hint, the
  // attribution is as ABOUT-1 has it since the launch: the card while it is still expanded, else the
  // button (MAP-14's example; architecture D18).
  expand();

  return {
    hintShown,
    cardShown: computed(() => !hintShown.value && expanded.value),
    buttonShown: computed(() => noHintSeen.value && !expanded.value),
    dismissHint() {
      deps.setHintDismissed();
      // UI-50: after `Got it` the attribution is collapsed.
      collapse();
    },
    expand,
    mapGesture() {
      if (expanded.peek()) collapse();
    },
    holdCard(value) {
      held.value = value;
    },
    setHintRoom(hasRoom) {
      hintRoom.value = hasRoom;
    },
  };
}
