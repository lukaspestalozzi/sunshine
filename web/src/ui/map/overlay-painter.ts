/**
 * Draws the shown `Sun & shade` step into the map's overlay layer (SHADE-8): the step's picture is
 * made once per shown step, at one pixel per pt of the area it was computed for (core/overlay/
 * image.ts), and placed on the terrain at every frame, scaled by the zoom since, without smoothing,
 * so that cells and stripes stay crisp and nothing fades (SHADE-8, SHADE-11). The map applies the
 * `Overlay opacity` to the whole layer, so a new opacity needs no new picture.
 */
import type { CameraView } from '../../app/camera';
import type { LayerPainter, MapSize } from '../../app/map';
import { mercatorX, mercatorY } from '../../core/geo';
import { LayoutCache, renderStep } from '../../core/overlay/image';
import type { ShownOverlay } from '../../services/overlay/day-manager';
import { realNow } from '../motion';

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

/** `pictureMade` learns how long each picture took to make (DEBUG-4 `image`). */
export function createOverlayPainter(
  shown: () => ShownOverlay | undefined,
  createCanvas: (width: number, height: number) => HTMLCanvasElement,
  pictureMade: (result: ShownOverlay['result'], ms: number) => void = () => undefined,
): LayerPainter {
  const layouts = new LayoutCache();
  let picture: { readonly of: ShownOverlay['result']; readonly canvas: HTMLCanvasElement } | undefined;

  const pictureOf = (s: ShownOverlay): HTMLCanvasElement | undefined => {
    if (picture?.of === s.result) return picture.canvas;
    const started = realNow();
    const image = renderStep(s.view, s.result, layouts);
    const canvas = createCanvas(image.width, image.height);
    const ctx = canvas.getContext('2d');
    if (ctx === null) return undefined;
    ctx.putImageData(new ImageData(image.rgba, image.width, image.height), 0, 0);
    picture = { of: s.result, canvas };
    pictureMade(s.result, realNow() - started);
    return canvas;
  };

  return (ctx, view, size, pixelRatio) => {
    const s = shown();
    if (s === undefined) {
      picture = undefined;
      return;
    }
    const canvas = pictureOf(s);
    if (canvas === undefined) return;
    const at = placement(s.view, canvas.width, canvas.height, view, size);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(canvas, at.x * pixelRatio, at.y * pixelRatio, at.width * pixelRatio, at.height * pixelRatio);
  };
}
