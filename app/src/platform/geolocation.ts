import { signal } from '@preact/signals';
import type { Access, Locator } from './port';

/** As exact as the device can, and never a position from before (POS-5). */
const OPTIONS: PositionOptions = { enableHighAccuracy: true, maximumAge: 0 };

/** The browser's geolocation (SITE-5). It knows no approximate access, and doesn't say when the location is switched off. */
export function browserLocator(): Locator {
  const { geolocation, permissions } = navigator;
  /** The browser's last word: Safari allows it for a visit only, and never says so by itself. */
  const access = signal<Access>('unknown');
  let isDenied = false;
  let listener: Parameters<Locator['watch']> | null = null;
  let answer: ((isAllowed: boolean) => void) | null = null;
  let running: number | null = null;

  const begin = () => {
    running ??= geolocation.watchPosition(got, failed, OPTIONS);
  };
  const end = () => {
    if (running !== null) geolocation.clearWatch(running);
    running = null;
  };
  const reply = (isAllowed: boolean) => {
    answer?.(isAllowed);
    answer = null;
  };
  /** The question has begun a watch. The app takes it over as soon as it knows of its access, or doesn't need it. */
  const allow = () => {
    access.value = 'precise';
    reply(true);
    if (!listener) end();
  };
  const got = ({ coords }: GeolocationPosition) => {
    allow();
    listener?.[0]({ lat: coords.latitude, lon: coords.longitude, accuracyM: coords.accuracy, ageMs: 0 });
  };
  const failed = ({ code }: GeolocationPositionError) => {
    if (code !== GeolocationPositionError.PERMISSION_DENIED) {
      allow();
      listener?.[1]();
      return;
    }
    end();
    reply(false);
    isDenied = true;
    access.value = 'missing';
  };

  const known = permissions.query({ name: 'geolocation' }).then((status) => {
    const read = () => {
      isDenied = status.state === 'denied';
      if (status.state === 'granted') allow();
      else access.value = 'missing';
    };
    read();
    status.addEventListener('change', read);
  });

  return {
    access,
    isOn: signal(true),
    // The browser asks when the page wants a position.
    ask: async () => {
      await known;
      const wasDenied = isDenied;
      const isAllowed = await new Promise((resolve) => {
        answer = resolve;
        begin();
      });
      return isAllowed ? 'allowed' : wasDenied ? 'refused before' : 'refused';
    },
    watch: (...now) => {
      listener = now;
      begin();
      return {
        again: () => geolocation.getCurrentPosition(got, failed, OPTIONS),
        stop: () => {
          listener = null;
          end();
        },
      };
    },
  };
}
