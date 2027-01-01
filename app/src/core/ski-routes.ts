import type { Position } from './map';
import { isWithinOutline, outlineOf, partWithin } from './outline';
import { ROUTES_AREA } from './ski-routes-area';

/** The finest tiles of the ski routes. Beyond, they are enlarged. */
export const ROUTES_LAST_ZOOM = 17;

/** The same at every zoom. */
const area = outlineOf(ROUTES_AREA);

/** What of a tile lies where the ski routes are known. */
export const routesPartOf = (z: number, x: number, y: number) => partWithin(area, z, x, y);

/** Whether the ski routes are known at a place, also where there is none (VIEW-17). */
export const hasRouteData = (position: Position) => isWithinOutline(area, position);
