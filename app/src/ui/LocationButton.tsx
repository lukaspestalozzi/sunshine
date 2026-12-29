import type { MyLocation } from '../state/my-location';
import { box } from './boxes';
import { Icon } from './Icon';
import { stop } from './motion';
import { texts } from './texts';

/** The button that brings the user's position under the crosshair (POS-1). */
export function LocationButton({ location }: { location: MyLocation }) {
  const state = location.state.value;
  return (
    <>
      <button
        type="button"
        class="open-location"
        aria-label={texts.myLocation}
        aria-describedby="location-state"
        data-state={state}
        ref={box('location')}
        onClick={() => {
          // A drag that still glides would count as a new one.
          stop();
          location.tap();
        }}
      >
        <Icon name={state === 'ready' ? 'my_location' : 'location_searching'} />
      </button>
      <span id="location-state" hidden>
        {texts.locationStates[state]}
      </span>
    </>
  );
}
