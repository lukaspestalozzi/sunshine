/**
 * The named positions of the `{position}` type (STEPS.md 3.2): the places of DOM-4's table, by the
 * name before its parenthesis, and `the Alps overview` (DOM-4's default location). Read from
 * `spec/SPEC.md` itself, so that a place means what the spec says, never a copy.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const REPO_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));

export interface Place {
  name: string;
  lat: number;
  lon: number;
  /** The zone DOM-4's table gives for examples; informative. */
  zone: string;
}

/** Parses `46.6863° N` or `7.8632° E` into signed degrees. */
export function parseDegrees(text: string): number {
  const m = /^(\d+(?:\.\d+)?)° ([NSEW])$/.exec(text.trim());
  if (!m) throw new Error(`not a coordinate in degrees: "${text}"`);
  const v = Number(m[1]);
  return m[2] === 'S' || m[2] === 'W' ? -v : v;
}

/** The places of DOM-4 from the spec's text. */
export function readPlaces(specText: string): Place[] {
  const lines = specText.split('\n');
  const start = lines.findIndex((l) => l.startsWith('**DOM-4 '));
  if (start < 0) throw new Error('spec/SPEC.md: DOM-4 not found');
  const overview = /map centre (\d+(?:\.\d+)?° N), (\d+(?:\.\d+)?° E) at map zoom/.exec(lines[start] ?? '');
  if (!overview?.[1] || !overview[2]) throw new Error('spec/SPEC.md: DOM-4 has no default location');
  const places: Place[] = [
    {
      name: 'the Alps overview',
      lat: parseDegrees(overview[1]),
      lon: parseDegrees(overview[2]),
      zone: 'Europe/Zurich',
    },
  ];
  let i = start + 1;
  while (i < lines.length && !lines[i]!.startsWith('| Place |')) i += 1;
  for (i += 2; i < lines.length && lines[i]!.startsWith('|'); i += 1) {
    const cells = lines[i]!.split('|')
      .slice(1, -1)
      .map((c) => c.trim());
    const [name, lat, lon, zone] = cells;
    if (!name || !lat || !lon || !zone) throw new Error(`spec/SPEC.md: DOM-4 row not read: ${lines[i]}`);
    places.push({ name: name.replace(/\s*\(.*\)$/, ''), lat: parseDegrees(lat), lon: parseDegrees(lon), zone });
  }
  if (places.length < 2) throw new Error('spec/SPEC.md: the place table of DOM-4 is empty');
  return places;
}

export const PLACES: readonly Place[] = readPlaces(readFileSync(`${REPO_ROOT}spec/SPEC.md`, 'utf8'));
