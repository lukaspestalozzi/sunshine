import { effect } from '@preact/signals';
import { addProtocol, Map as MapLibre, type RasterTileSource, setMaxParallelImageRequests, setWorkerCount, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { MAX_ZOOM } from '../core/map';
import { REGION_ZOOM } from '../core/region';
import type { Port } from '../platform/port';
import type { MyLocation } from '../state/my-location';
import type { Overlay } from '../state/overlay';
import { settings } from '../state/settings';
import { camera, viewSize } from '../state/view';
import { listen } from './gestures';
import { layout } from './layout';
import { OverlayLayer } from './overlay-layer';
import { PositionLayer } from './position-layer';
import { texts } from './texts';
import { MapTiles } from './tiles';

setWorkerUrl(workerUrl);
// The map has picture tiles only: the workers have nothing to do.
setWorkerCount(1);
// The gate decides how many requests are in progress (AD-4).
setMaxParallelImageRequests(Number.MAX_SAFE_INTEGER);

/** A size is no whole number only because of how the browser reckons with it. */
const HAIR_PT = 0.01;

const IMAGES = { type: 'raster', paint: { 'raster-fade-duration': 0 } } as const;

interface MapViewProps {
  readonly port: Port;
  readonly overlay: Overlay;
  readonly location: MyLocation;
}

export function MapView({ port, overlay, location }: MapViewProps) {
  const element = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (element.current && canvas.current) showMap(element.current, canvas.current, port, overlay, location);
  }, [port, overlay, location]);
  return (
    <div class="map" ref={element} tabIndex={0} role="application" aria-label={texts.map}>
      <div class="map-canvas" ref={canvas} />
    </div>
  );
}

function showMap(element: HTMLElement, container: HTMLElement, port: Port, { shown }: Overlay, { dot }: MyLocation): void {
  const { keptTiles } = port;
  const tiles = new MapTiles((...tile) => port.tile('map', ...tile));
  addProtocol('tile', tiles.answer);
  // Under the images of zoom 17 lie those of zoom 16 that the phone has stored. They show where one above isn't there (VIEW-6).
  const under = keptTiles && new MapTiles((...tile) => keptTiles.stored('map', ...tile));
  if (under) addProtocol('stored', under.answer);
  const map = new MapLibre({
    container,
    style: {
      version: 8,
      sources: {
        // 256 px: the map shows tile zoom min(17, z + 1 rounded half up) of EARTH-4.
        map: { type: 'raster', tiles: ['tile://{z}/{x}/{y}'], tileSize: 256, maxzoom: MAX_ZOOM },
        ...(under && {
          stored: { type: 'raster', tiles: ['stored://{z}/{x}/{y}'], tileSize: 256, minzoom: REGION_ZOOM, maxzoom: REGION_ZOOM },
        }),
      },
      // Where the map draws nothing, the page behind it shows Fog.
      layers: [
        ...(under ? [{ ...IMAGES, id: 'stored', source: 'stored', minzoom: REGION_ZOOM - 0.5 }] : []),
        { ...IMAGES, id: 'map', source: 'map' },
      ],
    },
    interactive: false,
    attributionControl: false,
    trackResize: false,
    // `core` keeps the camera within its limits. The crosshair may reach the edge of the world.
    transformConstrain: (center, zoom) => ({ center, zoom }),
  });
  // Once more when the system has taken the graphics from the page: MapLibre then builds its source anew, and not these layers.
  map.on('style.load', () => {
    tiles.follow(map.getSource('map') as RasterTileSource);
    under?.follow(map.getSource('stored') as RasterTileSource);
    map.addLayer(new OverlayLayer(shown));
    map.addLayer(new PositionLayer(dot));
  });
  map.once('style.load', () => {
    port.isOnline.subscribe((isOnline) => {
      if (isOnline) tiles.retry(map, 'map');
    });
  });
  effect(() => {
    // The map draws them with its next frame.
    void [shown.value, settings.overlayOpacity.value, dot.value];
    map.triggerRepaint();
  });

  listen(element, () => viewSize.peek()?.crosshair ?? { x: 0, y: 0 });

  const resize = () => {
    const top = layout.value.crosshairTop;
    const exact = element.getBoundingClientRect();
    // The map draws whole points only. So it goes beyond a window that ends within one, and none of the window stays empty.
    const [width, height] = [Math.ceil(exact.width - HAIR_PT), Math.ceil(exact.height - HAIR_PT)];
    container.style.width = `${width}px`;
    container.style.height = `${height}px`;
    const before = viewSize.peek();
    if (width !== before?.width || height !== before.height || top !== before.crosshair.y) {
      viewSize.value = { width, height, crosshair: { x: exact.width / 2, y: top } };
    }
    map.resize();
    // The map's centre is the middle of what the padding leaves, and that is the crosshair.
    const below = height - 2 * top;
    map.setPadding({ top: Math.max(0, -below), bottom: Math.max(0, below), left: 0, right: width - exact.width });
    map.redraw();
  };
  new ResizeObserver(resize).observe(element);
  effect(resize);

  effect(() => {
    const { lat, lon, zoom } = camera.value;
    map.jumpTo({ center: [lon, lat], zoom });
  });
}
