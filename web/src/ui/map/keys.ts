// The map's keys: the arrows pan by a quarter of the view, `+` and `-` zoom by one level (SITE-4, LOOK-5;
// D8 decisions 6 and 10). The map is a focusable `role="application"` named `Map`; its accessible
// description names its key commands, which are its accessibility actions on the web.

import { project, unproject } from '../../core/earth.ts';
import type { CameraController } from '../../state/camera.ts';

/** D8 decision 10: the actions of the map and their keys, as its accessible description names them. */
export const MAP_DESCRIPTION = 'Zoom in (+), Zoom out (-), Pan (arrow keys)';

export type KeyAction =
  | { readonly kind: 'pan'; readonly dx: number; readonly dy: number }
  | { readonly kind: 'zoom'; readonly levels: number };

/** What a key does on the focused map, the pan as a share of the view (x to the right, y down); null for
 *  another key or with a modifier other than Shift. */
export function keyAction(event: {
  readonly key: string;
  readonly ctrlKey?: boolean;
  readonly altKey?: boolean;
  readonly metaKey?: boolean;
}): KeyAction | null {
  if (event.ctrlKey === true || event.altKey === true || event.metaKey === true) return null;
  switch (event.key) {
    case 'ArrowLeft':
      return { kind: 'pan', dx: -0.25, dy: 0 };
    case 'ArrowRight':
      return { kind: 'pan', dx: 0.25, dy: 0 };
    case 'ArrowUp':
      return { kind: 'pan', dx: 0, dy: -0.25 };
    case 'ArrowDown':
      return { kind: 'pan', dx: 0, dy: 0.25 };
    case '+':
    case '=':
      return { kind: 'zoom', levels: 1 };
    case '-':
    case '_':
      return { kind: 'zoom', levels: -1 };
    default:
      return null;
  }
}

/** Does what a key asks: a pan moves the centre to the point a quarter of the view away, with the motion of
 *  a move (D8 decision 6); a zoom step zooms about the centre. Each starts from where a motion that runs
 *  goes, so that keys pressed quickly add up. Returns whether the key was the map's. */
export function runKey(
  camera: Pick<CameraController, 'camera' | 'viewSize' | 'moveTo' | 'destination'>,
  action: KeyAction | null,
): boolean {
  if (action === null) return false;
  const from = camera.destination?.() ?? camera.camera.peek();
  if (action.kind === 'zoom') {
    camera.moveTo({ zoom: from.zoom + action.levels }, { user: true });
    return true;
  }
  const { widthPt, heightPt } = camera.viewSize.peek();
  // The point a quarter of the view away, seen from where the camera goes.
  const w = project(from.centre, from.zoom);
  const centre = unproject({ x: w.x + action.dx * widthPt, y: w.y + action.dy * heightPt }, from.zoom);
  camera.moveTo({ centre }, { user: true });
  return true;
}

/** Wires the keys to the map's element. Returns the function that removes them. */
export function attachKeys(
  element: HTMLElement,
  camera: Pick<CameraController, 'camera' | 'viewSize' | 'moveTo' | 'destination'>,
): () => void {
  const onKey = (event: KeyboardEvent): void => {
    if (event.defaultPrevented) return;
    if (runKey(camera, keyAction(event))) event.preventDefault();
  };
  element.addEventListener('keydown', onKey);
  return () => element.removeEventListener('keydown', onKey);
}
