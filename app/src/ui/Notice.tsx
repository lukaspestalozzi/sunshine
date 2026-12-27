import type { Port } from '../platform/port';
import { box } from './boxes';
import { Icon } from './Icon';
import { texts } from './texts';

/** The notice of the network, under the line of sources (STATE-2). */
export function Notice({ port }: { port: Port }) {
  const isOnline = port.isOnline.value;
  return (
    <div class="notices" role="status">
      {!isOnline && (
        <p class="notice" ref={box('notice')}>
          <Icon name="wifi_off" />
          {texts.offline}
        </p>
      )}
      {isOnline && port.isSlowed.value && (
        <p class="notice" ref={box('notice')}>
          {texts.slowed}
        </p>
      )}
    </div>
  );
}
