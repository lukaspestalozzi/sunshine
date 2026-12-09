// Text measurement with the app's typefaces at the browser's text size (UI-36, UI-47).

export type Role = 'title' | 'headline' | 'heading' | 'body' | 'label' | 'labelBold' | 'secondary' | 'value' | 'badge' | 'small' | 'mono';

const ROLES: Record<Role, { rem: number; weight: number; mono?: boolean }> = {
  title: { rem: 1.4375, weight: 700 },
  headline: { rem: 1.1875, weight: 600 },
  heading: { rem: 1, weight: 700 },
  body: { rem: 1, weight: 400 },
  label: { rem: 0.9375, weight: 600 },
  labelBold: { rem: 0.9375, weight: 700 },
  secondary: { rem: 0.875, weight: 400 },
  value: { rem: 0.875, weight: 600 },
  badge: { rem: 0.875, weight: 700 },
  small: { rem: 0.75, weight: 600 },
  mono: { rem: 0.75, weight: 500, mono: true },
};

const FAMILY = "'Atkinson Hyperlegible Next Variable', 'Atkinson Hyperlegible Next', sans-serif";
const MONO = "'Atkinson Hyperlegible Mono Variable', 'Atkinson Hyperlegible Mono', monospace";

let ctx: CanvasRenderingContext2D | null = null;

/** Forgets the measuring context, whose font resolution a browser may keep from before the fonts loaded. */
export function resetMeasure(): void {
  ctx = null;
}
function context(): CanvasRenderingContext2D {
  if (!ctx) {
    ctx = document.createElement('canvas').getContext('2d')!;
    // The font's unrounded advances, as the page's text-rendering (styles.css) lays text out.
    ctx.textRendering = 'geometricPrecision';
  }
  return ctx;
}

/** The root font size in px (16 at the default text size). */
export function rootSize(): number {
  return parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
}

export function fontOf(role: Role): { css: string; size: number; lineHeight: number } {
  const r = ROLES[role];
  const size = r.rem * rootSize();
  return { css: `${r.weight} ${size}px ${r.mono ? MONO : FAMILY}`, size, lineHeight: Math.round(size * 1.3) };
}

/** The advance width of a text in a role. */
export function measure(text: string, role: Role): number {
  const g = context();
  g.font = fontOf(role).css;
  return g.measureText(text).width;
}

/** The baseline's distance from the top of a line box of the role's line height. */
export function baselineOffset(role: Role): number {
  const f = fontOf(role);
  const g = context();
  g.font = f.css;
  const m = g.measureText('Hg');
  const asc = m.fontBoundingBoxAscent;
  const desc = m.fontBoundingBoxDescent;
  return (f.lineHeight - (asc + desc)) / 2 + asc;
}
