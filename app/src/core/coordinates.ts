import { MAX_LATITUDE, type Position } from './map';

/** The formats of positions, by their names in the settings (EARTH-5, CFG-1). */
export const COORDINATE_FORMATS = ['Decimal', 'Degrees, minutes, seconds', 'Swiss grid LV95'] as const;
export type CoordinateFormat = (typeof COORDINATE_FORMATS)[number];

/** EARTH-5 */
export function formatPosition(position: Position, format: CoordinateFormat): string {
  const { lat, lon } = position;
  if (format === 'Swiss grid LV95') {
    const grid = toSwissGrid(position);
    if (grid) return `${metres(grid.east)}, ${metres(grid.north)}`;
  }
  const angle = format === 'Degrees, minutes, seconds' ? sexagesimal : decimal;
  return `${angle(lat, 'N', 'S')}, ${angle(lon, 'E', 'W')}`;
}

/** `46.6863° N` */
const decimal = (value: number, positive: string, negative: string) => {
  const rounded = Math.abs(value).toFixed(4);
  return `${rounded}° ${letter(value, Number(rounded), positive, negative)}`;
};

/** `46°49′05.5″ N` */
const sexagesimal = (value: number, positive: string, negative: string) => {
  const tenths = Math.round(Math.abs(value) * 36_000);
  const degrees = Math.floor(tenths / 36_000);
  const minutes = Math.floor((tenths % 36_000) / 600);
  const seconds = (tenths % 600) / 10;
  const text = `${degrees}°${String(minutes).padStart(2, '0')}′${seconds.toFixed(1).padStart(4, '0')}″`;
  return `${text} ${letter(value, tenths, positive, negative)}`;
};

/** The letter follows the rounded value; what rounds to 0 gets the positive letter. */
const letter = (value: number, rounded: number, positive: string, negative: string) =>
  value < 0 && rounded !== 0 ? negative : positive;

/** `2'632'479` */
const metres = (value: number) => String(Math.round(value)).replace(/\B(?=(\d{3})+$)/g, "'");

/**
 * The position in the Swiss grid LV95 in metres, or nothing outside its area. The formulas are swisstopo's approximate
 * ones ("Approximate formulas for the transformation between Swiss projection coordinates and WGS84"): the latitude and
 * the longitude are the differences from Bern in units of 10 000″.
 */
export function toSwissGrid({ lat, lon }: Position): { readonly east: number; readonly north: number } | null {
  if (lat < 45.81 || lat > 47.81 || lon < 5.95 || lon > 10.5) return null;
  const p = (lat * 3600 - 169_028.66) / 10_000;
  const l = (lon * 3600 - 26_782.5) / 10_000;
  return {
    east: 2_600_072.37 + 211_455.93 * l - 10_938.51 * l * p - 0.36 * l * p ** 2 - 44.54 * l ** 3,
    north: 1_200_147.07 + 308_807.95 * p + 3_745.25 * l ** 2 + 76.63 * p ** 2 - 194.56 * l ** 2 * p + 119.79 * p ** 3,
  };
}

/** The position of coordinates in the Swiss grid LV95, or nothing outside its area. These are swisstopo's formulas for the way back. */
export function fromSwissGrid(east: number, north: number): Position | null {
  const y = (east - 2_600_000) / 1_000_000;
  const x = (north - 1_200_000) / 1_000_000;
  // In units of 10 000″.
  const l = 2.6779094 + 4.728982 * y + 0.791484 * y * x + 0.1306 * y * x ** 2 - 0.0436 * y ** 3;
  const p = 16.9023892 + 3.238272 * x - 0.270978 * y ** 2 - 0.002528 * x ** 2 - 0.0447 * y ** 2 * x - 0.014 * x ** 3;
  const position = { lat: (p * 100) / 36, lon: (l * 100) / 36 };
  return toSwissGrid(position) && position;
}

/** `46.6863°`; the sign may be missing here and in the next one. */
const DECIMAL = /(\d{1,3}(?:\.\d+)?)\s*°?/.source;
/** `46°41′10.7″` with every mark of FIND-6 */
const SEXAGESIMAL = /(\d{1,3})(?:\s*°\s*|\s+)(\d{1,2})(?:\s*[′'’]\s*|\s+)(\d{1,2}(?:\.\d+)?)\s*[″"”]?/.source;
/** `2'632'479`, also with decimals, as swisstopo's map gives them */
const GRID = /(\d['’]?\d{3}['’]?\d{3}(?:\.\d+)?)/.source;
const LETTER = /([NSEW])/.source;

/** Two of the same kind, with a comma or a space between them. */
const pair = (one: string) => new RegExp(`^${one}(?:\\s*,\\s*|\\s+)${one}$`, 'i');

/** An angle in degrees, and of which kind it is when a letter says so. NaN stands for minutes or seconds beyond 59. */
interface Angle {
  readonly degrees: number;
  readonly letter?: string;
}

const signed = (sign: string, degrees: number): Angle => ({ degrees: /[-−]/.test(sign) ? -degrees : degrees });

const lettered = (letter: string, [degrees, minutes, seconds]: number[]): Angle => {
  const isWhole = (minutes ?? 0) < 60 && (seconds ?? 0) < 60;
  const value = isWhole ? (degrees as number) + (minutes ?? 0) / 60 + (seconds ?? 0) / 3600 : Number.NaN;
  return { degrees: /[SW]/i.test(letter) ? -value : value, letter };
};

/** How two angles can be written, with what reads the parts of one of them. */
const ANGLES: readonly (readonly [RegExp, (parts: string[]) => Angle])[] = [
  [pair(`([-+−]?)${DECIMAL}`), ([sign, degrees]) => signed(sign as string, Number(degrees))],
  ...[DECIMAL, SEXAGESIMAL].flatMap((angle): [RegExp, (parts: string[]) => Angle][] => [
    [pair(`${angle}\\s*${LETTER}`), (parts) => lettered(parts.at(-1) as string, parts.slice(0, -1).map(Number))],
    [pair(`${LETTER}\\s*${angle}`), ([letter, ...parts]) => lettered(letter as string, parts.map(Number))],
  ]),
];

/** The position that a text gives in one of the formats of FIND-6, or nothing for any other text. */
export function positionIn(text: string): Position | null {
  const grid = pair(GRID).exec(text)?.slice(1).map((metres) => Number(metres.replace(/['’]/g, '')));
  if (grid) {
    // The north is never as large as the east.
    return fromSwissGrid(Math.max(...grid), Math.min(...grid));
  }
  for (const [form, read] of ANGLES) {
    const parts = form.exec(text)?.slice(1);
    if (!parts) continue;
    const half = parts.length / 2;
    const [first, second] = [read(parts.slice(0, half)), read(parts.slice(half))];
    const isLongitude = ({ letter = '' }: Angle) => /[EW]/i.test(letter);
    // Without letters, the latitude comes first.
    const [lat, lon] = isLongitude(first) ? [second, first] : [first, second];
    if (lat.letter && isLongitude(lat) === isLongitude(lon)) return null;
    return Math.abs(lat.degrees) <= MAX_LATITUDE && Math.abs(lon.degrees) <= 180 ? { lat: lat.degrees, lon: lon.degrees } : null;
  }
  return null;
}
