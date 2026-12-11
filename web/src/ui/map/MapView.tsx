/**
 * The map element `#map` (MAP-1, UI-10, UI-11, UI-15, WEB-11): it fills the window and holds, from
 * bottom to top, the tile canvas, the overlay canvas `#overlay-layer`, the marks drawn by other
 * features (the position dot and its accuracy circle, the sun line), the crosshair, and the focus
 * ring. It takes pointer, wheel and key input, keeps the map's size, the needed tiles and the
 * frames up to date, and requests the failed tiles again when the network returns (MAP-12).
 */
import { effect } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import type { App } from '../../app/app';
import { createMapTiles } from '../../services/tiles/map-tiles';
import { useApp } from '../context';
import { realNow } from '../motion';
import { MapInteraction, wheelDeltaPx } from './interaction';
import './map.css';
import { MapRenderer } from './renderer';
import { visibleTiles } from './tile-grid';

/** UI-15: Ink lines with a Paper edge through the centre of a 32 × 32 pt box. */
export function Crosshair() {
  const d = 'M16 3V29M3 16H29';
  return (
    <svg class="crosshair" data-testid="crosshair" viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
      <path d={d} fill="none" stroke="#ffffff" stroke-width="6" stroke-linecap="round" />
      <path d={d} fill="none" stroke="#14202b" stroke-width="3" stroke-linecap="round" />
    </svg>
  );
}

/** A pointer event's real time: its own time stamp unless that is not of this page's clock. */
function eventTime(event: Event): number {
  const now = realNow();
  const t = event.timeStamp;
  return t > now - 1000 && t <= now + 1 ? t : now;
}

