/**
 * The sun periods of a day at the crosshair (PSUN-6, PSUN-7): every maximal interval of the day in
 * which the sunshine state is sun, from a horizon profile alone (HOR-10: no terrain is read).
 *
 * Every change of state is found, however short the interval it bounds (D19). The state (DOM-25,
 * DOM-26) depends on the sun only through its azimuth and its upper edge e, and between two
 * neighbouring grid azimuths the horizon is fixed: a lower bound linear in the azimuth, one
 * completeness and one upper bound U. Within such a bin the state therefore changes only where one
 * of three smooth functions changes sign: e − lower (shade or not), and in an incomplete bin e − U
 * (sun or unknown) and e (night, PSUN-7). The day is cut at every instant the sun's azimuth crosses
 * a grid azimuth, and in each piece the sign changes of those functions are solved for.
 *
 * The day is sampled every minute with a midpoint; the parabola through the three samples bounds e
 * and the azimuth in between. A minute whose sun lies clear above every bound of the bins it passes
 * is sun, one at or below every lower bound is shade, and only the rest is examined. A function
 * changes sign once at most on a stretch where it runs one way; where the parabola says it turns
 * within a piece and comes near 0, it is evaluated at the turn and both halves are solved, so a
 * stretch of sun, shade or unknown of a few seconds is found. Periods shorter than a minute are
 * omitted. An unknown state at an instant with the upper edge above 0° makes the day unknown; at or
 * below 0° (night, DOM-23) it counts as no sun.
 */
import { AZIMUTH_COUNT, AZIMUTH_STEP_DEG, type HorizonProfile } from '../horizon/profile';
import { pointSunshine, type SunDirection } from './state';

/** The sun at an instant (epoch ms), from the sun model (DOM-20 to DOM-22) or a synthetic sun. */
export type SunAt = (instant: number) => SunDirection;

/** [start, end) as epoch ms; a period that runs to the end of the day ends at the next midnight. */
export type Period = readonly [number, number];

/** The sampling step: over a minute a parabola follows the sun's e and azimuth to about 1e-7°. */
const SCAN_MS = 60_000;
/** A change of state is located to within this (PSUN-6 asks 10 s). */
const ROOT_MS = 1;
const MIN_PERIOD_MS = 60_000;
/** Slack on the parabola's bounds of e and on its turns (degrees), far above its error. */
const MARGIN_DEG = 1e-3;
/** Slack on the parabola's bounds of the azimuth (grid steps). */
const MARGIN_STEPS = 1e-3;
/** A sampled interval whose azimuth moves farther than this (near the zenith) is halved first. */
const MAX_STEPS = 4;

/** The sun at an instant: e (degrees) and the azimuth in grid steps, unwrapped near a reference. */
interface Sample {
  readonly t: number;
  readonly e: number;
  readonly k: number;
}

/** The horizon over the bin from grid azimuth i to i + 1 (DOM-25), or at grid azimuth i alone. */
interface Bin {
  readonly i: number;
  readonly lowerAtI: number;
  /** The lower bound's change per grid step. */
  readonly slope: number;
  readonly complete: boolean;
  readonly upper: number;
}

type Fn = (s: Sample) => number;

class UnknownDay extends Error {}

/** PSUN-6, PSUN-7: the periods of the day [dayStart, dayEnd), or 'unknown'. */
export function sunPeriods(
  profile: HorizonProfile | undefined,
  sunAt: SunAt,
  dayStart: number,
  dayEnd: number,
): Period[] | 'unknown' {
  if (profile === undefined) return 'unknown';
  try {
    return new PeriodFinder(profile, sunAt, dayEnd).run(dayStart);
  } catch (e) {
    if (e instanceof UnknownDay) return 'unknown';
    throw e;
  }
}

