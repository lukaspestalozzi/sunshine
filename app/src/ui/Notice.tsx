import { useEffect } from 'preact/hooks';
import type { Port } from '../platform/port';
import type { Maps, SkiRoutes } from '../state/maps';
import type { MyLocation, NoticeKind } from '../state/my-location';
import type { Overlay } from '../state/overlay';
import { MAPS, settings } from '../state/settings';
import { box } from './boxes';
import { handFocusOn } from './focus';
import { Icon } from './Icon';
import { texts } from './texts';

interface NoticeProps {
  readonly port: Port;
  readonly overlay: Pick<Overlay, 'isComputing' | 'isTooFarOut'>;
  readonly location: MyLocation;
  readonly maps: Pick<Maps, 'isOutside' | 'routes'>;
}

/** Which of the phone's settings change what a notice says (POS-2). */
const WAYS: Partial<Record<NoticeKind, 'app' | 'location'>> = { 'access is off': 'app', 'switched off': 'location' };

const [OPEN_TOPO_MAP] = MAPS;
const chooseOpenTopoMap = ({ currentTarget }: { currentTarget: HTMLElement }) => {
  handFocusOn(currentTarget);
  settings.map.value = OPEN_TOPO_MAP;
};

/** What is missing of the ski routes (VIEW-17). */
const lackOf = ({ isOutside, lack }: SkiRoutes): string | null => {
  if (isOutside.value) return texts.noRouteData;
  return lack.value && { unavailable: texts.routesUnavailable, loading: texts.routesLoading }[lack.value];
};

/**
 * The notices under the line of sources (VIEW-10): of the network, the location, the map, the ski routes and the overlay
 * (STATE-2, POS-3, VIEW-15, VIEW-17, OVL-2, OVL-6).
 */
export function Notice({ port, overlay, location, maps }: NoticeProps) {
  const isOnline = port.isOnline.value;
  const ofOverlay = overlay.isTooFarOut.value ? texts.zoomInToSee : overlay.isComputing.value ? texts.computing : null;
  const ofLocation = location.notice.value;
  const isSlowed = isOnline && port.isSlowed.value;
  const isOutside = maps.isOutside.value;
  const ofRoutes = lackOf(maps.routes);
  const isEmpty = isOnline && !ofLocation && !isOutside && !ofRoutes && !ofOverlay && !isSlowed;
  // Where room is short, the first one stays, and the one of the location that a tap has asked for.
  return (
    <div class="notices" role="status" ref={isEmpty ? null : box('notice')}>
      {!isOnline && (
        <p class="notice">
          <Icon name="wifi_off" />
          {texts.offline}
        </p>
      )}
      {/* A screen reader says it again at each tap. */}
      {ofLocation && <OfLocation key={ofLocation} port={port} kind={ofLocation.kind} close={() => location.closeNotice()} />}
      {isOutside && (
        <p class="notice of-map">
          {texts.noWinterMap}
          {/* With very large text, the name breaks between its words. */}
          <button type="button" onClick={chooseOpenTopoMap}>
            {OPEN_TOPO_MAP.split(/(?=[A-Z])/).flatMap((word) => [word, <wbr key={word} />])}
          </button>
        </p>
      )}
      {ofRoutes && <p class="notice">{ofRoutes}</p>}
      {ofOverlay && <p class="notice">{ofOverlay}</p>}
      {isSlowed && <p class="notice">{texts.slowed}</p>}
    </div>
  );
}

interface OfLocationProps {
  readonly port: Pick<Port, 'locator' | 'isReadAloud'>;
  readonly kind: NoticeKind;
  readonly close: () => void;
}

function OfLocation({ port: { locator, isReadAloud }, kind, close }: OfLocationProps) {
  useEffect(() => {
    // It goes by itself, but with a screen reader only when the user acts (POS-3).
    if (!isReadAloud.peek()) return;
    document.addEventListener('click', close, true);
    return () => document.removeEventListener('click', close, true);
  });
  const way = WAYS[kind];
  const open = () => {
    close();
    if (way) locator.openSettings?.(way);
  };
  return (
    <p class="notice of-location">
      {texts.locationNotices[kind]}
      {way && locator.openSettings && (
        <button type="button" onClick={open}>
          {texts.settings}
        </button>
      )}
    </p>
  );
}
