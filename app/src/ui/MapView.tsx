import { effect } from '@preact/signals';
import { addProtocol, Map as MapLibre, type RasterTileSource, setMaxParallelImageRequests, setWorkerCount, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { MAX_ZOOM } from '../core/map';
import type { Port } from '../platform/port';
import { camera } from '../state/view';
import { listen } from './gestures';
import { layout, layoutOf } from './layout';
import { texts } from './texts';
import { MapTiles } from './tiles';

setWorkerUrl(workerUrl);
// The map has picture tiles only: the workers have nothing to do.
setWorkerCount(1);
// The gate decides how many requests are in progress (AD-4).
setMaxParallelImageRequests(Number.MAX_SAFE_INTEGER);

export function MapView({ port }: { port: Port }) {
  const element = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (element.current && canvas.current) showMap(element.current, canvas.current, port);
  }, [port]);
  return (
    <div class="map" ref={element} tabIndex={0} role="application" aria-label={texts.map}>
      <div class="map-canvas" ref={canvas} />
    </div>
  );
}

function showMap(element: HTMLElement, container: HTMLElement, port: Port): void {
  const fog = getComputedStyle(element).getPropertyValue('--fog');
  const tiles = new MapTiles(port, fog);
  addProtocol('tile', tiles.answer);
  const map = new MapLibre({
    container,
    style: {
      version: 8,
      sources: {
        // 256 px: the map shows tile zoom min(17, z + 1 rounded half up) of EARTH-4.
        map: { type: 'raster', tiles: ['tile://{z}/{x}/{y}'], tileSize: 256, maxzoom: MAX_ZOOM },
      },
      layers: [
        { id: 'fog', type: 'background', paint: { 'background-color': fog } },
        { id: 'map', type: 'raster', source: 'map', paint: { 'raster-fade-duration': 0 } },
      ],
    },
    interactive: false,
    attributionControl: false,
    trackResize: false,
    // `core` keeps the camera within its limits. The crosshair may reach the edge of the world.
    transformConstrain: (center, zoom) => ({ center, zoom }),
  });
  map.once('style.load', () => {
    tiles.follow(map.getSource('map') as RasterTileSource);
    port.isOnline.subscribe((isOnline) => {
      if (isOnline) tiles.retry(map, 'map');
    });
  });

  let width = element.clientWidth;
  listen(element, () => ({ x: width / 2, y: layout.peek().crosshairTop }));

  const resize = () => {
    width = element.clientWidth;
    const height = element.clientHeight;
    layout.value = layoutOf(width, height);
    map.resize();
    // The map's centre is the middle of what the padding leaves, and that is the crosshair.
    const below = height - 2 * layout.peek().crosshairTop;
    map.setPadding({ top: Math.max(0, -below), bottom: Math.max(0, below), left: 0, right: 0 });
    map.redraw();
  };
  new ResizeObserver(resize).observe(element);

  effect(() => {
    const { lat, lon, zoom } = camera.value;
    map.jumpTo({ center: [lon, lat], zoom });
  });
}
