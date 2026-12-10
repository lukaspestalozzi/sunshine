/**
 * The sun line (SUN-9, UI-16): from the crosshair's centre towards the sun's azimuth, north up, in
 * Sun with an Ink edge; solid, dashed or dotted by the crosshair's state, each pattern starting at
 * the centre. Drawn over the map and the overlay, under the floating elements (UI-11); not announced
 * (UI-46). Its style, azimuth and length are exposed for the tests (UI-54).
 *
 * Its length depends on where the floating elements are, so it is measured again whenever the map
 * screen's elements change (a card appears, a text wraps, the window changes).
 */
import { useSignal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import type { SunLineStyle } from '../../app/point-states';
import { useApp } from '../context';
import type { Box } from './sun-line-length';
import { sunLineLength } from './sun-line-length';

/** UI-12 and STEPS.md 6.11: the floating elements of the map screen. */
const FLOATING = [
  'coordinates-label',
  'settings-button',
  'location-button',
  'attribution-button',
  'overlay-toggle',
  'overlay-status-card',
  'attribution',
  'first-run-hint',
  'debug-box',
  'sun-panel',
  'offline-notice',
  'slowed-notice',
];

/** The Ink edge's width; the Sun line inside it is narrower. */
const EDGE_WIDTH = 6;
const LINE_WIDTH = 3;

/**
 * The patterns (SUN-9), each starting at the crosshair's centre: the Ink edge of a dash reaches
 * 1.5 pt beyond the Sun dash at both ends; a dot's edge is its rim.
 */
const PATTERNS: Readonly<
  Record<SunLineStyle, { sun?: string; ink?: string; inkOffset?: number; cap: 'butt' | 'round' | 'square' }>
> = {
  solid: { cap: 'square' },
  dashed: { sun: '12 8', ink: '15 5', inkOffset: 1.5, cap: 'butt' },
  dotted: { sun: '0.01 9', ink: '0.01 9', cap: 'round' },
};

interface Layout {
  readonly centre: { readonly x: number; readonly y: number };
  readonly shorterSide: number;
  readonly obstacles: readonly Box[];
}

function sameLayout(a: Layout, b: Layout): boolean {
  if (a.centre.x !== b.centre.x || a.centre.y !== b.centre.y || a.shorterSide !== b.shorterSide) return false;
  if (a.obstacles.length !== b.obstacles.length) return false;
  return a.obstacles.every((o, i) => {
    const p = b.obstacles[i] as Box;
    return o.left === p.left && o.top === p.top && o.right === p.right && o.bottom === p.bottom;
  });
}

function measure(screen: Element, layer: SVGSVGElement): Layout {
  const r = layer.getBoundingClientRect();
  const obstacles: Box[] = [];
  for (const id of FLOATING) {
    for (const el of screen.querySelectorAll(`[data-testid="${id}"]`)) {
      if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
      // The visible bounds: those of a marked part (the attribution button's circle), else the element's.
      const visible = el.hasAttribute('data-visible-bounds') ? el : (el.querySelector('[data-visible-bounds]') ?? el);
      const b = visible.getBoundingClientRect();
      if (b.width === 0 && b.height === 0) continue;
      obstacles.push({ left: b.left - r.left, top: b.top - r.top, right: b.right - r.left, bottom: b.bottom - r.top });
    }
  }
  return { centre: { x: r.width / 2, y: r.height / 2 }, shorterSide: Math.min(r.width, r.height), obstacles };
}

export function SunLine() {
  const { sun, point } = useApp();
  const layerRef = useRef<SVGSVGElement>(null);
  const layout = useSignal<Layout | null>(null);

  useEffect(() => {
    const layer = layerRef.current;
    const screen = layer?.closest('[data-testid="map-screen"]') ?? null;
    if (layer === null || screen === null) return;
    const update = () => {
      const next = measure(screen, layer);
      const last = layout.peek();
      if (last === null || !sameLayout(last, next)) layout.value = next;
    };
    update();
    // The line's own attributes change with it; only the other elements' changes move the obstacles.
    const mutations = new MutationObserver((records) => {
      if (records.some((m) => !layer.contains(m.target))) update();
    });
    mutations.observe(screen, { subtree: true, childList: true, attributes: true, characterData: true });
    const sizes = new ResizeObserver(update);
    sizes.observe(layer);
    const panel = screen.querySelector('[data-testid="sun-panel"]');
    if (panel !== null) sizes.observe(panel);
    return () => {
      mutations.disconnect();
      sizes.disconnect();
    };
  }, []);

  const azimuth = sun.position.value.azimuthDeg;
  const style = point.lineStyle.value;
  const l = layout.value;
  const length = l === null ? 0 : sunLineLength(l.centre, l.shorterSide, azimuth, l.obstacles, EDGE_WIDTH / 2 + 1);
  const cx = l?.centre.x ?? 0;
  const cy = l?.centre.y ?? 0;
  const a = (azimuth * Math.PI) / 180;
  const x2 = cx + Math.sin(a) * length;
  const y2 = cy - Math.cos(a) * length;
  const pattern = PATTERNS[style];
  return (
    <svg ref={layerRef} class="sun-line-layer" aria-hidden="true">
      <g
        data-testid="sun-line"
        data-style={style}
        data-azimuth={String(azimuth)}
        data-length={String(length)}
        stroke-width={EDGE_WIDTH}
        fill="none"
      >
        <line
          x1={cx}
          y1={cy}
          x2={x2}
          y2={y2}
          stroke="#14202B"
          stroke-width={EDGE_WIDTH}
          stroke-dasharray={pattern.ink}
          stroke-dashoffset={pattern.inkOffset}
          stroke-linecap={pattern.cap}
        />
        <line
          x1={cx}
          y1={cy}
          x2={x2}
          y2={y2}
          stroke="#FFC400"
          stroke-width={LINE_WIDTH}
          stroke-dasharray={pattern.sun}
          stroke-linecap={pattern.cap === 'round' ? 'round' : 'butt'}
        />
      </g>
    </svg>
  );
}
