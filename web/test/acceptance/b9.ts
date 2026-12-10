/**
 * The B.9 smoke test's pure parts: the reference horizons and the observers read from
 * `spec/testdata/SETS.md`, B.9's pass rule, and the Markdown report. No files, no terrain.
 */

/** One observer of B.9: a point set of B.11 with its centre and the reference horizons. */
export interface B9Place {
  readonly name: string;
  readonly set: string;
  readonly lat: number;
  readonly lon: number;
  /** SETS.md section 2's ground height, metres. */
  readonly groundM: number;
  /** Azimuth (degrees) → reference horizon (degrees), as SETS.md writes it. */
  readonly reference: ReadonlyMap<number, { readonly deg: number; readonly text: string }>;
}

const cells = (line: string): string[] =>
  line
    .split('|')
    .slice(1, -1)
    .map((c) => c.trim());

/** The lines of a Markdown table that starts with the header line `header…`. */
function table(lines: readonly string[], header: RegExp, from = 0): { head: string[]; rows: string[][] } {
  const start = lines.findIndex((l, i) => i >= from && header.test(l));
  if (start < 0) throw new Error(`SETS.md: no table with the header ${header}`);
  const rows: string[][] = [];
  for (let i = start + 2; i < lines.length && lines[i]!.startsWith('|'); i++) rows.push(cells(lines[i]!));
  return { head: cells(lines[start]!), rows };
}

const number = (text: string, what: string): number => {
  if (!/^-?\d+(?:\.\d+)?$/.test(text)) throw new Error(`SETS.md: ${what} "${text}" is not a number`);
  return Number(text);
};

