// The colours of LOOK-1 (D4.11). `tokens.css` holds the same values as the custom properties
// `--c-<name>`; `tokens.test.ts` holds the two together.

/** One entry per colour name of LOOK-1, in lower case, as `#RRGGBB`. */
export const COLOURS: Readonly<Record<string, string>> = Object.freeze({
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
});
