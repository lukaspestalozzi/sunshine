/**
 * Finding, reading and validating the cases (spec/cases/README.md section 1, TEST-4).
 *
 * A case that breaks the format fails with every problem found: an unknown kind, an unknown or
 * ill-typed field of [input], [expected] or [tolerance], a malformed time (2.3), an unknown tile
 * set. Nothing is guessed or repaired.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseToml } from 'smol-toml';
import {
  COORDINATE_FORMATS,
  KINDS,
  RESOLUTIONS,
  STATES,
  SUN_EVENT_NAMES,
  WHOLE_DAY,
  isKindName,
  type ExpectedType,
  type InputType,
  type KindName,
  type KindSpec,
} from './kinds';
import { MalformedCaseError, checkZone, parseCaseTime, parseDate } from './times';

export const PLATFORMS = ['android', 'ios', 'web'] as const;
export type Platform = (typeof PLATFORMS)[number];

/** A case folder found on disk. */
export interface CaseFolder {
  /** The folder name: the case's id in test names and reports. */
  readonly name: string;
  /** The folder relative to the repository root, e.g. `spec/cases/ref-1`. */
  readonly source: string;
  readonly dir: string;
}

/** A case that passed validation. */
export interface LoadedCase {
  readonly name: string;
  readonly source: string;
  readonly ref: string;
  readonly description: string;
  readonly rules: readonly string[];
  readonly kind: KindName;
  readonly dem: readonly string[];
  readonly platforms: readonly Platform[] | undefined;
  readonly input: Readonly<Record<string, unknown>>;
  readonly expected: Readonly<Record<string, unknown>>;
  readonly tolerance: Readonly<Record<string, number>>;
  /** With `points` or an array `azimuth_deg` (2.2, 3.7): the number of elements. */
  readonly elements: number | undefined;
}

const TOP_LEVEL = ['ref', 'description', 'rules', 'kind', 'dem', 'platforms', 'input', 'expected', 'tolerance'];

// --- finding ------------------------------------------------------------------------------------

/**
 * Every case folder of `spec/cases/` and `spec/extra-cases/`, approved cases first, each in
 * natural order of names (ref-2 before ref-10). Files such as `spec/cases/README.md` are not cases.
 */
export function findCaseFolders(specDir: string): CaseFolder[] {
  const folders: CaseFolder[] = [];
  for (const area of ['cases', 'extra-cases']) {
    const root = join(specDir, area);
    if (!existsSync(root)) continue;
    const names = readdirSync(root, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
      .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
    for (const name of names) folders.push({ name, source: `spec/${area}/${name}`, dir: join(root, name) });
  }
  return folders;
}

/**
 * Whether a case runs on the platform: `platforms` absent means all three (README 1). A file
 * that cannot be read or parsed counts as the platform's, so that it runs and fails.
 */
export function runsOn(folder: CaseFolder, platform: Platform): boolean {
  try {
    const data = parseToml(readFileSync(join(folder.dir, 'case.toml'), 'utf8'));
    const platforms = data['platforms'];
    // A malformed `platforms` (not an array, empty, an unknown name) runs everywhere and fails.
    if (!Array.isArray(platforms) || platforms.length === 0) return true;
    return platforms.includes(platform) || platforms.some((p) => !PLATFORMS.includes(p as Platform));
  } catch {
    return true;
  }
}

// --- reading and validating ----------------------------------------------------------------------

const isObject = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date);
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isInteger = (v: unknown): v is number => Number.isInteger(v);
const isString = (v: unknown): v is string => typeof v === 'string';
const isLatLon = (v: unknown): boolean => Array.isArray(v) && v.length === 2 && v.every(isNumber);
const isList = (v: unknown, each: (e: unknown) => boolean, nonEmpty = true): boolean =>
  Array.isArray(v) && (!nonEmpty || v.length > 0) && v.every(each);
/** A table's own entry: a case field named `constructor` or `toString` is unknown, not inherited. */
const own = <T>(table: Readonly<Record<string, T>>, key: string): T | undefined =>
  Object.hasOwn(table, key) ? table[key] : undefined;
const COLOUR = /^#[0-9A-Fa-f]{6}$/;
const TILE_KEY = /^\d+\/\d+\/\d+$/;

/** Reads and validates `<folder>/case.toml`. Throws MalformedCaseError listing every problem. */
export function loadCase(folder: CaseFolder, knownSets: ReadonlySet<string>): LoadedCase {
  const file = join(folder.dir, 'case.toml');
  if (!existsSync(file)) throw new MalformedCaseError(`${folder.source} has no case.toml`);
  let data: Record<string, unknown>;
  try {
    data = parseToml(readFileSync(file, 'utf8'));
  } catch (e) {
    throw new MalformedCaseError(`case.toml is not valid TOML: ${(e as Error).message}`);
  }
  return validateCase(data, folder, knownSets);
}

