/**
 * The search pill (SRCH-1, MAP-9, MAP-10, UI-12, UI-14): the search icon and the selected location's
 * coordinates in the chosen format, one button that opens the Search page. The coordinates follow
 * the camera at every frame as text bound to it, without rendering the pill again. They wrap after
 * the comma: each half is an inline block that breaks inside only when it alone is wider than the
 * line.
 *
 * The tap takes the map's area for the page (UI-4), and on phones focuses a stand-in field at once,
 * inside the tap, so that the browser opens the keyboard, which the page's field then keeps
 * (SRCH-4, WEB-14).
 */
import { useComputed } from '@preact/signals';
import { coordinateHalves } from '../../app/coordinates';
import { useApp } from '../context';
import { Icon } from '../icons/Icon';
import { focusKeyboardStandIn } from './keyboard';
import './search.css';

export function SearchPill() {
  const { camera, settings, navigation, search } = useApp();
  const halves = useComputed(() => {
    const { lat, lon } = camera.value;
    return coordinateHalves(lat, lon, settings.value.coordinates);
  });
  const first = useComputed(() => halves.value[0]);
  const second = useComputed(() => halves.value[1]);

  const open = (event: MouseEvent) => {
    const button = event.currentTarget as HTMLElement;
    const map = button.closest('[data-testid="map-screen"]')?.querySelector('[data-testid="map"]');
    const r = map?.getBoundingClientRect();
    const { lat, lon, zoom } = camera.peek();
    search.prepare({
      lat,
      lon,
      zoom,
      widthPt: r !== undefined && r.width > 0 ? r.width : window.innerWidth,
      heightPt: r !== undefined && r.height > 0 ? r.height : window.innerHeight,
    });
    focusKeyboardStandIn();
    navigation.open('search');
  };

  return (
    <button type="button" class="search-pill" data-testid="coordinates-label" onClick={open}>
      <span class="search-pill-icon" data-testid="coordinates-search-icon" role="img" aria-label="Search places">
        <Icon name="search" />
      </span>
      <span class="search-pill-text" data-testid="coordinates-text">
        <span class="coordinates-half">{first}</span> <span class="coordinates-half">{second}</span>
      </span>
    </button>
  );
}