/** Reads B.9's observers and reference horizons from the text of `spec/testdata/SETS.md`. */
export function readB9(setsMd: string): B9Place[] {
  const lines = setsMd.split(/\r?\n/);
  const section2 = lines.findIndex((l) => /^## 2 Plausibility horizons/.test(l));
  if (section2 < 0) throw new Error('SETS.md: no section "2 Plausibility horizons"');

  // Section 1: each set's centre, "Interlaken 46.6863, 7.8632".
  const centres = new Map<string, { lat: number; lon: number }>();
  for (const r of table(lines, /^\| Set \| Centre or area \|/).rows) {
    const m = /^.+? (-?\d+(?:\.\d+)?), (-?\d+(?:\.\d+)?)$/.exec(r[1] ?? '');
    if (m) centres.set(r[0]!, { lat: Number(m[1]), lon: Number(m[2]) });
  }

  // Section 2: "Ground heights: Interlaken 568.1 m, Lauterbrunnen 785.6 m, …".
  const groundLine = lines.slice(section2).find((l) => l.includes('Ground heights:'));
  if (groundLine === undefined) throw new Error('SETS.md: no ground heights in section 2');
  const grounds = new Map<string, number>();
  const groundText = groundLine.slice(groundLine.indexOf('Ground heights:'));
  for (const m of groundText.matchAll(/(?:Ground heights: |, )([^,:.]+?) (\d+(?:\.\d+)?) m/g))
    grounds.set(m[1]!, Number(m[2]));

  const t = table(lines, /^\| Azimuth \|/, section2);
  const places = t.head.slice(1).map((h, col) => {
    const m = /^(.+) \((T-[A-Z]+)\)$/.exec(h);
    if (!m) throw new Error(`SETS.md: column "${h}" is not "<place> (<set>)"`);
    const [name, set] = [m[1]!, m[2]!];
    const centre = centres.get(set);
    if (centre === undefined) throw new Error(`SETS.md: no centre of ${set} in section 1`);
    const groundM = grounds.get(name);
    if (groundM === undefined) throw new Error(`SETS.md: no ground height of ${name}`);
    const reference = new Map<number, { deg: number; text: string }>();
    for (const r of t.rows) {
      const az = /^(\d+)°$/.exec(r[0] ?? '');
      if (!az) throw new Error(`SETS.md: azimuth "${r[0]}" is not "<n>°"`);
      const text = r[col + 1] ?? '';
      reference.set(Number(az[1]), { deg: number(text, `${set} at ${az[1]}°`), text });
    }
    return { name, set, ...centre, groundM, reference };
  });
  if (places.length === 0) throw new Error('SETS.md: the table of section 2 has no places');
  return places;
}

/** B.9's pass rule (with an allowance for the float arithmetic of the difference). */
export function b9Passes(referenceDeg: number, appDeg: number): boolean {
  const eps = 1e-9;
  if (referenceDeg >= 3) return Math.abs(appDeg - referenceDeg) <= 1.0 + eps;
  return appDeg >= referenceDeg - 1.0 - eps;
}

/** One azimuth of one place, as the smoke test found it. */
export interface B9Row {
  readonly azimuthDeg: number;
  readonly referenceText: string;
  readonly referenceDeg: number;
  /** The app's horizon (HOR-1), its ray traced to the end. */
  readonly appDeg: number;
  readonly complete: boolean;
  /** The same azimuth in the crosshair's profile, traced with HOR-5's early stop. */
  readonly crosshair: { readonly deg: number; readonly complete: boolean; readonly stoppedEarly: boolean };
}

export interface B9Result {
  readonly place: B9Place;
  readonly groundM: number;
  readonly rows: readonly B9Row[];
}

/** A number with `digits` decimals; a value that rounds to zero is `0.00`, never `-0.00`. */
const fixed = (v: number, digits = 2): string => {
  const t = v.toFixed(digits);
  return /^-0\.?0*$/.test(t) ? t.slice(1) : t;
};
const signed = (v: number): string => {
  const t = fixed(v);
  return t.startsWith('-') || Number(t) === 0 ? t : `+${t}`;
};
const coordinate = (v: number, pos: string, neg: string): string => `${fixed(Math.abs(v), 4)}° ${v < 0 ? neg : pos}`;

const crosshairSame = (r: B9Row): boolean => r.crosshair.deg === r.appDeg && r.crosshair.complete === r.complete;

function verdict(r: B9Row): string {
  const pass = b9Passes(r.referenceDeg, r.appDeg);
  const rule = r.referenceDeg >= 3 ? '±1.0°' : 'at most 1.0° under';
  const text = pass ? `pass (${rule})` : `**miss** (${rule})`;
  return r.complete ? text : `${text}; incomplete, lower bound`;
}

function crosshairText(r: B9Row): string {
  const same = crosshairSame(r);
  if (r.crosshair.stoppedEarly)
    return same ? 'same; ray stopped early (HOR-5)' : `stopped early at ${fixed(r.crosshair.deg)}° (HOR-5)`;
  return same ? 'same' : `**differs**: ${fixed(r.crosshair.deg)}°${r.crosshair.complete ? '' : ', incomplete'}`;
}

/** The report `docs/generation/web-b9-smoke.md`. */
export function renderB9(results: readonly B9Result[], how: readonly string[]): string {
  const out: string[] = [];
  const counts = results.map((r) => ({
    r,
    pass: r.rows.filter((x) => b9Passes(x.referenceDeg, x.appDeg)).length,
    early: r.rows.filter((x) => x.crosshair.stoppedEarly).length,
    differs: r.rows.filter((x) => !x.crosshair.stoppedEarly && !crosshairSame(x)).length,
  }));
  const sum = (f: (c: (typeof counts)[number]) => number): number => counts.reduce((s, c) => s + f(c), 0);
  const pass = sum((c) => c.pass);
  const total = sum((c) => c.r.rows.length);
  const differs = sum((c) => c.differs);
  out.push(
    '# B.9 smoke test of the website',
    '',
    'Generated by `npm run test:b9` in `web/` (`web/test/acceptance/b9-smoke.run.ts`); do not edit it by hand.',
    '',
    'Spec B.9 is informative: a smoke test, not a gate and not an exact oracle. The reference',
    'horizons are those of `spec/testdata/SETS.md` section 2 (Mapterhorn zoom 13, rays to 40 km); an',
    "app's value passes when the reference is 3° or more and the app is within ±1.0° of it, or when the",
    'reference is below 3° and the app is at most 1.0° under it (terrain beyond 40 km may raise it).',
    '',
    ...how,
    '',
    '## Summary',
    '',
    `${pass} of ${total} azimuths pass, ${total - pass} miss. The crosshair's profile holds the App value at every ` +
      `azimuth whose ray it traced to the end${differs === 0 ? '' : `, except at ${differs}`}.`,
    '',
    '| Place | Set | Pass | Miss | Ground, app | Ground, reference | Crosshair rays stopped early (HOR-5) |',
    '| --- | --- | --- | --- | --- | --- | --- |',
  );
  for (const c of counts)
    out.push(
      `| ${c.r.place.name} | ${c.r.place.set} | ${c.pass} | ${c.r.rows.length - c.pass} | ${fixed(c.r.groundM, 1)} m | ${fixed(c.r.place.groundM, 1)} m | ${c.early} of ${c.r.rows.length} |`,
    );
  for (const r of results) {
    const p = r.place;
    out.push(
      '',
      `## ${p.name} (${p.set}), ${coordinate(p.lat, 'N', 'S')}, ${coordinate(p.lon, 'E', 'W')}`,
      '',
      '| Azimuth | Reference | App | App - reference | Verdict | Crosshair profile |',
      '| --- | --- | --- | --- | --- | --- |',
    );
    for (const x of r.rows)
      out.push(
        `| ${x.azimuthDeg}° | ${x.referenceText}° | ${fixed(x.appDeg)}° | ${signed(x.appDeg - x.referenceDeg)}° | ${verdict(x)} | ${crosshairText(x)} |`,
      );
  }
  return `${out.join('\n')}\n`;
}
