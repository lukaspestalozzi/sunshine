/**
 * SET-6: the `Coordinates` setting decides the format of every position the app writes in that
 * format (MAP-9, MAP-10); on the website that is the search pill. The camera's longitude runs on
 * across the antimeridian (MAP-1), so it is wrapped to −180°…180° before it is written.
 */
import type { CoordinateFormat } from '../core/geo';
import { coordinatesText } from '../core/geo';
import type { Settings } from '../core/settings/schema';

export function coordinateFormatOf(setting: Settings['coordinates']): CoordinateFormat {
  switch (setting) {
    case 'Decimal':
      return 'decimal';
    case 'Degrees, minutes, seconds':
      return 'dms';
    case 'Swiss grid LV95':
      return 'lv95';
  }
}

export function wrapLongitude(lon: number): number {
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}

/** The two halves of the coordinates (latitude or easting first), each with its separator kept. */
export function coordinateHalves(lat: number, lon: number, setting: Settings['coordinates']): [string, string] {
  const text = coordinatesText(lat, wrapLongitude(lon), coordinateFormatOf(setting));
  const comma = text.indexOf(', ');
  return comma < 0 ? [text, ''] : [text.slice(0, comma + 1), text.slice(comma + 2)];
}
