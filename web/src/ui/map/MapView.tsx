// The map: its tile canvas, its gestures and keys, and what is drawn above the tiles (VIEW-6, VIEW-7,
// SITE-4, LOOK-5; D1 "Why no map library", D4.11, D8 decision 10).
//
// `#map` fills the map screen, edge to edge (VIEW-6), and is the view of the camera: its box gives the
// camera's view size, its centre is the crosshair (VIEW-7). It holds the tile canvas, then the overlay, the
// position dot, the sun line and the crosshair, in that order of drawing. It is a focusable
// `role="application"` named `Map` whose description names its key commands (D8 decision 10). It has no
// CSS transition, animation or transform: the map is always north up and flat.

import type { JSX } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { useApp } from '../look/context.ts';
import { Crosshair } from './Crosshair.tsx';
import { attachGestures, createMapGestures } from './gestures.ts';
import { attachKeys, MAP_DESCRIPTION } from './keys.ts';
import { OverlayLayer } from './OverlayLayer.tsx';
import { PositionDot } from './PositionDot.tsx';
import { SunLine } from './SunLine.tsx';
import { startTilesCanvas } from './tiles-canvas.ts';

/** `#map` contains the tile canvas and is a focusable `role="application"` named `Map` (D8 decision 10). */
export function MapView(): JSX.Element {
  const ctx = useApp();
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useLayoutEffect(() => {
    const element = host.current;
    const tiles = canvas.current;
    if (element === null || tiles === null) return;
    const { camera, platform } = ctx;
    // The view's size before the first frame, and on every change of the map's box.
    const measure = (): void => {
      const box = element.getBoundingClientRect();
      camera.setViewSize(box.width, box.height);
    };
    measure();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    observer?.observe(element);
    const stopTiles = startTilesCanvas(ctx, tiles, element);
    const stopGestures = attachGestures(element, createMapGestures({ clock: platform.clock, camera }));
    const stopKeys = attachKeys(element, camera);
    return () => {
      observer?.disconnect();
      stopTiles();
      stopGestures();
      stopKeys();
    };
  }, []);

  return (
    <div
      ref={host}
      data-testid="map"
      role="application"
      aria-label="Map"
      aria-description={MAP_DESCRIPTION}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: the map takes the keys of SITE-4 (D8 decision 10)
      tabIndex={0}
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
        touchAction: 'none',
        userSelect: 'none',
        WebkitUserSelect: 'none',
      }}
    >
      <canvas
        ref={canvas}
        style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', display: 'block' }}
      />
      <OverlayLayer />
      <PositionDot />
      <SunLine />
      <Crosshair />
    </div>
  );
}
