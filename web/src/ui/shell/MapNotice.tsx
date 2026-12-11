/**
 * The map's notice below row 1 (MAP-12, UI-44): the offline notice, or on the website the slowed
 * notice; the offline one wins. Its polite status region stays in the page while no notice shows,
 * so that a screen reader announces a notice that appears (UI-46, review B5); the region is as
 * large as the notice, so it blocks nothing else.
 */
import { useApp } from '../context';

export function MapNotice() {
  const { online, slowed } = useApp();
  let notice = null;
  if (!online.value) {
    notice = (
      <p class="map-notice" data-testid="offline-notice">
        You are offline. Map tiles may be missing.
      </p>
    );
  } else if (slowed.value) {
    notice = (
      <p class="map-notice" data-testid="slowed-notice">
        Loading slowed to spare the free map servers.
      </p>
    );
  }
  return (
    <div class="map-notice-region" role="status">
      {notice}
    </div>
  );
}
