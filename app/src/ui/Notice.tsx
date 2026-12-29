import { useEffect } from 'preact/hooks';
import type { Port } from '../platform/port';
import type { MyLocation, NoticeKind } from '../state/my-location';
import type { Overlay } from '../state/overlay';
import { box } from './boxes';
import { Icon } from './Icon';
import { texts } from './texts';

interface NoticeProps {
  readonly port: Port;
  readonly overlay: Pick<Overlay, 'isComputing' | 'isTooFarOut'>;
  readonly location: MyLocation;
}

/** Which of the phone's settings change what a notice says (POS-2). */
const WAYS: Partial<Record<NoticeKind, 'app' | 'location'>> = { 'access is off': 'app', 'switched off': 'location' };

/** The notices of the network, the location and the overlay, under the line of sources (VIEW-10, STATE-2, POS-3, OVL-2, OVL-6). */
export function Notice({ port, overlay, location }: NoticeProps) {
  const isOnline = port.isOnline.value;
  const ofOverlay = overlay.isTooFarOut.value ? texts.zoomInToSee : overlay.isComputing.value ? texts.computing : null;
  const ofLocation = location.notice.value;
  const isSlowed = isOnline && port.isSlowed.value;
  // Where room is short, the first one stays, and the one of the location that a tap has asked for.
  return (
    <div class="notices" role="status" ref={isOnline && !ofLocation && !ofOverlay && !isSlowed ? null : box('notice')}>
      {!isOnline && (
        <p class="notice">
          <Icon name="wifi_off" />
          {texts.offline}
        </p>
      )}
      {/* A screen reader says it again at each tap. */}
      {ofLocation && <OfLocation key={ofLocation} port={port} kind={ofLocation.kind} close={() => location.closeNotice()} />}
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