function startMap(app: App, element: HTMLDivElement, tileCanvas: HTMLCanvasElement, overlayCanvas: HTMLCanvasElement) {
  const { map, ports } = app;
  const disposers: (() => void)[] = [];
  const listen = <K extends keyof HTMLElementEventMap>(
    type: K,
    handler: (event: HTMLElementEventMap[K]) => void,
    options?: AddEventListenerOptions,
  ) => {
    element.addEventListener(type, handler, options);
    disposers.push(() => element.removeEventListener(type, handler, options));
  };

  const measure = () => {
    const rect = element.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) map.setSize({ width: rect.width, height: rect.height });
  };
  measure();
  const onResize = () => measure();
  window.addEventListener('resize', onResize);
  disposers.push(() => window.removeEventListener('resize', onResize));
  const observer = new ResizeObserver(measure);
  observer.observe(element);
  disposers.push(() => observer.disconnect());

  const shown = () => app.navigation.stack.peek().length === 0 && app.visible.peek();
  let renderer: MapRenderer | null = null;
  const tiles = createMapTiles<ImageBitmap>({
    network: app.network,
    clock: ports.clock,
    decode: (bytes) =>
      ports.work.track('map: decode', createImageBitmap(new Blob([bytes as BlobPart], { type: 'image/png' }))),
    release: (image) => image.close(),
    onChange: () => renderer?.invalidate(),
  });
  renderer = new MapRenderer({
    tileCanvas,
    overlayCanvas,
    map,
    tiles,
    work: ports.work,
    probe: ports.probe,
    overlayOpacity: () => app.settings.peek().overlayOpacityPercent / 100,
    overlayShown: () => app.overlay.peek() === 'sun-shade',
    shown,
  });
  const draw = renderer;
  disposers.push(() => draw.dispose());

  // NET-4: the tiles of the view, requested as the camera or the size changes.
  disposers.push(
    effect(() => {
      const view = map.camera.value;
      const { width, height } = map.size.value;
      if (width <= 0 || height <= 0) return;
      const { tiles: placed } = visibleTiles(view, width, height);
      tiles.setNeeded(placed.map((t) => ({ key: t.key, n: t.n, x: t.x, y: t.y, priority: -t.distance })));
      draw.invalidate();
    }),
  );
  // A frame whenever the map is shown again (UI-9: the first frame of a return shows the camera).
  disposers.push(
    effect(() => {
      if (app.navigation.stack.value.length === 0 && app.visible.value) draw.invalidate();
    }),
  );
  disposers.push(
    effect(() => {
      overlayCanvas.style.opacity = String(app.settings.value.overlayOpacityPercent / 100);
      // The overlay layer exists only while `Sun & shade` is selected (SHADE-9, UI-49).
      overlayCanvas.hidden = app.overlay.value !== 'sun-shade';
      void map.overlayPainter.value;
      draw.invalidate();
    }),
  );
  disposers.push(map.onInvalidate(() => draw.invalidate()));
  // MAP-12: when the network returns, the tiles that could not be loaded are requested again.
  let wasOnline = app.online.peek();
  disposers.push(
    effect(() => {
      const online = app.online.value;
      if (online && !wasOnline) tiles.networkReturned();
      wasOnline = online;
    }),
  );

  const interaction = new MapInteraction({
    map,
    clock: ports.clock,
    work: ports.work,
    reducedMotion: () => ports.platform.reducedMotion(),
  });
  // A page that turns hidden draws no frames: running motions jump to their end.
  disposers.push(
    effect(() => {
      if (!app.visible.value) interaction.finishMotion();
    }),
  );

  const point = (event: PointerEvent | WheelEvent) => {
    const rect = element.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  const input = (event: PointerEvent) => ({
    id: event.pointerId,
    ...point(event),
    t: eventTime(event),
    button: event.button,
  });
  listen('pointerdown', (event) => {
    delete element.dataset.keyFocus;
    if (event.button !== 0) return;
    try {
      element.setPointerCapture(event.pointerId);
    } catch {
      // A pointer that is already gone cannot be captured; its events still arrive.
    }
    interaction.gestures.down(input(event));
  });
  listen('pointermove', (event) => interaction.gestures.move(input(event)));
  // MAP-9: the map follows each move of a finger at once. Without a listener that may cancel the
  // touch moves, Chromium acknowledges a move before the page sees it and hands it over with the
  // next frame, so the map, its frame and the coordinates would show the previous move meanwhile;
  // with one, each move reaches the page before the browser takes the next. The map handles every
  // touch itself (`touch-action: none`), so cancelling the browser's own handling changes nothing.
  listen(
    'touchmove',
    (event) => {
      if (event.cancelable) event.preventDefault();
    },
    { passive: false },
  );
  listen('pointerup', (event) => interaction.gestures.up(input(event)));
  listen('pointercancel', (event) => interaction.gestures.cancel(event.pointerId));
  listen('lostpointercapture', (event) => interaction.gestures.cancel(event.pointerId));
  // MAP-4: no rotation by the secondary button, and no context menu over the map.
  listen('contextmenu', (event) => event.preventDefault());
  listen(
    'wheel',
    (event) => {
      event.preventDefault();
      const { x, y } = point(event);
      interaction.wheel(wheelDeltaPx(event.deltaY, event.deltaMode, map.size.peek().height), event.ctrlKey, x, y);
    },
    { passive: false },
  );
  listen('keydown', (event) => {
    // With a modifier the keys are the browser's (its own zoom with Ctrl).
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    if (!interaction.key(event.key)) return;
    event.preventDefault();
    element.dataset.keyFocus = '';
  });
  listen('blur', () => delete element.dataset.keyFocus);

  return () => {
    interaction.stopMotion();
    interaction.gestures.dropPendingTap();
    for (const dispose of disposers.reverse()) dispose();
  };
}

export function MapView({ marks }: { marks?: ComponentChildren }) {
  const app = useApp();
  const mapRef = useRef<HTMLDivElement>(null);
  const tileRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const element = mapRef.current;
    const tileCanvas = tileRef.current;
    const overlayCanvas = overlayRef.current;
    if (element === null || tileCanvas === null || overlayCanvas === null) return;
    return startMap(app, element, tileCanvas, overlayCanvas);
  }, [app]);
  return (
    <div
      class="map"
      data-testid="map"
      ref={mapRef}
      tabIndex={0}
      role="application"
      aria-roledescription="map"
      aria-label="Map"
      aria-keyshortcuts="+ -"
    >
      <canvas class="map-canvas map-tiles" ref={tileRef} aria-hidden="true" />
      <canvas class="map-canvas map-overlay" data-testid="overlay-layer" ref={overlayRef} aria-hidden="true" />
      <div class="map-marks" aria-hidden="true">
        {marks}
        <Crosshair />
      </div>
      <div class="map-focus-ring" aria-hidden="true" />
    </div>
  );
}
