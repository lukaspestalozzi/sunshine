// Times of a case (spec/cases/README.md 2.3): "HH:MM" or "HH:MM:SS" on the case's date in its
// zone, optionally followed by a space and a UTC offset written as DOM-18 writes offsets. Part of
// the case runner; independent of the app's own time code. Trust-critical (PROJ-3).

export class MalformedCase extends Error {}

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function fmt(zone: string): Intl.DateTimeFormat {
  let f = fmtCache.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    fmtCache.set(zone, f);
  }
  return f;
}

/** The zone's wall clock at an instant, as milliseconds of a naive UTC timeline. */
export function wallMs(instant: number, zone: string): number {
  const parts = Object.fromEntries(fmt(zone).formatToParts(new Date(instant)).map((p) => [p.type, p.value]));
  return Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
}

/** The zone's UTC offset at an instant, in minutes (instants on whole seconds). */
export function offsetMinutes(instant: number, zone: string): number {
  const whole = Math.floor(instant / 1000) * 1000;
  return Math.round((wallMs(whole, zone) - whole) / 60000);
}

/** Every instant at which the zone's clock shows the naive wall time (0, 1 or 2 instants). */
export function instantsOfWall(naive: number, zone: string): number[] {
  const out = new Set<number>();
  for (let h = -48; h <= 48; h++) {
    const guessOffset = offsetMinutes(naive + h * 1800000, zone);
    const instant = naive - guessOffset * 60000;
    if (wallMs(instant, zone) === naive) out.add(instant);
  }
  return [...out].sort((a, b) => a - b);
}

function naiveOf(date: string, hh: number, mm: number, ss: number): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) throw new MalformedCase(`bad date ${date}`);
  return Date.UTC(+m[1], +m[2] - 1, +m[3], hh, mm, ss);
}

export function parseOffset(text: string): number {
  if (text === 'UTC') return 0;
  const m = /^UTC([+-])(\d{1,2})(?::(\d{2}))?$/.exec(text);
  if (!m) throw new MalformedCase(`bad offset ${text}`);
  return (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + (m[3] ? +m[3] : 0));
}

/** The instant a case time names (README 2.3); throws MalformedCase where it names none or two. */
export function caseInstant(time: string, date: string, zone: string): number {
  const m = /^(\d{2}):(\d{2})(?::(\d{2}))?(?: (UTC\S*))?$/.exec(time);
  if (!m) throw new MalformedCase(`bad time "${time}"`);
  let hh = +m[1];
  const mm = +m[2];
  const ss = m[3] ? +m[3] : 0;
  let d = date;
  if (hh === 24 && mm === 0 && ss === 0) {
    const n = new Date(naiveOf(date, 0, 0, 0) + 86400000);
    d = n.toISOString().slice(0, 10);
    hh = 0;
  } else if (hh > 23 || mm > 59 || ss > 59) {
    throw new MalformedCase(`bad time "${time}"`);
  }
  const naive = naiveOf(d, hh, mm, ss);
  if (m[4]) {
    const off = parseOffset(m[4]);
    const instant = naive - off * 60000;
    if (wallMs(instant, zone) !== naive || offsetMinutes(instant, zone) !== off) {
      throw new MalformedCase(`${time} on ${date} does not occur in ${zone} at that offset`);
    }
    return instant;
  }
  const all = instantsOfWall(naive, zone);
  if (all.length !== 1) throw new MalformedCase(`${time} on ${date} occurs ${all.length} times in ${zone}`);
  return all[0];
}

/** The instant as the zone's wall clock "YYYY-MM-DD HH:MM:SS UTC±H", for messages. */
export function describe(instant: number | null, zone: string): string {
  if (instant === null) return 'none';
  const w = new Date(wallMs(instant, zone)).toISOString().replace('T', ' ').slice(0, 19);
  const off = offsetMinutes(instant, zone);
  const a = Math.abs(off);
  return `${w} UTC${off < 0 ? '-' : '+'}${Math.floor(a / 60)}${a % 60 ? ':' + String(a % 60).padStart(2, '0') : ''}`;
}
