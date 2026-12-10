/**
 * The browser's geolocation and compass, as WEB-13 and architecture section 8 use them. The shape
 * follows the browser's own API, so that the production port is a thin wrapper and the e2e port can
 * behave exactly as a browser would (prompt, remembered refusal, errors).
 */
import type { Unsubscribe } from './device';

/** `navigator.permissions` for geolocation; `unknown` where the browser cannot tell (WEB-13). */
export type GeoPermission = 'granted' | 'prompt' | 'denied' | 'unknown';

export interface GeoPosition {
  readonly lat: number;
  readonly lon: number;
  readonly accuracyM: number;
  /** The browser's timestamp of the position, epoch ms (not used for freshness, D10). */
  readonly timestamp: number;
}

/** The browser's `GeolocationPositionError` codes, by name. */
export type GeoErrorCode = 'denied' | 'unavailable' | 'timeout';

export interface GeoOptions {
  readonly enableHighAccuracy: boolean;
  readonly maximumAge?: number;
  readonly timeout?: number;
}

export interface GeolocationPort {
  permission(): Promise<GeoPermission>;
  onPermissionChange(listener: (state: GeoPermission) => void): Unsubscribe;
  getCurrentPosition(
    options: GeoOptions,
    onPosition: (p: GeoPosition) => void,
    onError: (code: GeoErrorCode) => void,
  ): void;
  /** Returns the id for `clearWatch`. */
  watchPosition(
    options: GeoOptions,
    onPosition: (p: GeoPosition) => void,
    onError: (code: GeoErrorCode) => void,
  ): number;
  clearWatch(id: number): void;
  /** The device's compass heading, 0° = north, clockwise, whenever the device reports it. */
  onHeading(listener: (headingDeg: number) => void): Unsubscribe;
}