/** The extremes over [−1, 1] of the parabola through y0, y1, y2 at −1, 0, 1. */
function parabolaRange(y0: number, y1: number, y2: number): [number, number] {
  let lo = Math.min(y0, y1, y2);
  let hi = Math.max(y0, y1, y2);
  const d2 = y0 - 2 * y1 + y2;
  if (d2 !== 0) {
    const u = (y0 - y2) / (2 * d2);
    if (u > -1 && u < 1) {
      const v = y1 - ((y2 - y0) * (y2 - y0)) / (8 * d2);
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
  }
  return [lo, hi];
}

function unwrap(k: number, near: number): number {
  return k + AZIMUTH_COUNT * Math.round((near - k) / AZIMUTH_COUNT);
}

class PeriodFinder {
  private readonly periods: Period[] = [];
  private start: number | undefined;

  constructor(
    private readonly profile: HorizonProfile,
    private readonly sunAt: SunAt,
    private readonly dayEnd: number,
  ) {}

  run(dayStart: number): Period[] {
    // The last instant sampled is the day's last millisecond, so a change just before midnight is seen.
    let previous = this.sample(dayStart, NaN);
    for (let t = dayStart + SCAN_MS; previous.t < this.dayEnd - 1; t += SCAN_MS) {
      const next = this.sample(Math.min(t, this.dayEnd - 1), previous.k);
      this.span(previous, next);
      previous = next;
    }
    if (this.start !== undefined) this.periods.push([this.start, this.dayEnd]);
    return this.periods.filter(([s, e]) => e - s >= MIN_PERIOD_MS);
  }

  /** The sun at t, its azimuth unwrapped to within half a turn of `near` (unless NaN). */
  private sample(t: number, near: number): Sample {
    const sun = this.sunAt(t);
    const k = (((sun.azimuthDeg / AZIMUTH_STEP_DEG) % AZIMUTH_COUNT) + AZIMUTH_COUNT) % AZIMUTH_COUNT;
    return { t, e: sun.upperEdgeDeg, k: Number.isNaN(near) ? k : unwrap(k, near) };
  }

  /** One grid azimuth's values, with the profile's check that it holds them. */
  private grid(index: number): { lower: number; upper: number; complete: boolean } {
    const i = ((index % AZIMUTH_COUNT) + AZIMUTH_COUNT) % AZIMUTH_COUNT;
    const p = this.profile;
    if (p.traced[i] !== 1) throw new Error(`the profile holds no value at ${i * AZIMUTH_STEP_DEG}°`);
    return { lower: p.lowerDeg[i] as number, upper: p.upperDeg[i] as number, complete: p.complete[i] === 1 };
  }

  /** From `from` on, the state is sun (true) or not, until the next call. */
  private emit(from: number, sunny: boolean): void {
    if (sunny) {
      if (this.start === undefined) this.start = from;
    } else if (this.start !== undefined) {
      this.periods.push([this.start, from]);
      this.start = undefined;
    }
  }

  /** The states over the sampled interval [a, b]. */
  private span(a: Sample, b: Sample): void {
    const m = this.sample((a.t + b.t) / 2, a.k);
    const [kLo, kHi] = parabolaRange(a.k, m.k, b.k);
    if (kHi - kLo > MAX_STEPS) {
      if (b.t - a.t > ROOT_MS) {
        // Near the zenith the azimuth swings fast; halve until the parabola follows it.
        this.span(a, m);
        this.span(m, { ...b, k: unwrap(b.k, m.k) });
      } else {
        // A millisecond in which the sun passes (almost) through the zenith: its state at the middle.
        const state = pointSunshine(this.profile, { azimuthDeg: m.k * AZIMUTH_STEP_DEG, upperEdgeDeg: m.e });
        if (state === 'unknown' && m.e > 0) throw new UnknownDay();
        this.emit(a.t, state === 'sun');
      }
      return;
    }
    const [eLo, eHi] = parabolaRange(a.e, m.e, b.e);
    let lowest = Infinity;
    let highest = -Infinity;
    for (let i = Math.floor(kLo - MARGIN_STEPS); i <= Math.floor(kHi + MARGIN_STEPS) + 1; i++) {
      const v = this.grid(i);
      lowest = Math.min(lowest, v.lower);
      highest = Math.max(highest, v.lower, v.upper);
    }
    // Above every bound the bins can take, the sun shines; at or below every lower bound, shade.
    if (eLo - MARGIN_DEG > highest) this.emit(a.t, true);
    else if (eHi + MARGIN_DEG <= lowest) this.emit(a.t, false);
    else this.examine(a, m, b);
  }

  /** The sampled interval [a, b] with its midpoint m, cut into pieces at the grid azimuths crossed. */
  private examine(a: Sample, m: Sample, b: Sample): void {
    const h = (b.t - a.t) / 2;
    const eCurve = (a.e - 2 * m.e + b.e) / (h * h);
    const kCurve = (a.k - 2 * m.k + b.k) / (h * h);
    // The points between which the azimuth runs one way: the samples and, where it turns, the turn.
    const points: Sample[] = [a];
    const d2 = a.k - 2 * m.k + b.k;
    const u = d2 === 0 ? 0 : (a.k - b.k) / (2 * d2);
    if (u > -1 && u < 0) points.push(this.sample(m.t + u * h, m.k));
    points.push(m);
    if (u > 0 && u < 1) points.push(this.sample(m.t + u * h, m.k));
    points.push(b);
    let from = a;
    for (let n = 1; n < points.length; n++) {
      const p = points[n - 1] as Sample;
      const q = points[n] as Sample;
      const step = q.k > p.k ? 1 : -1;
      // Each grid azimuth strictly between p and q, in the order the sun reaches it.
      for (let K = step > 0 ? Math.floor(p.k) + 1 : Math.ceil(p.k) - 1; (q.k - K) * step > 0; K += step) {
        const cross = this.solve((s) => s.k - K, p, q, K);
        this.piece(from, cross, eCurve, kCurve);
        from = cross;
      }
      this.piece(from, q, eCurve, kCurve);
      from = q;
    }
  }

  /** The horizon over the piece [p, q], which lies within one bin. */
  private bin(p: Sample, q: Sample): Bin {
    if (p.k === q.k && Number.isInteger(p.k)) {
      // A sun standing on a grid azimuth (a synthetic one) takes that azimuth's values alone.
      const v = this.grid(p.k);
      return { i: p.k, lowerAtI: v.lower, slope: 0, complete: v.complete, upper: v.upper };
    }
    const i = Math.floor((p.k + q.k) / 2);
    const va = this.grid(i);
    const vb = this.grid(i + 1);
    return {
      i,
      lowerAtI: va.lower,
      slope: vb.lower - va.lower,
      complete: va.complete && vb.complete,
      upper: Math.max(va.upper, vb.upper),
    };
  }

  /**
   * The states over the piece [p, q] of one bin: the signs of e − lower and, in an incomplete bin,
   * of e − U and of e decide it (DOM-26); each change of sign within the piece is solved for.
   */
  private piece(p: Sample, q: Sample, eCurve: number, kCurve: number): void {
    if (q.t <= p.t) return;
    const bin = this.bin(p, q);
    const fns: Fn[] = [(s) => s.e - (bin.lowerAtI + bin.slope * (s.k - bin.i))];
    const curves = [eCurve - bin.slope * kCurve];
    if (!bin.complete) {
      fns.push(
        (s) => s.e - bin.upper,
        (s) => s.e,
      );
      curves.push(eCurve, eCurve);
    }
    const near = (p.k + q.k) / 2;
    const changes: { t: number; fn: number }[] = [];
    fns.forEach((fn, index) => {
      const turn = this.turn(fn(p), fn(q), curves[index] as number, p.t, q.t);
      const v = turn === undefined ? undefined : this.sample(turn, near);
      const stretches: [Sample, Sample][] =
        v === undefined
          ? [[p, q]]
          : [
              [p, v],
              [v, q],
            ];
      for (const [x, y] of stretches) {
        if (fn(x) > 0 !== fn(y) > 0) changes.push({ t: this.solve(fn, x, y, near).t, fn: index });
      }
    });
    changes.sort((x, y) => x.t - y.t);
    const signs = fns.map((fn) => fn(p) > 0);
    let from = p.t;
    for (const change of changes) {
      this.emit(from, this.sunny(bin, signs));
      signs[change.fn] = !signs[change.fn];
      from = change.t;
    }
    this.emit(from, this.sunny(bin, signs));
  }

  /**
   * Where a function with the values fp, fq of one sign at the ends of (tp, tq) and the given
   * curvature turns within it, coming near 0 or across it: the instant to evaluate it at.
   */
  private turn(fp: number, fq: number, curve: number, tp: number, tq: number): number | undefined {
    if (curve === 0 || fp > 0 !== fq > 0) return undefined;
    const t = (tp + tq) / 2 - (fq - fp) / ((tq - tp) * curve);
    if (!(t > tp && t < tq)) return undefined;
    const v = fp + ((fq - fp) * (t - tp)) / (tq - tp) + (curve / 2) * (t - tp) * (t - tq);
    return v > 0 !== fp > 0 || Math.abs(v) < MARGIN_DEG ? t : undefined;
  }

  /** DOM-26 from the signs of e − lower, e − U and e; unknown with e above 0° ends the search. */
  private sunny(bin: Bin, signs: readonly boolean[]): boolean {
    if (!signs[0]) return false;
    if (bin.complete || signs[1]) return true;
    if (signs[2]) throw new UnknownDay();
    return false;
  }

  /**
   * The instant in (p, q) at which fn changes sign, p and q lying on opposite sides, to about
   * ROOT_MS: false position with the Illinois step, which halves a stale end's weight so that both
   * ends move. It stops once the bracket is that short, or once the value found is so small for the
   * bracket's slope that the change lies about that close: a bound on |fn| alone would stop far
   * from it where fn runs flat, as near a sun that grazes the horizon.
   */
  private solve(fn: Fn, p: Sample, q: Sample, near: number): Sample {
    let lo = p;
    let hi = q;
    let vlo = fn(p);
    let vhi = fn(q);
    let wlo = vlo;
    let whi = vhi;
    const loSign = vlo > 0;
    let side = 0;
    while (hi.t - lo.t > ROOT_MS) {
      let t = lo.t + ((hi.t - lo.t) * wlo) / (wlo - whi);
      if (!(t > lo.t && t < hi.t)) t = (lo.t + hi.t) / 2;
      const s = this.sample(t, near);
      const v = fn(s);
      if (v > 0 === loSign) {
        lo = s;
        vlo = wlo = v;
        if (side === 1) whi /= 2;
        side = 1;
      } else {
        hi = s;
        vhi = whi = v;
        if (side === -1) wlo /= 2;
        side = -1;
      }
      if (Math.abs(v) * (hi.t - lo.t) <= Math.abs(vhi - vlo) * ROOT_MS) return s;
    }
    return Math.abs(vlo) < Math.abs(vhi) ? lo : hi;
  }
}
