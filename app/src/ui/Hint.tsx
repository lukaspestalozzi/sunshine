import { settings } from '../state/settings';
import { box } from './boxes';
import { texts } from './texts';

/** The card of the first start (VIEW-12). In a low window its sentences scroll, and the button stays (VIEW-11). */
export function Hint() {
  const dismiss = () => {
    settings.hintDismissed.value = true;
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
