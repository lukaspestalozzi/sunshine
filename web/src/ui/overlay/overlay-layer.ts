// The `Sun & shade` overlay on the map (SHADE-8, UI-11, UI-34, UI-35): the image of a step as a
// georeferenced north-up MapLibre canvas source on its four corners, drawn by a raster layer with
// nearest-neighbour sampling and no fade, directly above the map tiles and below everything the
// map screen draws over the map. The image is opaque; `Overlay opacity` is the layer's opacity, so
// a change shows in the next frame without drawing the image again (PERF-17). An element with the
// test id `overlay-layer` (UI-49) is shown exactly while an overlay is drawn.

import type { CanvasSource, Map as MapLibreMap } from 'maplibre-gl';
import { latOfMercY, lonOfMercX } from '../../core/geo';
import { viewMerc, type OverlayView } from '../../core/overlay-grid';

const SOURCE = 'sun-shade';
const LAYER = 'sun-shade';

export class OverlayLayer {
  private readonly canvas = document.createElement('canvas');
  private readonly ctx: CanvasRenderingContext2D;
  private readonly marker: HTMLDivElement;
  private added = false;
  private visible = false;
  private opacity = 0.6;
  private coords: [[number, number], [number, number], [number, number], [number, number]] | null = null;

  constructor(private readonly map: MapLibreMap) {
    this.canvas.width = 1;
    this.canvas.height = 1;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: false })!;
    this.marker = document.createElement('div');
    this.marker.dataset.testid = 'overlay-layer';
    this.marker.setAttribute('aria-hidden', 'true');
    Object.assign(this.marker.style, { position: 'absolute', inset: '0', pointerEvents: 'none', display: 'none' });
    map.getContainer().append(this.marker);
  }

  /** The first style layer above the map tiles, so that the overlay goes right above them. */
  private beforeId(): string | undefined {
    const layers = this.map.getStyle()?.layers ?? [];
    const i = layers.findIndex((l) => l.id === 'otm');
    const next = i >= 0 ? layers[i + 1] : undefined;
    return next && next.id !== LAYER ? next.id : undefined;
  }

  private ensure(): boolean {
    if (this.added) return true;
    if (!this.map.isStyleLoaded() || !this.coords) return false;
    this.map.addSource(SOURCE, { type: 'canvas', canvas: this.canvas, coordinates: this.coords, animate: false });
    this.map.addLayer(
      {
        id: LAYER,
        type: 'raster',
        source: SOURCE,
        layout: { visibility: this.visible ? 'visible' : 'none' },
        paint: {
          'raster-opacity': this.opacity,
          // A change of `Overlay opacity` shows in the next frame, without a transition (PERF-17).
          'raster-opacity-transition': { duration: 0, delay: 0 },
          'raster-resampling': 'nearest',
          'raster-fade-duration': 0,
        },
      },
      this.beforeId(),
    );
    this.added = true;
    return true;
  }

  /** Draws an image of `width` × `height` px covering the view's area (DOM-13). */
  draw(view: OverlayView, rgba: Uint8ClampedArray, width: number, height: number): void {
    const m = viewMerc(view);
    const w = lonOfMercX(m.x0);
    const e = lonOfMercX(m.x1);
    const n = latOfMercY(m.y0);
    const s = latOfMercY(m.y1);
    this.coords = [
      [w, n],
      [e, n],
      [e, s],
      [w, s],
    ];
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    this.ctx.putImageData(new ImageData(rgba as Uint8ClampedArray<ArrayBuffer>, width, height), 0, 0);
    this.visible = true;
    if (!this.ensure()) {
      this.map.once('load', () => this.refresh());
      return;
    }
    this.refresh();
  }

  private refresh(): void {
    if (!this.ensure()) return;
    const src = this.map.getSource(SOURCE) as CanvasSource | undefined;
    if (src && this.coords) {
      src.setCoordinates(this.coords);
      // Copy the canvas into the texture once (the source does not animate).
      src.play();
      src.pause();
    }
    this.map.setLayoutProperty(LAYER, 'visibility', this.visible ? 'visible' : 'none');
    this.map.setPaintProperty(LAYER, 'raster-opacity', this.opacity);
    this.marker.style.display = this.visible ? 'block' : 'none';
    this.map.triggerRepaint();
  }

  hide(): void {
    this.visible = false;
    this.marker.style.display = 'none';
    if (this.added) this.map.setLayoutProperty(LAYER, 'visibility', 'none');
  }

  setOpacity(percent: number): void {
    this.opacity = Math.min(1, Math.max(0, percent / 100));
    if (this.added) {
      this.map.setPaintProperty(LAYER, 'raster-opacity', this.opacity);
      this.map.triggerRepaint();
    }
  }

  get shown(): boolean {
    return this.visible;
  }
}
