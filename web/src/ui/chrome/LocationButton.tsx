// The location button (POS-1, LOOK-4, BUDGET-3; D4.11).
//
// Its symbol is `location_searching` while idle and waiting and `my_location` while ready; while it waits
// the icon pulses, by CSS only (`.icon-pulsing` of the look), and with reduced motion it is steady and
// dimmed instead (the look's media query). A tap goes to the controller in the same event, so the new state
// shows in the next frame. Its accessible name is `My location` (LOOK-5).

import type { JSX } from 'preact';
import { testStates, useApp } from '../look/context.ts';
import { Icon } from '../look/Icon.tsx';

/** The touch target of the buttons in the row above the docked panel: 48 pt (LOOK-5), growing with the text
 *  only as far as their icons need, so that at a large text size the row leaves the panel room for its
 *  headline (INFO-8, VIEW-11). The location button and the attribution button share it. */
export const ROW_BUTTON_TARGET = 'max(48px, 2rem)';

export function LocationButton(): JSX.Element {
  const { location, platform } = useApp();
  const state = location.button.value;
  // 10.3: idle is `location_searching` and `steady`, waiting is `location_searching` and `pulsing` or
  // `dimmed`, ready is `my_location` and `steady`.
  const symbol = state === 'ready' ? 'my_location' : 'location_searching';
  const icon =
    location.icon?.value ?? (state !== 'waiting' ? 'steady' : platform.env.reducedMotion() ? 'dimmed' : 'pulsing');
  return (
    <button
      type="button"
      class={state === 'waiting' ? 'icon-btn icon-pulsing' : 'icon-btn'}
      data-testid="location-button"
      aria-label="My location"
      title="My location"
      onClick={() => location.tap()}
      style={{ '--target': ROW_BUTTON_TARGET }}
      {...testStates({ symbol, icon })}
    >
      <Icon name={symbol} />
    </button>
  );
}
