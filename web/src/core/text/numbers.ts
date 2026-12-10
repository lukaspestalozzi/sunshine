/**
 * Rounding (DOM-33) and locale-independent numbers (DOM-32).
 *
 * DOM-33 rounds "a number as the decimal it stands for, as typed or as the shortest decimal that
 * reads back as the same binary value". So the rounding here works on that decimal, exactly, in
 * BigInt arithmetic: 0.125 rounds half up to 0.13 although x * 100 is 12.499999999999998 in
 * binary. Never `toFixed` (it rounds the binary value) and never `Intl.NumberFormat` (locale).
 */

export type RoundingRule = 'half up' | 'half away from zero' | 'down' | 'up';

/** A decimal n / 10^scale, exactly. */
interface Decimal {
  readonly n: bigint;
  readonly scale: number;
}

/** A finite number as its shortest decimal, or a typed decimal text such as `2632479.50`. */
function decimalOf(x: number | string): Decimal {
  const text = typeof x === 'number' ? shortest(x) : x.trim();
  const m = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(text);
  if (m === null || (m[2] === '' && (m[3] ?? '') === '')) throw new RangeError(`not a decimal: ${text}`);
  const int = m[2] ?? '';
  const frac = m[3] ?? '';
  const exp = Number(m[4] ?? '0');
  let n = BigInt(`${int}${frac}` || '0');
  let scale = frac.length - exp;
  if (scale < 0) {
    n *= 10n ** BigInt(-scale);
    scale = 0;
  }
  return { n: m[1] === '-' ? -n : n, scale };
}

function shortest(x: number): string {
  if (!Number.isFinite(x)) throw new RangeError(`not a finite number: ${x}`);
  return String(x); // ECMAScript's Number::toString is the shortest round-trip decimal
}

/** ⌊a / b⌋ for b > 0. */
function floorDiv(a: bigint, b: bigint): bigint {
  const q = a / b;
  return a % b !== 0n && a < 0n ? q - 1n : q;
}

/**
 * x × num / den rounded to an integer by the rule, exactly, with x read as its decimal (DOM-33).
 * `den` > 0.
 */
export function roundRatio(x: number | string, num: bigint, den: bigint, rule: RoundingRule): bigint {
  const d = decimalOf(x);
  const a = d.n * num; // x × num / den = a / b
  const b = den * 10n ** BigInt(d.scale);
  switch (rule) {
    case 'half up':
      return floorDiv(2n * a + b, 2n * b);
    case 'half away from zero': {
      const r = floorDiv(2n * (a < 0n ? -a : a) + b, 2n * b);
      return a < 0n ? -r : r;
    }
    case 'down':
      return floorDiv(a, b);
    case 'up':
      return -floorDiv(-a, b);
  }
}

/** x rounded to `decimals` decimals by the rule, as an integer count of 10^−decimals. */
export function roundToDecimals(x: number | string, decimals: number, rule: RoundingRule): bigint {
  return decimals >= 0
    ? roundRatio(x, 10n ** BigInt(decimals), 1n, rule)
    : roundRatio(x, 1n, 10n ** BigInt(-decimals), rule) * 10n ** BigInt(-decimals);
}

/**
 * An integer count of 10^−decimals as text: ASCII digits, a dot, a hyphen-minus before a
 * negative value and never `-0` (DOM-32).
 */
export function scaledText(units: bigint, decimals: number): string {
  const neg = units < 0n;
  const digits = (neg ? -units : units).toString().padStart(decimals + 1, '0');
  const body = decimals > 0 ? `${digits.slice(0, -decimals)}.${digits.slice(-decimals)}` : digits;
  return neg ? `-${body}` : body;
}

/** x rounded by the rule and written with exactly `decimals` decimals (DOM-32, DOM-33). */
export function formatFixed(x: number | string, decimals: number, rule: RoundingRule): string {
  return scaledText(roundToDecimals(x, decimals, rule), Math.max(0, decimals));
}

/** A whole number with `'` between groups of three digits (LV95 metres, DOM-32). */
export function groupThousands(units: bigint): string {
  const neg = units < 0n;
  const digits = (neg ? -units : units).toString();
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, "'");
  return neg ? `-${grouped}` : grouped;
}

/**
 * A distance in metres as SRCH-15 writes it, rounded half up (DOM-33): whole tens of metres
 * below 1000 m, kilometres with one decimal below 10.0 km, else whole kilometres.
 */
export function distanceText(metres: number): string {
  const tens = roundRatio(metres, 1n, 10n, 'half up');
  if (tens * 10n < 1000n) return `${(tens * 10n).toString()} m`;
  const tenthsKm = roundRatio(metres, 1n, 100n, 'half up');
  if (tenthsKm < 100n) return `${scaledText(tenthsKm, 1)} km`;
  return `${roundRatio(metres, 1n, 1000n, 'half up').toString()} km`;
}
