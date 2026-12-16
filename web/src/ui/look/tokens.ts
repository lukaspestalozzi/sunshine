// The colours of LOOK-1 (D4.11), the only colour values of the website. `tokens.css` holds the same
// values as the custom properties `--c-<name>` for the style sheets; this file holds them for the code,
// as `#RRGGBB` and as numbers for the canvases. `tokens.test.ts` holds the two files together and finds
// any colour written anywhere else.
//
// The app has a light appearance only (LOOK-1): there is no other set of values, for dark mode or else.

const VALUES = {
  paper: '#FFFFFF',
  ink: '#14202B',
  slate: '#4A5866',
  sun: '#FFC400',
  shade: '#3A6496',
  night: '#0E1B2C',
  fog: '#E1E6EB',
  hatch: '#66717D',
  here: '#D42A20',
  stale: '#8A949E',
} as const;

/** A colour name of LOOK-1, in lower case. */
export type ColourName = keyof typeof VALUES;

/** The colours by their name, typed: `PALETTE.shade`. The same object as `COLOURS`. */
export const PALETTE: Readonly<Record<ColourName, string>> = Object.freeze({ ...VALUES });

/** One entry per colour name of LOOK-1, in lower case, as `#RRGGBB`. */
export const COLOURS: Readonly<Record<string, string>> = PALETTE;

/** Red, green and blue of a colour, each 0 to 255. */
export type Rgb = readonly [r: number, g: number, b: number];

/** The colours as numbers, for the canvases and for pixel arithmetic. */
export const RGB: Readonly<Record<ColourName, Rgb>> = Object.freeze(
  Object.fromEntries(
    (Object.keys(VALUES) as ColourName[]).map((name) => {
      const hex = VALUES[name];
      return [
        name,
        Object.freeze([
          Number.parseInt(hex.slice(1, 3), 16),
          Number.parseInt(hex.slice(3, 5), 16),
          Number.parseInt(hex.slice(5, 7), 16),
        ] as const),
      ];
    }),
  ) as Record<ColourName, Rgb>,
);

/** A colour with an alpha from 0 to 1, as a canvas or a style takes it: `rgb(r g b / a)`. */
export function withAlpha(name: ColourName, alpha: number): string {
  const [r, g, b] = RGB[name];
  const a = Math.min(1, Math.max(0, alpha));
  return `rgb(${r} ${g} ${b} / ${a})`;
}

/** The custom property of a colour, for a style: `var(--c-shade)`. */
export function cssVar(name: ColourName): string {
  return `var(--c-${name})`;
}
