import { settings } from '../state/settings';
import { box } from './boxes';
import { texts } from './texts';

/** The card of the first start (VIEW-12). In a low window its sentences scroll, and the button stays (VIEW-11). */
export function Hint() {
  /** The focus goes to the line above the card, where the card's button had it. Safari would show a ring after a tap, too. */
  const dismiss = ({ currentTarget }: { currentTarget: HTMLElement }) => {
    const [hadFocus, focusVisible] = [document.activeElement === currentTarget, currentTarget.matches(':focus-visible')];
    settings.hintDismissed.value = true;
    if (hadFocus) document.querySelector<HTMLElement>('.information')?.focus(focusVisible ? {} : { focusVisible });
  };
  return (
    <div class="card hint" ref={box('card')}>
      <div class="scrolls">
        {texts.hint.map((sentence) => (
          <p key={sentence}>{sentence}</p>
        ))}
      </div>
      <button type="button" onClick={dismiss}>
        {texts.gotIt}
      </button>
    </div>
  );
}