/** Validates a parsed case file (README 1, 2, 3). */
export function validateCase(
  data: Readonly<Record<string, unknown>>,
  folder: Pick<CaseFolder, 'name' | 'source'>,
  knownSets: ReadonlySet<string>,
): LoadedCase {
  const problems: string[] = [];
  const problem = (text: string): void => void problems.push(text);

  for (const key of Object.keys(data)) if (!TOP_LEVEL.includes(key)) problem(`unknown field "${key}"`);
  for (const key of TOP_LEVEL) {
    if (key !== 'platforms' && !(key in data)) problem(`missing field "${key}"`);
  }
  const { ref, description, rules, kind, dem, platforms, input, expected, tolerance } = data;
  if (ref !== undefined && !isString(ref)) problem('ref must be a string');
  if (description !== undefined && !isString(description)) problem('description must be a string');
  if (rules !== undefined && !isList(rules, isString, false)) problem('rules must be an array of strings');
  if (dem !== undefined && !isList(dem, isString, false)) problem('dem must be an array of strings');
  for (const set of Array.isArray(dem) ? dem : []) {
    if (!knownSets.has(set as string)) problem(`dem names "${String(set)}", which is not a tile set of B.11`);
  }
  if (
    platforms !== undefined &&
    !(
      isList(platforms, (p) => PLATFORMS.includes(p as Platform)) &&
      new Set(platforms as unknown[]).size === (platforms as unknown[]).length
    )
  ) {
    problem('platforms must be some of "android", "ios", "web"');
  }
  for (const [name, table] of [
    ['input', input],
    ['expected', expected],
    ['tolerance', tolerance],
  ] as const) {
    if (table !== undefined && !isObject(table)) problem(`[${name}] must be a table`);
  }
  if (!isString(kind) || !isKindName(kind)) {
    // A kind the runner does not know fails the case (TEST-4).
    problem(`unknown kind "${String(kind)}"`);
    throw new MalformedCaseError(problems.join('; '));
  }
  if (problems.length > 0 || !isObject(input) || !isObject(expected) || !isObject(tolerance)) {
    throw new MalformedCaseError(problems.join('; '));
  }

  const spec = KINDS[kind];
  const demSets = dem as string[];
  validateInput(spec, input, problem);
  problems.push(...spec.check(input, demSets));

  // Elements of 2.2 / 3.7: then every expected field (but the exceptions) holds a list.
  let elements: number | undefined;
  const per = spec.perElement;
  if (per !== undefined && Array.isArray(input[per.field])) elements = (input[per.field] as unknown[]).length;

  // Times in [expected] are read on the case's date in its zone (2.3).
  const date = isString(input['date']) ? input['date'] : undefined;
  const zone = isString(input['zone']) ? input['zone'] : undefined;
  if (Object.keys(expected).length === 0) problem('[expected] is empty: the case would check nothing');
  for (const [field, value] of Object.entries(expected)) {
    const type = own(spec.expected, field);
    if (type === undefined) {
      problem(`[expected] field "${field}" is not a field of the kind ${kind}`);
      continue;
    }
    const each = elements !== undefined && !per?.except.includes(field);
    const values = each ? value : [value];
    if (!Array.isArray(values) || values.length !== (each ? elements : 1)) {
      problem(`[expected] ${field} must hold one value per element of ${per?.field} (${elements})`);
      continue;
    }
    for (const v of values) {
      const wrong = checkExpected(type, v, date, zone);
      if (wrong !== undefined) problem(`[expected] ${field}: ${wrong}`);
      const lengthFrom = own(spec.lengths ?? {}, field)?.find((f) => f in input);
      if (lengthFrom !== undefined && Array.isArray(v) && Array.isArray(input[lengthFrom])) {
        if (v.length !== (input[lengthFrom] as unknown[]).length) {
          problem(`[expected] ${field} must hold one value per entry of ${lengthFrom}`);
        }
      }
    }
  }
  if (spec === KINDS.horizon && !('azimuth_deg' in input) && Object.keys(expected).some((f) => f !== 'eye_m')) {
    problem('azimuth_deg is needed unless only eye_m is expected');
  }
  validateTolerance(spec, tolerance, problem);

  if (problems.length > 0) throw new MalformedCaseError(problems.join('; '));
  return {
    name: folder.name,
    source: folder.source,
    ref: ref as string,
    description: description as string,
    rules: rules as string[],
    kind,
    dem: demSets,
    platforms: platforms as Platform[] | undefined,
    input,
    expected,
    tolerance: tolerance as Record<string, number>,
    elements,
  };
}

