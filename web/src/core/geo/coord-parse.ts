/**
 * Search texts recognised as coordinates (SRCH-22), only with values in range (SRCH-23), and
 * the title of their entry (SRCH-25). A text that is not recognised is searched as a name.
 */
import { roundRatio } from '../text/numbers';
import { decimalText, dmsTextOfTenths, lv95Text } from './coord-format';
import { inLv95Area, lv95ToWgs84 } from './lv95';

/** DOM-2: the Web-Mercator latitude limit. */
export const MERCATOR_LAT_LIMIT = 85.0511287798;

export interface RecognisedCoordinates {
  readonly kind: 'decimal' | 'dms' | 'lv95';
  readonly lat: number;
  readonly lon: number;
  /** The entry's title (SRCH-25): the typed values in the map's format for their kind. */
  readonly title: string;
}

const LETTER = '([NSEWnsew])';

// Decimal degrees: a number, then optionally `°`, then optionally a hemisphere letter.
const DEC_VALUE = String.raw`([+-]?)(\d+(?:\.\d+)?)(?:\s*°)?(?:\s*${LETTER})?`;
const DECIMAL = new RegExp(String.raw`^${DEC_VALUE}(?:\s*,\s*|\s+)${DEC_VALUE}$`);

// Degrees, minutes, seconds: every part, and the letter, required.
const DMS_VALUE = String.raw`(\d{1,3})\s*°\s*(\d{1,2})\s*[′'’‘]\s*(\d{1,2}(?:\.\d+)?)\s*[″"”“]\s*${LETTER}`;
const DMS = new RegExp(String.raw`^${DMS_VALUE}\s*,?\s*${DMS_VALUE}$`);

// LV95: 7 digits, optionally grouped 1, 3, 3 by `'` or `’`, with an optional decimal part.
const LV95_VALUE = String.raw`(\d{7}(?:\.\d+)?|\d['’]\d{3}['’]\d{3}(?:\.\d+)?)`;
const LV95 = new RegExp(String.raw`^${LV95_VALUE}(?:\s*,\s*|\s+)${LV95_VALUE}$`);

const isLatLetter = (l: string): boolean => /[NSns]/.test(l);
const negativeLetter = (l: string): boolean => /[SWsw]/.test(l);

/** SRCH-23: latitude within the Web-Mercator limit, longitude within ±180°. */
function inRange(lat: number, lon: number): boolean {
  return Math.abs(lat) <= MERCATOR_LAT_LIMIT && Math.abs(lon) <= 180;
}

/** Orders two lettered values as latitude and longitude: one of each kind, either order. */
function byLetters(
  a: { value: number; letter: string },
  b: { value: number; letter: string },
): { lat: number; lon: number } | undefined {
  if (isLatLetter(a.letter) === isLatLetter(b.letter)) return undefined;
  const [latV, lonV] = isLatLetter(a.letter) ? [a, b] : [b, a];
  return {
    lat: negativeLetter(latV.letter) ? -latV.value : latV.value,
    lon: negativeLetter(lonV.letter) ? -lonV.value : lonV.value,
  };
}

function parseLv95(text: string): RecognisedCoordinates | undefined {
  const m = LV95.exec(text);
  if (m === null) return undefined;
  const values = [m[1] as string, m[2] as string].map((v) => v.replace(/['’]/g, ''));
  const e = values.find((v) => v.startsWith('2'));
  const n = values.find((v) => v.startsWith('1'));
  if (e === undefined || n === undefined) return undefined;
  const p = lv95ToWgs84(Number(e), Number(n));
  if (!inLv95Area(p.lat, p.lon)) return undefined;
  return { kind: 'lv95', lat: p.lat, lon: p.lon, title: lv95Text(e, n) };
}

function parseDms(text: string): RecognisedCoordinates | undefined {
  const m = DMS.exec(text);
  if (m === null) return undefined;
  const value = (i: number): { value: number; letter: string; tenths: bigint } | undefined => {
    const minutes = Number(m[i + 1]);
    const secondsText = m[i + 2] as string;
    const seconds = Number(secondsText);
    if (minutes >= 60 || seconds >= 60) return undefined;
    // SRCH-25: the title writes the typed values, their seconds rounded as the decimal typed
    // (DOM-33), not the sum in binary degrees, which can fall just below a tie (10.75″ → 10.7″).
    const tenths =
      BigInt(m[i] as string) * 36_000n +
      BigInt(minutes) * 600n +
      roundRatio(secondsText, 10n, 1n, 'half away from zero');
    return { value: Number(m[i]) + minutes / 60 + seconds / 3600, letter: m[i + 3] as string, tenths };
  };
  const a = value(1);
  const b = value(5);
  if (a === undefined || b === undefined) return undefined;
  const p = byLetters(a, b);
  if (p === undefined || !inRange(p.lat, p.lon)) return undefined;
  const [latPart, lonPart] = isLatLetter(a.letter) ? [a, b] : [b, a];
  const signed = (v: { letter: string; tenths: bigint }) => (negativeLetter(v.letter) ? -v.tenths : v.tenths);
  return { kind: 'dms', lat: p.lat, lon: p.lon, title: dmsTextOfTenths(signed(latPart), signed(lonPart)) };
}

function parseDecimal(text: string): RecognisedCoordinates | undefined {
  const m = DECIMAL.exec(text);
  if (m === null) return undefined;
  const [signA, numA, letterA, signB, numB, letterB] = [m[1], m[2], m[3], m[4], m[5], m[6]];
  let p: { lat: number; lon: number } | undefined;
  if (letterA !== undefined && letterB !== undefined) {
    if (signA === '-' || signB === '-') return undefined;
    p = byLetters({ value: Number(numA), letter: letterA }, { value: Number(numB), letter: letterB });
  } else if (letterA === undefined && letterB === undefined) {
    p = { lat: Number(`${signA ?? ''}${numA ?? ''}`), lon: Number(`${signB ?? ''}${numB ?? ''}`) };
  }
  if (p === undefined || !inRange(p.lat, p.lon)) return undefined;
  return { kind: 'decimal', lat: p.lat, lon: p.lon, title: decimalText(p.lat, p.lon) };
}

/** The coordinates a search text stands for (SRCH-22, SRCH-23), or undefined: search it as a name. */
export function recogniseCoordinates(text: string): RecognisedCoordinates | undefined {
  const t = text.trim();
  return parseLv95(t) ?? parseDms(t) ?? parseDecimal(t);
}
