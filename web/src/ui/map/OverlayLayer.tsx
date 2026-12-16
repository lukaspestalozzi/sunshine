// The `Sun & shade` overlay on the map: a canvas over the tiles, under the position dot (OVL-3, OVL-5,
// LOOK-3; D4.11).
//
// - `#overlay-layer` fills `#map`; its backing pixels are one per pt of its box times the pixel ratio and
//   hold the overlay at full strength (`overlay-paint.ts`); its CSS opacity is `Overlay opacity`, with no
//   transition, so a new opacity computes nothing (OVL-5). It takes no pointer: the map's gestures pass.
// - It draws the engine's image where the camera shows it, moved and scaled with the map between two
//   computations (OVL-6), and nothing below map zoom 11 (OVL-2). It is painted at once on every change of
//   the image, the camera or the view's size, so that the map's frame, which records this canvas's pixels
//   (4.6 item 9), always finds it current.

import { effect } from '@preact/signals';
import type { JSX } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { project } from '../../core/earth.ts';
import type { OverlayImage } from '../../engine/overlay-engine.ts';
import { MIN_OVERLAY_ZOOM } from '../../engine/overlay-engine.ts';
import { useApp } from '../look/context.ts';
import { overlayPixels, placement } from './overlay-paint.ts';

export function OverlayLayer(): JSX.Element {
  const { overlay, camera, settings } = useApp();
  const ref = useRef<HTMLCanvasElement>(null);

  useLayoutEffect(() => {
    const canvas = ref.current;
    if (canvas === null) return;
    /** The bitmap of the image shown, made once per image and pixel ratio. */
    let bitmap: { image: OverlayImage; ratio: number; canvas: HTMLCanvasElement } | null = null;

    const bitmapOf = (image: OverlayImage, ratio: number): HTMLCanvasElement | null => {
      if (bitmap !== null && bitmap.image === image && bitmap.ratio === ratio) return bitmap.canvas;
      const pixels = overlayPixels(image, ratio);
      if (pixels.width === 0 || pixels.height === 0) return null;
      const b = canvas.ownerDocument.createElement('canvas');
      b.width = pixels.width;
      b.height = pixels.height;
      b.getContext('2d')?.putImageData(new ImageData(pixels.data, pixels.width, pixels.height), 0, 0);
      bitmap = { image, ratio, canvas: b };
      return b;
    };

    return effect(() => {
      const image = overlay.image.value;
      const cam = camera.camera.value;
      const size = camera.viewSize.value;
      const ratio = canvas.ownerDocument.defaultView?.devicePixelRatio ?? 1;
      const pw = Math.max(0, Math.round(size.widthPt * ratio));
      const ph = Math.max(0, Math.round(size.heightPt * ratio));
      if (canvas.width !== pw) canvas.width = pw;
      if (canvas.height !== ph) canvas.height = ph;
      const g = canvas.getContext('2d');
      if (g === null) return;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, pw, ph);
      if (image === null || cam.zoom < MIN_OVERLAY_ZOOM) {
        bitmap = null;
        return;
      }
      const b = bitmapOf(image, ratio);
      if (b === null) return;
      const at = placement(image.grid, cam, size, project);
      g.imageSmoothingEnabled = false;
      const exact = at.scale === 1;
      const x = exact ? Math.round(at.x * ratio) : at.x * ratio;
      const y = exact ? Math.round(at.y * ratio) : at.y * ratio;
      const w = exact ? b.width : b.width * at.scale;
      const h = exact ? b.height : b.height * at.scale;
      g.drawImage(b, x, y, w, h);
    });
  }, []);

  const opacity = settings.values.value.overlayOpacity / 100;
  return (
    <canvas
      ref={ref}
      data-testid="overlay-layer"
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: '100%',
        height: '100%',
        display: 'block',
        opacity,
        pointerEvents: 'none',
      }}
    />
  );
}
