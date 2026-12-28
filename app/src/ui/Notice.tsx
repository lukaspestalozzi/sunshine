import type { Port } from '../platform/port';
import type { Overlay } from '../state/overlay';
import { box } from './boxes';
import { Icon } from './Icon';
import { texts } from './texts';

interface NoticeProps {
  readonly port: Port;
  readonly overlay: Pick<Overlay, 'isComputing' | 'isTooFarOut'>;
}

/** The notices of the network and of the overlay, under the line of sources (VIEW-10, STATE-2, OVL-2, OVL-6). */
export function Notice({ port, overlay }: NoticeProps) {
  const isOnline = port.isOnline.value;
  const ofOverlay = overlay.isTooFarOut.value ? texts.zoomInToSee : overlay.isComputing.value ? texts.computing : null;
  const isSlowed = isOnline && port.isSlowed.value;
  // The first one stays where there is room for one only.
  return (
    <div class="notices" role="status" ref={isOnline && !ofOverlay && !isSlowed ? null : box('notice')}>
      {!isOnline && (
        <p class="notice">
          <Icon name="wifi_off" />
          {texts.offline}
        </p>
      )}
      {ofOverlay && <p class="notice">{ofOverlay}</p>}
      {isSlowed && <p class="notice">{texts.slowed}</p>}
    </div>
  );
}