function validateInput(spec: KindSpec, input: Record<string, unknown>, problem: (t: string) => void): void {
  for (const field of spec.required) if (!(field in input)) problem(`[input] needs ${field}`);
  for (const [field, value] of Object.entries(input)) {
    const type = own(spec.input, field);
    if (type === undefined) {
      problem(`[input] field "${field}" is not a field of the kind`);
      continue;
    }
    const wrong = checkInput(type, value);
    if (wrong !== undefined) problem(`[input] ${field}: ${wrong}`);
  }
  // Times of the input are read now, so that a malformed time fails before any computation.
  const { date, zone } = input;
  if (isString(zone)) tryOr(() => checkZone(zone), problem);
  if (isString(date)) tryOr(() => parseDate(date), problem);
  const times = [input['time'], ...(Array.isArray(input['times']) ? input['times'] : [])].filter(isString);
  if (times.length > 0 && isString(date) && isString(zone)) {
    for (const t of times) tryOr(() => parseCaseTime(t, date, zone), problem);
  }
}

function tryOr(f: () => unknown, problem: (t: string) => void): void {
  try {
    f();
  } catch (e) {
    problem((e as Error).message);
  }
}

/** Checks one input value; returns what is wrong, or undefined. */
function checkInput(type: InputType, v: unknown): string | undefined {
  const ok = ((): boolean => {
    switch (type) {
      case 'number':
        return isNumber(v);
      case 'integer':
        return isInteger(v);
      case 'date':
      case 'zone':
      case 'time':
        return isString(v); // read with their rules in validateInput
      case 'times':
        return isList(v, isString);
      case 'position':
        return isLatLon(v);
      case 'positions':
        return isList(v, isLatLon);
      case 'numbers':
        return isList(v, isNumber);
      case 'number-or-numbers':
        return isNumber(v) || isList(v, isNumber);
      case 'positive-integers':
        return isList(v, (e) => isInteger(e) && e > 0);
      case 'colours':
        return isList(v, (e) => isString(e) && COLOUR.test(e));
      case 'height-grid':
        return isList(v, (row) => isList(row, isNumber));
      case 'samples':
        return isList(v, isSample);
      case 'terrain':
        return checkTerrain(v) === undefined;
      case 'dms':
        return Array.isArray(v) && v.length === 3 && v.every((e) => isNumber(e) && e >= 0);
      case 'strings':
        return isList(v, isString);
      case 'resolution':
        return RESOLUTIONS.includes(v as never);
      case 'coordinate-format':
        return COORDINATE_FORMATS.includes(v as never);
    }
  })();
  if (ok) return undefined;
  return type === 'terrain' ? (checkTerrain(v) ?? 'not valid terrain') : `not a valid value of type ${type}`;
}

function isSample(v: unknown): boolean {
  if (!isObject(v)) return false;
  const keys = Object.keys(v).sort().join(',');
  const pixel = (e: unknown): boolean => isInteger(e) && e >= 0 && e <= 511;
  return (
    keys === 'column,rgb,row,tile' &&
    isString(v['tile']) &&
    TILE_KEY.test(v['tile']) &&
    pixel(v['column']) &&
    pixel(v['row']) &&
    isString(v['rgb']) &&
    COLOUR.test(v['rgb'])
  );
}

/** Synthetic terrain of README 2.5: every field known and a number; a sector has one height. */
function checkTerrain(v: unknown): string | undefined {
  if (!isObject(v)) return 'terrain must be a table';
  const fields: Record<string, string[]> = {
    sectors: ['from_m', 'to_m', 'azimuth_from_deg', 'azimuth_to_deg'],
    bands: ['north_from_m', 'north_to_m', 'height_m'],
    missing: ['from_m', 'to_m', 'azimuth_from_deg', 'azimuth_to_deg'],
  };
  const heights = ['height_m', 'above_eye_m', 'elevation_deg'];
  for (const key of Object.keys(v)) {
    if (!['ground_m', 'plain_m', 'sectors', 'bands', 'missing'].includes(key)) return `unknown terrain field "${key}"`;
  }
  if (!isNumber(v['ground_m'])) return 'terrain needs ground_m';
  if ('plain_m' in v && !isNumber(v['plain_m'])) return 'plain_m must be a number';
  for (const [list, required] of Object.entries(fields)) {
    if (!(list in v)) continue;
    const entries = v[list];
    if (!Array.isArray(entries)) return `${list} must be an array of tables`;
    for (const e of entries) {
      if (!isObject(e)) return `${list} must be an array of tables`;
      const allowed = list === 'sectors' ? [...required, ...heights] : required;
      for (const key of Object.keys(e)) if (!allowed.includes(key)) return `unknown field "${key}" in ${list}`;
      for (const key of Object.keys(e)) if (!isNumber(e[key])) return `${list}.${key} must be a number`;
      for (const key of required) if (!(key in e)) return `${list} entry needs ${key}`;
      if (list === 'sectors' && heights.filter((h) => h in e).length !== 1) {
        return 'a sector has exactly one of height_m, above_eye_m, elevation_deg';
      }
    }
  }
  return undefined;
}

