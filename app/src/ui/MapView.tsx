import { computed, effect, type ReadonlySignal, signal } from '@preact/signals';
import { addProtocol, Map as MapLibre, type RasterTileSource, setMaxParallelImageRequests, setWorkerCount, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { MAX_ZOOM } from '../core/map';
import { REGION_ZOOM } from '../core/region';
import { WINTER_TILE_PT, WINTER_ZOOMS } from '../core/winter-map';
import type { KeptTiles, Port } from '../platform/port';
import type { Maps } from '../state/maps';
import type { MyLocation } from '../state/my-location';
import type { Overlay } from '../state/overlay';
import { settings } from '../state/settings';
import { camera, viewSize } from '../state/view';
import { listen } from './gestures';
import { layout } from './layout';
import { OverlayLayer } from './overlay-layer';
import { PositionLayer } from './position-layer';
import { followLack, ROUTE_TILES, routeTiles } from './route-tiles';
import { texts } from './texts';
import { MapTiles } from './tiles';
import { winterTiles } from './winter-tiles';

setWorkerUrl(workerUrl);
// The map has picture tiles only: the workers have nothing to do.
setWorkerCount(1);
// The gate decides how many requests are in progress (AD-4).
setMaxParallelImageRequests(Number.MAX_SAFE_INTEGER);

/** A size is no whole number only because of how the browser reckons with it. */
const HAIR_PT = 0.01;

interface MapViewProps {
  readonly port: Port;
  readonly overlay: Overlay;
  readonly location: MyLocation;
  readonly maps: Maps;
}

export function MapView({ port, overlay, location, maps }: MapViewProps) {
  const element = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (element.current && canvas.current) showMap(element.current, canvas.current, port, overlay, location, maps);
  }, [port, overlay, location, maps]);
  return (
    <div class="map" ref={element} tabIndex={0} role="application" aria-label={texts.map}>
      <div class="map-canvas" ref={canvas} />
    </div>
  );
}

/** A source of images on the map. */
interface Images {
  readonly id: string;
  readonly tiles: MapTiles;
  /** The size of an image in pt. At half the size, the map shows images of the next tile zoom (EARTH-4). */
  readonly size: number;
  /** The tile zooms. Beyond the last one, the map enlarges its images. */
  readonly first: number;
  readonly last: number;
  /** The map zoom from which on they show. */
  readonly from?: number;
  readonly isShown: ReadonlySignal<boolean>;
}

/** The sun and the shade lie below them. */
const ROUTES = 'routes';

/** The images of both maps and of the ski routes, from the lowest to the uppermost (OVL-5). */
function imagesOf(port: Port, { hasWinter, hasOpenTopoMap, routes }: Maps): Images[] {
  const { keptTiles } = port;
  const { first, sheets, last } = WINTER_ZOOMS;
  const stored = () => new MapTiles((...tile) => (keptTiles as KeptTiles).stored('map', ...tile));
  const openTopoMap = { size: 256, first: 0, last: MAX_ZOOM };
  const winter = { size: WINTER_TILE_PT, isShown: hasWinter };
  const { tileSize, minzoom, maxzoom } = ROUTE_TILES;
  return [
    ...(keptTiles
      ? [
          // Under the images of zoom 17 lie those of zoom 16 that the phone has stored. They show where one above isn't there (VIEW-6).
          { ...openTopoMap, id: 'stored', tiles: stored(), first: REGION_ZOOM, last: REGION_ZOOM, from: REGION_ZOOM - 0.5, isShown: hasOpenTopoMap },
          // Offline, those of every zoom show where one of the winter map isn't stored (VIEW-15).
          { ...openTopoMap, id: 'stored-below', tiles: stored(), isShown: computed(() => hasWinter.value && hasOpenTopoMap.value) },
        ]
      : []),
    { ...openTopoMap, id: 'map', tiles: new MapTiles((...tile) => port.tile('map', ...tile)), isShown: computed(() => !hasWinter.value) },
    // The finer ones end at the border. Where there is none, the one below shows, enlarged (VIEW-15).
    { ...winter, id: 'winter', tiles: winterTiles(port), first, last: sheets },
    { ...winter, id: 'winter-inland', tiles: winterTiles(port), first: sheets + 1, last, from: sheets - 1.5 },
    { id: ROUTES, tiles: routeTiles(port), size: tileSize, first: minzoom, last: maxzoom, isShown: routes.isOn },
  ];
}

const visibilityOf = ({ isShown }: Images) => (isShown.value ? 'visible' : 'none');

function showMap(element: HTMLElement, container: HTMLElement, port: Port, { shown }: Overlay, { dot }: MyLocation, maps: Maps): void {
  const images = imagesOf(port, maps);
  for (const { id, tiles } of images) addProtocol(id, tiles.answer);
  const map = new MapLibre({
    container,
    style: {
      version: 8,
      sources: Object.fromEntries(
        images.map(({ id, size, first, last }) => [
          id,
          { type: 'raster', tiles: [`${id}://{z}/{x}/{y}`], tileSize: size, minzoom: first, maxzoom: last },
        ]),
      ),
      // Where the map draws nothing, the page behind it shows Fog.
      layers: images.map((one) => ({
        id: one.id,
        source: one.id,
        type: 'raster',
        minzoom: one.from ?? 0,
        layout: { visibility: visibilityOf(one) },
        paint: { 'raster-fade-duration': 0 },
      })),
    },
    interactive: false,
    attributionControl: false,
    trackResize: false,
    // The winter map has four times as many tiles in a window. Without a limit, those off the screen would fill the memory.
    maxTileCacheSize: 400,
    // `core` keeps the camera within its limits. The crosshair may reach the edge of the world.
    transformConstrain: (center, zoom) => ({ center, zoom }),
  });
  // Once more when the system has taken the graphics from the page: MapLibre then builds its source anew, and not these layers.
  const hasStyle = signal(false);
  map.on('style.load', () => {
    for (const { id, tiles } of images) tiles.follow(map.getSource(id) as RasterTileSource);
    map.addLayer(new OverlayLayer(shown), ROUTES);
    map.addLayer(new PositionLayer(dot));
    hasStyle.value = true;
  });
  followLack(map, (images.find(({ id }) => id === ROUTES) as Images).tiles, maps.routes);
  map.on('webglcontextlost', () => {
    hasStyle.value = false;
  });
  port.isOnline.subscribe((isOnline) => {
    if (isOnline && hasStyle.peek()) for (const { id, tiles } of images) tiles.retry(map, id);
  });
  effect(() => {
    // All are read first, so that a change that comes without a style isn't lost.
    const visibilities = images.map(visibilityOf);
    if (!hasStyle.value) return;
    // MapLibre loads only the images of a source that shows.
    for (const [i, { id }] of images.entries()) map.setLayoutProperty(id, 'visibility', visibilities[i]);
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
