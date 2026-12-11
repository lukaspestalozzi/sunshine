/**
 * Draws the shown `Sun & shade` step into the map's overlay layer (SHADE-8): the step's picture,
 * made once per shown step on engine worker B at one pixel per pt of the area it was computed for
 * (core/overlay/image.ts, services/overlay/pictures.ts), is placed on the terrain at every frame,
 * scaled by the zoom since, without smoothing, so that cells and stripes stay crisp and nothing
 * fades (SHADE-8, SHADE-11). The map applies the `Overlay opacity` to the whole layer, so a new
 * opacity needs no new picture.
 */
import type { CameraView } from '../../app/camera';
import type { LayerPainter, MapSize } from '../../app/map';
import { mercatorX, mercatorY } from '../../core/geo';
import type { ShownOverlay } from '../../services/overlay/day-manager';
import type { OverlayPictures } from '../../services/overlay/pictures';

/** Where a picture made for `area` lies in a frame of `view`, in pt from the frame's top-left. */
export function placement(
  area: { readonly lat: number; readonly lon: number; readonly zoom: number },
  width: number,
  height: number,
  view: CameraView,
  size: MapSize,
): { x: number; y: number; width: number; height: number } {
  const world = 512 * 2 ** view.zoom;
  const scale = 2 ** (view.zoom - area.zoom);
  const x = (mercatorX(area.lon) - mercatorX(view.lon)) * world + size.width / 2 - (width / 2) * scale;
  const y = (mercatorY(area.lat) - mercatorY(view.lat)) * world + size.height / 2 - (height / 2) * scale;
  return { x, y, width: width * scale, height: height * scale };
}

/**
 * Draws what `pictures` gives for the shown step: its picture once worker B has made it, until
 * then the one drawn before (SHADE-11), each at its own area's place.
 */
export function createOverlayPainter(
  shown: () => ShownOverlay | undefined,
  pictures: Pick<OverlayPictures, 'draw'>,
): LayerPainter {
  return (ctx, view, size, pixelRatio) => {
    const s = shown();
    if (s === undefined) return;
    const picture = pictures.draw(s.view, s.result);
    if (picture === undefined) return;
    const at = placement(picture.view, picture.width, picture.height, view, size);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(picture.image, at.x * pixelRatio, at.y * pixelRatio, at.width * pixelRatio, at.height * pixelRatio);
  };
}