/** Checks one expected value (one element with points); returns what is wrong, or undefined. */
function checkExpected(type: ExpectedType, v: unknown, date?: string, zone?: string): string | undefined {
  const time = (t: unknown): number => {
    if (!isString(t)) throw new MalformedCaseError('a time must be a string');
    if (date === undefined || zone === undefined) throw new MalformedCaseError('times need date and zone');
    return parseCaseTime(t, date, zone);
  };
  try {
    const ok = ((): boolean => {
      switch (type) {
        case 'number':
        case 'azimuth':
        case 'min-percent':
          return isNumber(v);
        case 'integer':
          return isInteger(v);
        case 'min-period-count':
          return isInteger(v) && v >= 0;
        case 'boolean':
          return typeof v === 'boolean';
        case 'string':
          return isString(v);
        case 'state':
        case 'every-cell':
          return STATES.includes(v as never);
        case 'whole-day':
          return WHOLE_DAY.includes(v as never);
        case 'event':
          if (v === 'present' || v === 'absent') return true;
          time(v);
          return true;
        case 'event-window': {
          if (!Array.isArray(v) || v.length !== 2) return false;
          return time(v[0]) <= time(v[1]);
        }
        case 'event-order':
          return (
            isList(v, (e) => SUN_EVENT_NAMES.includes(e as string)) &&
            new Set(v as unknown[]).size === (v as unknown[]).length
          );
        case 'periods': {
          if (!Array.isArray(v)) return false;
          let last = -Infinity;
          for (const p of v) {
            if (!Array.isArray(p) || p.length !== 2) return false;
            const [start, end] = [time(p[0]), time(p[1])];
            if (!(last <= start && start < end)) return false; // chronological, each non-empty
            last = end;
          }
          return true;
        }
        case 'number-list':
          return isList(v, isNumber, false);
        case 'integer-list':
          return isList(v, isInteger, false);
        case 'state-list':
          return isList(v, (e) => STATES.includes(e as never), false);
        case 'tile-set':
          return (
            isList(v, (e) => isString(e) && TILE_KEY.test(e), false) &&
            new Set(v as unknown[]).size === (v as unknown[]).length
          );
        case 'position-list':
          return isList(v, isLatLon, false);
        case 'regions':
          return isList(v, isRegion);
      }
    })();
    return ok ? undefined : `not a valid value of type ${type}`;
  } catch (e) {
    return (e as Error).message;
  }
}

function isRegion(v: unknown): boolean {
  if (!isObject(v)) return false;
  if (Object.keys(v).some((k) => !['north_from_m', 'north_to_m', 'state'].includes(k))) return false;
  const from = v['north_from_m'] ?? -Infinity;
  const to = v['north_to_m'] ?? Infinity;
  return (
    STATES.includes(v['state'] as never) &&
    (from === -Infinity || isNumber(from)) &&
    (to === Infinity || isNumber(to)) &&
    (from as number) < (to as number)
  );
}

function validateTolerance(spec: KindSpec, tolerance: Record<string, unknown>, problem: (t: string) => void): void {
  for (const [key, value] of Object.entries(tolerance)) {
    if (!spec.tolerances.includes(key)) problem(`[tolerance] entry "${key}" is not a tolerance of the kind`);
    else if (!isNumber(value) || value < 0) problem(`[tolerance] ${key} must be a number of at least 0`);
    else if (key === 'edge_cells' && !isInteger(value)) problem('[tolerance] edge_cells must be an integer');
  }
  if ('boundary_minutes' in tolerance && 'boundary_seconds' in tolerance) {
    problem('[tolerance] has both boundary_minutes and boundary_seconds');
  }
  // One form per field: absolute, or _below/_above, or _percent (README 2.7).
  for (const field of Object.keys(spec.expected)) {
    const used = [
      field in tolerance,
      `${field}_below` in tolerance || `${field}_above` in tolerance,
      `${field}_percent` in tolerance,
    ].filter(Boolean).length;
    if (used > 1) problem(`[tolerance] gives ${field} more than one form of tolerance`);
  }
}
