/** The production geolocation port: `navigator.geolocation` and the Permissions API (no compass: LOC-11). */
import type { Unsubscribe } from '../device';
import type { GeoErrorCode, GeoPermission, GeoPosition, GeolocationPort } from '../geolocation';

function toPosition(p: GeolocationPosition): GeoPosition {
  return { lat: p.coords.latitude, lon: p.coords.longitude, accuracyM: p.coords.accuracy, timestamp: p.timestamp };
}

function toCode(error: GeolocationPositionError): GeoErrorCode {
  if (error.code === error.PERMISSION_DENIED) return 'denied';
  if (error.code === error.TIMEOUT) return 'timeout';
  return 'unavailable';
}

let permissionStatus: Promise<PermissionStatus | null> | null = null;

function status(): Promise<PermissionStatus | null> {
  permissionStatus ??= navigator.permissions
    ? navigator.permissions.query({ name: 'geolocation' }).catch(() => null)
    : Promise.resolve(null);
  return permissionStatus;
}

export const browserGeolocation: GeolocationPort = {
  async permission(): Promise<GeoPermission> {
    const s = await status();
    return s === null ? 'unknown' : s.state;
  },

  onPermissionChange(listener): Unsubscribe {
    let stopped = false;
    let remove: Unsubscribe = () => undefined;
    void status().then((s) => {
      if (s === null || stopped) return;
      const handler = () => listener(s.state);
      s.addEventListener('change', handler);
      remove = () => s.removeEventListener('change', handler);
    });
    return () => {
      stopped = true;
      remove();
    };
  },

  getCurrentPosition(options, onPosition, onError) {
    navigator.geolocation.getCurrentPosition(
      (p) => onPosition(toPosition(p)),
      (e) => onError(toCode(e)),
      options,
    );
  },

  watchPosition(options, onPosition, onError) {
    return navigator.geolocation.watchPosition(
      (p) => onPosition(toPosition(p)),
      (e) => onError(toCode(e)),
      options,
    );
  },

  clearWatch(id) {
    navigator.geolocation.clearWatch(id);
  },
};
